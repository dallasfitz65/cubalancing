import test from 'node:test';
import assert from 'node:assert/strict';
import {scryptSync} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createHandler} from '../netlify/functions/auth.mjs';
const password='synthetic-owner-password',salt='1'.repeat(32),encoded='scrypt:'+salt+':'+scryptSync(password,salt,64).toString('hex');
async function request({actorId='1',targetId='2',currentRole='user',role='admin',emailOnly=false,pass=password,count=2,conflict=false}={}){
 const before=process.env.ABACUS_PLATFORM_OWNER_USER_ID;process.env.ABACUS_PLATFORM_OWNER_USER_ID='1';
 const queries=[];
 const client={release(){},async query(sql,args=[]){
  queries.push({sql,args});
  if(sql.startsWith('SELECT u.id,u.username,u.role'))return {rows:[{id:actorId,username:'synthetic',role:'admin',active:true,must_change_password:false}]};
  if(sql.startsWith('SELECT password_hash'))return {rows:[{password_hash:encoded}]};
  if(sql.startsWith('SELECT id,role,email_only'))return {rows:[{id:targetId,role:currentRole,email_only:emailOnly}]};
  if(sql.startsWith('SELECT count(*)'))return {rows:[{total:count}]};
  if(conflict&&sql.startsWith('UPDATE abacus_users SET login_email'))throw Object.assign(Error('duplicate'),{code:'23505'});
  return {rows:[]};
 }};
 const req=new Request('https://test.invalid/api/auth?op=set-login-email',{method:'POST',headers:{cookie:'__Host-abacus_session='+'a'.repeat(64),'content-type':'application/json',origin:'https://test.invalid'},body:JSON.stringify({id:targetId,email:'user@example.org',displayName:'Synthetic User',password:pass,role})});
 try{const res=await createHandler(req,{database:()=>({pool:{connect:async()=>client}})});return {status:res.status,queries};}
 finally{if(before===undefined)delete process.env.ABACUS_PLATFORM_OWNER_USER_ID;else process.env.ABACUS_PLATFORM_OWNER_USER_ID=before;}
}
const has=(result,prefix)=>result.queries.some(q=>q.sql.startsWith(prefix));
test('owner can promote or demote password users atomically with profile update and session revocation',async()=>{
 for(const [currentRole,role] of [['user','admin'],['admin','user']]){
  const result=await request({currentRole,role});
  assert.equal(result.status,200);
  assert.ok(has(result,'SELECT pg_advisory_xact_lock'));
  assert.ok(has(result,'UPDATE abacus_users SET display_name'));
  assert.ok(has(result,'UPDATE abacus_users SET role'));
  assert.ok(has(result,'DELETE FROM abacus_email_codes'));
  assert.ok(has(result,'DELETE FROM abacus_sessions'));
  assert.ok(result.queries.some(q=>q.args[2]==='platform_role_changed'&&q.args[4]===role));
  assert.ok(has(result,'COMMIT'));
 }
});
test('role edit denies non-owner, wrong password, owner/self changes, owner assignment, and email-only promotion',async()=>{
 for(const [options,status] of [[{actorId:'3'},403],[{pass:'wrong-password-long'},403],[{targetId:'1'},400],[{targetId:'01'},400],[{role:'owner'},400],[{emailOnly:true},409],[{currentRole:'admin',role:'user',count:1},409]]){
  const result=await request(options);
  assert.equal(result.status,status,JSON.stringify(options));
  assert.equal(has(result,'UPDATE abacus_users SET role'),false);
  assert.equal(has(result,'UPDATE abacus_users SET display_name'),false);
  assert.equal(has(result,'COMMIT'),false);
 }
});
test('profile update conflict rolls back and cannot partially change role',async()=>{
 const result=await request({conflict:true});
 assert.equal(result.status,409);
 assert.ok(has(result,'ROLLBACK'));
 assert.equal(has(result,'UPDATE abacus_users SET role'),false);
 assert.equal(has(result,'COMMIT'),false);
});
test('edit user dialog includes platform role selection and access to institution role, protected ownership remains nonselectable',()=>{
 const ui=readFileSync(new URL('../src/UserManagement.jsx',import.meta.url),'utf8');
 assert.match(ui,/aria-label="Platform role" value=\{editRole\}/);
 assert.match(ui,/<option value="owner" disabled>Owner<\/option>/);
 assert.match(ui,/emailUser\?\.email_only/);
 assert.match(ui,/Edit credit union role/);
 assert.match(ui,/roleChanged\?\{role:editRole\}/);
});
