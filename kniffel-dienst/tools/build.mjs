// Legt worker.js, files.js und die Oberfläche flach in dist/ ab, so wie der Dienst sie bei Cloudflare erwartet.
import fs from 'node:fs';
const root = new URL('../', import.meta.url), dist = new URL('dist/', root), txt = { 'app.js': 'app.txt', 'engine.js': 'engine.txt', 'sw.js': 'sw.txt', 'manifest.webmanifest': 'manifest.txt' };
fs.rmSync(dist, { recursive: true, force: true }); fs.mkdirSync(dist);
for (const f of ['worker.js', 'files.js', 'public/engine.js']) fs.copyFileSync(new URL(f, root), new URL(f.replace('public/', ''), dist));
for (const f of fs.readdirSync(new URL('public/', root))) fs.copyFileSync(new URL('public/' + f, root), new URL(txt[f] || f, dist));
