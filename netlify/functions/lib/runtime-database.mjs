import {getDatabase} from '@netlify/database';
import {checkRuntimeRole,runtimeRole} from './runtime-role-check.mjs';

let cached;

function databaseUrl(value){
 try{
  const url=new URL(value);
  if(url.protocol==='postgres:'||url.protocol==='postgresql:')return url;
 }catch{}
 throw Error('Runtime database configuration is unavailable');
}

const endpoint=url=>url.hostname.replace(/-pooler(?=\.)/,'');

export function getRuntimeDatabase(){
 if(cached)return cached;
 const connectionString=process.env.ABACUS_RUNTIME_DATABASE_URL;
 if(!connectionString)throw Error('ABACUS_RUNTIME_DATABASE_URL is not configured; database access is disabled');
 const runtime=databaseUrl(connectionString);
 if(runtime.username!==runtimeRole||!runtime.password||!runtime.hostname||runtime.pathname.length<2||runtime.hash||
    [...runtime.searchParams.keys()].some(key=>!['sslmode','channel_binding'].includes(key))){
  throw Error('Dedicated runtime database credentials are required');
 }

 const branch=process.env.NETLIFY_DB_URL;
 if(branch){
  const target=databaseUrl(branch);
  if(endpoint(runtime)!==endpoint(target)||(runtime.port||'5432')!==(target.port||'5432')||runtime.pathname!==target.pathname){
   throw Error('Runtime database does not match the Netlify database branch');
  }
 }

 if(!['localhost','127.0.0.1','[::1]'].includes(runtime.hostname))runtime.searchParams.set('sslmode','verify-full');
 const {pool}=getDatabase({connectionString:runtime.toString()});
 pool.on('error',()=>console.error('Abacus runtime database connection lost'));
 cached={pool:{
  async connect(){
   let client;
   try{
    client=await pool.connect();
    await checkRuntimeRole(client);
    return client;
   }catch{
    client?.release(true);
    throw Error('Dedicated runtime database connection is unavailable');
   }
  },
  end(){return pool.end();}
 }};
 return cached;
}
