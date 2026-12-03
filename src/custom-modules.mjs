import {parseMappingCSV} from './mapping-csv.mjs';

export const customModuleId=/^custom-[a-f0-9]{32}$/;
export const blankModule={name:'',sourceFile:'',glFile:'',accounts:'',tolerance:'0',question:''};
const filename=/^[a-z0-9][a-z0-9 _.-]{0,91}\.csv$/i;

export function moduleDefinition(raw){
 const {name,sourceFile,glFile,accounts,tolerance,question}=Object.fromEntries(
  Object.keys(blankModule).map(k=>[k,typeof raw?.[k]==='string'?raw[k].trim():''])
 );
 const codes=accounts.split(',').map(a=>a.trim());
 if(!name||name.length>80||!filename.test(sourceFile)||!filename.test(glFile)||sourceFile.toLowerCase()===glFile.toLowerCase()||
    codes.length>25||codes.some(a=>!/^[A-Za-z0-9_-]{1,24}$/.test(a))||new Set(codes).size!==codes.length||
    !/^\d{1,9}$/.test(tolerance)||question.length>300)throw Error('Enter a name, two distinct CSV filenames, unique GL accounts, and a whole-cent tolerance.');
 return {name,sourceFile,glFile,accounts:codes.join(', '),tolerance:String(Number(tolerance)),question};
}
export function validateCustomModules(input){
 if(!Array.isArray(input)||input.length>10)throw Error('A credit union can configure up to 10 custom modules.');
 const ids=new Set();
 return input.map(({id,draft,published,enabled})=>{
  if(!customModuleId.test(id)||ids.has(id)||typeof enabled!=='boolean'||(enabled&&!published)||!draft||
     (published&&(!Number.isSafeInteger(published.version)||published.version<1)))throw Error('Invalid module configuration.');
  ids.add(id);
  return {id,draft:moduleDefinition(draft),published:published?{...moduleDefinition(published),version:published.version}:null,enabled};
 });
}
export const availableCustomModules=(modules,core)=>core==='xp2'?modules.filter(m=>m.enabled&&m.published):[];

function rows(text,header){
 const columns=header.split(',');
 const [actual,...data]=parseMappingCSV(text,columns.length);
 if(actual.join(',')!==header||!data.length)throw Error('Expected CSV header '+header+' and at least one data row.');
 return data;
}
function cents(raw){
 const n=Number(raw);
 if(!/^-?\d+$/.test(raw)||!Number.isSafeInteger(n))throw Error('Expected whole cents within the supported range.');
 return n;
}
function sum(values){
 return cents(String(values.reduce((total,n)=>total+BigInt(n),0n)));
}
export function reconcileCustomModule(definition,source,gl){
 const def=moduleDefinition(definition);
 if(!source||!gl)throw Error('Both the source and GL CSV files are required.');
 const sourceRows=rows(source,'date,amount_cents');
 const glRows=rows(gl,'date,account,balance_cents');
 const date=sourceRows[0][0];
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||
    new Date(date).toISOString().slice(0,10)!==date||
    [...sourceRows,...glRows].some(([d])=>d!==date))throw Error('Both files must contain the same valid business date.');
 const amounts=new Map();
 for(const [,account,amount] of glRows){
  if(!/^[A-Za-z0-9_-]{1,24}$/.test(account)||amounts.has(account))throw Error('GL rows require unique, valid account codes.');
  amounts.set(account,cents(amount));
 }
 const accounts=def.accounts.split(', ');
 const missing=accounts.filter(account=>!amounts.has(account));
 if(missing.length)throw Error('Missing configured GL accounts: '+missing.join(', '));
 const sourceTotal=sum(sourceRows.map(([,amount])=>cents(amount)));
 const glTotal=sum(accounts.map(account=>amounts.get(account)));
 const difference=sum([sourceTotal,-glTotal]);
 return {date,sourceTotal,glTotal,difference,tolerance:Number(def.tolerance),ok:Math.abs(difference)<=Number(def.tolerance)};
}
export async function readModuleFile(file,expected){
 if(!file)throw Error('Select '+expected+'.');
 if(file.name.toLowerCase()!==expected.toLowerCase())throw Error('Expected '+expected+'.');
 if(!file.size||file.size>5*1024*1024)throw Error('Select a nonempty CSV no larger than 5 MB.');
 return new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
}
