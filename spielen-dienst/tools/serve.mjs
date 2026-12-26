// Lokaler Dienst wie bei Cloudflare: node tools/serve.mjs [port]
import { Miniflare } from 'miniflare'; import fs from 'node:fs';
const r = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
export async function start(port = 0) {
  const mf = new Miniflare({ port, compatibilityDate: '2026-01-01', d1Databases: ['DB'], modules: [{ type: 'ESModule', path: 'worker.js', contents: r('worker.js') }, { type: 'ESModule', path: 'engine.js', contents: r('../spielen/engine.js') }] });
  const db = await mf.getD1Database('DB'); for (const q of r('schema.sql').split(';')) if (q.trim()) await db.prepare(q).run();
  return { mf, db, url: String(await mf.ready).replace(/\/$/, '') };
}
if (process.argv[1].endsWith('serve.mjs')) console.log((await start(+process.argv[2] || 8788)).url);
