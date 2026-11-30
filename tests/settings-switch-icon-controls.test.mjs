import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeGL} from '../src/gl-sign-convention.mjs';
const ui=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
const mapping=readFileSync(new URL('../src/GLMappingImport.jsx',import.meta.url),'utf8');
const styles=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');
const switchControl=readFileSync(new URL('../src/SettingsSwitch.jsx',import.meta.url),'utf8');

test('Settings AI checkbox remains labeled and connected to persisted state',()=>{
 assert.match(ui,/<label className="sc-ai-check"><input type="checkbox"/);
 assert.match(ui,/checked=\{aiEnabled\}/);
 assert.match(ui,/onChange=\{e=>changeAiEnabled\(e.target.checked\)\}/);
 assert.match(ui,/Enabled for this credit union/);
 assert.match(ui,/persistPreference\('ai-enabled',enabled\)/);
});

test('GL sign convention supports all three persisted choices and previews before saving',()=>{
 const settings=readFileSync(new URL('../src/SettingsConsole.jsx',import.meta.url),'utf8');
 for(const id of ['natural','reverse-all','credit-negative'])assert.ok(settings.includes("'"+id+"'"));
 assert.match(settings,/onClick=\{\(\)=>onSave\(draft\)\}/);
 assert.match(ui,/onSave=\{setConvention\}/);
 const source={records:[{account:'701-0000',cents:-14700},{account:'901-0010',cents:-6500}]};
 assert.equal(normalizeGL(source,'natural')['701-0000'],-147);
 assert.equal(normalizeGL(source,'reverse-all')['701-0000'],147);
 assert.equal(normalizeGL(source,'credit-negative')['701-0000'],-147);
});

test('Input and output folder controls expose distinct local actions',()=>{
 assert.match(ui,/Input folder ·/);
 assert.match(ui,/Output folder ·/);
 assert.match(ui,/onClick=\{chooseOutputFolder\}/);
 assert.match(ui,/onClick=\{clearInputFolder\}/);
 assert.match(ui,/onClick=\{clearOutputFolder\}/);
 assert.match(ui,/folder\?checkFolder\(\):chooseFolder\(\)/);
});

test('Mapping file picker is icon-only; download current mapping control removed',()=>{
 assert.match(mapping,/className="visually-hidden-file"/);
 assert.match(mapping,/mapping-file-icon/);
 assert.match(mapping,/aria-label="Choose updated mapping CSV"/);
 assert.doesNotMatch(mapping,/Download current mapping CSV/);
 assert.doesNotMatch(mapping,/downloadMapping/);
 assert.match(mapping,/importMaster\(text\)/);
});
