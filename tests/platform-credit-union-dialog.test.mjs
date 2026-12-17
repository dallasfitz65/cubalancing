import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const ui=readFileSync(new URL('../src/TenantAdministration.jsx',import.meta.url),'utf8');
const api=readFileSync(new URL('../netlify/functions/tenants.mjs',import.meta.url),'utf8');
test('Platform lists active credit unions and highlights the selected institution',()=>{
 const consoleUI=readFileSync(new URL('../src/PlatformConsole.jsx',import.meta.url),'utf8');
 assert.match(consoleUI,/registered=unions.filter\(u=>isServerTenant\(u.id\)&&u.active!==false\)/);
 assert.match(consoleUI,/visible.map\(u=>/);
 assert.match(consoleUI,/u.name/);
 assert.match(consoleUI,/onSelect\(u.id\)/);
 assert.match(consoleUI,/u.id===activeCU\?'pc-selected'/);
});
test('Add icon opens an accessible dialog with institution specifics',()=>{
 assert.match(ui,/>[\s+]*Add credit union<\/button>/);
 assert.match(ui,/addDialog\.current\?\.showModal\(\)/);
 assert.match(ui,/<dialog ref=\{addDialog\}/);
 assert.match(ui,/id="tenant-new-name"/);
 assert.match(ui,/id="tenant-new-core"/);
 for(const system of ['xp2','datasafe','portico'])assert.match(ui,new RegExp('value="'+system+'"'));
 assert.match(ui,/addDialog\.current\?\.close\(\)/);
});
test('Creating uses real tenant API and stores the core preference, not a client-only entry',()=>{
 assert.match(ui,/tenantAPI\('create-tenant'/);
 assert.match(ui,/tenantAPI\('create-tenant',\{body:\{name:trimmed,coreSystem:newCore/);
 assert.match(api,/INSERT INTO abacus_tenant_settings\(credit_union_id,setting_key,setting_value,updated_by\) VALUES\(\$1,'core-system'/);
 assert.match(ui,/await onReload\(\);onSelect\(created\.id\)/);
 assert.match(api,/if\(!isPlatformOwner\(user\)\)return reply\(\{error:'Administrator required'\},403\)/);
 assert.match(ui,/u\.name\.trim\(\)\.toLowerCase\(\)===trimmed\.toLowerCase\(\)/);
});
