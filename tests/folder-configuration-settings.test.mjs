import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const main=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
const help=readFileSync(new URL('../src/SectionHelp.jsx',import.meta.url),'utf8');
test('Settings includes separate input and output folder controls with clear actions',()=>{
 assert.match(main,/Input folder ·/);
 assert.match(main,/Output folder ·/);
 assert.match(main,/onClick=\{clearInputFolder\}/);
 assert.match(main,/onClick=\{clearOutputFolder\}/);
 assert.match(main,/folder\?checkFolder\(\):chooseFolder\(\)/);
 assert.match(main,/onClick=\{chooseOutputFolder\}/);
});
test('Input folder remains scan-only and output folder is saved locally for automatic PDF reports',()=>{
 assert.match(main,/rememberFolder\(handle,folderScope\)/);
 assert.match(main,/showDirectoryPicker\(\{mode:'readwrite'\}\)/);
 assert.match(main,/saveSetting\(folderScope,'output-folder',handle\)/);
 assert.match(main,/deleteSetting\(folderScope,'output-folder'\)/);
 assert.match(main,/outputFolder\.getFileHandle\(savedPdf\.filename\)/);
 assert.doesNotMatch(main,/outputFolder\.getFileHandle\([^)]*,\s*\{create:true\}/);
 assert.match(main,/Consolidated balancing PDFs will be saved here when write permission is granted/);
 assert.match(main,/setFolderConnection\('missing'\)/);
});
test('Settings provides contextual help and explicit configuration scope',()=>{
 for(const title of ['Core system','Account mapping','Local workspace'])
  assert.match(main,new RegExp('<SectionHelp title="'+title+'"'));
 assert.match(main,/Folder access belongs to this browser on this computer/);
 assert.match(main,/Explains likely causes of out-of-balance items using local rules/);
 assert.match(help,/showModal\(\)/);
 assert.match(help,/ref\.current\?\.close\(\)/);
 assert.match(help,/aria-label=\{'Help: '\+title\}/);
});
