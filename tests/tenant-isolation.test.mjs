import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createHandler} from '../netlify/functions/tenants.mjs';

const A='a2bbffff-0000-4000-8000-000000000001',B='a2bbffff-0000-4000-8000-000000000002';
const rawToken='a'.repeat(64);
function fixture({user={id:7,username:'admin',role:'admin'},membership={role:'admin'},customModules=[],failCore=false,lookupNCUA}={}){
 const queries=[];
 const client={release(){},query:async(sql,args=[])=>{
  queries.push({sql,args});
  if(sql.startsWith('SELECT u.id,u.username')){assert.equal(args[0],createHash('sha256').update(rawToken).digest('hex'));return {rows:user?[user]:[]};}
  if(sql.startsWith('SELECT role FROM abacus_user_credit_unions'))return {rows:membership?[membership]:[]};
  if(sql.startsWith('SELECT setting_key'))return {rows:[{setting_key:'core-system',setting_value:'xp2',version:1},{setting_key:'custom-modules',setting_value:customModules,version:1}]};
  if(sql.includes("setting_key='custom-modules'")&&sql.startsWith('SELECT setting_value'))return {rows:[{setting_value:customModules}]};
  if(sql.startsWith('INSERT INTO abacus_tenant_settings')){if(failCore)throw Error('setting failed');return {rows:[{version:1}]};}
  if(sql.startsWith('UPDATE abacus_tenant_settings'))return {rows:[{version:2}]};
  if(sql.startsWith('INSERT INTO abacus_credit_unions'))return {rows:[{id:A,name:args[0]}]};
  if(sql.startsWith('SELECT c.id,c.name'))return {rows:[]};
  if(sql.startsWith('SELECT mapping,version'))return {rows:[]};
  if(sql.startsWith('INSERT INTO abacus_tenant_mappings'))return {rows:[{version:1}]};
  if(sql.startsWith('UPDATE abacus_tenant_mappings'))return {rows:[{version:2}]};
  if(sql.startsWith('SELECT id FROM abacus_reconciliation_runs'))return {rows:[]};
  if(sql.startsWith('SELECT id,workspace,mode,status,check_count'))return {rows:[]};
  return {rows:[]};
 }};
 return {queries, handler:req=>createHandler(req,{database:()=>({pool:{connect:async()=>client}}),...(lookupNCUA?{lookupNCUA}:{})})};
}
const get=(op,tenantId=A,cookie=true)=>new Request('https://app.example/api/tenants?op='+op+'&tenantId='+tenantId,{headers:cookie?{cookie:'__Host-abacus_session='+rawToken}:{}});
const post=(op,body,extraHeaders={})=>new Request('https://app.example/api/tenants?op='+op,{method:'POST',headers:{'Content-Type':'application/json',cookie:'__Host-abacus_session='+rawToken,origin:'https://app.example',...extraHeaders},body:JSON.stringify(body)});
test('unauthenticated caller never reads tenant settings',async()=>{const f=fixture();const r=await f.handler(get('settings',A,false));assert.equal(r.status,401);assert.ok(!f.queries.some(x=>x.sql.startsWith('SELECT setting_key')));});
test('another credit union cannot read tenant settings or write to them',async()=>{const f=fixture({membership:null});assert.equal((await f.handler(get('settings',B))).status,403);assert.equal((await f.handler(post('set-setting',{tenantId:B,key:'core-system',value:'datasafe',version:0}))).status,403);assert.ok(!f.queries.some(x=>x.sql.startsWith('INSERT INTO abacus_tenant_settings')));});
test('only CU administrators can change settings',async()=>{const f=fixture({membership:{role:'reviewer'}});assert.equal((await f.handler(get('settings',A))).status,200);assert.equal((await f.handler(post('set-setting',{tenantId:A,key:'core-system',value:'datasafe',version:1}))).status,403);});
test('settings input is allowlisted with version requirements',async()=>{const f=fixture();assert.equal((await f.handler(post('set-setting',{tenantId:A,key:'financialData',value:{member:123},version:0}))).status,400);assert.equal((await f.handler(post('set-setting',{tenantId:A,key:'core-system',value:'other',version:0}))).status,400);assert.equal((await f.handler(post('set-setting',{tenantId:A,key:'core-system',value:'xp2'}))).status,400);assert.equal((await f.handler(post('set-setting',{tenantId:A,key:'core-system',value:'xp2',version:0}))).status,200);assert.ok(f.queries.some(x=>x.sql.startsWith('INSERT INTO abacus_tenant_settings')));});
test('cross-site settings write is rejected before database connection',async()=>{const f=fixture();assert.equal((await f.handler(post('set-setting',{tenantId:A,key:'core-system',value:'xp2',version:0},{origin:'https://attacker.example'}))).status,400);assert.equal(f.queries.length,0);});
test('transaction context uses authenticated actor, not client-supplied actor',async()=>{const f=fixture();assert.equal((await f.handler(get('settings',A))).status,200);assert.ok(f.queries.some(q=>q.sql.includes("set_config('abacus.user_id'")&&q.args[0]==='7'));assert.ok(f.queries.some(q=>q.sql.includes("set_config('abacus.tenant_id'")&&q.args[0]===A));assert.ok(f.queries.some(q=>q.sql==='COMMIT'));});
test('schema enforces RLS and credit union scoped composite keys',()=>{const sql=readFileSync(new URL('../netlify/database/migrations/20261113190000_multitenant_foundation.sql',import.meta.url),'utf8');for(const t of ['abacus_credit_unions','abacus_user_credit_unions','abacus_tenant_settings'])assert.match(sql,new RegExp('ALTER TABLE '+t+' FORCE ROW LEVEL SECURITY'));assert.match(sql,/PRIMARY KEY\(credit_union_id, setting_key\)/);assert.match(sql,/current_setting\('abacus.tenant_id',true\)/);});

