import {verifyDatabase} from './lib/verify-database.mjs';
import {getDatabase} from '@netlify/database';
import {createHash,randomBytes,scrypt as scryptCallback,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {insertActivity,insertActivityStandalone} from './activity-writer.mjs';
import {otpEnabled,normalizeEmail,requestCode,verifyCode} from './lib/email-login.mjs';
import {mailStatus} from './lib/mail-service.mjs';
const displayNameValid=v=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=150&&!/[\x00-\x1f\x7f]/.test(v);
const scrypt=promisify(scryptCallback), COOKIE='__Host-abacus_session';
const reply=(obj,status=200,headers={})=>Response.json(obj,{status,headers:{'Cache-Control':'no-store',...headers}});
const hash=s=>createHash('sha256').update(s).digest('hex');
const secureEqual=(a,b)=>{const aa=Buffer.from(String(a||'')),bb=Buffer.from(String(b||''));return aa.length===bb.length&&timingSafeEqual(aa,bb);};
const cookie=(value,maxAge)=>`${COOKIE}=${value}; Path=/; Secure; HttpOnly; SameSite=Strict${maxAge===0?'; Max-Age=0':''}`;
function tokenFrom(req){const parts=(req.headers.get('cookie')||'').split(';').map(x=>x.trim());const kv=parts.find(x=>x.startsWith(COOKIE+'='));return kv?.slice(COOKIE.length+1)||'';}
async function encodePassword(password){const salt=randomBytes(16).toString('hex');const digest=await scrypt(password,salt,64);return 'scrypt:'+salt+':'+digest.toString('hex');}
// Perform the same password derivation even when the username is absent.
const UNKNOWN_USER_HASH='scrypt:'+'0'.repeat(32)+':'+'0'.repeat(128);
async function checkPassword(password,encoded){const [method,salt,value]=String(encoded||'').split(':');if(method!=='scrypt'||!/^[a-f0-9]{32}$/.test(salt||'')||!/^[a-f0-9]{128}$/.test(value||''))return false;const attempt=await scrypt(password,salt,64);return timingSafeEqual(attempt,Buffer.from(value,'hex'));}
function usernameValid(v){return typeof v==='string'&&/^[a-zA-Z0-9@._+-]{3,100}$/.test(v);}
function passwordValid(v){return typeof v==='string'&&v.length>=12&&v.length<=256;}
function assertOrigin(req){const origin=req.headers.get('origin');if(origin&&origin!==new URL(req.url).origin)throw Error('Invalid origin');if(req.headers.get('sec-fetch-site')==='cross-site')throw Error('Cross-site request denied');}
async function readBody(req){if(req.headers.get('content-type')?.split(';')[0]!=='application/json')throw Error('JSON required');const raw=await req.text();if(raw.length>4096)throw Error('Request too large');return JSON.parse(raw);}
async function currentUser(client,req){const token=tokenFrom(req);if(!/^[a-f0-9]{64}$/.test(token))return null;const {rows}=await client.query(`SELECT u.id,u.username,u.role,u.active,u.must_change_password FROM abacus_sessions s JOIN abacus_users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now() AND u.active=true AND u.deleted_at IS NULL`,[hash(token)]);return rows[0]||null;}
const isOwnerId=id=>Boolean(process.env.ABACUS_PLATFORM_OWNER_USER_ID)&&String(id)===String(process.env.ABACUS_PLATFORM_OWNER_USER_ID);
function publicUser(user){return {id:String(user.id),username:user.username,role:user.role,mustChangePassword:user.must_change_password===true,isPlatformOwner:Boolean(process.env.ABACUS_PLATFORM_OWNER_USER_ID&&String(user.id)===process.env.ABACUS_PLATFORM_OWNER_USER_ID&&user.role==='admin')};}
async function startSession(client,user,inTransaction=false){const token=randomBytes(32).toString('hex');await client.query('INSERT INTO abacus_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval \'8 hours\')',[hash(token),user.id]);if(inTransaction){await client.query("SELECT set_config('abacus.user_id',$1,true)",[String(user.id)]);await insertActivity(client,user.id,'login');}else await insertActivityStandalone(client,user.id,'login');return reply({user:publicUser(user)},200,{'Set-Cookie':cookie(token)});}
export async function createHandler(req,{database=getDatabase,setupToken=process.env.ABACUS_SETUP_TOKEN,clientIp=null}={}){
 let client;
 try{
  const url=new URL(req.url),op=url.searchParams.get('op')||'me';
  if(!['GET','POST'].includes(req.method))return reply({error:'Method not allowed'},405);
  if(req.method==='POST')assertOrigin(req);
  const db=database();client=await db.pool.connect();
  if(req.method==='GET'){
   if(op==='status'){const count=await client.query('SELECT EXISTS(SELECT 1 FROM abacus_users) AS initialized');return reply({needsSetup:!count.rows[0].initialized,emailLoginEnabled:otpEnabled(),emailEnrollmentReady:otpEnabled()&&mailStatus().configured});}
   const user=await currentUser(client,req);
   if(!user)return reply({error:'Not signed in'},401);
   if(op==='me')return reply({user:publicUser(user)});
   if(user.must_change_password)return reply({error:'Password change required'},403);
   if(op==='users'&&user.role==='admin'&&isOwnerId(user.id)){
    await client.query('BEGIN');
    try{
     await client.query("SELECT set_config('abacus.user_id',$1,true)",[String(user.id)]);
     await client.query("SELECT set_config('abacus.platform_admin','true',true)");
     const rows=await client.query(`SELECT u.id,u.username,u.role,u.active,u.created_at,u.login_email,u.display_name,u.email_only,
     COALESCE(json_agg(json_build_object('id',c.id,'name',c.name,'role',m.role)) FILTER(WHERE c.id IS NOT NULL AND m.active=true AND c.active=true),'[]'::json) AS credit_unions
     FROM abacus_users u
     LEFT JOIN abacus_user_credit_unions m ON m.user_id=u.id
     LEFT JOIN abacus_credit_unions c ON c.id=m.credit_union_id
     WHERE u.deleted_at IS NULL
     GROUP BY u.id ORDER BY u.id`);
    await client.query('COMMIT');return reply({users:rows.rows.map(u=>({...u,id:String(u.id),isPlatformOwner:isOwnerId(u.id)&&u.role==='admin'}))});
    }catch(e){await client.query('ROLLBACK').catch(()=>{});throw e;}
   }
   return reply({error:'Forbidden'},403);
  }
  const body=await readBody(req);
  if(op==='email-request'||op==='email-verify'){
   if(!otpEnabled()||!clientIp)return reply({error:'Email login unavailable'},503);
   if(req.headers.get('origin')!==url.origin)return reply({error:'Invalid origin'},403);
   if(op==='email-request')return requestCode({client,body,clientIp,reply});
   return verifyCode({client,body,clientIp,reply,startSession,tokenFrom,hash});
  }
  if(op==='bootstrap'){
   if(!setupToken||!secureEqual(body.setupToken,setupToken))return reply({error:'Invalid setup key'},403);
   if(!usernameValid(body.username)||!passwordValid(body.password))return reply({error:'Username must be valid; password must contain 12–256 characters'},400);
   const pw=await encodePassword(body.password);
   let result,tx=false;
   try{
    await client.query('BEGIN');tx=true;
    await client.query('SELECT pg_advisory_xact_lock(18499172)');
    const count=await client.query('SELECT EXISTS(SELECT 1 FROM abacus_users) AS initialized');
    if(count.rows[0].initialized){await client.query('ROLLBACK');tx=false;return reply({error:'Initial account has already been created'},409);}
    result=await client.query('INSERT INTO abacus_users(username,password_hash,role) VALUES($1,$2,$3) RETURNING id,username,role',[body.username.trim(),pw,'admin']);
    await client.query('COMMIT');tx=false;
   }catch(e){if(tx)await client.query('ROLLBACK').catch(()=>{});throw e;}
   return startSession(client,result.rows[0]);
  }
  if(op==='login'){
   // Expired-session cleanup must not block authentication when maintenance permissions are absent.
   await client.query('DELETE FROM abacus_sessions WHERE expires_at<=now()').catch(()=>{});
   const name=typeof body.username==='string'?body.username.trim():'';
   const password=typeof body.password==='string'?body.password:'';
   if(!usernameValid(name)||password.length>256)return reply({error:'Invalid credentials'},401);
   let tx=false;
   try{
    await client.query('BEGIN');tx=true;
    // Netlify supplies clientIp; never trust a caller-controlled forwarding header.
    const attemptKey=clientIp?hash(JSON.stringify([name.toLowerCase(),clientIp])):null;
    let attempt=null;
    if(attemptKey){
     await client.query('INSERT INTO abacus_login_attempts(attempt_key) VALUES($1) ON CONFLICT DO NOTHING',[attemptKey]);
     const attempts=await client.query('SELECT failed_attempts,COALESCE(locked_until>now(),false) AS locked FROM abacus_login_attempts WHERE attempt_key=$1 FOR UPDATE',[attemptKey]);
     attempt=attempts.rows[0];
    }
    const found=await client.query('SELECT id,username,password_hash,role,active,must_change_password,email_only FROM abacus_users WHERE lower(username)=lower($1) AND deleted_at IS NULL FOR UPDATE',[name]);
    const user=found.rows[0];
    const valid=await checkPassword(password,user?.password_hash||UNKNOWN_USER_HASH);
    if(attempt?.locked){await client.query('COMMIT');tx=false;return reply({error:'Invalid credentials'},401);}
    if(!user||!user.active||user.email_only||!valid){
     if(attemptKey)await client.query("UPDATE abacus_login_attempts SET failed_attempts=CASE WHEN updated_at<=now()-interval '15 minutes' THEN 1 ELSE failed_attempts+1 END, locked_until=CASE WHEN (CASE WHEN updated_at<=now()-interval '15 minutes' THEN 1 ELSE failed_attempts+1 END)>=5 THEN now()+interval '15 minutes' ELSE NULL END, updated_at=now() WHERE attempt_key=$1",[attemptKey]);
     await client.query('COMMIT');tx=false;return reply({error:'Invalid credentials'},401);
    }
    if(attemptKey)await client.query('DELETE FROM abacus_login_attempts WHERE attempt_key=$1',[attemptKey]);
    const response=await startSession(client,user,true);
    await client.query('COMMIT');tx=false;return response;
   }catch(e){if(tx)await client.query('ROLLBACK').catch(()=>{});throw e;}

  }
  const actor=await currentUser(client,req);
  if(op==='logout'&&!actor)return reply({ok:true},200,{'Set-Cookie':cookie('',0)});
  if(!actor)return reply({error:'Not signed in'},401);
  if(op==='logout'){const token=tokenFrom(req);await client.query('DELETE FROM abacus_sessions WHERE token_hash=$1',[hash(token)]);await insertActivityStandalone(client,actor.id,'logout');return reply({ok:true},200,{'Set-Cookie':cookie('',0)});}
  if(actor.must_change_password&&op!=='change-password')return reply({error:'Password change required'},403);
  if(op==='verify-live-db'){
   if(actor.role!=='admin'||!isOwnerId(actor.id)||req.headers.get('origin')!==url.origin)return reply({error:'Configured platform owner required'},403);
   if(typeof body.password!=='string'||!body.password.length||body.password.length>256)return reply({error:'Owner password required'},400);
   let stage='password verification';
   try{
    const current=await client.query('SELECT password_hash FROM abacus_users WHERE id=$1 AND active=true AND deleted_at IS NULL',[actor.id]);
    if(current.rows.length!==1||!await checkPassword(body.password,current.rows[0].password_hash)){
     stage='denied-attempt audit';
     await insertActivityStandalone(client,actor.id,'database_security_denied');
     return reply({error:'Owner password verification failed'},403);
    }
    stage='start audit';
    await insertActivityStandalone(client,actor.id,'database_security_started');
    stage='read-only verification';
    const report=await verifyDatabase(client);
    stage='completion audit';
    await insertActivityStandalone(client,actor.id,'database_security_completed',null,null,report.status);
    return reply(report);
   }catch(error){
    const code=/^[0-9A-Z]{5}$/.test(String(error?.code||''))?error.code:'UNKNOWN';
    console.error('Database security diagnostic failed',stage,code);
    return reply({error:'Database security check stopped at '+stage+' ('+code+'). No certification issued.'},503);
   }
  }
  if(op==='change-password'){
   if(typeof body.currentPassword!=='string'||body.currentPassword.length>256||typeof body.newPassword!=='string'||!passwordValid(body.newPassword))return reply({error:'Current password and new password (12–256 characters) required'},400);
   const existing=await client.query('SELECT password_hash FROM abacus_users WHERE id=$1 AND active=true AND deleted_at IS NULL',[actor.id]);
   if(existing.rows.length!==1||!await checkPassword(body.currentPassword,existing.rows[0].password_hash))return reply({error:'Current password is incorrect'},403);
   if(await checkPassword(body.newPassword,existing.rows[0].password_hash))return reply({error:'New password must differ from current password'},400);
   const encoded=await encodePassword(body.newPassword);
   let tx=false;
   try{
    await client.query('BEGIN');tx=true;
    await client.query("SELECT set_config('abacus.user_id',$1,true)",[String(actor.id)]);
    const changed=await client.query('UPDATE abacus_users SET password_hash=$1,must_change_password=false,failed_attempts=0,locked_until=NULL,updated_at=now() WHERE id=$2 AND active=true AND deleted_at IS NULL AND password_hash=$3 RETURNING id',[encoded,actor.id,existing.rows[0].password_hash]);
    if(changed.rows.length!==1){await client.query('ROLLBACK');tx=false;return reply({error:'Password changed concurrently; sign in again'},409);}
    await client.query('DELETE FROM abacus_sessions WHERE user_id=$1',[actor.id]);
    await insertActivity(client,actor.id,'password_changed');
    await client.query('COMMIT');tx=false;
    return reply({ok:true,reauthenticationRequired:true},200,{'Set-Cookie':cookie('',0)});
   }catch(error){if(tx)await client.query('ROLLBACK').catch(()=>{});throw error;}
  }
  // Authenticated owner may edit a non-authentication display name without step-up.
  // Keep email and platform role changes on the protected endpoint.
  if(op==='set-display-name'){
   if(actor.role!=='admin'||!isOwnerId(actor.id)||req.headers.get('origin')!==url.origin)return reply({error:'Configured platform owner required'},403);
   const id=String(body.id||'');
   if(!/^[1-9]\d{0,19}$/.test(id)||!displayNameValid(body.displayName)||Object.keys(body).some(key=>!['id','displayName'].includes(key)))return reply({error:'Valid user and display name required'},400);
   let tx=false;
   try{
    await client.query('BEGIN');tx=true;
    await client.query("SELECT set_config('abacus.user_id',$1,true)",[String(actor.id)]);
    await client.query("SELECT set_config('abacus.platform_admin','true',true)");
    const updated=await client.query('UPDATE abacus_users SET display_name=$1,updated_at=now() WHERE id=$2 AND active=true AND deleted_at IS NULL RETURNING id',[body.displayName.trim(),id]);
    if(updated.rows.length!==1){await client.query('ROLLBACK');tx=false;return reply({error:'Active account required'},404);}
    await insertActivity(client,actor.id,'setting_saved',null,id,'user_display_name');
    await client.query('COMMIT');tx=false;return reply({ok:true});
   }catch(e){if(tx)await client.query('ROLLBACK').catch(()=>{});throw e;}
  }
  if(op==='set-login-email'&&actor.role==='admin'&&isOwnerId(actor.id)){
   const id=String(body.id||''),email=body.email===''?null:normalizeEmail(body.email);
   const roleRequested=body.role!==undefined;
   if(roleRequested&&(!/^[1-9]\d{0,19}$/.test(id)||!['admin','user'].includes(body.role)||!passwordValid(body.password)||id===String(actor.id)||isOwnerId(id)))return reply({error:'Invalid platform role request; ownership changes are separate'},400);
   if((body.displayName!==undefined&&!displayNameValid(body.displayName))||!/^\d{1,20}$/.test(id)||(email===null&&body.email!=='')||typeof body.password!=='string'||body.password.length>256)return reply({error:'Valid user, email and owner password required'},400);
   const current=await client.query('SELECT password_hash FROM abacus_users WHERE id=$1 AND active=true AND deleted_at IS NULL',[actor.id]);
   if(current.rows.length!==1||!await checkPassword(body.password,current.rows[0].password_hash))return reply({error:'Owner password verification failed'},403);
   let tx=false;
   try{
    await client.query('BEGIN');tx=true;
    if(roleRequested)await client.query('SELECT pg_advisory_xact_lock(18499174)');
    await client.query("SELECT set_config('abacus.user_id',$1,true)",[String(actor.id)]);
    await client.query("SELECT set_config('abacus.platform_admin','true',true)");
    const target=await client.query('SELECT id,role,email_only FROM abacus_users WHERE id=$1 AND active=true AND deleted_at IS NULL FOR UPDATE',[id]);
    if(target.rows.length!==1){await client.query('ROLLBACK');tx=false;return reply({error:'Active account required'},404);}
    if(roleRequested&&isOwnerId(target.rows[0].id)){await client.query('ROLLBACK');tx=false;return reply({error:'Platform ownership cannot be changed here'},403);}
    const roleChanged=roleRequested&&target.rows[0].role!==body.role;
    if(roleChanged){
     if(target.rows[0].email_only&&body.role==='admin'){await client.query('ROLLBACK');tx=false;return reply({error:'Email-only users cannot be promoted to platform administrator. Use credit union administrator access instead, or provision a password-authenticated administrator separately.'},409);}
     if(target.rows[0].role==='admin'&&body.role==='user'){
      const count=await client.query("SELECT count(*)::integer AS total FROM abacus_users WHERE role='admin' AND active=true AND deleted_at IS NULL");
      if(Number(count.rows[0].total)<=1){await client.query('ROLLBACK');tx=false;return reply({error:'Cannot demote last administrator'},409);}
     }
    }
    // Registration is independent of authentication eligibility. The email OTP service
    // continues to require role='user' at both issuance and verification.
    if(target.rows[0].email_only&&!email){await client.query('ROLLBACK');tx=false;return reply({error:'Email-only users must retain a login email'},400);}
    if(body.displayName!==undefined)await client.query('UPDATE abacus_users SET display_name=$1 WHERE id=$2',[body.displayName.trim(),id]);
    await client.query('UPDATE abacus_users SET login_email=$1,updated_at=now() WHERE id=$2',[email,id]);
    if(roleChanged){
     await client.query('UPDATE abacus_users SET role=$1,updated_at=now() WHERE id=$2 AND deleted_at IS NULL',[body.role,id]);
     await insertActivity(client,actor.id,'platform_role_changed',null,id,body.role);
    }
    await client.query('DELETE FROM abacus_email_codes WHERE user_id=$1',[id]);
    await client.query('DELETE FROM abacus_sessions WHERE user_id=$1',[id]);
    await insertActivity(client,actor.id,'registered_email_changed',null,id,email?'registered':'removed');
    await client.query('COMMIT');tx=false;return reply({ok:true,reauthenticationRequired:String(actor.id)===id},200,String(actor.id)===id?{'Set-Cookie':cookie('',0)}:{});
   }catch(e){if(tx)await client.query('ROLLBACK').catch(()=>{});if(e.code==='23505')return reply({error:'Email already assigned'},409);throw e;}
  }
  if(op==='create-user'&&actor.role==='admin'&&isOwnerId(actor.id)){
   const emailOnly=body.emailOnly===true;
   const email=emailOnly?normalizeEmail(body.username):null;
   if((emailOnly?(!email||email.length>100||!otpEnabled()||!mailStatus().configured||!displayNameValid(body.displayName)):(!usernameValid(body.username)||!passwordValid(body.password)))||(body.displayName!==undefined&&!displayNameValid(body.displayName))||body.role!=='user'||!['admin','reconciler','reviewer'].includes(body.institutionRole)||typeof body.creditUnionId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.creditUnionId))
    return reply({error:'A valid credit union, institution role and sign-in details are required. For email-only accounts, email sign-in and SMTP must be configured. Password accounts require a password of 12+ characters.'},400);
   if(emailOnly){
    if(!passwordValid(body.ownerPassword))return reply({error:'Confirm platform owner password'},400);
    const current=await client.query('SELECT password_hash FROM abacus_users WHERE id=$1 AND active=true AND deleted_at IS NULL',[actor.id]);
    if(current.rows.length!==1||!await checkPassword(body.ownerPassword,current.rows[0].password_hash))return reply({error:'Owner password verification failed'},403);
   }
   const pw=emailOnly?await encodePassword(randomBytes(48).toString('hex')):await encodePassword(body.password);
   let creating=false;
   try{
    await client.query('BEGIN');creating=true;
    // User creation and tenant membership must commit atomically.
    await client.query("SELECT set_config('abacus.user_id',$1,true)",[String(actor.id)]);
    await client.query("SELECT set_config('abacus.platform_admin','true',true)");
    const union=await client.query('SELECT id,name FROM abacus_credit_unions WHERE id=$1 AND active=true',[body.creditUnionId]);
    if(!union.rows.length){await client.query('ROLLBACK');creating=false;return reply({error:'Credit union not found or inactive'},404);}
    const grantor=await client.query("SELECT role FROM abacus_user_credit_unions WHERE user_id=$1 AND credit_union_id=$2 AND role='admin' AND active=true",[actor.id,body.creditUnionId]);
    if(grantor.rows.length!==1){await client.query('ROLLBACK');creating=false;return reply({error:'Existing credit union administrator membership required to create users'},403);}
    const created=emailOnly
     ?await client.query('INSERT INTO abacus_users(username,password_hash,role,must_change_password,login_email,display_name,email_only) VALUES($1,$2,$3,false,$1,$4,true) RETURNING id,username,role,active,must_change_password,login_email,display_name,email_only',[email,pw,body.role,body.displayName.trim()])
     :await client.query('INSERT INTO abacus_users(username,password_hash,role,must_change_password,display_name) VALUES($1,$2,$3,true,$4) RETURNING id,username,role,active,must_change_password',[body.username.trim(),pw,body.role,body.displayName?.trim()||null]);
    await client.query('INSERT INTO abacus_user_credit_unions(user_id,credit_union_id,role,active) VALUES($1,$2,$3,true)',[created.rows[0].id,body.creditUnionId,body.institutionRole]);
    await insertActivity(client,actor.id,'user_created',body.creditUnionId,created.rows[0].id,body.institutionRole);
    await client.query('COMMIT');creating=false;
    return reply({user:{...created.rows[0],id:String(created.rows[0].id),credit_unions:[{id:union.rows[0].id,name:union.rows[0].name,role:body.institutionRole}]}},201);
   }catch(e){
    if(creating)await client.query('ROLLBACK').catch(()=>{});
    if(e.code==='23505')return reply({error:'Username already exists'},409);
    throw e;
   }
  }
  // Platform role changes require the explicitly configured owner ID and fresh password.
  // Ordinary platform administrators cannot elevate another user.
  if(op==='set-platform-role'){
   const ownerId=process.env.ABACUS_PLATFORM_OWNER_USER_ID;
   if(!ownerId||String(actor.id)!==ownerId||actor.role!=='admin')return reply({error:'Configured platform owner required'},403);
   if(typeof body.password!=='string'||!passwordValid(body.password)||!['admin','user'].includes(body.role)||!/^[1-9]\d{0,19}$/.test(String(body.id||''))||String(body.id)===String(actor.id))
    return reply({error:'Invalid platform role request'},400);
   const current=await client.query('SELECT password_hash FROM abacus_users WHERE id=$1 AND active=true AND deleted_at IS NULL',[actor.id]);
   if(current.rows.length!==1||!await checkPassword(body.password,current.rows[0].password_hash))return reply({error:'Owner password verification failed'},403);
   let tx=false;
   try{
    await client.query('BEGIN');tx=true;
    await client.query('SELECT pg_advisory_xact_lock(18499174)');
    await client.query("SELECT set_config('abacus.user_id',$1,true)",[String(actor.id)]);
    await client.query("SELECT set_config('abacus.platform_admin','true',true)");
    const target=await client.query('SELECT id,role,email_only FROM abacus_users WHERE id=$1 AND active=true AND deleted_at IS NULL FOR UPDATE',[body.id]);
    if(target.rows.length!==1){await client.query('ROLLBACK');tx=false;return reply({error:'Active target user not found'},404);}
    if(isOwnerId(target.rows[0].id)){await client.query('ROLLBACK');tx=false;return reply({error:'Platform ownership cannot be changed here'},403);}
    if(target.rows[0].email_only&&body.role==='admin'){await client.query('ROLLBACK');tx=false;return reply({error:'Email-only users cannot be promoted to platform administrator. Provision a password-authenticated administrator separately.'},409);}
    if(target.rows[0].role==='admin'&&body.role==='user'){
     const count=await client.query("SELECT count(*)::integer AS total FROM abacus_users WHERE role='admin' AND active=true AND deleted_at IS NULL");
     if(Number(count.rows[0].total)<=1){await client.query('ROLLBACK');tx=false;return reply({error:'Cannot demote last administrator'},409);}
    }
    await client.query('UPDATE abacus_users SET role=$1,updated_at=now() WHERE id=$2 AND deleted_at IS NULL',[body.role,body.id]);
    await client.query('DELETE FROM abacus_sessions WHERE user_id=$1',[body.id]);
    await insertActivity(client,actor.id,'platform_role_changed',null,body.id,body.role);
    await client.query('COMMIT');tx=false;return reply({ok:true});
   }catch(e){if(tx)await client.query('ROLLBACK').catch(()=>{});throw e;}
  }
  if(op==='delete-user'&&actor.role==='admin'&&isOwnerId(actor.id)){
   const id=String(body.id||'');
   if(!/^[0-9]{1,20}$/.test(id)||id===String(actor.id))return reply({error:'Cannot delete your own administrator account'},400);
   if(isOwnerId(id))return reply({error:'The configured platform owner account cannot be deleted'},403);
   let inTransaction=false;
   try{
    await client.query('BEGIN');inTransaction=true;
    await client.query('SELECT pg_advisory_xact_lock(18499174)');
    await client.query("SELECT set_config('abacus.user_id',$1,true)",[String(actor.id)]);
    await client.query("SELECT set_config('abacus.platform_admin','true',true)");
    const target=await client.query('SELECT id,role,active,deleted_at FROM abacus_users WHERE id=$1 FOR UPDATE',[id]);
    if(!target.rows.length||target.rows[0].deleted_at){await client.query('ROLLBACK');inTransaction=false;return reply({error:'User account not found'},404);}
    if(target.rows[0].role==='admin'){
     const admins=await client.query("SELECT count(*)::integer AS total FROM abacus_users WHERE role='admin' AND active=true AND deleted_at IS NULL");
     if(Number(admins.rows[0].total)<=1){await client.query('ROLLBACK');inTransaction=false;return reply({error:'Cannot delete the last active administrator'},409);}
    }
    await client.query('UPDATE abacus_users SET active=false,deleted_at=now(),deleted_by=$1,updated_at=now() WHERE id=$2',[actor.id,id]);
    await client.query('UPDATE abacus_user_credit_unions SET active=false WHERE user_id=$1',[id]);
    await client.query('DELETE FROM abacus_sessions WHERE user_id=$1',[id]);
    await insertActivity(client,actor.id,'user_deleted',null,id);
    await client.query('COMMIT');inTransaction=false;
    return reply({ok:true});
   }catch(e){if(inTransaction)await client.query('ROLLBACK').catch(()=>{});throw e;}
  }
  if(op==='set-active'&&actor.role==='admin'&&isOwnerId(actor.id)){
   const id=String(body.id||'');if(!/^\d+$/.test(id)||typeof body.active!=='boolean'||id===String(actor.id))return reply({error:'Invalid user change'},400);
   if(isOwnerId(id))return reply({error:'The configured platform owner account cannot be disabled'},403);
   let tx=false;
   try{
    await client.query('BEGIN');tx=true;
    await client.query('SELECT pg_advisory_xact_lock(18499174)');
    await client.query("SELECT set_config('abacus.user_id',$1,true)",[String(actor.id)]);
    await client.query("SELECT set_config('abacus.platform_admin','true',true)");
    const target=await client.query('SELECT id,role,active FROM abacus_users WHERE id=$1 AND deleted_at IS NULL FOR UPDATE',[id]);
    if(!target.rows.length){await client.query('ROLLBACK');tx=false;return reply({error:'User account not found'},404);}
    if(!body.active&&target.rows[0].active&&target.rows[0].role==='admin'){
     const admins=await client.query("SELECT count(*)::integer AS total FROM abacus_users WHERE role='admin' AND active=true AND deleted_at IS NULL");
     if(Number(admins.rows[0].total)<=1){await client.query('ROLLBACK');tx=false;return reply({error:'Cannot disable the last active administrator'},409);}
    }
    await client.query('UPDATE abacus_users SET active=$1,updated_at=now() WHERE id=$2',[body.active,id]);
    if(!body.active)await client.query('DELETE FROM abacus_sessions WHERE user_id=$1',[id]);
    await insertActivity(client,actor.id,body.active?'user_enabled':'user_disabled',null,id);
    await client.query('COMMIT');tx=false;return reply({ok:true});
   }catch(e){if(tx)await client.query('ROLLBACK').catch(()=>{});throw e;}
  }
  return reply({error:'Forbidden'},403);
 }catch(error){const invalid=error instanceof SyntaxError||['JSON required','Request too large','Invalid origin','Cross-site request denied'].includes(error?.message);return reply({error:invalid?'Invalid request':'Authentication service unavailable'},invalid?400:503);}finally{client?.release();}
}
export default (req,context)=>{
 if(new URL(req.url).searchParams.get('op')==='login'&&!context?.ip)return reply({error:'Authentication service unavailable'},503);
 return createHandler(req,{clientIp:context?.ip||null});
};
export const config={path:'/api/auth',rateLimit:{action:'rate_limit',windowLimit:30,windowSize:60,aggregateBy:['ip','domain']}};
