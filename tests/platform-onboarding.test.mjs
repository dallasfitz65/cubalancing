import test from 'node:test';
import assert from 'node:assert/strict';
import {customerMembers,institutionMembers,setupChecks} from '../src/platform-readiness.mjs';
import {createHandler as tenantHandler} from '../netlify/functions/tenants.mjs';
import {readFileSync} from 'node:fs';
const id='12345678-1234-4234-8234-123456789abc';
const member=(idUser,role='user',active=true,cu=id)=>({id:idUser,role,active,credit_unions:[{id:cu,role:'admin'}]});
test('customer count excludes platform accounts, disabled users, other tenants and duplicates',()=>{
 const users=[member(1,'admin'),member(2),member('2'),member(3,'user',false),member(4,'user',true,'other')];
 assert.deepEqual(customerMembers(users,id).map(u=>String(u.id)),['2']);
 assert.equal(institutionMembers(users,id).length,2);
});
test('readiness is independent of first run and browser folder, and routes each failed check',()=>{
 const d={values:{'core-system':'xp2','sign-convention':'natural'},mapping:{version:3},runs:[]};
 assert.ok(setupChecks(d,[member(2)],id).every(c=>c.ok));
 assert.deepEqual(setupChecks({values:{'core-system':'datasafe'}},[],id).map(c=>[c.ok,c.target]),[[false,'core'],[false,'mapping'],[false,'sign'],[false,'users']]);
 assert.equal(setupChecks({error:'Forbidden'},[],id),null);
});
test('manual credit union rename is owner-only and charter identity is excluded in SQL',async()=>{
 const old=process.env.ABACUS_PLATFORM_OWNER_USER_ID;process.env.ABACUS_PLATFORM_OWNER_USER_ID='1';
 try{
  for(const actor of [{id:2,role:'admin'},{id:1,role:'admin'}]){
   let updated=false,committed=false;
   const req=new Request('https://example.test/api/tenants?op=rename-tenant',{method:'POST',headers:{cookie:'__Host-abacus_session='+'a'.repeat(64),'content-type':'application/json',origin:'https://example.test'},body:JSON.stringify({tenantId:id,name:'Updated CU'})});
   const client={release(){},async query(sql,args){
    if(sql.startsWith('SELECT u.id,u.username'))return {rows:[actor]};
    if(sql.startsWith('UPDATE abacus_credit_unions')){assert.match(sql,/ncua_charter IS NULL/);assert.deepEqual(args,['Updated CU',id]);updated=true;return {rows:[{id,name:'Updated CU'}]};}
    if(sql==='COMMIT')committed=true;
    return {rows:[]};
   }};
   const response=await tenantHandler(req,{database:()=>({pool:{connect:async()=>client}})});
   assert.equal(response.status,actor.id===1?200:403);
   assert.equal(updated,actor.id===1);assert.equal(committed,actor.id===1);
  }
 }finally{if(old===undefined)delete process.env.ABACUS_PLATFORM_OWNER_USER_ID;else process.env.ABACUS_PLATFORM_OWNER_USER_ID=old;}
});
test('email enrollment preserves password-admin boundaries and protects identity',()=>{
 const auth=readFileSync(new URL('../netlify/functions/auth.mjs',import.meta.url),'utf8');
 assert.match(auth,/emailEnrollmentReady:otpEnabled\(\)&&mailStatus\(\).configured/);
 assert.match(auth,/await checkPassword\(body.ownerPassword/);
 assert.match(auth,/VALUES\(\$1,\$2,\$3,false,\$1,\$4,true\)/);
 assert.match(auth,/user.email_only\|\|!valid/);
 assert.match(auth,/email_only&&body.role==='admin'/);
 assert.match(auth,/email_only&&!email/);
});
