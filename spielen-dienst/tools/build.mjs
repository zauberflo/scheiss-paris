// Packt den Dienst und die Spielregeln aus ../spielen/ in eine Datei: dist/worker.js
import { buildSync } from 'esbuild'; import { createHash } from 'node:crypto'; import fs from 'node:fs';
const f = p => new URL('../' + p, import.meta.url).pathname;
buildSync({ entryPoints: [f('worker.js')], outfile: f('dist/worker.js'), bundle: true, format: 'esm', charset: 'utf8', minify: true, target: 'es2022' });
console.log('SHA-256', createHash('sha256').update(fs.readFileSync(f('dist/worker.js'))).digest('hex'));
