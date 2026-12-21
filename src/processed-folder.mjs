import {identifyCoreFile} from './core-ingestion-profiles.mjs';
import {ruleFor,matchesSourceDate} from './business-date.mjs';

export function eligibleProcessedName(name,core,date,config){
 if(!config.enabled)return false;
 const item=identifyCoreFile({name},core);
 return item.status==='identified'&&ruleFor(item.role,config)==='previous'&&matchesSourceDate(name,item.role,date,config);
}
export async function assertDistinctDirectory(candidate,...others){
 for(const other of others.filter(Boolean)){
  if(await candidate.isSameEntry(other)||await candidate.resolve(other)!==null||await other.resolve(candidate)!==null)
   throw Error('Choose separate, non-overlapping Input, Processed and Output folders.');
 }
}
