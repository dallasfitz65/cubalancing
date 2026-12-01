import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';
test('repository root contains no obsolete source or deployment archives',()=>{
 const archives=readdirSync(new URL('../',import.meta.url),{withFileTypes:true}).filter(e=>e.isFile()&&/\.(zip|tar|tgz|tar\.gz|7z|rar)$/i.test(e.name));
 assert.deepEqual(archives.map(e=>e.name),[]);
});
