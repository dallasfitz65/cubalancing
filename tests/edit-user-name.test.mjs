import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHandler} from '../netlify/functions/auth.mjs';
async function edit({actorId='1',body={id:'2',displayName:'Updated User'},origin='https://test.invalid',active=true,op='set-display-name'}={}){
 const old=process.env.ABACUS_PLATFORM_OWNER_USER_ID;process.env.ABACUS_PLATFORM_OWNER_USER_ID='1';const queries=[];
 const client={release(){},async query(sql,args=[]){
  queries.push({sql,args});
  if(sql.startsWith('SELECT u.id,u.username,u.role'))return {rows:[{id:actorId,username:'synthetic',role:'admin',active:true}]};
  if(sql.startsWith('UPDATE abacus_users SET display_name'))return {rows:active?[{id:'2'}]:[]};
  return {rows:[]};
 }};
 const req=new Request('https://test.invalid/api/auth?op='+op,{method:'POST',headers:{cookie:'__Host-abacus_session='+'a'.repeat(64),'content-type':'application/json',origin},body:JSON.stringify(body)});
 try{const response=await createHandler(req,{database:()=>({pool:{connect:async()=>client}})});return {status:response.status,queries};}
 finally{if(old===undefined)delete process.env.ABACUS_PLATFORM_OWNER_USER_ID;else process.env.ABACUS_PLATFORM_OWNER_USER_ID=old;}
}
const has=(r,prefix)=>r.queries.some(q=>q.sql.startsWith(prefix));
test('owner name-only edit needs no password and changes no authentication fields or sessions',async()=>{
 const r=await edit();assert.equal(r.status,200);
 assert.ok(has(r,'UPDATE abacus_users SET display_name'));
 assert.ok(r.queries.some(q=>q.args[2]==='setting_saved'&&q.args[4]==='user_display_name'));
 assert.ok(has(r,'COMMIT'));
 assert.equal(has(r,'SELECT password_hash'),false);
 assert.equal(has(r,'DELETE FROM abacus_sessions'),false);
 assert.equal(has(r,'UPDATE abacus_users SET login_email'),false);
 assert.equal(has(r,'UPDATE abacus_users SET role'),false);
});
test('name-only endpoint rejects non-owner, cross origin, or additional sensitive fields',async()=>{
 for(const [options,status] of [[{actorId:'3'},403],[{origin:'https://foreign.invalid'},400],[{body:{id:'2',displayName:'Updated',role:'admin'}},400],[{body:{id:'2',displayName:'Updated',email:'new@example.org'}},400],[{active:false},404]]){
  const r=await edit(options);assert.equal(r.status,status);assert.equal(has(r,'COMMIT'),false);
 }
});
test('email or role edit still needs fresh password; name edit form contains no password field',async()=>{
 const r=await edit({op:'set-login-email',body:{id:'2',email:'new@example.org',displayName:'Updated'}});assert.equal(r.status,400);
 const role=await edit({op:'set-login-email',body:{id:'2',email:'new@example.org',displayName:'Updated',role:'admin'}});assert.equal(role.status,400);
 const ui=readFileSync(new URL('../src/UserManagement.jsx',import.meta.url),'utf8');
 const form=ui.slice(ui.indexOf('<dialog ref={emailDialog}'),ui.indexOf('<dialog ref={confirmEditDialog}'));
 assert.doesNotMatch(form,/type="password"/);
 assert.match(ui,/roleChanged\|\|emailChanged/);
 assert.match(ui,/accountAPI\('set-display-name'/);
});
