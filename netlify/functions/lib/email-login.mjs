import {createHmac,randomInt,randomBytes,timingSafeEqual} from 'node:crypto';
import {sendLoginCode} from './mail-service.mjs';
const env=k=>globalThis.Netlify?.env?.get(k)??process.env[k];
export const otpEnabled=()=>env('ABACUS_EMAIL_LOGIN_ENABLED')==='true'&&/^[a-f0-9]{64}$/i.test(env('ABACUS_OTP_SECRET')||'');
export function normalizeEmail(v){if(typeof v!=='string')return null;const e=v.trim().toLowerCase();return e.length<=254&&/^[a-z0-9.!#$%&'*+/=?^_\x60{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(e)?e:null;}
const mac=(...parts)=>createHmac('sha256',Buffer.from(env('ABACUS_OTP_SECRET'),'hex')).update(JSON.stringify(parts)).digest('hex');
export const generateCode=()=>String(randomInt(0,1000000)).padStart(6,'0');
const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===64&&b.length===64&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const generic='If your email is enrolled, a login code will be sent.';
async function slot(client,key,limit,seconds){
 const r=await client.query("INSERT INTO abacus_email_rate_limits(bucket_key,hits,window_start) VALUES($1,1,now()) ON CONFLICT(bucket_key) DO UPDATE SET hits=CASE WHEN abacus_email_rate_limits.window_start<=now()-($3::integer * interval '1 second') THEN 1 ELSE abacus_email_rate_limits.hits+1 END,window_start=CASE WHEN abacus_email_rate_limits.window_start<=now()-($3::integer * interval '1 second') THEN now() ELSE abacus_email_rate_limits.window_start END WHERE abacus_email_rate_limits.window_start<=now()-($3::integer * interval '1 second') OR abacus_email_rate_limits.hits<$2 RETURNING bucket_key",[key,limit,seconds]);return r.rows.length===1;
}
async function limits(client,kind,email,ip){
 // Evaluate both buckets in fixed order even if one is exhausted.
 const a=await slot(client,mac(kind,'ip',ip),kind==='send'?20:30,3600);
 const b=await slot(client,mac(kind,'email',email),kind==='send'?6:10,3600);
 return a&&b;
}
export async function requestCode({client,body,clientIp,reply,deliver=sendLoginCode}){
 const email=normalizeEmail(body?.email);
 if(!email)return reply({error:'Enter a valid email address'},400);
 const challenge=randomBytes(32).toString('hex'),code=generateCode(),key=mac('challenge',challenge);
 let tx=false,recipient=null;
 try{
  await client.query('BEGIN');tx=true;
  const permitted=await limits(client,'send',email,clientIp);
  const cooldown=await slot(client,mac('cooldown',email),1,60);
  if(permitted&&cooldown){
   const found=await client.query("SELECT id,login_email FROM abacus_users WHERE login_email=$1 AND active=true AND deleted_at IS NULL AND role='user' AND must_change_password=false FOR UPDATE",[email]);
   const user=found.rows[0];
   if(user){
    await client.query('DELETE FROM abacus_email_codes WHERE user_id=$1',[user.id]);
    await client.query("INSERT INTO abacus_email_codes(challenge_key,user_id,email_key,code_mac,expires_at) VALUES($1,$2,$3,$4,now()+interval '5 minutes')",[key,user.id,mac('email',email),mac('code',challenge,email,code)]);
    recipient=user.login_email;
   }
  }
  await client.query('COMMIT');tx=false;
 }catch(e){if(tx)await client.query('ROLLBACK').catch(()=>{});throw e;}
 // Identical response shape for enrolled, unknown and throttled addresses. SMTP latency can still differ.
 if(recipient){try{await deliver(recipient,code);}catch{await client.query('DELETE FROM abacus_email_codes WHERE challenge_key=$1',[key]).catch(()=>{});console.error('ABACUS login email delivery failed');}}
 return reply({message:generic,challenge});
}
export async function verifyCode({client,body,clientIp,reply,startSession,tokenFrom,hash}){
 const email=normalizeEmail(body?.email),challenge=body?.challenge,code=body?.code;
 const reject=()=>reply({error:'Invalid or expired code. Request a new code if necessary.'},401);
 if(!email||typeof challenge!=='string'||!/^[a-f0-9]{64}$/.test(challenge)||typeof code!=='string'||!/^\d{6}$/.test(code))return reject();
 let tx=false;
 try{
  await client.query('BEGIN');tx=true;
  const permitted=await limits(client,'verify',email,clientIp);
  const key=mac('challenge',challenge);
  // Lock the account before the code, matching the enrollment/request lock order.
  const u=await client.query("SELECT id,username,role,active,must_change_password FROM abacus_users WHERE login_email=$1 AND active=true AND deleted_at IS NULL AND role='user' AND must_change_password=false FOR UPDATE",[email]);
  const user=u.rows[0];
  const q=await client.query('SELECT user_id,email_key,code_mac,attempts,expires_at>now() AS valid FROM abacus_email_codes WHERE challenge_key=$1 FOR UPDATE',[key]);
  const row=q.rows[0],matches=same(row?.code_mac||'0'.repeat(64),mac('code',challenge,email,code));
  if(!permitted||!user||!row||String(row.user_id)!==String(user.id)||!same(row.email_key,mac('email',email))||!row.valid||row.attempts>=5||!matches){
   if(permitted&&row&&row.attempts<5)await client.query('UPDATE abacus_email_codes SET attempts=attempts+1 WHERE challenge_key=$1',[key]);
   await client.query('COMMIT');tx=false;return reject();
  }
  await client.query('DELETE FROM abacus_email_codes WHERE challenge_key=$1',[key]);
  // startSession creates a fresh random authenticated session token.
  const response=await startSession(client,user,true);
  await client.query('COMMIT');tx=false;return response;
 }catch(e){if(tx)await client.query('ROLLBACK').catch(()=>{});throw e;}
}
