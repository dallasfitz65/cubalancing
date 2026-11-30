const GL_ACCOUNTS = {
  shares:[
    {gl:'901-0010',label:'Regular Shares'},
    {gl:'901-0020',label:'Personal Choice'},
    {gl:'901-0040',label:'Club Grand'},
    {gl:'902-0060',label:'Member Funds'},
    {gl:'902-0070',label:'Share Drafts'},
    {gl:'908-0090',label:'Vacation Club'},
    {gl:'909-0000',label:'IRA Shares'},
  ],
  certs:[
    {gl:'904-0000',label:'Share Certificates'},
    {gl:'906-0000',label:'IRA Certificates'},
  ],
  loans:[
    {gl:'701-0000',label:'Unsecured Loans'},
    {gl:'701-0010',label:'Personal LOC'},
    {gl:'703-0000',label:'1st Mortgage'},
    {gl:'703-0010',label:'2nd Mortgage'},
    {gl:'703-0030',label:'Home Equity'},
    {gl:'704-0000',label:'Certificate Secured'},
    {gl:'704-0010',label:'Share Secured'},
    {gl:'705-0000',label:'New Vehicle'},
    {gl:'705-0020',label:'Used Vehicle'},
    {gl:'705-0040',label:'Indirect New'},
    {gl:'705-0050',label:'Indirect Used'},
  ],
  cash:'739-0000'
};


// Monetary columns are parsed directly into integer cents. Three-decimal count
// columns are deliberately excluded. Malformed recognized totals fail closed.
import {moneyToCents} from './gl-parser-core.mjs';
const amountPattern=String.raw`(?:\(\s*\$?\s*(?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2}\s*\)|[-+]?\$?(?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2}(?:\s*(?:CR|DR)|[+-])?)`;
const amountRE=new RegExp('^'+amountPattern+'$','i');
function firstAmount(text,label){
 const normalized=text.replace(/\u2212/g,'-').trim();
 // Counts precede the monetary column in SVST/LNST.
 const rest=normalized.replace(/^(?:\d[\d,]*\.\d{3}\s+)+/,'');
 const match=rest.match(new RegExp('^('+amountPattern+')(?=\\s|$)','i'));
 if(!match||!amountRE.test(match[1]))throw Error(label+': no readable signed monetary total.');
 return moneyToCents(match[1]);
}
function addCents(a,b){const n=a+b;if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||!Number.isSafeInteger(n))throw Error('Balance exceeds supported precision.');return n;}
function store(result,type,cents,label){if(Object.hasOwn(result,type))throw Error('Duplicate '+label+' total for type '+type+'.');result[type]=cents;}
function parseSVSTCents(text){
 const result={};let type=null;
 for(const line of text.replace(/\r/g,'').split('\n')){
  if(line.includes('GRAND TOTALS'))break;
  const tm=line.match(/^\s+(\d+)\s+\w/);if(tm)type=Number(tm[1]);
  if(line.includes('TYPE TOTALS')){
   if(type===null)throw Error('SVST total without account type.');
   store(result,type,firstAmount(line.slice(line.indexOf('TYPE TOTALS')+11),'SVST type '+type),'SVST');
   type=null;
  }
 }
 return result;
}
function parseLNSTCents(text){
 const result={};let type=null,pending=false;
 for(const line of text.replace(/\r/g,'').split('\n')){
  if(/^GRAND\b/.test(line.trim()))break;
  if(pending&&line.trim()){
   store(result,type,firstAmount(line,'LNST type '+type),'LNST');pending=false;type=null;continue;
  }
  const tm=line.match(/^\s+(\d+)\s+\w/);if(tm)type=Number(tm[1]);
  if(/^TYPE\s+[\d.]+/.test(line.trim())){
   if(type===null)throw Error('LNST total without loan type.');
   pending=true;
  }
 }
 if(pending)throw Error('LNST type '+type+': missing monetary total.');
 return result;
}
function parseCOBDCents(text){
 const branches=[],seen=new Set();let totalCents=0;
 for(const line of text.replace(/\r/g,'').split('\n')){
  if(!/TOTALS FOR BRANCH NBR/i.test(line))continue;
  const m=line.match(/TOTALS FOR BRANCH NBR\s+(\d+)\s+(.+)/i);
  if(!m)throw Error('COBD branch total is unreadable.');
  const num=String(Number(m[1]));if(seen.has(num))throw Error('Duplicate COBD branch '+num+'.');
  const cents=firstAmount(m[2],'COBD branch '+num);seen.add(num);
  branches.push({num,cents,total:cents/100});totalCents=addCents(totalCents,cents);
 }
 return {branches,totalCents,total:totalCents/100};
}
// Compatibility adapters for legacy consumers; production reconciliation uses cents.
const asDollars=values=>Object.fromEntries(Object.entries(values).map(([k,v])=>[k,v/100]));
const parseSVST=text=>asDollars(parseSVSTCents(text));
const parseLNST=text=>asDollars(parseLNSTCents(text));
const parseCOBD=parseCOBDCents;

