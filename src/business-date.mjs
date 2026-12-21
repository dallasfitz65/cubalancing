// Date-only arithmetic in UTC avoids DST and workstation timezone offsets.
import {coreIngestion} from './core-ingestion-profiles.mjs';
const DAY=86400000;
export const dateKey=d=>d.toISOString().slice(0,10);
export function validDate(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<'1900-01-01'||value>'2199-12-31')return false;
 const d=new Date(value+'T00:00:00Z');return Number.isFinite(+d)&&dateKey(d)===value;
}
export function localDate(now=new Date()){return [now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');}
export function businessDay(date,holidays=[]){if(!validDate(date))return false;const weekday=new Date(date+'T00:00:00Z').getUTCDay();return weekday!==0&&weekday!==6&&!holidays.includes(date);}
export function priorBusinessDay(date,holidays=[]){if(!validDate(date))throw Error('Invalid business date');let d=new Date(date+'T00:00:00Z');do{d=new Date(+d-DAY);}while(!businessDay(dateKey(d),holidays)&&dateKey(d)>='1900-01-01');if(!businessDay(dateKey(d),holidays))throw Error('Business date is outside supported range');return dateKey(d);}
export function latestBusinessDay(date,holidays=[]){return businessDay(date,holidays)?date:priorBusinessDay(date,holidays);}
export const DEFAULT_SOURCE_DATES={enabled:false,holidays:[],roles:{}};
export function validateSourceDates(value){
 if(!value||typeof value!=='object'||typeof value.enabled!=='boolean'||!Array.isArray(value.holidays)||value.holidays.length>366||!value.holidays.every(validDate)||!value.roles||typeof value.roles!=='object'||Array.isArray(value.roles))throw Error('Invalid business date configuration');
 const roles={};
 for(const [role,rule] of Object.entries(value.roles)){if(!Object.hasOwn(coreIngestion('xp2').fileDefinitions,role)||!['current','previous','undated'].includes(rule)||rule==='undated'&&role!=='account')throw Error('Invalid source date rule');roles[role]=rule;}
 return {enabled:value.enabled,holidays:[...new Set(value.holidays)].sort(),roles};
}
export function filenameDate(name){
 const tokens=[...String(name).matchAll(/(?<!\d)(\d{4})([-_]?)(\d{2})\2(\d{2})(?!\d)/g)].map(m=>m[1]+'-'+m[3]+'-'+m[4]);
 return tokens.length===1&&validDate(tokens[0])?tokens[0]:null;
}
export function ruleFor(role,config){return config.roles[role]||(role==='account'?'undated':'current');}
export function matchesSourceDate(name,role,date,config){
 if(!config.enabled)return true;
 if(!role||!businessDay(date,config.holidays))return false;
 const rule=ruleFor(role,config);
 if(rule==='undated')return true;
 return filenameDate(name)===(rule==='previous'?priorBusinessDay(date,config.holidays):date);
}
// Filter names before file contents are accessed, using the same role recognition as the scanner.
import {identifyCoreFile} from './core-ingestion-profiles.mjs';
export function eligibleSourceName(name,core,date,config){
 if(!config.enabled)return true;
 const item=identifyCoreFile({name},core);
 return item.status==='identified'&&matchesSourceDate(name,item.role,date,config);
}
export function selectDateCandidates(files,core,date,config){return Array.from(files||[]).filter(f=>eligibleSourceName(f.name,core,date,config));}
