import React,{useState} from 'react';
import {businessDay,priorBusinessDay,latestBusinessDay,localDate,ruleFor,validateSourceDates} from './business-date.mjs';
import {coreIngestion} from './core-ingestion-profiles.mjs';
export default function SourceDateSettings({config,date,onDate,onSave,canEdit,busy,core}){
 const [draft,setDraft]=useState(config),[holidayText,setHolidayText]=useState(config.holidays.join('\n')),[notice,setNotice]=useState(''),[saving,setSaving]=useState(false);
 const previous=businessDay(date,config.holidays)?priorBusinessDay(date,config.holidays):'—';
 async function save(){
  setSaving(true);setNotice('');
  try{await onSave(validateSourceDates({...draft,holidays:holidayText.split(/[\s,]+/).filter(Boolean)}));setNotice('Saved. Rescan the folder to load matching files.');}catch(e){setNotice(e.message);}finally{setSaving(false);}
 }
 return <section className="folder-settings sc-simple"><h3>Business date &amp; source files</h3>
 <label>Processing date <input type="date" value={date} disabled={busy||saving||!config.enabled} onChange={e=>{if(businessDay(e.target.value,config.holidays)){onDate(e.target.value);setNotice('Date changed. Rescan to load matching files.');}else setNotice('Choose an open business day.');}}/></label>
 <p>Previous business day: <strong>{previous}</strong> {config.enabled?'· Exact filename dates enforced':'· Date filtering not enabled'}</p>
 {config.enabled&&<button type="button" disabled={busy||saving} onClick={()=>onDate(latestBusinessDay(localDate(),config.holidays))}>Use current business day</button>}
 {canEdit&&<details><summary>Configure date rules and holidays</summary>
 <label><input type="checkbox" checked={draft.enabled} disabled={busy||saving} onChange={e=>setDraft({...draft,enabled:e.target.checked})}/> Require filename dates for daily reports</label>
 <p>Matches YYYYMMDD, YYYY-MM-DD or YYYY_MM_DD. Older and undated daily files are excluded, not substituted. Verify the naming convention before enabling.</p>
 <label>Credit union holidays (YYYY-MM-DD, one per line)<textarea rows={3} value={holidayText} disabled={busy||saving} onChange={e=>setHolidayText(e.target.value)}/></label>
 <div className="table-scroll"><table><thead><tr><th>Report</th><th>Required date</th></tr></thead><tbody>{Object.entries(coreIngestion(core).fileDefinitions).map(([role,definition])=><tr key={role}><td>{definition.label}</td><td><select disabled={busy||saving} aria-label={definition.label+' date rule'} value={ruleFor(role,draft)} onChange={e=>setDraft({...draft,roles:{...draft.roles,[role]:e.target.value}})}><option value="current">Current business day</option><option value="previous">Previous business day</option>{role==='account'&&<option value="undated">No date requirement</option>}</select></td></tr>)}</tbody></table></div>
 <button type="button" disabled={busy||saving} onClick={save}>{saving?'Saving…':'Save source date configuration'}</button></details>}
 {notice&&<p role="status">{notice}</p>}</section>;
}
