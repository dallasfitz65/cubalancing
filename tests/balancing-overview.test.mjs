import test from 'node:test';
import assert from 'node:assert/strict';
import {buildBalancingOverview,overviewDateText} from '../src/balancing-overview.mjs';
const rows=[{executed:true,branchOnly:false,ok:true},{executed:true,branchOnly:false,ok:true}];
const gl={timestamp:'2026-11-24T09:00:00Z',sections:[{id:'shares',rows}]};
const find=(cards,id)=>cards.find(x=>x.id===id);

test('all eight registered modules have status cards before filtering, including modules that have not run',()=>{
 const cards=buildBalancingOverview();
 assert.deepEqual(cards.map(x=>x.id),['drafts','eft','atm','ach','credit-cards','loan-participations','mortgage-servicing','shares-loans']);
 assert(cards.every(x=>x.status==='NOT RUN'&&x.date===null&&x.issueCount===0));
});
test('GL checks passing do not imply certified settlement and displays processed date',()=>{
 const item=find(buildBalancingOverview({result:gl}),'shares-loans');
 assert.equal(item.status,'PASS');
 assert.equal(item.checkCount,2);
 assert.equal(item.issueCount,0);
 assert.equal(item.dateLabel,'Processed');
 assert(item.date);
});
test('unmapped GL accounts prevent a fully passing label',()=>{
 const item=find(buildBalancingOverview({result:gl,unmapped:[{gl:'999'}]}),'shares-loans');
 assert.equal(item.status,'FAIL');
 assert.equal(item.issueCount,1);
});
test('missing or failed GL results do not report Checks Passed',()=>{
 const blank=find(buildBalancingOverview({result:{sections:[]}}),'shares-loans');
 assert.equal(blank.status,'NOT RUN');
 const failed=find(buildBalancingOverview({result:{...gl,sections:[{rows:[{executed:true,branchOnly:false,ok:false}]}]}}),'shares-loans');
 assert.equal(failed.status,'FAIL');
});
test('Share Drafts report passed source checks without certifying GL balances',()=>{
 const draft={summary:{G:0},checks:Array.from({length:5},()=>({ok:true})),reports:[{date:'11/24/2026'},{date:'11/24/2026'}]};
 const item=find(buildBalancingOverview({draftResult:draft}),'drafts');
 assert.equal(item.status,'PASS');
 assert.match(item.detail,/source-report controls/);
 assert.match(item.limitations[0],/does not certify General Ledger/);
 assert.equal(find(buildBalancingOverview({draftResult:{...draft,checks:[]}}),'drafts').status,'NOT RUN');
 assert.equal(find(buildBalancingOverview({draftResult:{...draft,checks:[{ok:true}]}}),'drafts').status,'FAIL');
 assert.equal(find(buildBalancingOverview({draftResult:{...draft,checks:[{ok:false}]}}),'drafts').status,'FAIL');
 assert.equal(find(buildBalancingOverview({draftResult:{...draft,summary:{G:50}}}),'drafts').status,'FAIL');
});
test('EFT requires all five source controls for passing status, differing dates are explicit',()=>{
 const eft={issues:[],controls:[{status:'matched'}],reports:[{date:'2026-11-22'},{date:'2026-11-23'}]};
 const item=find(buildBalancingOverview({eftResult:eft}),'eft');
 assert.equal(item.status,'FAIL');
 assert.equal(item.date,'Multiple dates');
 assert.equal(find(buildBalancingOverview({eftResult:{...eft,issues:['Wrong date']}}),'eft').status,'FAIL');
 const full={...eft,reports:[{date:'2026-11-20'}],controls:Array.from({length:5},()=>({status:'matched'}))};
 assert.equal(find(buildBalancingOverview({eftResult:full}),'eft').status,'PASS');
 assert.equal(find(buildBalancingOverview({eftResult:{...full,controls:[]}}),'eft').status,'NOT RUN');
 assert.equal(find(buildBalancingOverview({eftResult:{...full,controls:[...full.controls.slice(0,4),{status:'unverified'}]}}),'eft').status,'FAIL');
 assert.equal(find(buildBalancingOverview({eftResult:{...full,controls:[...full.controls.slice(0,4),{status:'exception'}]}}),'eft').status,'FAIL');
});
test('ATM and ACH passing configured controls use the standard PASS label',()=>{
 const atm={date:'2026-11-24',checks:[{ok:true},{ok:true}]};
 const ach={checks:[{date:'2026-11-24',ok:true}],issues:0};
 const cards=buildBalancingOverview({atmResult:atm,achResult:ach});
 assert.equal(find(cards,'atm').status,'PASS');
 assert.equal(find(cards,'ach').status,'PASS');
 assert.equal(find(cards,'atm').date,'2026-11-24');
 assert.equal(find(cards,'ach').date,'2026-11-24');
 assert.equal(find(buildBalancingOverview({achResult:{...ach,issues:2}}),'ach').status,'FAIL');
});

