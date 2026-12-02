import {buildBalancingOverview} from './balancing-overview.mjs';
import {defaultModules} from './module-registry.mjs';
// Single local PDF covering every ABACUS reconciliation module; no network upload.
import {PDFDocument,StandardFonts,rgb} from 'pdf-lib';

const clean=v=>String(v??'').replace(/[^\x20-\x7e]/g,'?');
const dollars=v=>typeof v==='number'&&Number.isFinite(v)?new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(v/100):'N/A';
const roles={
 gl:['gl'],shares:['svst'],loans:['lnst'],cash:['cobd'],
 drafts:['sdps','sdre','sdrt'],eft:['eftday','eftstar','eftatm','eftrejects','eftteller','eftgl'],
 atm:['atm_transactions','atm_cash','atm_settlement','atm_gl'],
 ach:['ach_activity','ach_posting','ach_settlement','ach_gl'],cards:['card_balances','card_transactions','card_settlement','card_gl'],participations:['participation_balances','participation_activity','participation_remittance','participation_gl'],mortgages:['mortgage_balances','mortgage_activity','mortgage_remittance','mortgage_gl']
};
export const expectedModules=files=>({
 gl:Boolean(files.gl&&(files.svst||files.lnst||files.cobd)),
 drafts:roles.drafts.every(k=>Boolean(files[k])),
 eft:roles.eft.every(k=>Boolean(files[k])),
 atm:roles.atm.every(k=>Boolean(files[k])),
 ach:roles.ach.every(k=>Boolean(files[k])),cards:roles.cards.every(k=>Boolean(files[k])),participations:roles.participations.every(k=>Boolean(files[k])),mortgages:roles.mortgages.every(k=>Boolean(files[k]))
});
export function isConsolidatedReady({files={},result,draftResult,eftResult,atmResult,achResult,cardResult,participationResult,mortgageResult}){
 const expected=expectedModules(files);
 return Object.values(expected).some(Boolean)&&
 (!expected.gl||!!result)&&(!expected.drafts||!!draftResult)&&(!expected.eft||!!eftResult)&&
 (!expected.atm||!!atmResult)&&(!expected.ach||!!achResult)&&(!expected.cards||!!cardResult&&!cardResult.synthetic)&&(!expected.participations||!!participationResult)&&(!expected.mortgages||!!mortgageResult);
}
export async function buildConsolidatedPdf({
 creditUnion,coreSystem,files={},result,draftResult,eftResult,atmResult,achResult,cardResult,participationResult,mortgageResult,
 enabledModules=defaultModules(),generatedAt=new Date()
}){
 const pdf=await PDFDocument.create(),regular=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 const W=792,H=612,L=34,R=758;
 const navy=rgb(.063,.141,.259),muted=rgb(.33,.40,.49),rule=rgb(.85,.88,.92),pale=rgb(.94,.95,.97),green=rgb(.07,.42,.24),red=rgb(.67,.20,.20),amber=rgb(.55,.37,.08);
 const overview=buildBalancingOverview({result,draftResult,eftResult,atmResult,achResult,cardResult,participationResult,mortgageResult,unmapped:result?.unmapped||[]}).filter(c=>enabledModules.includes(c.id));
 let page,y;
 const openPage=()=>{
  page=pdf.addPage([W,H]);y=H-38;
  page.drawText('CU | ABACUS',{x:L,y,font:bold,size:20,color:navy});
  page.drawText('CONSOLIDATED BALANCING REPORT',{x:L+155,y:y+2,font:regular,size:11,color:muted});
  y-=22;page.drawLine({start:{x:L,y},end:{x:R,y},thickness:1,color:rgb(.7,.75,.8)});y-=24;
 };
 const write=(text,{size=9,heavy=false,indent=0,gap=14}={})=>{
  const font=heavy?bold:regular,available=R-L-indent;
  for(let remainder=clean(text);remainder.length;){
   if(y<64)openPage();
   let end=remainder.length;
   while(end>1&&font.widthOfTextAtSize(remainder.slice(0,end),size)>available)end--;
   if(end<remainder.length){const split=remainder.lastIndexOf(' ',end);if(split>Math.floor(end/2))end=split;}
   page.drawText(remainder.slice(0,end),{x:L+indent,y,size,font,color:rgb(.14,.18,.23)});
   y-=gap;remainder=remainder.slice(end).trimStart();
  }
  if(!clean(text).length)y-=gap;
 };
 const section=title=>{if(y<120)openPage();y-=8;page.drawRectangle({x:L,y:y-8,width:R-L,height:24,color:navy});page.drawText(clean(title),{x:L+9,y,font:bold,size:11,color:rgb(1,1,1)});y-=27;};
 const wrapCell=(value,width,font,size)=>{let rest=clean(value),lines=[];while(rest.length){let n=rest.length;while(n>1&&font.widthOfTextAtSize(rest.slice(0,n),size)>width)n--;if(n<rest.length){const split=rest.lastIndexOf(' ',n);if(split>n/2)n=split;}lines.push(rest.slice(0,n));rest=rest.slice(n).trimStart();}return lines.length?lines:[''];};
 const table=(headers,widths,rows,{right=[],statusCol=-1}={})=>{
  const draw=(cells,heading=false,index=0)=>{const font=heading?bold:regular,size=heading?8:9;const lines=cells.map((v,i)=>wrapCell(v,widths[i]-14,font,size));const height=Math.max(25,lines.reduce((n,a)=>Math.max(n,a.length),1)*12+12);
   if(!heading&&y-height<55){openPage();draw(headers,true);}
   const top=y+8;page.drawRectangle({x:L,y:top-height,width:R-L,height,color:heading?pale:index%2?rgb(.98,.985,.99):rgb(1,1,1)});
   let x=L;lines.forEach((ls,i)=>{const v=clean(cells[i]);const color=heading?muted:i===statusCol?(/^(PASS|BALANCED|MATCHED)$/.test(v)?green:/^(FAIL|EXCEPTION)$/.test(v)?red:amber):navy;ls.forEach((line,j)=>{const offset=right.includes(i)?Math.max(7,widths[i]-7-font.widthOfTextAtSize(line,size)):7;page.drawText(line,{x:x+offset,y:top-14-j*12,font,size,color});});x+=widths[i];});
   page.drawLine({start:{x:L,y:top-height},end:{x:R,y:top-height},color:rule,thickness:.6});y-=height;
  };
  if(y<105)openPage();draw(headers,true);rows.forEach((r,i)=>draw(r,false,i));y-=9;
 };
 const controls=(items)=>table(['CONTROL','EXPECTED / SOURCE','ACTUAL','VARIANCE','STATUS'],[300,110,110,110,94],items.map(c=>{const fmt=c.unit==='count'?v=>v==null?'N/A':String(v):dollars;return [c.name||c.label||c.description||'Control',fmt(c.expected??c.source??c.left),fmt(c.actual??c.right),fmt(c.variance),c.ok===true||c.status==='matched'?'PASS':c.ok===false||c.status==='exception'?'FAIL':'NOT VERIFIED'];}),{right:[1,2,3],statusCol:4});
 const status=(name,keys,hasResult,explanation='')=>{
  if(hasResult)return true;
  const missing=keys.filter(k=>!files[k]);
  write('NOT RUN / INCOMPLETE: '+(missing.length?'missing '+missing.join(', '):explanation||'no completed result'),{indent:10});
  return false;
 };
 openPage();
 write('Credit union: '+(creditUnion||'Unknown'),{heavy:true});
 write('Core selected: '+(coreSystem||'Unspecified'));
 write('Generated: '+new Date(generatedAt).toISOString());
 write('Report includes completed sections only. Missing/incomplete sections are NOT balanced.');
 write('Source file contents and this PDF are processed locally. No central evidence archive.');
 section('EXECUTIVE SECTION STATUS');
 const glSections=result?.sections||[];
 const shares=glSections.filter(s=>['shares','certs'].includes(s.id));
 const loans=glSections.filter(s=>s.id==='loans');
 const cash=glSections.filter(s=>s.id==='cash');
 const draftChecks=draftResult?.checks||[];
 table(['BALANCING MODULE','STATUS','CHECKS','ISSUES','SOURCE / PROCESSING DATE'],[270,100,85,85,184],overview.map(c=>[c.label,c.id==='shares-loans'&&result?.unmapped?.length?'PARTIAL':c.status,String(c.checkCount),String(c.issueCount),c.date?c.dateLabel+': '+c.date:'Not available']),{right:[2,3],statusCol:1});
 if(result?.unmapped?.length)write('PARTIAL: '+result.unmapped.length+' unmapped source account type(s) excluded. Mapped balances only.',{heavy:true});
 for(const [title,items,required] of [
  ['SHARES AND CERTIFICATES',shares,roles.shares],['LOANS',loans,roles.loans],['CASH',cash,roles.cash]
 ]){
  if(!enabledModules.includes('shares-loans'))continue;
  section(title);
  if(!status(title,[...roles.gl,...required],!!items.length,'no matching computed section'))continue;
  for(const item of items){
   write(item.label||item.id,{heavy:true});
   const rows=(item.rows||[]).filter(r=>r.executed&&!r.branchOnly);
   table(['GL ACCOUNT','DESCRIPTION','CORE BALANCE','GL BALANCE','VARIANCE','STATUS'],[86,226,116,116,100,80],rows.map(r=>[r.gl,r.desc,r.svst??'N/A',r.tb??'N/A',r.var??(r.varRaw==null?'N/A':dollars(r.varRaw)),r.ok===true?'BALANCED':'EXCEPTION']),{right:[2,3,4],statusCol:5});
  }
 }
 if(enabledModules.includes('drafts')){
 section('SHARE DRAFTS');
 if(status('Share Drafts',roles.drafts,!!draftResult)){
  table(['REPORT TOTAL','AMOUNT'],[514,210],Object.entries(draftResult.summary||{}).map(([k,v])=>[k,dollars(v)]),{right:[1]});
  controls(draftChecks);
  write('Share Draft GL postings have not been independently verified.');
 }
 }
 if(enabledModules.includes('eft')){
 section('EFT');
 if(status('EFT',roles.eft,!!eftResult)){
  table(['DESCRIPTION','AMOUNT'],[514,210],(eftResult.rows||[]).map(([label,amount])=>[label,dollars(amount)]),{right:[1]});
  for(const entry of eftResult.issues||[])write('ISSUE: '+entry,{indent:9});
  controls(eftResult.controls||[]);
 }
 }
 if(enabledModules.includes('atm')){
 section('ATM');
 if(status('ATM',roles.atm,!!atmResult)){
  write('Terminal: '+(atmResult.terminal||'N/A')+' | Business date: '+(atmResult.date||'N/A'));
  controls(atmResult.checks||[]);
  write('ATM controls use a limited demo transaction model.');
 }
 }
 if(enabledModules.includes('ach')){
 section('ACH');
 if(status('ACH',roles.ach,!!achResult)){
  write('Normalized CSV prototype - not validated native XP2 or DNA exports.');
  write('Reported ACH issues: '+achResult.issues+' | Unmatched groups: '+achResult.unmatched?.length);
  for(const c of achResult.checks||[]){
   write((c.ok?'OK':'EXCEPTION')+' | '+c.date+' '+c.direction+' | Activity '+dollars(c.activity)+' | Core '+dollars(c.posting)+' | Settlement '+dollars(c.settlement)+' | GL '+dollars(c.gl),{indent:9});
   write('Posting variance '+dollars(c.postingVariance)+' | Settlement variance '+dollars(c.settlementVariance)+' | GL variance '+dollars(c.glVariance),{indent:9});
  }
  for(const e of achResult.unmatched||[])write('UNMATCHED: '+e.source+' | '+e.key+' | Count '+e.count,{indent:9});
 }
 }
 if(enabledModules.includes('credit-cards')){
 section('CREDIT CARD BALANCING');
 if(status('Credit Cards',roles.cards,!!cardResult&&!cardResult.synthetic)){write('Business date: '+cardResult.date+' | '+(cardResult.issues?'FAIL':'PASS'));controls(cardResult.checks);write('Normalized controls only; native processor and bank settlement verification pending.');}
 }
 if(enabledModules.includes('loan-participations')){
 section('LOAN PARTICIPATION BALANCING');
 if(participationResult?.checks?.length){write('DEMONSTRATION DATA | '+participationResult.date+' | '+(participationResult.issues?'FAIL':'PASS'));controls(participationResult.checks);}else write('NOT RUN / INCOMPLETE');
 }
 if(enabledModules.includes('mortgage-servicing')){
 section('MORTGAGE SERVICING BALANCING');
 if(mortgageResult?.checks?.length){write('DEMONSTRATION DATA | '+mortgageResult.date+' | '+(mortgageResult.issues?'FAIL':'PASS'));controls(mortgageResult.checks);}else write('NOT RUN / INCOMPLETE');
 }
 if(result?.unmapped?.length){section('UNMAPPED SOURCE ACCOUNTS');table(['SOURCE','ACCOUNT TYPE','EXCLUDED BALANCE'],[180,344,200],result.unmapped.map(r=>[r.source,r.code,dollars(r.cents)]),{right:[2]});}
 section('CONTROL LIMITATIONS');
 write('No blank or unprocessed section may be interpreted as balanced. ACH and other prototype checks require institution-specific source validation before certification.');
 for(let i=0;i<pdf.getPageCount();i++){const p=pdf.getPage(i);p.drawLine({start:{x:L,y:42},end:{x:R,y:42},color:rule,thickness:.7});p.drawText('CU | ABACUS - Confidential - Local reconciliation',{x:L,y:27,font:regular,size:8,color:muted});p.drawText('Page '+(i+1)+' of '+pdf.getPageCount(),{x:R-75,y:27,font:regular,size:8,color:muted});}
 return pdf.save();
}
export async function saveConsolidatedPdf(handle,data){
 if(!handle||handle.kind!=='directory')throw Error('Configure an output folder under Settings.');
 if(typeof handle.queryPermission==='function'&&await handle.queryPermission({mode:'readwrite'})!=='granted')throw Error('Output folder write permission must be renewed under Settings.');
 if(typeof handle.getFileHandle!=='function')throw Error('Browser does not support direct output-folder writing.');
 const bytes=await buildConsolidatedPdf(data);
 const stamp=new Date(data.generatedAt||new Date()).toISOString().replace(/[:.]/g,'-');
 const name='ABACUS_Consolidated_Reconciliation_'+stamp+'.pdf';
 const file=await handle.getFileHandle(name,{create:true}),writer=await file.createWritable();
 try{await writer.write(bytes);await writer.close();}catch(e){try{await writer.abort();}catch{}throw e;}
 return name;
}
