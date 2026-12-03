import React,{useState} from 'react';
import {readModuleFile,reconcileCustomModule} from './custom-modules.mjs';
import {tenantAPI} from './tenant-api.mjs';
import {PDFDocument,StandardFonts} from 'pdf-lib';

const dollars=cents=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100);
const fingerprint=async(file,role)=>({role,sha256:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),v=>v.toString(16).padStart(2,'0')).join('')});
const ascii=value=>String(value).replace(/[^\x20-\x7e]/g,'?');

export default function CustomModuleWorkspace({module,tenantId,tenantName,candidates,outputFolder,canRun,aiEnabled,result,onResult,onBack}){
 const [manual,setManual]=useState({});
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[answer,setAnswer]=useState('');
 const def=module.published;
 const matches=name=>candidates.filter(c=>c.file.name.toLowerCase()===name.toLowerCase());
 const sourceMatches=matches(def.sourceFile),glMatches=matches(def.glFile);
 const source=manual.source||(sourceMatches.length===1?sourceMatches[0].file:null);
 const gl=manual.gl||(glMatches.length===1?glMatches[0].file:null);
 async function run(){
  setBusy(true);setError('');setAnswer('');
  try{
   const next=reconcileCustomModule(def,await readModuleFile(source,def.sourceFile),await readModuleFile(gl,def.glFile));
   const id=crypto.randomUUID(),runAt=new Date().toISOString();
   const sourceHashes=await Promise.all([fingerprint(source,'module_source'),fingerprint(gl,'module_gl')]);
   await tenantAPI('save-run',{tenantId,body:{run:{id,workspace:module.id,mode:'real',status:next.ok?'balanced':'exceptions',checkCount:1,issueCount:next.ok?0:1,unmappedCount:0,sourceCount:2,sourceHashes,ruleVersion:String(def.version)}}});
   onResult({...next,id,runAt,version:def.version});
  }catch(e){setError(e.message);}finally{setBusy(false);}
 }
 async function savePdf(){
  setBusy(true);setError('');
  try{
   if(!outputFolder)throw Error('Choose an output folder in Settings.');
   if(typeof outputFolder.requestPermission==='function'&&await outputFolder.requestPermission({mode:'readwrite'})!=='granted')
    throw Error('Output folder write permission is required.');
   const pdf=await PDFDocument.create(),page=pdf.addPage(),font=await pdf.embedFont(StandardFonts.Helvetica);
   const lines=['ABACUS Reconciliation',tenantName,def.name,'Module '+module.id+' / version '+result.version,
    'Business date '+result.date,'Run '+result.runAt,'Run ID '+result.id,'Status '+(result.ok?'PASS':'FAIL'),
    'Source '+dollars(result.sourceTotal),'GL '+dollars(result.glTotal),'Difference '+dollars(result.difference),
    'Tolerance '+dollars(result.tolerance),'GL accounts '+def.accounts];
   let y=page.getHeight()-52;
   for(const line of lines){
    const parts=ascii(line).match(/.{1,75}/g)||[''];
    for(const part of parts){page.drawText(part,{x:45,y,size:11,font});y-=17;}
   }
   const bytes=await pdf.save();
   const handle=await outputFolder.getFileHandle('ABACUS-'+module.id+'-'+result.id+'.pdf',{create:true});
   const writer=await handle.createWritable();
   try{await writer.write(bytes);await writer.close();}catch(e){await writer.abort().catch(()=>{});throw e;}
   setAnswer('Balancing report saved to '+outputFolder.name+'.');
  }catch(e){setError(e.message);}finally{setBusy(false);}
 }
 return <section className="folder-settings">
  <button type="button" onClick={onBack}>← Back to Dashboard</button>
  <h2>{def.name}</h2><p>Rule version {def.version}</p>
  {[[ 'source','Source CSV',source,sourceMatches,def.sourceFile],['gl','GL CSV',gl,glMatches,def.glFile]].map(([key,label,file,found,name])=><p key={key}><label>{label} · {file?.name||(found.length>1?'Multiple matches. Choose '+name:'Expected '+name)} <input type="file" accept=".csv" disabled={busy||!canRun} onChange={e=>{setManual(p=>({...p,[key]:e.target.files[0]}));setAnswer('');}}/></label></p>)}
  <button type="button" className="primary" disabled={busy||!canRun||!source||!gl} onClick={run}>Run balancing</button>
  {error&&<p role="alert">{error}</p>}
  {result&&<><h3>{result.ok?'PASS':'FAIL'} · {result.date}</h3>
   <p>Source total {dollars(result.sourceTotal)} · GL total {dollars(result.glTotal)} · Difference {dollars(result.difference)} · Tolerance {dollars(result.tolerance)}</p>
   <button type="button" disabled={busy||!outputFolder} onClick={savePdf}>Save balancing PDF</button>
   {aiEnabled&&def.question&&<button type="button" onClick={()=>setAnswer((result.ok?'The difference is within tolerance. ':'The difference exceeds tolerance. ')+'Compare '+def.sourceFile+' with GL accounts '+def.accounts+' for '+result.date+'. The configured rule compares totals, so batch attribution requires the underlying settlement detail.')}>{def.question}</button>}
  </>}
  {answer&&<p role="status">{answer}</p>}
 </section>;
}