test('history is tenant-isolated and requires a signed-in member',async()=>{
 const f=fixture({membership:null});
 assert.equal((await f.handler(get('runs',B))).status,403);
 assert.ok(!f.queries.some(q=>q.sql.includes('FROM abacus_reconciliation_runs')));
 const guest=fixture();assert.equal((await guest.handler(get('runs',A,false))).status,401);
});
test('append-only run endpoint saves minimal metadata but no raw source data',async()=>{
 const f=fixture();
 const run={id:'f34bba12-35ee-477d-8bf7-f8bbd2cf985b',workspace:'overview',mode:'real',status:'balanced',checkCount:12,issueCount:0,unmappedCount:0,sourceCount:1,sourceHashes:[{role:'gl',sha256:'a'.repeat(64)}],ruleVersion:'sha256:'+ 'b'.repeat(64),memberAccount:'SECRET'};
 const r=await f.handler(post('save-run',{tenantId:A,run}));assert.equal(r.status,201);
 const insert=f.queries.find(q=>q.sql.startsWith('INSERT INTO abacus_reconciliation_runs'));
 assert.ok(insert);assert.ok(!JSON.stringify(insert.args).includes('SECRET'));
 assert.equal(insert.args[1],A);assert.equal(insert.args[2],7);
});
test('non-reconcilers cannot save runs and bad counts fail validation',async()=>{
 const x={id:'f34bba12-35ee-477d-8bf7-f8bbd2cf985b',workspace:'overview',mode:'real',status:'exceptions',checkCount:1,issueCount:2,unmappedCount:0,sourceCount:0,sourceHashes:[]};
 const viewer=fixture({membership:{role:'reviewer'}});
 assert.equal((await viewer.handler(post('save-run',{tenantId:A,run:x}))).status,403);
 const admin=fixture();
 assert.equal((await admin.handler(post('save-run',{tenantId:A,run:x}))).status,400);
 assert.ok(!admin.queries.some(q=>q.sql.startsWith('INSERT INTO abacus_reconciliation_runs')));
});
test('history migration forces RLS and allows no update or delete',()=>{
 const sql=readFileSync(new URL('../netlify/database/migrations/20261113195000_reconciliation_history.sql',import.meta.url),'utf8');
 assert.match(sql,/FORCE ROW LEVEL SECURITY/);
 assert.match(sql,/CREATE POLICY abacus_runs_read/);
 assert.match(sql,/CREATE POLICY abacus_runs_insert/);
 assert.doesNotMatch(sql,/CREATE POLICY .* FOR UPDATE|CREATE POLICY .* FOR DELETE/);
});

test('centralized GL mapping requires tenant admin membership and server validation',async()=>{
 const mapping={name:'Institution mapping',entries:[{gl:'901-0010',description:'Regular Shares',category:'Shares',code:'PS'}]};
 const req=post('save-mapping',{tenantId:A,coreSystem:'xp2',mapping,version:0});
 const f=fixture();
 assert.equal((await f.handler(req)).status,200);
 const written=f.queries.find(q=>q.sql.startsWith('INSERT INTO abacus_tenant_mappings'));
 assert.equal(written.args[0],A);
 assert.equal(written.args[1],'xp2');
 assert.ok(JSON.parse(written.args[2]).entries.length===1);
 const denied=fixture({membership:{role:'reconciler'}});
 assert.equal((await denied.handler(post('save-mapping',{tenantId:B,coreSystem:'xp2',mapping,version:0}))).status,403);
 const bad=fixture();
 assert.equal((await bad.handler(post('save-mapping',{tenantId:A,coreSystem:'xp2',mapping:{name:'Invalid',entries:[{gl:'bad',description:'x',category:'Shares',code:'PS'}]},version:0}))).status,400);
});
test('account mapping table has forced row-level security and versioned composite keys',()=>{
 const sql=readFileSync(new URL('../netlify/database/migrations/20261113201000_tenant_mappings.sql',import.meta.url),'utf8');
 assert.match(sql,/FORCE ROW LEVEL SECURITY/);
 assert.match(sql,/PRIMARY KEY\(credit_union_id,core_system\)/);
 assert.match(sql,/CREATE POLICY abacus_mapping_read/);
 assert.match(sql,/CREATE POLICY abacus_mapping_update/);
});

