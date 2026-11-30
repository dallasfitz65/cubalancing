import {buildBalancingOverview} from './balancing-overview.mjs';
const money=v=>Number.isSafeInteger(v)?(v/100).toLocaleString('en-US',{style:'currency',currency:'USD'}):'—';
const amount=c=>c.unit==='count'?String(c.variance??'—'):money(c.variance);
const list=v=>Array.isArray(v)?v:[];
const failed=c=>c.ok===false||c.status==='exception';
export function buildExceptionRegister(results,enabledModules){
 const {result,draftResult,eftResult,atmResult,achResult,cardResult,participationResult,mortgageResult,unmapped}=results;
 const detail={};
 detail['shares-loans']=list(result?.sections).flatMap(s=>list(s.rows).filter(r=>r.executed&&!r.branchOnly&&r.ok!==true).map(r=>({label:'GL '+r.gl+' — '+r.desc,variance:String(r.var??'—')})));
 const missing=list(unmapped).length?unmapped:list(result?.unmapped);
 for(const r of missing)detail['shares-loans'].push({label:'Unmapped '+r.source+' '+r.code,variance:money(r.cents)});
 detail.drafts=list(draftResult?.checks).filter(failed).map(c=>({label:c.label||c.name||'Share Draft control',variance:amount(c)}));
 if(draftResult?.summary?.G&& !detail.drafts.length)detail.drafts.push({label:'Share Draft net difference',variance:money(draftResult.summary.G)});
 detail.eft=[...list(eftResult?.issues).map(()=>({label:'Source validation issue — open EFT for details',variance:'—'})),...list(eftResult?.controls).filter(failed).map(c=>({label:c.label||'EFT control',variance:amount(c)}))];
 for(const [id,r] of [['atm',atmResult],['credit-cards',cardResult],['loan-participations',participationResult],['mortgage-servicing',mortgageResult]])detail[id]=list(r?.checks).filter(c=>c.ok!==true).map(c=>({label:c.name||'Reconciliation control',variance:amount(c)}));
 detail.ach=list(achResult?.checks).filter(c=>c.ok!==true).map(c=>({label:[c.date,c.direction].filter(Boolean).join(' — ')||'ACH control',variance:'Posting '+money(c.postingVariance)+' / Settlement '+money(c.settlementVariance)+' / GL '+money(c.glVariance)}));
 for(const r of list(achResult?.unmatched))detail.ach.push({label:'Unmatched ACH records ('+(r.count??'?')+') — open ACH for details',variance:'—'});
 return buildBalancingOverview(results).filter(c=>enabledModules.includes(c.id)).map(c=>({...c,exceptions:detail[c.id]||[],synthetic:c.id==='credit-cards'?!!cardResult?.synthetic:c.id==='loan-participations'||c.id==='mortgage-servicing'}));
}
