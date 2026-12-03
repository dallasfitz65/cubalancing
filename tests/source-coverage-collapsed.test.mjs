import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const ui=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
test('file assignment summary is hidden before files are scanned',()=>{
 assert.match(ui,/coreIngestion\(coreSystem\)\.adapter&&candidates\.length>0&&<section aria-label="Module file readiness"/);
});
test('scanned file details are collapsible without the module coverage table',()=>{
 assert.match(ui,/<details className="source-coverage-details sc-file-details">/);
 assert.match(ui,/<summary><strong>View File Details<\/strong>/);
 assert.doesNotMatch(ui,/Source coverage by module/);
 assert.match(ui,/Load identified files/);
 assert.match(ui,/<\/details><\/section>/);
});
