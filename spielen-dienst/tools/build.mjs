// Legt den Dienst und die Spielregeln aus ../spielen/ zusammen in dist/ ab.
import fs from 'node:fs';
const root = new URL('../', import.meta.url), dist = new URL('dist/', root);
fs.rmSync(dist, { recursive: true, force: true }); fs.mkdirSync(dist);
fs.copyFileSync(new URL('worker.js', root), new URL('worker.js', dist));
fs.copyFileSync(new URL('../spielen/engine.js', root), new URL('engine.js', dist));
