// Lokaler Dienst wie bei Cloudflare: node tools/serve.mjs [port]   (braucht miniflare)
import { createRequire } from 'node:module'; import fs from 'node:fs';
const { Miniflare } = createRequire(process.env.MF || import.meta.url)('miniflare');
const r = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'), M = (path, contents, type = 'Text') => ({ type, path, contents });
export async function start(port = 0) {
  const mf = new Miniflare({ port, compatibilityDate: '2026-01-01', d1Databases: ['DB'], bindings: { PEPPER: 'test' }, modules: [M('worker.js', r('worker.js'), 'ESModule'), M('engine.js', r('public/engine.js'), 'ESModule'), M('files.js', r('files.js'), 'ESModule'),
    M('index.html', r('public/index.html')), M('style.css', r('public/style.css')), M('app.txt', r('public/app.js')), M('engine.txt', r('public/engine.js')), M('sw.txt', r('public/sw.js')), M('manifest.txt', r('public/manifest.webmanifest')), M('icon.svg', r('public/icon.svg')), M('icon.b64', r('public/icon.b64'))] });
  const db = await mf.getD1Database('DB'); for (const q of r('schema.sql').split(';')) if (q.trim()) await db.prepare(q).run();
  return { mf, db, url: String(await mf.ready).replace(/\/$/, '') };
}
if (process.argv[1].endsWith('serve.mjs')) console.log((await start(+process.argv[2] || 8787)).url);
