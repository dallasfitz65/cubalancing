import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const main=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
const css=readFileSync(new URL('../src/dark-mode.css',import.meta.url),'utf8');
test('header contains persistent accessible theme control and print styles are unaffected',()=>{
 assert.match(main,/getSetting\('appearance','theme'\)/);
 assert.match(main,/saveSetting\('appearance','theme'/);
 assert.match(main,/aria-pressed=\{darkMode\}/);
 assert.match(css,/@media screen/);
 assert.match(css,/html\[data-abacus-theme="dark"\]/);
});