// ─── GL → Source System Type Mappings (Demo Credit Union) ────────────────────────
const SVST_GL_MAP = {
  '901-0010': [1,3,5],
  '901-0020': [2],
  '901-0040': [4],
  '902-0060': [8,28],
  '902-0070': [9,27,29,30,35,36,37,38],
  '908-0090': [7],
  '909-0000': [11,12,13],
  '904-0000': [14,15,16,17,49],
  '906-0000': [18,19,20,22,23,24,25,45,46,51,52],
};
const LNST_GL_MAP = {
  '701-0000': [4,22,41],
  '701-0010': [36],
  '703-0000': [13],
  '703-0010': [29],
  '703-0030': [8,10,12,31,32,35],
  '704-0000': [21],
  '704-0010': [23],
  '705-0000': [18],
  '705-0020': [26],
  '705-0040': [14],
  '705-0050': [15],
};

// ─── Build Sections from Parsed Data ─────────────────────────────────────────
function buildSections(glData, svstData, lnstData, cobdData){
  const fmtAmt = n => n==null ? '—' : '$'+n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g,',');
  const calcVar = (src,tb) => {
    if(src==null||tb==null) return {str:'MISSING DATA',ok:false,raw:null};
    const d = (Math.round(src*100)-Math.round(tb*100))/100;
    if(d===0) return {str:'$0.00',ok:true,raw:0};
    return {str:'$'+Math.abs(d).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g,','),ok:false,raw:d};
  };

  function makeShareRows(accounts, svstRaw){
    return accounts.map(a=>{
      const tb    = glData[a.gl]??null;
      const types = SVST_GL_MAP[a.gl]||[];
      const src   = types.length && types.every(t => Object.hasOwn(svstRaw,t)) ? types.reduce((s,t)=>s+svstRaw[t],0) : null;
      const v     = calcVar(src,tb);
      return {
        gl:a.gl, desc:a.label,
        svst:fmtAmt(src), tb:fmtAmt(tb), var:v.str, varRaw:v.raw, ok:v.ok,
        codes:types, codeData:types.map(t=>({code:t,amt:svstRaw[t]||0})),
        srcLabel:'Core', isLoan:false
      };
    });
  }
  function makeLoanRows(accounts, lnstRaw){
    return accounts.map(a=>{
      const tb    = glData[a.gl]??null;
      const types = LNST_GL_MAP[a.gl]||[];
      const src   = types.length && types.every(t => Object.hasOwn(lnstRaw,t)) ? types.reduce((s,t)=>s+lnstRaw[t],0) : null;
      const v     = calcVar(src,tb);
      return {
        gl:a.gl, desc:a.label,
        svst:fmtAmt(src), tb:fmtAmt(tb), var:v.str, varRaw:v.raw, ok:v.ok,
        codes:types, codeData:types.map(t=>({code:t,amt:lnstRaw[t]||0})),
        srcLabel:'Core', isLoan:true
      };
    });
  }

  const shareRows = makeShareRows(GL_ACCOUNTS.shares, svstData);
  const certRows  = makeShareRows(GL_ACCOUNTS.certs,  svstData);
  const loanRows  = makeLoanRows(GL_ACCOUNTS.loans,   lnstData);

  const glCash = glData[GL_ACCOUNTS.cash]??null;
  const cashRows = cobdData.branches.map(b=>({
    gl:'739-0000', desc:'Branch '+b.num+' — Drawers/Vault/ATM',
    svst:fmtAmt(b.total), tb:'—', var:'—', varRaw:null, ok:true,
    codes:[], codeData:[], srcLabel:'Core', isLoan:false, branchOnly:true
  }));
  const cv = calcVar(cobdData.total, glCash);
  cashRows.push({
    gl:'739-0000', desc:'Cash Total vs GL 739-0000',
    svst:fmtAmt(cobdData.total), tb:fmtAmt(glCash), var:cv.str, varRaw:cv.raw, ok:cv.ok,
    codes:[], codeData:[], srcLabel:'Core', isLoan:false, isCashTotal:true
  });

  const badge = rows => rows.every(r=>r.ok) ? 'OK' : rows.filter(r=>!r.ok).length+' VAR';
  return [
    {id:'shares', label:'Share Accounts',  badge:badge(shareRows), rows:shareRows},
    {id:'certs',  label:'Certificates',    badge:badge(certRows),  rows:certRows},
    {id:'loans',  label:'Loans',           badge:badge(loanRows),  rows:loanRows},
    {id:'cash',   label:'Cash on Hand',    badge:cv.ok?'OK':'1 VAR', rows:cashRows},
  ];
}


const DEMO_SECTIONS = (() => {
  const gl = {}, shares = {}, loans = {};
  Object.values(SVST_GL_MAP).flat().forEach(t => shares[t] = t * 100);
  Object.values(LNST_GL_MAP).flat().forEach(t => loans[t] = t * 200);
  Object.entries(SVST_GL_MAP).forEach(([k,ts]) => gl[k] = ts.reduce((n,t)=>n+shares[t],0));
  Object.entries(LNST_GL_MAP).forEach(([k,ts]) => gl[k] = ts.reduce((n,t)=>n+loans[t],0));
  gl[GL_ACCOUNTS.cash] = 1000;
  return buildSections(gl, shares, loans, {branches:[{num:'1',total:1000}],total:1000});
})();


export {GL_ACCOUNTS, SVST_GL_MAP, LNST_GL_MAP, parseSVST, parseLNST, parseCOBD, parseSVSTCents, parseLNSTCents, parseCOBDCents, buildSections, DEMO_SECTIONS};
