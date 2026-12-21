import React from 'react';
import {coreIngestion} from './core-ingestion-profiles.mjs';
import {MODULES} from './module-registry.mjs';
import {ruleFor,priorBusinessDay,businessDay} from './business-date.mjs';
export default function SourceFileMapping({core,enabledModules,config,date,files,candidates}){
 const profile=coreIngestion(core);
 const groups=MODULES.filter(m=>enabledModules.includes(m.id)&&profile.roles[m.id]?.length);
 const prior=businessDay(date,config.holidays)?priorBusinessDay(date,config.holidays):'—';
 return <section className="folder-settings sc-simple" aria-label="Source file mapping">
  <h3>Source File Mapping</h3>
  {!profile.adapter?<p>{profile.note}</p>:<>
   <p>Report definitions for the enabled balancing types; filename recognition is separate from GL/account matching and content validation.</p>
   <div className="table-scroll"><table><thead><tr><th>Balancing type</th><th>Source report</th><th>Role / format</th><th>Expected date</th><th>Matched source file</th></tr></thead><tbody>{groups.flatMap(m=>profile.roles[m.id].map((role,index)=>{
    const def=profile.fileDefinitions[role],rule=ruleFor(role,config),matches=candidates.filter(c=>c.role===role);
    return <tr key={m.id+':'+role}><td>{index===0?m.label:''}</td><td>{def.label}</td><td>{role.toUpperCase()} · {def.extensions.map(x=>x.toUpperCase()).join(' / ')}</td><td>{!config.enabled?'Not enforced':rule==='previous'?prior:rule==='undated'?'Not required':date}</td><td>{matches.length>1?<strong>Duplicate — review</strong>:files[role]?.name||matches[0]?.file.name||'Not loaded'}</td></tr>;
   }))}</tbody></table></div>
   {!groups.length&&<p>No supported modules are enabled.</p>}
  </>}
 </section>;
}
