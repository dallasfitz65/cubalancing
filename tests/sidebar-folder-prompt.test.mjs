import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const main=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
test('workspace folder import prompt appears only for missing or disconnected folder',()=>{
 assert.match(main,/sourceRoles\[page\]&&\(folderConnection==='missing'\|\|folderConnection==='reconnect'\)&&<div className="folder-settings">/);
 assert.match(main,/Saved input folder needs permission/);
 assert.match(main,/No input folder configured for this credit union/);
 assert.match(main,/>Open folder import<\/button>/);
});
test('connected folder does not produce redundant workspace import panel',()=>{
 assert.doesNotMatch(main,/sourceRoles\[page\]&&<div className="folder-settings">/);
});
