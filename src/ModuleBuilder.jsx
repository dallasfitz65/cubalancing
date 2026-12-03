import React,{useState} from 'react';
import {blankModule,moduleDefinition,readModuleFile,reconcileCustomModule} from './custom-modules.mjs';

const fields=[
 ['name','Module name','Credit Card Settlement'],
 ['sourceFile','Source CSV filename','card_settlement.csv'],
 ['glFile','GL CSV filename','card_settlement_gl.csv'],
 ['accounts','GL accounts (comma-separated)','901-0010, 901-0020'],
 ['tolerance','Allowed variance in cents','0'],
 ['question','Investigation question (optional)','Which settlement batches explain the variance?']
];

const settlementExample={
 name:'Credit Card Settlement',sourceFile:'card_settlement.csv',glFile:'card_settlement_gl.csv',
 accounts:'901-0010',tolerance:'0',question:'Which settlement batches explain the variance?'
};

export default function ModuleBuilder({unions,tenantId,onTenant,modules,ready,canEdit,onSave}){
 const [selected,setSelected]=useState(null);
 const [draft,setDraft]=useState(blankModule);
 const [source,setSource]=useState(null),[gl,setGL]=useState(null);
 const [expected,setExpected]=useState('pass'),[proofs,setProofs]=useState({});
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const active=modules.find(m=>m.id===selected);
 function select(id){
  setSelected(id);setDraft(modules.find(m=>m.id===id)?.draft||blankModule);
  setSource(null);setGL(null);setProofs({});setMessage('');
 }
 async function test(){
  setBusy(true);setMessage('');
  try{
   const config=moduleDefinition(draft);
   const result=reconcileCustomModule(config,await readModuleFile(source,config.sourceFile),await readModuleFile(gl,config.glFile));
   const outcome=result.ok?'pass':'fail';
   const matched=expected===outcome;
   if(matched)setProofs(p=>({...p,[outcome]:true}));
   setMessage((matched?'Expected result confirmed. ':'Unexpected result. ')+outcome.toUpperCase()+' with '+result.difference+' cents difference.');
  }catch(e){setMessage(e.message);}finally{setBusy(false);}
 }
 async function save(action){
  setBusy(true);setMessage('');
  try{
   const definition=action==='toggle'?active.draft:moduleDefinition(draft);
   const id=selected||'custom-'+crypto.randomUUID().replaceAll('-','');
   const module={id,draft:definition,published:active?.published||null,enabled:active?.enabled||false};
   if(action==='publish'){module.published={...definition,version:(module.published?.version||0)+1};module.enabled=true;}
   if(action==='toggle')module.enabled=!module.enabled;
   await onSave(active?modules.map(m=>m.id===id?module:m):[...modules,module]);
   setSelected(id);
   setMessage(action==='publish'?'Published version '+module.published.version+'.':action==='toggle'?(module.enabled?'Module enabled.':'Module disabled.'):'Draft saved.');
  }catch(e){setMessage(e.message);}finally{setBusy(false);}
 }
 return <section className="folder-settings" aria-label="Module Builder">
  <h2>Module Builder</h2>
  <label>Credit union <select value={tenantId} disabled={busy} onChange={e=>onTenant(e.target.value)}>{unions.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
  <p>Configure an XP2 module that compares a source total with selected GL accounts. Files are read in this browser.</p>
  <p>Source headers <code>date,amount_cents</code>. GL headers <code>date,account,balance_cents</code>. Use one business date and signed whole cents.</p>
  {!ready?<p>Loading credit union settings…</p>:!canEdit?<p>Choose an XP2 credit union where you have administrator access.</p>:<>
  <label>Module <select value={selected||''} disabled={busy} onChange={e=>select(e.target.value||null)}><option value="">New module</option>{modules.map(m=><option key={m.id} value={m.id}>{m.draft.name}</option>)}</select></label>
  {!selected&&<button type="button" disabled={busy} onClick={()=>{setDraft(settlementExample);setProofs({});setMessage('Credit Card Settlement example loaded. Replace the sample GL account with the approved account for this credit union.');}}>Use Credit Card Settlement example</button>}
  {active?.published&&<p>Published v{active.published.version} · {active.enabled?'Enabled':'Disabled'}</p>}
  <fieldset disabled={busy} className="ai-provider-connection-fields"><legend>Module configuration</legend>
   {fields.map(([key,label,placeholder])=><label key={key}>{label}<input value={draft[key]} placeholder={placeholder} onChange={e=>{setDraft({...draft,[key]:e.target.value});setProofs({});}} maxLength={300}/></label>)}
  </fieldset>
  <fieldset disabled={busy} className="ai-provider-connection-fields"><legend>Test sample files</legend>
   <label>Sample source CSV <input type="file" accept=".csv" onChange={e=>setSource(e.target.files[0])}/></label>
   <label>Sample GL CSV <input type="file" accept=".csv" onChange={e=>setGL(e.target.files[0])}/></label>
   <label>Expected result <select value={expected} onChange={e=>setExpected(e.target.value)}><option value="pass">Pass</option><option value="fail">Fail</option></select></label>
   <button type="button" onClick={test}>Test sample</button>
   <p>Sample results confirmed: {proofs.pass?'PASS ✓':'PASS pending'} · {proofs.fail?'FAIL ✓':'FAIL pending'}</p>
  </fieldset>
  <button type="button" disabled={busy} onClick={()=>save('draft')}>Save draft</button>{' '}
  <button type="button" className="primary" disabled={busy||!proofs.pass||!proofs.fail} onClick={()=>save('publish')}>Publish and enable</button>{' '}
  {active?.published&&<button type="button" disabled={busy} onClick={()=>save('toggle')}>{active.enabled?'Disable':'Enable'} module</button>}
  {message&&<p role="status">{message}</p>}
  </>}
 </section>;
}
