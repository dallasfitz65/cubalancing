import {ReportKpis,ReportStatus,checkKpis,reportMoney} from './ReportPresentation.jsx';
import React,{useEffect,useState} from 'react';
import {PARTICIPATION_FILES,parseParticipationFile,reconcileParticipations} from './participation-reconciliation.mjs';
const money=n=>(n/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
export default function LoanParticipations({files,report,onReport,aiEnabled}){
 const [error,setError]=useState(''),[question,setQuestion]=useState(''),[answer,setAnswer]=useState('');
 const {participation_balances:b,participation_activity:a,participation_remittance:r,participation_gl:g}=files;
 const ready=[b,a,r,g].every(Boolean);
 useEffect(()=>{let active=true;setError('');setAnswer('');if(!b||!a||!r||!g)return()=>{active=false;};(async()=>{try{const pairs=await Promise.all(Object.entries({balances:b,activity:a,remittance:r,gl:g}).map(async([k,f])=>{if(f.size>10485760)throw Error('File exceeds 10 MB');return [k,parseParticipationFile(k,await f.text())];}));if(active)onReport(reconcileParticipations(Object.fromEntries(pairs)));}catch(e){if(active){onReport(null);setError(e.message);}}})();return()=>{active=false;};},[b,a,r,g]);
 return <section className="folder-settings shared-report" aria-label="Loan Participation Balancing">
 <p role="status">{report?'Loan participation balancing completed automatically.':error?'Balancing could not complete.':ready?'Reports detected. Checking balancing…':'Waiting for participation reports in the saved input folder.'}</p>
 <details><summary>Source information</summary><p>Purchased participations — normalized demonstration controls. Servicer-specific formats, contractual allocations and independent cash confirmation require validation.</p><ul>{Object.entries(PARTICIPATION_FILES).map(([k,name])=><li key={k}>{name}: {files['participation_'+k]?.name||'Missing'}</li>)}</ul></details>
 {error&&<p className="error" role="alert">{error}</p>}
 {report&&<><ReportKpis items={[...checkKpis(report.checks),{label:"PARTICIPATIONS",value:report.rows.length},{label:"REPORTED ISSUES",value:report.issues,tone:report.issues?"bad":undefined}]}/>
 <p>Business date: {report.date} · Demonstration data</p><h3>Participation balances</h3><div className="table-scroll"><table><thead><tr><th>Participation</th><th>Opening principal</th><th>Closing principal</th><th>GL principal</th><th>Net remittance</th></tr></thead><tbody>{report.rows.map(x=><tr key={x.id}><td>{x.id}</td><td>{money(x.opening)}</td><td>{money(x.closing)}</td><td>{money(x.gl)}</td><td>{money(x.netCash)}</td></tr>)}</tbody></table></div>
 <h3>Balancing controls</h3><div className="table-scroll"><table><thead><tr><th>Control</th><th>Expected</th><th>Actual</th><th>Variance</th><th>Status</th></tr></thead><tbody>{report.checks.map((c,i)=><tr key={i}><td>{c.name}</td>{[c.expected,c.actual,c.variance].map((v,j)=><td key={j}>{c.unit==='count'?v:money(v)}</td>)}<td><ReportStatus ok={c.ok}/></td></tr>)}</tbody></table></div>
 <h3>Exceptions</h3>{report.issues?report.checks.filter(c=>!c.ok).map(c=><details key={c.name}><summary>{c.name}</summary><p>Actual minus expected: {c.unit==='count'?c.variance:money(c.variance)}. Compare the corresponding servicer, remittance and GL reports before making adjustments.</p></details>):<p>No exceptions in the configured controls.</p>}
 {aiEnabled&&<section><h3>Ask the System</h3><form onSubmit={e=>{e.preventDefault();setAnswer(report.issues?report.checks.filter(c=>!c.ok).map(c=>c.name+': '+(c.unit==='count'?c.variance:money(c.variance))+' variance. Review principal allocation, remittance and posting dates.').join(' '):'All configured participation controls agree. Review contractual allocations separately.');}}><input aria-label="Ask about participation balancing" value={question} onChange={e=>setQuestion(e.target.value)} placeholder="Why is participation balancing out of balance?"/><button disabled={!question.trim()}>Ask</button></form>{answer&&<p>{answer}</p>}</section>}</>}
 </section>;
}
