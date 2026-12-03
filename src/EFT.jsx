import {ReportKpis,ReportStatus,checkKpis,reportMoney} from './ReportPresentation.jsx';
import React,{useState,useEffect,useRef} from 'react';
import * as pdfjs from 'pdfjs-dist';
import {checkEFTSourceControls} from './eft-source-controls.mjs';
import {verifyEftInstitution} from './eft-institution.mjs';
const roles=['eftday','eftstar','eftatm','eftrejects','eftteller','eftgl'];
const labels={eftday:'Core day totals',eftstar:'STAR settlement',eftatm:'ATM owner activity',eftrejects:'Rejects',eftteller:'Teller totals',eftgl:'EFT GL detail'};
const money=n=>(n/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
export default function EFT({files,data,setData,creditUnionName='',readOnly=false,autoRun=false}){
 const [error,setError]=useState(''),[busy,setBusy]=useState(false),generation=useRef(0);
 const signature=roles.map(k=>files[k]);
 useEffect(()=>{generation.current++;setBusy(false);setError('');return()=>{generation.current++;};},signature);
 async function run(){const token=generation.current;setBusy(true);setError('');try{
 const reports=await Promise.all(roles.map(async role=>{const file=files[role];if(!file)throw Error('Load all six EFT source files beneath EFT.');let text;if(role==='eftgl'){const doc=await pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise;try{const pages=[];for(let i=1;i<=doc.numPages;i++)pages.push((await(await doc.getPage(i)).getTextContent()).items.map(x=>x.str).join(' '));text=pages.join('\n');}finally{if(typeof doc.destroy==='function')await doc.destroy();}}else{const bytes=new Uint8Array(await file.arrayBuffer());text=new TextDecoder(bytes[0]===255&&bytes[1]===254?'utf-16le':'utf-8').decode(bytes);}
 let institution;try{institution=verifyEftInstitution(text,creditUnionName);}catch(e){throw Error(labels[role]+': '+e.message);}
 const rawDate=(text.match(role==='eftgl'?/From:\s*(\d+\/\d+\/\d{4})/:role==='eftday'?/Day Totals for (\d{2}[A-Z]{3}\d{2})/:role==='eftrejects'?/Rejects for \w+ for (\d{2}[A-Z]{3}\d{2})/:role==='eftteller'?/As of:\s*(\d{2}[A-Z]{3}\d{2})/:/\b(\d{2}\/\d{2}\/\d{2,4})\b/i)||[])[1];if(!rawDate)throw Error(labels[role]+': report date not recognized.');
 let date;if(rawDate.includes('/')){const [m,d,y]=rawDate.split('/');date=`${y.length===2?'20'+y:y}-${m.padStart(2,'0')}-${d.padStart(2,'0')}`;}else{const months=['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];date=`20${rawDate.slice(5)}-${String(months.indexOf(rawDate.slice(2,5))+1).padStart(2,'0')}-${rawDate.slice(0,2)}`;}
 return {role,name:file.name,institution,date,text};}));
 const issues=[];if(new Set(reports.map(r=>r.institution)).size>1)issues.push('Institutions do not match. Use reports from the same credit union.');if(new Set(reports.map(r=>r.date)).size>1)issues.push('Business dates do not match. Confirm the correct business and settlement cycle.');
 const rows=[];const cents=s=>Math.round(Number(s.replaceAll(',',''))*100);const day=reports.find(r=>r.role==='eftday').text;const totals=day.match(/Credits:\s*\d+\s+([\d,.]+)\s+Debits:\s*\d+\s+([\d,.]+)/);if(totals){rows.push(['Core credits',cents(totals[1])],['Core debits',cents(totals[2])]);}else issues.push('Core credit/debit totals could not be extracted.');
 const star=reports.find(r=>r.role==='eftstar').text;for(const label of ['POSTING TO CUSTOMER ACCOUNT','PRIOR CYCLE SUSPENSE','CURRENT CYCLE SUSPENSE','SETTLEMENT ACCOUNT ENTRY','TOTALS:']){const match=star.match(new RegExp(label+'\\s+([\\d,.]+)\\s+([\\d,.]+)'));if(match){rows.push([`STAR ${label} — debit`,cents(match[1])],[`STAR ${label} — credit`,cents(match[2])]);}else issues.push('Missing STAR total: '+label);}
 const controls=issues.length?[]:checkEFTSourceControls(reports);
 if(token===generation.current)setData({reports:reports.map(({text,...r})=>r),rows,issues,controls,time:new Date().toISOString()});
 }catch(e){if(token===generation.current){setData(null);setError(e.message);}}finally{if(token===generation.current)setBusy(false);}}
 const autoFiles=useRef(null);
 useEffect(()=>{
  if(!autoRun||data||!roles.every(role=>files[role]))return;
  const selected=roles.map(role=>files[role]);
  if(autoFiles.current?.every((file,i)=>file===selected[i]))return;
  autoFiles.current=selected;
  run();
 },[autoRun,data,files,creditUnionName]);
 return <section className="folder-settings draft-workspace">{!readOnly&&<button type="button" className="primary" disabled={busy||!roles.every(role=>files[role])} onClick={run}>Run balancing</button>}{error&&<p className="error" role="alert">{error}</p>}{!data?<p>Import core day totals, STAR settlement, ATM owner activity, rejects, teller totals and EFT GL detail. The source review starts automatically when all six reports are present. Select only one Day Totals file.</p>:<article className="draft-report shared-report"><ReportKpis items={[...checkKpis(data.controls),{label:"SOURCE ISSUES",value:data.issues.length,tone:data.issues.length?"bad":undefined},{label:"CORE CREDITS",value:reportMoney(data.rows.find(r=>r[0]==="Core credits")?.[1])},{label:"CORE DEBITS",value:reportMoney(data.rows.find(r=>r[0]==="Core debits")?.[1])}]}/>{data.issues.map(i=><p key={i}>{i}</p>)}{data.controls?.length>0&&<><h3>Cross-source reconciliation checks</h3><table><thead><tr><th>CONTROL</th><th>FIRST AMOUNT</th><th>SECOND AMOUNT</th><th>VARIANCE</th><th>RESULT</th></tr></thead><tbody>{data.controls.map(c=><tr key={c.label}><td>{c.label}</td><td>{c.left==null?'—':money(c.left)}</td><td>{c.right==null?'—':money(c.right)}</td><td>{c.variance==null?'—':money(c.variance)}</td><td><ReportStatus ok={c.status==='matched'?true:c.status==='exception'?false:undefined}/></td></tr>)}</tbody></table><p>These checks verify selected Core/STAR/teller aggregate relationships only. They do not verify ATM owner transactions, rejects, GL posting entries or a completed settlement reconciliation.</p></>}<h3>Extracted source totals</h3><table><thead><tr><th>DESCRIPTION</th><th>AMOUNT</th></tr></thead><tbody>{data.rows.map(([label,value])=><tr key={label}><td>{label}</td><td>{money(value)}</td></tr>)}</tbody></table><p>Totals are shown individually; mismatched institutions or dates are not combined. ATM, rejects, teller-to-GL matching and settlement adjustments require confirmed balancing rules. No balanced result is asserted.</p><small>Generated {new Date(data.time).toLocaleString()}</small></article>}</section>;
}
