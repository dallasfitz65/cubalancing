import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import test from 'node:test';
import {createHandler as auth} from '../netlify/functions/auth.mjs';
import {getRuntimeDatabase} from '../netlify/functions/lib/runtime-database.mjs';

test('runtime database fails closed instead of using migration credentials or another branch',async t=>{
 const keys=['NETLIFY_DB_URL','ABACUS_RUNTIME_DATABASE_URL'];
 const original=keys.map(key=>process.env[key]);
 t.after(()=>keys.forEach((key,index)=>{
  if(original[index]===undefined)delete process.env[key];
  else process.env[key]=original[index];
 }));
 const migration=new URL('postgresql://preview.example.invalid/application');
 migration.username='migration_role';
 migration.password=randomBytes(20).toString('hex');
 process.env.NETLIFY_DB_URL=migration.href;
 delete process.env.ABACUS_RUNTIME_DATABASE_URL;
 assert.throws(getRuntimeDatabase,/ABACUS_RUNTIME_DATABASE_URL is not configured; database access is disabled/);
 assert.equal((await auth(new Request('https://preview.example.invalid/api/auth?op=status'))).status,503);

 process.env.ABACUS_RUNTIME_DATABASE_URL=migration.href;
 assert.throws(getRuntimeDatabase,/Dedicated runtime database credentials/);

 const runtime=new URL(migration);
 runtime.username='abacus_runtime';
 runtime.hostname='production.example.invalid';
 process.env.ABACUS_RUNTIME_DATABASE_URL=runtime.href;
 assert.throws(getRuntimeDatabase,/does not match the Netlify database branch/);

 runtime.hostname=migration.hostname;
 runtime.searchParams.set('host','production.example.invalid');
 process.env.ABACUS_RUNTIME_DATABASE_URL=runtime.href;
 assert.throws(getRuntimeDatabase,/Dedicated runtime database credentials/);
});
