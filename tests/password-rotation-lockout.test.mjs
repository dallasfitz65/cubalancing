import test from 'node:test';
import assert from 'node:assert/strict';
import {scryptSync} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createHandler} from '../netlify/functions/auth.mjs';
import {createHandler as tenantHandler} from '../netlify/functions/tenants.mjs';
import {createHandler as activityHandler} from '../netlify/functions/platform-activity.mjs';
const password='temporary-password-123',salt='a'.repeat(32);
const encoded='scrypt:'+salt+':'+scryptSync(password,salt,64).toString('hex');
const cookie='__Host-abacus_session='+'a'.repeat(64),origin='https://app.example';
const post=(op,body)=>new Request(origin+'/api/auth?op='+op,{method:'POST',headers:{cookie,origin,'content-type':'application/json'},body:JSON.stringify(body)});
function fixture({required=true,known=true}={}){
 const attempts=new Map(),queries=[];
 const user={id:7,username:'staff',role:'user',active:true,password_hash:encoded,must_change_password:required};
 const client={release(){},async query(sql,args=[]){
  queries.push({sql,args});
  if(sql.startsWith('INSERT INTO abacus_login_attempts')){if(!attempts.has(args[0]))attempts.set(args[0],0);}
  if(sql.startsWith('SELECT failed_attempts'))return {rows:[{locked:attempts.get(args[0])>=5}]};
  if(sql.startsWith('UPDATE abacus_login_attempts'))attempts.set(args[0],(attempts.get(args[0])||0)+1);
  if(sql.startsWith('DELETE FROM abacus_login_attempts'))attempts.delete(args[0]);
  if(sql.startsWith('SELECT id,username,password_hash'))return {rows:known?[user]:[]};
  if(sql.startsWith('SELECT u.id,u.username'))return {rows:sql.includes('must_change_password=false')&&user.must_change_password?[]:[user]};
  if(sql.startsWith('SELECT password_hash'))return {rows:[user]};
  if(sql.startsWith('UPDATE abacus_users SET password_hash')){user.password_hash=args[0];user.must_change_password=false;return {rows:[{id:user.id}]};}
  return {rows:[]};
 }};
 const database=()=>({pool:{connect:async()=>client}});
 return {queries,attempts,user,database,login:(pw,ip='192.0.2.1',name='staff')=>createHandler(post('login',{username:name,password:pw}),{database,clientIp:ip})};
}
test('five failed attempts cannot prevent correct login from a different IP',async()=>{
 const f=fixture();
 for(let i=0;i<5;i++)assert.equal((await f.login('wrong')).status,401);
 assert.equal((await f.login(password)).status,401);
 const success=await f.login(password,'192.0.2.2','STAFF');
 assert.equal(success.status,200);
 assert.equal((await success.json()).user.mustChangePassword,true);
 assert.ok(success.headers.get('set-cookie'));
 assert.ok(!f.queries.some(q=>q.sql.startsWith('UPDATE abacus_users SET failed_attempts')));
});
test('unknown and locked username return the same generic failure',async()=>{
 const f=fixture({known:false});
 const first=await f.login('wrong');
 for(let i=0;i<4;i++)await f.login('wrong');
 const locked=await f.login(password);
 assert.equal(first.status,401);assert.equal(locked.status,401);
 assert.deepEqual(await first.json(),await locked.json());
});
test('temporary password session cannot access tenant data or platform activity',async()=>{
 const f=fixture();
 const req=path=>new Request(origin+path,{headers:{cookie}});
 assert.equal((await tenantHandler(req('/api/tenants?op=settings&tenantId=eeeeeeee-1111-4111-8111-111111111111'),{database:f.database})).status,401);
 assert.equal((await activityHandler(req('/api/platform-activity'),{database:f.database})).status,401);
 assert.equal((await createHandler(post('create-user',{}),{database:f.database})).status,403);
 assert.equal((await createHandler(req('/api/auth?op=me'),{database:f.database})).status,200);
});
test('mandatory password rotation rejects reuse, clears the flag and revokes all sessions',async()=>{
 const f=fixture();
 assert.equal((await createHandler(post('change-password',{currentPassword:'wrong',newPassword:'another-password-123'}),{database:f.database})).status,403);
 assert.equal((await createHandler(post('change-password',{currentPassword:password,newPassword:password}),{database:f.database})).status,400);
 const changed=await createHandler(post('change-password',{currentPassword:password,newPassword:'another-password-123'}),{database:f.database});
 assert.equal(changed.status,200);
 assert.equal((await changed.json()).reauthenticationRequired,true);
 assert.equal(f.user.must_change_password,false);
 assert.notEqual(f.user.password_hash,encoded);
 assert.ok(f.queries.some(q=>q.sql==='DELETE FROM abacus_sessions WHERE user_id=$1'));
 assert.match(changed.headers.get('set-cookie'),/Max-Age=0/);
 assert.equal((await f.login('another-password-123')).status,200);
});
test('mandatory rotation UI is a blocking gate before App and cannot be canceled',()=>{
 const main=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 const dialog=readFileSync(new URL('../src/ChangePassword.jsx',import.meta.url),'utf8');
 assert.ok(main.indexOf('if(account.mustChangePassword)return')<main.indexOf('<App key={account.id}'));
 assert.match(main,/<ChangePassword required onDone=/);
 assert.match(dialog,/\{!required&&<button type="button" disabled=\{busy\}/);
});
