// Platform counts customer users separately from global administrators.
export function institutionMembers(users,id){
 return [...new Map((users||[]).filter(u=>u.active&&u.credit_unions?.some(c=>c.id===id)).map(u=>[String(u.id),u])).values()];
}
export const customerMembers=(users,id)=>institutionMembers(users,id).filter(u=>u.role!=='admin'&&!u.isPlatformOwner);
export function setupChecks(detail,members,id){
 if(!detail||detail.error)return null;
 const core=detail.values['core-system'];
 return [
  {label:'Core processing system',ok:core==='xp2',note:core?core.toUpperCase()+(core==='xp2'?'':' · adapter not validated'):'Not selected',target:'core'},
  {label:'Account matching chart',ok:!!detail.mapping?.version,note:detail.mapping?.version?'v'+detail.mapping.version:'Not saved',target:'mapping'},
  {label:'GL sign convention',ok:!!detail.values['sign-convention'],note:detail.values['sign-convention']||'Not saved',target:'sign'},
  {label:'Credit union administrator',ok:members.some(u=>u.credit_unions.some(c=>c.id===id&&c.role==='admin')),note:'',target:'users'}
 ];
}
