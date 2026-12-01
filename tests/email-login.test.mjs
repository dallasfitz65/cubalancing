import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeEmail,generateCode,otpEnabled,verifyCode} from '../netlify/functions/lib/email-login.mjs';
test('normalizes enrolled email and rejects header injection',()=>{assert.equal(normalizeEmail('  Employee@Example.org '),'employee@example.org');assert.equal(normalizeEmail('a@example.org\r\nb@example.org'),null);assert.equal(normalizeEmail('invalid'),null);});
test('cryptographic code is six digits',()=>{for(let i=0;i<100;i++)assert.match(generateCode(),/^\d{6}$/);});
test('email login defaults off without explicit configuration',()=>{const old=process.env.ABACUS_EMAIL_LOGIN_ENABLED;delete process.env.ABACUS_EMAIL_LOGIN_ENABLED;try{assert.equal(otpEnabled(),false);}finally{if(old!==undefined)process.env.ABACUS_EMAIL_LOGIN_ENABLED=old;}});
test('malformed code fails before database access',async()=>{const r=await verifyCode({client:{query:()=>{throw Error('unexpected query');}},body:{email:'employee@example.org',challenge:'bad',code:'123456'},clientIp:'127.0.0.1',reply:(body,status)=>({body,status})});assert.equal(r.status,401);});
