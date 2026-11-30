import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const ui=readFileSync(new URL('../src/TenantAdministration.jsx',import.meta.url),'utf8');
const main=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');

test('active credit union is selected from Platform and the workspace switch remains available',()=>{
 const consoleUI=readFileSync(new URL('../src/PlatformConsole.jsx',import.meta.url),'utf8');
 assert.doesNotMatch(ui,/tenant-profile-panel/);
 assert.match(main,/Credit union selector temporarily hidden/);
 assert.match(main,/onSelect=\{id=>\{if\(!moduleSaving&&!busy\)setActiveCU\(id\)/);
 assert.match(consoleUI,/selected=unions.find\(u=>u.id===activeCU\)/);
 assert.match(consoleUI,/onClick=\{onWorkspace\}/);
});

test('credit union management retains institution selection and add dialog',()=>{
 const consoleUI=readFileSync(new URL('../src/PlatformConsole.jsx',import.meta.url),'utf8');
 assert.match(consoleUI,/<h2>Credit unions<\/h2>/);
 assert.match(ui,/onClick=\{openAdd\}/);
 assert.match(consoleUI,/ncua_charter/);
 assert.match(consoleUI,/onSelect\(u.id\)/);
 assert.match(ui,/aria-labelledby="tenant-add-title"/);
 assert.doesNotMatch(ui,/coreProfile|setCoreProfile/);
});
