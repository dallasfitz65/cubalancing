import test from 'node:test';
import assert from 'node:assert/strict';
import {parseSVST,parseLNST,parseSVSTCents,parseLNSTCents,parseCOBD} from '../src/engine.mjs';
import {parseCoreCodes,buildMappedSections,importMaster} from '../src/master-mapping.mjs';
import {normalizeGLCents} from '../src/gl-sign-convention.mjs';
const shares=' 9 SD 1.000 0.00\n TYPE TOTALS 1.000 -1,500.25\n 10 XX 1.000 0.00\n TYPE TOTALS 1.000 (2,000.00)';
const loans=' 4 L 1.000 0.00\n TYPE 1.000\n (2,000.00)\n 5 L 1.000 0.00\n TYPE 1.000\n -1,500.25';
const cash='TOTALS FOR BRANCH NBR 1 -1,500.25\nTOTALS FOR BRANCH NBR 2 (2,000.00)\nTOTALS FOR BRANCH NBR 3 3,500.24';
test('signed SVST and LNST totals preserve the exact original cents',()=>{
 assert.deepEqual(parseSVSTCents(shares),{9:-150025,10:-200000});
 assert.deepEqual(parseLNSTCents(loans),{4:-200000,5:-150025});
 assert.equal(parseSVST(shares)[9],-1500.25);
 assert.equal(parseLNST(loans)[4],-2000);
 assert.deepEqual(parseCoreCodes(shares,'shares'),{9:-150025,10:-200000});
});
test('negative cash branches remain present and sum exactly to negative one cent',()=>{
 const r=parseCOBD(cash);assert.deepEqual(r.branches.map(b=>[b.num,b.cents]),[['1',-150025],['2',-200000],['3',350024]]);
 assert.equal(r.totalCents,-1);assert.equal(r.total,-.01);
});
test('negative source and GL totals reconcile; opposite polarity and one cent do not',()=>{
 const map=importMaster('902-0070,Drafts,,,Shares,9\n701-0000,Loan,,,Loans,4\n739-0000,Cash,,,Cash,TOTALS FOR BRANCH NBR 1');
 const records=[{account:'902-0070',cents:-150025},{account:'701-0000',cents:-200000},{account:'739-0000',cents:-150025}];
 const evaluate=()=>buildMappedSections(map,normalizeGLCents({records},'natural'),parseCoreCodes(shares,'shares'),parseCoreCodes(loans,'loans'),parseCOBD(cash),'overview',{glInCents:true}).flatMap(s=>s.rows);
 assert.ok(evaluate().every(r=>r.ok));
 records[0].cents=150025;records[1].cents=-199999;
 const rows=evaluate();assert.equal(rows[0].varRaw,-3000.50);assert.equal(rows[1].varRaw,-.01);assert.equal(rows[0].ok,false);assert.equal(rows[1].ok,false);assert.equal(rows[2].ok,true);
});
test('recognized malformed or duplicate totals fail rather than disappear',()=>{
 assert.throws(()=>parseCOBD('TOTALS FOR BRANCH NBR 1 nonsense'),/no readable/);
 assert.throws(()=>parseCOBD('TOTALS FOR BRANCH NBR 1 1.00\nTOTALS FOR BRANCH NBR 01 -1.00'),/Duplicate/);
 assert.throws(()=>parseSVSTCents(' 9 SD 1.000\n TYPE TOTALS 1.000 INVALID'),/no readable/);
 assert.throws(()=>parseLNSTCents(' 4 L 1.000\n TYPE 1.000'),/missing monetary/);
});
test('zero and mixed signed cents aggregate without floating point drift',()=>{
 const r=parseCOBD('TOTALS FOR BRANCH NBR 1 0.10\nTOTALS FOR BRANCH NBR 2 0.20\nTOTALS FOR BRANCH NBR 3 -0.30\nTOTALS FOR BRANCH NBR 4 0.00');
 assert.equal(r.totalCents,0);assert.equal(r.branches.length,4);
});
