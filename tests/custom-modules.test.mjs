import test from 'node:test';
import assert from 'node:assert/strict';
import {availableCustomModules,moduleDefinition,reconcileCustomModule,validateCustomModules} from '../src/custom-modules.mjs';

const def={name:'Credit Card Settlement',sourceFile:'card_settlement.csv',glFile:'card_settlement_gl.csv',
 accounts:'901-0010, 901-0020',tolerance:'0',question:'Which batches explain the variance?'};
const date='2026-12-03';
const source='date,amount_cents\n'+date+',70000\n'+date+',-1000';
const gl='date,account,balance_cents\n'+date+',901-0010,60000\n'+date+',901-0020,9000\n'+date+',901-0030,99999';

test('settlement totals compare only the selected GL accounts and preserve signed cents',()=>{
 assert.deepEqual(reconcileCustomModule(def,source,gl),{date,sourceTotal:69000,glTotal:69000,difference:0,tolerance:0,ok:true});
 const variance=gl.replace(',9000',',8800');
 assert.equal(reconcileCustomModule(def,source,variance).difference,200);
 assert.equal(reconcileCustomModule(def,source,variance).ok,false);
 assert.equal(reconcileCustomModule({...def,tolerance:'200'},source,variance).ok,true);
});
test('missing files and invalid or incomplete source data cannot pass',()=>{
 assert.throws(()=>reconcileCustomModule(def,source,''),/Both/);
 assert.throws(()=>reconcileCustomModule(def,source,gl.replace('901-0020','901-0040')),/Missing/);
 assert.throws(()=>reconcileCustomModule(def,source,gl.replace(date,'2026-12-02')),/business date/);
 assert.throws(()=>reconcileCustomModule(def,source,gl.replace('901-0020','901-0010')),/unique/);
 assert.throws(()=>reconcileCustomModule(def,source.replace('70000','700.00'),gl),/whole cents/);
 assert.throws(()=>reconcileCustomModule(def,source.replace('70000','9007199254740992'),gl),/supported range/);
});
test('published XP2 definitions are selectable and invalid configuration is rejected',()=>{
 const id='custom-'+'a'.repeat(32),record={id,draft:def,published:{...def,version:1},enabled:true};
 assert.equal(availableCustomModules(validateCustomModules([record]),'xp2')[0].published.version,1);
 assert.deepEqual(availableCustomModules([record],'datasafe'),[]);
 assert.deepEqual(availableCustomModules([{...record,enabled:false}],'xp2'),[]);
 assert.throws(()=>validateCustomModules([{...record,published:null}]),/Invalid/);
 assert.throws(()=>moduleDefinition({...def,sourceFile:'../card_settlement.csv'}),/distinct CSV/);
});