test('balancing folder name is stored in versioned, tenant-specific backend settings only',async()=>{
 const f=fixture();
 const request=post('set-setting',{tenantId:A,key:'folder-name',value:'ABACUS-DEMO',version:0});
 const response=await f.handler(request);
 assert.equal(response.status,200);
 const row=f.queries.find(q=>q.sql.startsWith('INSERT INTO abacus_tenant_settings'));
 assert.equal(row.args[0],A);
 assert.equal(row.args[1],'folder-name');
 assert.equal(JSON.parse(row.args[2]),'ABACUS-DEMO');
 const denied=fixture({membership:null});
 assert.equal((await denied.handler(post('set-setting',{tenantId:B,key:'folder-name',value:'Other-CU',version:0}))).status,403);
});
test('backend rejects folder paths, control characters and source data as settings',async()=>{
 const f=fixture();
 for(const value of ['C:\\\\Shared\\\\Reports','../../etc','a'.repeat(256),'a\\nserver']) {
  const response=await f.handler(post('set-setting',{tenantId:A,key:'folder-name',value,version:0}));
  assert.equal(response.status,400);
 }
 const reset=await f.handler(post('set-setting',{tenantId:A,key:'folder-name',value:'',version:0}));
 assert.equal(reset.status,200);
});
test('folder handle stays local while only folder name is synchronized',()=>{
 const jsx=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 assert.ok(jsx.includes("persistPreference('folder-name',handle.name)"));
 assert.ok(jsx.includes("persistPreference('folder-name','')"));
 assert.ok(jsx.includes("setBackendFolderName(typeof selected['folder-name']"));
 assert.ok(jsx.includes('rememberFolder(handle,folderScope)'));
 assert.ok(jsx.includes('Folder access belongs to this browser on this computer.'));
});

test('DataSafe and Portico mapping imports are rejected before database writes',async()=>{
 const mapping={name:'Institution mapping',entries:[{gl:'901-0010',description:'Regular Shares',category:'Shares',code:'PS'}]};
 for(const coreSystem of ['datasafe','portico']){
  const f=fixture({membership:{role:'admin'}});
  const response=await f.handler(post('save-mapping',{tenantId:A,coreSystem,mapping,version:0}));
  assert.equal(response.status,400);
  assert.match((await response.json()).error,/not implemented yet/);
  assert.ok(!f.queries.some(q=>/^(INSERT INTO|UPDATE) abacus_tenant_mappings/.test(q.sql)));
 }
});


test('custom modules require platform owner and tenant admin rights to publish',async()=>{
 const tenantId=A,id='custom-'+'a'.repeat(32);
 const draft={name:'Settlement',sourceFile:'processor.csv',glFile:'trial.csv',accounts:'901-0010',tolerance:'0',question:''};
 const value=[{id,draft,published:{...draft,version:1},enabled:true}];
 const previous=process.env.ABACUS_PLATFORM_OWNER_USER_ID;
 process.env.ABACUS_PLATFORM_OWNER_USER_ID='7';
 try{
  const request=()=>post('set-setting',{tenantId,key:'custom-modules',value,version:0});
  assert.equal((await fixture({membership:null}).handler(request())).status,403);
  assert.equal((await fixture({membership:{role:'reconciler'}}).handler(request())).status,403);
  assert.equal((await fixture({user:{id:8,role:'admin'}}).handler(request())).status,403);
  assert.equal((await fixture().handler(request())).status,200);
  assert.equal((await fixture({customModules:value}).handler(post('set-setting',{tenantId,key:'custom-modules',version:1,value:[{...value[0],published:{...draft,version:1,name:'Changed'}}]}))).status,400);
 }finally{
  if(previous===undefined)delete process.env.ABACUS_PLATFORM_OWNER_USER_ID;
  else process.env.ABACUS_PLATFORM_OWNER_USER_ID=previous;
 }
});

