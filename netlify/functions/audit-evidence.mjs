import {createHash} from 'node:crypto';
import {PDFDocument,StandardFonts} from 'pdf-lib';
const hash=x=>createHash('sha256').update(x).digest('hex');
const reply=(x,status=200)=>Response.json(x,{status,headers:{'Cache-Control':'no-store'}});
const validId=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(x);
const short=(v,n)=>typeof v==='string'&&v.length>0&&v.length<=n&&!/[\x00-\x1f\x7f]/.test(v);
const cents=v=>v===null||Number.isSafeInteger(v);
const roles=new Set(['gl','svst','lnst','cobd']);
export function validateEvidence(run){
 const e=run.evidence;
 if(run.mode!=='real'||!e||!Array.isArray(e.rows)||!e.rows.length||e.rows.length>2000||e.rows.length!==run.checkCount)throw Error('Invalid GL evidence rows');
 const seen=new Set();
 const rows=e.rows.map(r=>{
  if(!r||!/^\d{3}-\d{4}$/.test(r.gl)||!short(r.description,255)||!['shares','certs','loans','cash'].includes(r.section)||seen.has(r.gl)||!cents(r.sourceCents)||!cents(r.glCents))throw Error('Invalid or duplicate GL evidence');
  seen.add(r.gl);const varianceCents=r.sourceCents===null||r.glCents===null?null:r.sourceCents-r.glCents;
  if(!cents(varianceCents))throw Error('Variance exceeds precision');
  return {gl:r.gl,description:r.description,section:r.section,sourceCents:r.sourceCents,glCents:r.glCents,varianceCents,ok:varianceCents===0};
 });
 if((run.unmappedCount?'partial':rows.some(r=>!r.ok)?'exceptions':'balanced')!==run.status)throw Error('Evidence status disagrees with summary');
 if(rows.filter(r=>!r.ok).length!==run.issueCount)throw Error('Evidence totals disagree with summary');
 if(!Array.isArray(e.files)||e.files.length!==run.sourceCount||new Set(e.files.map(f=>f.role)).size!==e.files.length||!e.files.every(f=>roles.has(f.role)&&short(f.name,255)&&Number.isSafeInteger(f.size)&&f.size>0&&f.size<=10485760&&run.sourceHashes.some(h=>h.role===f.role&&h.sha256===f.sha256)))throw Error('Invalid source evidence');
 if(!e.mapping||!short(e.mapping.name,255)||!short(e.mapping.version,100)||!Number.isSafeInteger(e.mapping.dbVersion)||e.mapping.dbVersion<0||!Array.isArray(e.mapping.entries)||e.mapping.entries.length>2000||!['natural','credit-negative','reverse-all'].includes(e.sign))throw Error('Invalid mapping evidence');
 const mappingEntries=e.mapping.entries.map(r=>{if(!r||!/^\d{3}-\d{4}$/.test(r.gl)||!short(r.description,255)||!short(r.code,255)||!['SVST','LNST','COBD'].includes(r.source)||!['shares','certs','loans','cash'].includes(r.section))throw Error('Invalid mapping row');return {gl:r.gl,description:r.description,code:r.code,source:r.source,section:r.section};});
 if(!Array.isArray(e.unmapped)||e.unmapped.length!==run.unmappedCount||e.unmapped.length>2000||!e.unmapped.every(r=>['SVST','LNST','COBD'].includes(r.source)&&short(r.code,255)&&Number.isSafeInteger(r.cents)))throw Error('Invalid unmapped evidence');
 return {rows,files:e.files.map(({role,name,size,sha256})=>({role,name,size,sha256})),mapping:{name:e.mapping.name,version:e.mapping.version,dbVersion:e.mapping.dbVersion,sha256:hash(JSON.stringify(mappingEntries)),entries:mappingEntries},sign:e.sign,unmapped:e.unmapped.map(({source,code,cents})=>({source,code,cents})),financialStatus:e.unmapped.length?'partial':rows.some(r=>!r.ok)?'exceptions':'balanced'};
}
export async function saveEvidence(client,id,user,runId,evidence){
 const serialized=JSON.stringify(evidence);
 await client.query('INSERT INTO abacus_run_evidence(run_id,credit_union_id,prepared_by,preparer_name,evidence,evidence_sha256) VALUES($1,$2,$3,$4,$5::jsonb,$6)',[runId,id,user.id,user.username,serialized,hash(serialized)]);
}
const clean=v=>String(v??'').replace(/[^\x20-\x7e]/g,'?');
const money=v=>v===null?'MISSING':(v/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
export async function makeApprovedPdf(record,review,unionName){
 const pdf=await PDFDocument.create(),font=await pdf.embedFont(StandardFonts.Helvetica);
 let page,y;const open=()=>{page=pdf.addPage([612,792]);y=750;};open();
 function line(v){let s=clean(v);do{if(y<45)open();let n=s.length;while(n>1&&font.widthOfTextAtSize(s.slice(0,n),10)>530)n--;page.drawText(s.slice(0,n),{x:40,y,size:10,font});y-=15;s=s.slice(n);}while(s.length);}
 const e=record.evidence;
 for(const v of ['ABACUS | APPROVED RECONCILIATION EVIDENCE',unionName,'Run: '+record.run_id,'Business date: '+String(record.business_date).slice(0,10),'Stored: '+new Date(record.created_at).toISOString(),'Prepared by: '+record.preparer_name+' ('+record.prepared_by+')','Reviewed by: '+review.reviewer_name+' ('+review.reviewed_by+')','Approval timestamp: '+review.reviewed_at,'Review comment: '+review.comment,'Financial status: '+e.financialStatus.toUpperCase(),'Approval does not resolve financial exceptions.','Evidence SHA-256: '+record.evidence_sha256,'Mapping: '+e.mapping.name+' | DB version '+e.mapping.dbVersion+' | '+e.mapping.version,'Mapping SHA-256: '+e.mapping.sha256,'GL sign convention: '+e.sign,'GL ACCOUNT RESULTS'])line(v);
 for(const r of e.rows){line(r.gl+' | '+r.description+' | '+(r.ok?'PASS':'FAIL'));line('Source '+money(r.sourceCents)+' | GL '+money(r.glCents)+' | Variance '+money(r.varianceCents));if(!r.ok)line('Explanation: '+record.explanations[r.gl]);}
 for(const r of e.unmapped)line('Unmapped '+r.source+' '+r.code+' '+money(r.cents)+' | '+record.explanations['unmapped:'+r.source+':'+r.code]);
 line('SOURCE FILE REGISTER');for(const f of e.files){line(f.role+' | '+f.name+' | '+f.size+' bytes');line('SHA-256: '+f.sha256);}
 line('Source balances are browser-calculated; reviewer attests to this submitted evidence, not independently recomputed source files.');
 return Buffer.from(await pdf.save());
}
export function requiredExplanations(e){return [...e.rows.filter(r=>!r.ok).map(r=>r.gl),...e.unmapped.map(r=>'unmapped:'+r.source+':'+r.code)];}
export function checkSubmission(e,input){
 const d=input.businessDate;
 if(typeof d!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d)throw Error('Valid business date required');
 const keys=requiredExplanations(e),notes=input.explanations;
 if(!notes||typeof notes!=='object'||Array.isArray(notes)||Object.keys(notes).some(k=>!keys.includes(k))||keys.some(k=>!short(notes[k]?.trim(),1000)))throw Error('Every exception and unmapped item requires an explanation (1–1000 characters)');
 return Object.fromEntries(keys.map(k=>[k,notes[k].trim()]));
}
export async function handleAudit({client,req,url,op,incoming,id,user,role}){
 if(op==='audit-list'&&req.method==='GET'){
  const r=await client.query("SELECT e.run_id,e.prepared_by,e.preparer_name,e.created_at,e.evidence->>'financialStatus' AS financial_status,s.business_date,s.submitted_at,v.decision,v.reviewer_name,v.reviewed_at FROM abacus_run_evidence e LEFT JOIN abacus_run_submissions s USING(run_id) LEFT JOIN abacus_run_reviews v USING(run_id) WHERE e.credit_union_id=$1 ORDER BY e.created_at DESC LIMIT 100",[id]);return reply({runs:r.rows});
 }
 const runId=req.method==='GET'?url.searchParams.get('runId'):incoming?.runId;
 if(!validId(runId))return reply({error:'Invalid run ID'},400);
 const q=await client.query('SELECT e.*,s.business_date::text AS business_date,s.explanations,s.submitted_at,v.decision,v.reviewer_name,v.reviewed_at,v.comment,v.pdf_sha256 FROM abacus_run_evidence e LEFT JOIN abacus_run_submissions s USING(run_id) LEFT JOIN abacus_run_reviews v USING(run_id) WHERE e.run_id=$1 AND e.credit_union_id=$2',[runId,id]);
 const record=q.rows[0];if(!record)return reply({error:'Run not found'},404);
 if(op==='audit-detail'&&req.method==='GET')return reply({record});
 if(op==='audit-pdf'&&req.method==='GET'){
  const p=await client.query("SELECT pdf_base64,pdf_sha256 FROM abacus_run_reviews WHERE run_id=$1 AND credit_union_id=$2 AND decision='approved'",[runId,id]);
  if(!p.rows.length)return reply({error:'Approved PDF unavailable'},404);
  const bytes=Buffer.from(p.rows[0].pdf_base64,'base64');if(hash(bytes)!==p.rows[0].pdf_sha256)return reply({error:'Archive integrity check failed'},503);
  return new Response(bytes,{headers:{'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="ABACUS-'+runId+'.pdf"','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
 }
 if(op==='audit-submit'&&req.method==='POST'){
  if(String(record.prepared_by)!==String(user.id)||!['admin','reconciler'].includes(role))return reply({error:'Preparer access required'},403);
  if(record.submitted_at)return reply({error:'Already submitted'},409);
  let notes;try{notes=checkSubmission(record.evidence,incoming);}catch(e){return reply({error:e.message},400);}
  const r=await client.query('INSERT INTO abacus_run_submissions(run_id,credit_union_id,submitted_by,business_date,explanations) VALUES($1,$2,$3,$4,$5::jsonb) ON CONFLICT DO NOTHING RETURNING run_id',[runId,id,user.id,incoming.businessDate,JSON.stringify(notes)]);
  return r.rows.length?reply({ok:true},201):reply({error:'Already submitted'},409);
 }
 if(op==='audit-review'&&req.method==='POST'){
  if(!['admin','reviewer'].includes(role)||String(record.prepared_by)===String(user.id))return reply({error:'Independent credit union reviewer required'},403);
  if(!record.submitted_at||record.decision)return reply({error:'Run not pending review'},409);
  if(!['approved','returned'].includes(incoming.decision)||!short(incoming.comment?.trim(),1000))return reply({error:'Decision and review comment required'},400);
  const clock=await client.query('SELECT now() AS reviewed_at');
  const review={reviewed_by:user.id,reviewer_name:user.username,decision:incoming.decision,comment:incoming.comment.trim(),reviewed_at:new Date(clock.rows[0].reviewed_at).toISOString()};
  const cu=await client.query('SELECT name FROM abacus_credit_unions WHERE id=$1',[id]);
  if(!cu.rows.length)return reply({error:'Credit union unavailable'},403);
  const pdf=review.decision==='approved'?await makeApprovedPdf(record,review,cu.rows[0].name):null;
  const r=await client.query('INSERT INTO abacus_run_reviews(run_id,credit_union_id,reviewed_by,reviewer_name,decision,comment,reviewed_at,pdf_base64,pdf_sha256) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT DO NOTHING RETURNING run_id',[runId,id,user.id,user.username,review.decision,review.comment,review.reviewed_at,pdf?.toString('base64')??null,pdf?hash(pdf):null]);
  return r.rows.length?reply({ok:true},201):reply({error:'Already reviewed'},409);
 }
 return reply({error:'Unknown audit operation'},404);
}
