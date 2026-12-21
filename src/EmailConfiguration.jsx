import React,{useEffect,useState} from 'react';
import {tenantAPI} from './tenant-api.mjs';
export default function EmailConfiguration(){
 const [config,setConfig]=useState(null),[status,setStatus]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{let active=true;tenantAPI('mail-status').then(r=>{if(active)setConfig(r);}).catch(e=>{if(active)setStatus(e.message);});return()=>{active=false;};},[]);
 async function test(action){setBusy(true);setStatus('Testing SMTP…');try{const r=await tenantAPI('mail-test',{body:{action}});setStatus(r.message);}catch(e){setStatus(e.message);}finally{setBusy(false);}}
 return <section className="pc-panel"><h2>Email Configuration</h2><p>Server-side SMTP settings. Credentials are managed on the application server and never displayed here.</p>{config?.configured?<><p>Server: {config.host}:{config.port} · TLS required</p><p>Sender: {config.from}</p><button disabled={busy} onClick={()=>test('verify')}>Test Connection</button> <button disabled={busy} onClick={()=>test('send')}>Send Test Email</button><p>Allow 60 seconds between tests. A successful SMTP acceptance does not guarantee inbox delivery.</p></>:<p>{config?'SMTP configuration incomplete.':'Checking configuration…'}</p>}<p role="status">{status}</p></section>;
}
