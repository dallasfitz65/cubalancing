import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const main=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
test('Overview uses one shared status board for all enabled balancing sections',()=>{
 assert.match(main,/page==='overview'&&<section className="abacus-exec-overview"/);
 assert.match(main,/buildBalancingOverview\(\{result:visibleRun\|\|result,draftResult,eftResult,atmResult,achResult,cardResult,participationResult,mortgageResult,unmapped\}\)/);
 assert.match(main,/k\.status/);
 assert.match(main,/<small>\{lastRunLabel\(k\.runAt\|\|lastRunByModule\[k\.id\]\)\}<\/small>/);
 assert.match(main,/navigateSection\(k\.id\)/);
 assert.doesNotMatch(main,/<div className="html-report-date">/);
});
