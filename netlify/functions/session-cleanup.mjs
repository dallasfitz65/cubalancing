import {getRuntimeDatabase} from './lib/runtime-database.mjs';
// Scheduled server-side cleanup. No public HTTP route or user-controlled payload.
export default async function cleanup(){
 let client;
 try{
  client=await getRuntimeDatabase().pool.connect();
  const result=await client.query('DELETE FROM abacus_sessions WHERE expires_at<=now()');
  await client.query("DELETE FROM abacus_login_attempts WHERE updated_at<now()-interval '1 day' AND (locked_until IS NULL OR locked_until<=now())");
  await client.query('DELETE FROM abacus_email_codes WHERE expires_at<=now()');
  await client.query("DELETE FROM abacus_email_rate_limits WHERE window_start<now()-interval '1 day'");
  console.log('Expired ABACUS sessions removed:',result.rowCount??0);
  return new Response(null,{status:204});
 }catch(error){
  // Don't log DB credentials or SQL internals.
  console.error('Expired ABACUS session cleanup failed');
  return new Response('Session cleanup unavailable',{status:503});
 }finally{client?.release();}
}
export const config={schedule:'0 3 * * *'};
