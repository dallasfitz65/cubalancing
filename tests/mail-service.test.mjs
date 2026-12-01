import test from 'node:test';
import assert from 'node:assert/strict';
import {readMailConfig,mailStatus,runMailTest,describeMailError} from '../netlify/functions/lib/mail-service.mjs';
const values={SMTP_HOST:'smtp.example.com',SMTP_PORT:'587',SMTP_USER:'test@example.com',SMTP_PASSWORD:'test-secret',SMTP_FROM:'test@example.com',SMTP_REQUIRE_TLS:'true'};
const get=k=>values[k];
test('configuration status never includes password',()=>{assert.equal(mailStatus(get).configured,true);assert.ok(!JSON.stringify(mailStatus(get)).includes('test-secret'));assert.throws(()=>readMailConfig(k=>k==='SMTP_REQUIRE_TLS'?'false':get(k)));});
test('test delivery uses TLS and fixed configured recipient',async()=>{let options,message,closed=false;const result=await runMailTest('send',{get,createTransport:o=>{options=o;return {sendMail:async m=>{message=m;return {accepted:[m.to],rejected:[]};},close:()=>{closed=true;}}}});assert.equal(options.requireTLS,true);assert.equal(options.tls.rejectUnauthorized,true);assert.equal(message.to,values.SMTP_USER);assert.equal(result.ok,true);assert.equal(closed,true);});
test('verification and failed transport cleanup',async()=>{let closed=false;await assert.rejects(runMailTest('verify',{get,createTransport:()=>({verify:async()=>{throw Error('failure');},close:()=>{closed=true;}})}));assert.equal(closed,true);});

test('SMTP errors are categorized without revealing credentials or server response',()=>{
 for(const [code,expected] of [['EAUTH','authentication rejected'],['ENOTFOUND','DNS lookup failed'],['ETLS','TLS negotiation'],['ETIMEDOUT','timed out'],['ECONNREFUSED','could not be established'],['EENVELOPE','rejected the sender'],['UNKNOWN','unclassified']]){
 const message=describeMailError({code,message:'secret-password',response:'secret-password'});assert.ok(message.includes(expected));assert.ok(!message.includes('secret-password'));
 }
});