test('individual control outcomes distinguish failed, unverified, and additional issues',()=>{
 const cards=buildBalancingOverview({
  result:gl,
  draftResult:{checks:[{label:'Posting totals',ok:true},{label:'Transmission totals',ok:false}],summary:{G:0}},
  eftResult:{controls:[{label:'Matched',status:'matched'},{label:'Missing source',status:'unverified'},{label:'Mismatch',status:'exception'}],issues:['Source date issue']},
  atmResult:{checks:[{name:'Physical cash',ok:true}]},
  achResult:{checks:[{date:'2026-11-24',direction:'DEBIT',ok:false},{date:'2026-11-24',direction:'CREDIT',ok:true}],issues:5}
 });
 assert.deepEqual(find(cards,'eft').counts,{Passed:1,Failed:1,Unverified:1});
 assert.equal(find(cards,'eft').otherIssues,1);
 assert.equal(find(cards,'drafts').checks[0].label,'Posting totals');
 assert.equal(find(cards,'ach').otherIssues,4);
 assert.equal(find(cards,'atm').checks[0].label,'Physical cash');
 assert(cards.every(c=>c.scope&&c.limitations.length&&c.checks.length===c.checkCount));
});

test('Credit Card, Loan Participation and Mortgage Servicing have independent PASS / FAIL / NOT RUN states',()=>{
 const cases=[
  ['credit-cards','cardResult'],
  ['loan-participations','participationResult'],
  ['mortgage-servicing','mortgageResult']
 ];
 for(const [id,key] of cases){
  const baseline=buildBalancingOverview();
  assert.equal(find(baseline,id).status,'NOT RUN',id+' without a result');
  assert.equal(find(buildBalancingOverview({[key]:{checks:[]}}),id).status,'NOT RUN',id+' without controls');
  const passed=find(buildBalancingOverview({[key]:{date:'2026-11-30',checks:[{name:'Control A',ok:true},{name:'Control B',ok:true}]}}),id);
  assert.equal(passed.status,'PASS',id);
  assert.equal(passed.checkCount,2);
  assert.equal(passed.issueCount,0);
  assert.equal(passed.date,'2026-11-30');
  assert.deepEqual(passed.counts,{Passed:2,Failed:0,Unverified:0});
  const failed=find(buildBalancingOverview({[key]:{checks:[{name:'Control A',ok:true},{name:'Control B',ok:false}]}}),id);
  assert.equal(failed.status,'FAIL',id);
  assert.equal(failed.issueCount,1);
  assert.deepEqual(failed.counts,{Passed:1,Failed:1,Unverified:0});
 }
});

test('unverified new-module controls cannot be presented as passed',()=>{
 for(const [id,key] of [['credit-cards','cardResult'],['loan-participations','participationResult'],['mortgage-servicing','mortgageResult']]){
  const item=find(buildBalancingOverview({[key]:{checks:[{name:'Incomplete',ok:null}]}}),id);
  assert.equal(item.status,'FAIL',id);
  assert.equal(item.counts.Unverified,1,id);
  assert.equal(item.counts.Passed,0,id);
  assert.equal(item.issueCount,1,id);
 }
});

test('credit card synthetic data is clearly identified and cannot be confused with certified settlement',()=>{
 const item=find(buildBalancingOverview({cardResult:{synthetic:true,checks:[{name:'Synthetic settlement',ok:true}]}}),'credit-cards');
 assert.equal(item.status,'PASS');
 assert.match(item.detail,/Synthetic test results/);
 assert.match(item.scope,/Synthetic test only/);
 assert.ok(item.limitations.some(s=>/not independently verified/i.test(s)));
});

test('missing dates display local today without mutating source dates or status',()=>{
 const now=new Date(2026,11,1,12);
 for(const c of buildBalancingOverview()){assert.equal(overviewDateText(c,now),'Today (assumed): 12/01/2026');assert.equal(c.date,null);assert.equal(c.status,'NOT RUN');}
 assert.equal(overviewDateText({date:'2026-11-30',dateLabel:'Business date'},now),'Business date: 2026-11-30');
 assert.equal(overviewDateText({date:'Multiple dates',dateLabel:'Source date'},now),'Source date: Multiple dates');
});
