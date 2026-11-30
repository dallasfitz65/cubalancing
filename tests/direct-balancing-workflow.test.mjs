import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeGL} from '../src/gl-sign-convention.mjs';
const ui=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
test('GL sign selection is accessible in settings with an explicit save and preview',()=>{
 const settings=readFileSync(new URL('../src/SettingsConsole.jsx',import.meta.url),'utf8');
 assert.match(ui,/<SignConventionPanel[^>]*onSave=\{setConvention\}/);
 assert.match(settings,/aria-pressed=\{draft===id\}/);
 assert.match(settings,/disabled=\{disabled\|\|saving\|\|draft===sign\}/);
 assert.match(settings,/onClick=\{\(\)=>onSave\(draft\)\}/);
 assert.match(ui,/normalizeGLCents\(runReview,sign\)/);
});
test('selected balance sign is traceable on report without hiding source values',()=>{
 assert.match(ui,/Original GL 901-0010/);
 assert.match(ui,/Normalized GL 901-0010/);
 assert.match(ui,/GL sign convention:/);
 const records=[{account:'901-0010',cents:105000}];
 assert.equal(normalizeGL({records},'natural')['901-0010'],1050);
 assert.equal(normalizeGL({records},'credit-negative')['901-0010'],-1050);
});
test('folder import no longer forces an unverifiable manual date checkbox',()=>{
 assert.doesNotMatch(ui,/!datesConfirmed\|\|!chosen.length/);
 assert.doesNotMatch(ui,/I checked that selected reports use the correct business date/);
 assert.match(ui,/Load identified files/);
 assert.match(ui,/No recognized report files selected/);
 assert.match(ui,/if\(new Set\(roles\).size!==roles.length\)/);
 assert.match(ui,/Unsupported file type or size/);
});
test('reconciliation still validates and parses source files even without approval',()=>{
 assert.match(ui,/extractGL\(files.gl/);
 assert.match(ui,/parseCoreCodes\(sv,'shares'\)/);
 assert.match(ui,/parseCoreCodes\(ln,'loans'\)/);
 assert.match(ui,/parseCOBD\(cb\)/);
});

test('GL sign swap confirms a persisted change and restores the previous value when denied',()=>{
 assert.match(ui,/await persistPreference\('sign-convention',value\)/);
 assert.match(ui,/setSign\(previous\)/);
 assert.match(ui,/Credit union administrator required/);
 assert.match(ui,/GL Balance Sign Swap was NOT saved/);
 assert.match(ui,/setSignSaving\(true\)/);
 assert.match(ui,/setSignSaving\(false\)/);
 assert.match(ui,/notice=\{signNotice\}/);
 assert.match(readFileSync(new URL('../src/SettingsConsole.jsx',import.meta.url),'utf8'),/notice&&<p role="status"/);
});
