import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeInstitutionName,verifyEftInstitution} from '../src/eft-institution.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('institution name normalization tolerates punctuation and whitespace',()=>{
 assert.equal(normalizeInstitutionName('  Example-Fictional Credit Union '),'EXAMPLE FICTIONAL CREDIT UNION');
 assert.equal(verifyEftInstitution('Report prepared for EXAMPLE FICTIONAL\nCREDIT UNION.','Example Fictional Credit Union'),'EXAMPLE FICTIONAL CREDIT UNION');
});
test('demo and production reject other institutions even with legacy opt-in',()=>{
 for(const name of ['Ridgedale Federal Credit Union','Novartis Federal Credit Union','Unknown Fictional Credit Union']){
  assert.throws(()=>verifyEftInstitution(name,'Demo Credit Union',{allowDemoFixtures:true}),/identity mismatch/i);
  assert.throws(()=>verifyEftInstitution(name,'Example Fictional Credit Union'),/identity mismatch/i);
 }
 assert.equal(verifyEftInstitution('DEMO CREDIT UNION EFT report','Demo Credit Union'),'DEMO CREDIT UNION');
 assert.throws(()=>verifyEftInstitution('report',''),/not configured/i);
});
test('production EFT paths contain no historical fixture aliases or opt-in',()=>{
 const eft=read('src/EFT.jsx'),main=read('src/main.jsx'),identity=read('src/eft-institution.mjs');
 for(const source of [eft,main,identity])assert.doesNotMatch(source,/ridgedale|novartis|allowDemoFixtures/i);
 assert.match(eft,/verifyEftInstitution\(text,creditUnionName\)/);
 assert.equal((main.match(/<EFT creditUnionName=\{cuName\}/g)||[]).length,2);
});
