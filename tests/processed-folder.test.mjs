import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {eligibleProcessedName,assertDistinctDirectory} from '../src/processed-folder.mjs';
const config={enabled:true,holidays:['2026-12-25'],roles:{eftstar:'previous',ach_settlement:'previous'}};
test('Processed folder only supplies explicitly configured exact prior-business-day reports',()=>{
 for(const name of ['EFTSTAR_20261224.txt','ACH_SETTLEMENT_20261224.csv'])assert.equal(eligibleProcessedName(name,'xp2','2026-12-28',config),true);
 for(const name of ['EFTSTAR_20261225.txt','EFTSTAR_20261228.txt','EFTSTAR_20261223.txt','GL_Trial_Balance_20261224.txt','SVST_20261228.txt','EFTSTAR.txt','Account_Reference.csv'])assert.equal(eligibleProcessedName(name,'xp2','2026-12-28',config),false);
 assert.equal(eligibleProcessedName('EFTSTAR_20261224.txt','xp2','2026-12-28',{...config,enabled:false}),false);
 assert.equal(eligibleProcessedName('EFTSTAR_20261224.txt','datasafe','2026-12-28',config),false);
});
function mockDir(path){return {path,async isSameEntry(o){return path===o.path;},async resolve(o){return o.path===path?[]:o.path.startsWith(path+'/')?o.path.slice(path.length+1).split('/'):null;}};}
test('archive must be distinct and non-overlapping in either direction',async()=>{
 const archive=mockDir('archive');
 await assertDistinctDirectory(archive,mockDir('input'),mockDir('output'));
 for(const other of ['archive','archive/input'])await assert.rejects(assertDistinctDirectory(archive,mockDir(other)),/non-overlapping/);
 await assert.rejects(assertDistinctDirectory(mockDir('parent/archive'),mockDir('parent')),/non-overlapping/);
});
test('folder configuration exposes separately stored processed folder and real source mapping, with no automatic deletion',()=>{
 const main=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 const map=readFileSync(new URL('../src/SourceFileMapping.jsx',import.meta.url),'utf8');
 assert.match(main,/Processed folder ·/);
 assert.match(main,/saveSetting\(scope,'processed-folder',handle\)/);
 assert.match(main,/deleteSetting\(scope,'processed-folder'\)/);
 assert.match(main,/readProcessedFiles\(folder,/);
 assert.match(main,/readProcessedFiles\(handle,/);
 assert.match(main,/More than 200 matching files across Input and Processed/);
 assert.doesNotMatch(main,/\.removeEntry\(/);
 assert.match(map,/profile\.roles\[m\.id\]/);
 assert.match(map,/Expected date/);
 assert.match(map,/Matched source file/);
});