test('custom runs are accepted only for the enabled version in the active tenant',async()=>{
 const id='custom-'+'a'.repeat(32);
 const run={id:'f34bba12-35ee-477d-8bf7-f8bbd2cf985b',workspace:id,mode:'real',status:'balanced',checkCount:1,issueCount:0,unmappedCount:0,sourceCount:2,
  sourceHashes:[{role:'module_source',sha256:'a'.repeat(64)},{role:'module_gl',sha256:'b'.repeat(64)}],ruleVersion:'1'};
 const request=()=>post('save-run',{tenantId:A,run});
 assert.equal((await fixture().handler(request())).status,409);
 assert.equal((await fixture({customModules:[{id,enabled:true,published:{version:2}}]}).handler(request())).status,409);
 assert.equal((await fixture({customModules:[{id,enabled:false,published:{version:1}}]}).handler(request())).status,409);
 assert.equal((await fixture({membership:{role:'reconciler'},customModules:[{id,enabled:true,published:{version:1}}]}).handler(request())).status,201);
});

test('creating a credit union commits core, membership and audit together; failures roll back',async()=>{
 const former=process.env.ABACUS_PLATFORM_OWNER_USER_ID;process.env.ABACUS_PLATFORM_OWNER_USER_ID='7';
 try{
  const lookupNCUA=async()=>({results:[{charter:'12345',name:'Verified CU'}]});
  const f=fixture({lookupNCUA});const r=await f.handler(post('create-tenant',{name:'Untrusted label',ncuaCharter:'12345',coreSystem:'datasafe'}));
  assert.equal(r.status,201);
  const insert=f.queries.find(x=>x.sql.startsWith('INSERT INTO abacus_credit_unions'));assert.equal(insert.args[0],'Verified CU');
  const membership=f.queries.findIndex(x=>x.sql.startsWith('INSERT INTO abacus_user_credit_unions'));
  const setting=f.queries.findIndex(x=>x.sql.startsWith('INSERT INTO abacus_tenant_settings'));
  assert.ok(membership>=0&&setting>membership);assert.equal(JSON.parse(f.queries[setting].args[1]),'datasafe');
  assert.equal(f.queries.at(-1).sql,'COMMIT');
  const bad=fixture({failCore:true});assert.equal((await bad.handler(post('create-tenant',{name:'Manual CU',coreSystem:'xp2'}))).status,503);
  assert.equal(bad.queries.at(-1).sql,'ROLLBACK');assert.ok(!bad.queries.some(x=>x.sql==='COMMIT'));
  const invalid=fixture();assert.equal((await invalid.handler(post('create-tenant',{name:'Invalid',coreSystem:'other'}))).status,400);assert.ok(!invalid.queries.some(x=>x.sql.startsWith('INSERT INTO abacus_credit_unions')));
  const nonOwner=fixture({user:{id:8,role:'admin'}});assert.equal((await nonOwner.handler(post('create-tenant',{name:'Denied',coreSystem:'xp2'}))).status,403);
 }finally{if(former===undefined)delete process.env.ABACUS_PLATFORM_OWNER_USER_ID;else process.env.ABACUS_PLATFORM_OWNER_USER_ID=former;}
});

test('CARO can be added from a verified name search even when charter lookup returns no rows',async()=>{
 const former=process.env.ABACUS_PLATFORM_OWNER_USER_ID;process.env.ABACUS_PLATFORM_OWNER_USER_ID='7';
 try{
  const terms=[];const lookupNCUA=async term=>{terms.push(term);return {results:term.toLowerCase()==='caro'?[{charter:'19788',name:'CAROLINA',active:true},{charter:'24404',name:'CARO',active:true}]:[]};};
  const f=fixture({lookupNCUA});
  const r=await f.handler(post('create-tenant',{name:'CARO',ncuaCharter:'24404',ncuaQuery:'caro',coreSystem:'xp2'}));
  assert.equal(r.status,201);assert.deepEqual(terms,['caro']);
  assert.deepEqual(f.queries.find(q=>q.sql.startsWith('INSERT INTO abacus_credit_unions')).args,['CARO','24404']);
  terms.length=0;const old=fixture({lookupNCUA});
  assert.equal((await old.handler(post('create-tenant',{name:'CARO',ncuaCharter:'24404',coreSystem:'xp2'}))).status,201);
  assert.deepEqual(terms,['24404','CARO']);
  const wrong=fixture({lookupNCUA});
  assert.equal((await wrong.handler(post('create-tenant',{name:'CARO',ncuaCharter:'99999',ncuaQuery:'caro',coreSystem:'xp2'}))).status,400);
  assert.ok(!wrong.queries.some(q=>q.sql.startsWith('INSERT INTO abacus_credit_unions')));
  const inactive=fixture({lookupNCUA:async()=>({results:[{charter:'24404',name:'CARO',active:false}]})});
  assert.equal((await inactive.handler(post('create-tenant',{name:'CARO',ncuaCharter:'24404',ncuaQuery:'caro',coreSystem:'xp2'}))).status,400);
 }finally{if(former===undefined)delete process.env.ABACUS_PLATFORM_OWNER_USER_ID;else process.env.ABACUS_PLATFORM_OWNER_USER_ID=former;}
});
