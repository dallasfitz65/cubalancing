import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHandler} from '../netlify/functions/support.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const id='eeeeeeee-1111-4111-8111-111111111111',origin='https://app.example',cookie='__Host-abacus_session='+'a'.repeat(64);
const input={tenantId:id,email:'contact@example.com',section:'EFT',description:'A redacted example problem',confirmed:true};
function fixture({member=true,authenticated=true,role='user'}={}){
 const queries=[];
 const client={release(){},async query(sql,args=[]){
  queries.push({sql,args});
  if(sql.startsWith('SELECT u.id'))return {rows:authenticated?[{id:7,username:'verified-user',role}]:[]};
  if(sql.startsWith('SELECT c.id'))return {rows:member?[{id,name:'Verified CU'}]:[]};
  if(sql.startsWith('INSERT INTO abacus_support_tickets'))return {rows:[{id:15}]};
  return {rows:[]};
 }};
 return {queries,handler:req=>createHandler(req,{database:()=>({pool:{connect:async()=>client}})})};
}
const post=(body=input,headers={})=>new Request(origin+'/api/support',{method:'POST',headers:{cookie,origin,'content-type':'application/json',...headers},body:JSON.stringify(body)});
test('authenticated support uses server identity and active membership',async()=>{
 const f=fixture();const res=await f.handler(post());assert.equal(res.status,201);
 const insert=f.queries.find(x=>x.sql.startsWith('INSERT INTO abacus_support_tickets'));
 assert.deepEqual(insert.args,[id,'Verified CU',7,'verified-user',input.email,input.section,input.description]);
});
test('public, cross-tenant, cross-origin and spoofed support submissions are rejected',async()=>{
 const a=fixture({authenticated:false});assert.equal((await a.handler(post())).status,401);
 const b=fixture({member:false});assert.equal((await b.handler(post())).status,403);
 const c=fixture();assert.equal((await c.handler(post(input,{origin:'https://evil.example'}))).status,400);
 assert.equal((await c.handler(post({...input,username:'forged'}))).status,400);
 assert.equal((await c.handler(post({...input,screenshot:'image'}))).status,400);
 assert.ok(!c.queries.some(x=>x.sql.startsWith('INSERT INTO abacus_support_tickets')));
});
test('ordinary users cannot read the global support queue',async()=>{
 const f=fixture();assert.equal((await f.handler(new Request(origin+'/api/support',{headers:{cookie}}))).status,403);
});
test('support route is authenticated and public hosted form is retired',()=>{
 const main=read('src/main.jsx'),support=read('src/Support.jsx'),form=read('public/support-form.html');
 assert.match(main,/\['HELP','Support','support'\]/);
 assert.match(main,/page==='support'&&<Support/);
 assert.match(support,/fetch\('\/api\/support'/);
 assert.doesNotMatch(support,/FormData|type="file"|support-form.html/);
 assert.doesNotMatch(form,/data-netlify|<form/);
 assert.match(support,/I confirm this request contains no sensitive credit union or member data/);
});
