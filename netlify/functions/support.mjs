import {getRuntimeDatabase} from './lib/runtime-database.mjs';
import {createHash} from 'node:crypto';
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const sections=new Set(['Shares, Loans and Cash','Share Drafts','EFT','ATM Balancing','ACH','Credit Card Balancing','Loan Participation','Mortgage Servicing','Settings / Login','Balancing History / PDF','Other']);
export async function createHandler(req,{database=getRuntimeDatabase}={}){
 let client,tx=false;
 try{
  if(!['GET','POST'].includes(req.method))return reply({error:'Method not allowed'},405);
  if(req.method==='POST'&&(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('sec-fetch-site')==='cross-site'))return reply({error:'Invalid origin'},400);
  const raw=(req.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-abacus_session='))?.split('=')[1];
  if(!/^[a-f0-9]{64}$/.test(raw||''))return reply({error:'Authentication required'},401);
  client=await database().pool.connect();
  const result=await client.query('SELECT u.id,u.username,u.role FROM abacus_sessions s JOIN abacus_users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now() AND u.active=true AND u.deleted_at IS NULL AND u.must_change_password=false',[createHash('sha256').update(raw).digest('hex')]);
  const user=result.rows[0];if(!user)return reply({error:'Authentication required'},401);
  const owner=user.role==='admin'&&!!process.env.ABACUS_PLATFORM_OWNER_USER_ID&&String(user.id)===process.env.ABACUS_PLATFORM_OWNER_USER_ID;
  await client.query('BEGIN');tx=true;
  await client.query("SELECT set_config('abacus.user_id',$1,true)",[String(user.id)]);
  await client.query("SELECT set_config('abacus.platform_admin',$1,true)",[owner?'true':'false']);
  if(req.method==='GET'){
   if(!owner)return reply({error:'Configured platform owner required'},403);
   const tickets=await client.query('SELECT id,credit_union_name,username,email,section,description,created_at FROM abacus_support_tickets ORDER BY created_at DESC,id DESC LIMIT 100');
   await client.query('COMMIT');tx=false;return reply({tickets:tickets.rows});
  }
  if(req.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'JSON required; attachments are not accepted'},400);
  if(Number(req.headers.get('content-length'))>16384)return reply({error:'Request too large'},413);
  const reader=req.body?.getReader();if(!reader)return reply({error:'Request body required'},400);
  const decoder=new TextDecoder();let text='',bytes=0;
  for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>16384){await reader.cancel();return reply({error:'Request too large'},413);}text+=decoder.decode(value,{stream:true});}text+=decoder.decode();
  let input;try{input=JSON.parse(text);}catch{return reply({error:'Invalid JSON'},400);}
  if(!input||typeof input!=='object'||Object.keys(input).some(k=>!['tenantId','email','section','description','confirmed'].includes(k))||!uuid.test(input.tenantId||'')||input.confirmed!==true||typeof input.email!=='string'||input.email.length>254||!/^\S+@\S+\.\S+$/.test(input.email)||!sections.has(input.section)||typeof input.description!=='string'||input.description.trim().length<10||input.description.length>4000)return reply({error:'Invalid support request'},400);
  const member=await client.query('SELECT c.id,c.name FROM abacus_credit_unions c JOIN abacus_user_credit_unions m ON m.credit_union_id=c.id WHERE c.id=$1 AND m.user_id=$2 AND m.active=true AND c.active=true',[input.tenantId,user.id]);
  if(member.rows.length!==1)return reply({error:'Credit union access denied'},403);
  await client.query("SELECT set_config('abacus.tenant_id',$1,true)",[member.rows[0].id]);
  const saved=await client.query('INSERT INTO abacus_support_tickets(credit_union_id,credit_union_name,user_id,username,email,section,description) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id',[member.rows[0].id,member.rows[0].name,user.id,user.username,input.email,input.section,input.description.trim()]);
  await client.query('COMMIT');tx=false;return reply({id:saved.rows[0].id},201);
 }catch{return reply({error:'Support service unavailable'},503);}finally{if(tx)await client.query('ROLLBACK').catch(()=>{});client?.release();}
}
export default req=>createHandler(req);
export const config={path:'/api/support',rateLimit:{action:'rate_limit',windowLimit:10,windowSize:60,aggregateBy:['ip','domain']}};
