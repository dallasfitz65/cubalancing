import React,{useEffect,useState} from 'react';
const sections=['Shares, Loans and Cash','Share Drafts','EFT','ATM Balancing','ACH','Credit Card Balancing','Loan Participation','Mortgage Servicing','Settings / Login','Balancing History / PDF','Other'];
async function request(body){
 const res=await fetch('/api/support',{method:body?'POST':'GET',credentials:'same-origin',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});
 const data=await res.json();if(!res.ok)throw Error(data.error||'Support request failed');return data;
}
export default function Support({account,creditUnion,tenantId}){
 const [email,setEmail]=useState(''),[module,setModule]=useState(sections[0]),[description,setDescription]=useState('');
 const [confirmed,setConfirmed]=useState(false),[submitting,setSubmitting]=useState(false),[status,setStatus]=useState(null),[tickets,setTickets]=useState([]),[queueError,setQueueError]=useState('');
 async function reload(){try{const data=await request();setTickets(data.tickets);setQueueError('');}catch(e){setQueueError(e.message);}}
 useEffect(()=>{if(account?.isPlatformOwner===true)reload();},[account?.id]);
 async function submit(event){
  event.preventDefault();if(!confirmed||!tenantId||submitting)return;setStatus(null);setSubmitting(true);
  try{const data=await request({tenantId,email:email.trim(),section:module,description:description.trim(),confirmed:true});
   setStatus({ok:true,text:'Support ticket '+data.id+' recorded. Email notification is not configured.'});setDescription('');setConfirmed(false);
   if(account?.isPlatformOwner===true)await reload();
  }catch(e){setStatus({ok:false,text:'Support request was NOT submitted: '+e.message+'. Your description is retained.'});}
  finally{setSubmitting(false);}
 }
 return <section className="folder-settings abacus-support" aria-label="ABACUS Support">
  <h2>Submit a Support Request</h2>
  <p className="abacus-support-warning"><strong>Data protection:</strong> Support text and contact details are transmitted to the support database. Never include member names, account numbers, balances, credentials or source data. File and screenshot uploads are disabled.</p>
  <form onSubmit={submit}>
   <div className="abacus-support-fields"><label>Credit Union<input readOnly value={creditUnion||'Not selected'}/></label><label>Username<input readOnly value={account?.username||''}/></label><label>Your Email *<input required type="email" maxLength={254} autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Balancing Section<select value={module} onChange={e=>setModule(e.target.value)}>{sections.map(s=><option key={s}>{s}</option>)}</select></label></div>
   <label className="abacus-support-block">Describe the Problem *<textarea required minLength={10} maxLength={4000} rows={7} value={description} onChange={e=>setDescription(e.target.value)}/></label>
   <label className="abacus-support-confirm"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> I confirm this request contains no sensitive credit union or member data.</label>
   {status&&<p role="status" className={status.ok?'abacus-support-success':'error'}>{status.text}</p>}
   <button className="primary" type="submit" disabled={submitting||!confirmed||!tenantId}>{submitting?'Submitting…':'Submit Support Request'}</button>
  </form>
  {account?.isPlatformOwner===true&&<section aria-label="Support ticket queue"><h2>Support tickets</h2><button type="button" onClick={reload}>Refresh tickets</button>{queueError&&<p role="alert">{queueError}</p>}{tickets.map(t=><article key={t.id}><h3>Ticket {t.id} — {t.section}</h3><p>{t.credit_union_name} · {t.username} · {t.email} (unverified contact email)</p><p>{t.description}</p><small>{new Date(t.created_at).toLocaleString()}</small></article>)}</section>}
 </section>;
}
