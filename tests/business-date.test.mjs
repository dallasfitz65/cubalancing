import test from 'node:test';
import assert from 'node:assert/strict';
import {priorBusinessDay,latestBusinessDay,filenameDate,validateSourceDates,eligibleSourceName,selectDateCandidates} from '../src/business-date.mjs';
const config=validateSourceDates({enabled:true,holidays:['2026-12-25'],roles:{eftstar:'previous',ach_settlement:'previous'}});
test('previous business day handles weekends, holidays, month/year and leap dates',()=>{
 assert.equal(priorBusinessDay('2026-12-28',config.holidays),'2026-12-24');
 assert.equal(priorBusinessDay('2027-01-01'),'2026-12-31');
 assert.equal(priorBusinessDay('2024-03-01'),'2024-02-29');
 assert.equal(latestBusinessDay('2026-12-27',config.holidays),'2026-12-24');
});
test('filename dates must be unique, valid and exact',()=>{
 for(const name of ['SVST_20261228.txt','SVST_2026-12-28.txt','SVST_2026_12_28.txt'])assert.equal(filenameDate(name),'2026-12-28');
 for(const name of ['SVST_20260230.txt','SVST_120261228.txt','SVST_20261228_20261224.txt','SVST.txt'])assert.equal(filenameDate(name),null);
});
test('strict folder selection never falls back and excludes old archive before the limit',()=>{
 const names=['SVST_20261228.txt','SVST_20261224.txt','SVST.txt','EFTSTAR_20261224.txt','EFTSTAR_20261228.txt','ACH_SETTLEMENT_20261224.csv','ACH_SETTLEMENT_20261228.csv','unknown_20261228.txt','Account_Reference.csv'];
 const files=[...Array.from({length:500},()=>({name:'SVST_20261201.txt'})),...names.map(name=>({name}))];
 assert.deepEqual(selectDateCandidates(files,'xp2','2026-12-28',config).map(f=>f.name),[names[0],names[3],names[5],names[8]]);
 assert.equal(eligibleSourceName(names[0],'datasafe','2026-12-28',config),false);
 assert.equal(eligibleSourceName(names[0],'xp2','2026-12-27',config),false);
});
test('invalid rules and holidays rejected; daily reports cannot be undated',()=>{
 for(const roles of [{svst:'undated'},{fake:'previous'},{eftday:'both'}])assert.throws(()=>validateSourceDates({enabled:true,holidays:[],roles}));
 assert.throws(()=>validateSourceDates({enabled:true,holidays:['2026-02-30'],roles:{}}));
});
