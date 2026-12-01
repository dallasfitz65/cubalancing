import {readFileSync,readdirSync,statSync} from 'node:fs';
import {resolve,relative,sep} from 'node:path';
const root=resolve('dist');
function exactFile(path){
 const parts=relative(root,path).split(sep);
 if(parts.some(p=>p==='..'))throw Error('Asset outside build directory');
 let dir=root;
 for(const part of parts){
  if(!readdirSync(dir).includes(part))throw Error('Missing or incorrectly cased build asset: '+relative(root,path));
  dir=resolve(dir,part);
 }
 if(!statSync(dir).isFile())throw Error('Expected file: '+relative(root,path));
}
for(const entry of ['index.html','app.html']){
 const html=readFileSync(resolve(root,entry),'utf8');
 const refs=[...html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)=["']([^"']+)["']/gi)].map(m=>m[1]).filter(v=>! /^(?:[a-z]+:|\/\/|#)/i.test(v));
 if(!refs.some(v=>/\.js(?:[?#]|$)/.test(v)))throw Error('No JS entry found in '+entry);
 for(const ref of refs){
  const local=decodeURIComponent(ref.split(/[?#]/)[0]).replace(/^\/+/,'');
  exactFile(resolve(root,local));
 }
 console.log('PASS exact-case asset references: '+entry);
}
