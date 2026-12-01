import {defineConfig} from 'vite';
import {resolve} from 'node:path';
export default defineConfig({base:'./',build:{target:'es2022',rollupOptions:{output:{hashCharacters:'hex'},input:{entry:resolve(import.meta.dirname,'index.html'),application:resolve(import.meta.dirname,'app.html')}}}});
