import test from 'node:test'; import a from 'node:assert/strict'; import { start } from '../tools/serve.mjs';
const { mf, db, url } = await start(); const key = c => c.repeat(64); let ipn = 0;
const call = async (p, body, tok, ip = '1.1.1.' + ipn) => { const r = await fetch(url + '/api/' + p, { method: body ? 'POST' : 'GET', headers: { ...(body && { 'content-type': 'application/json' }), ...(tok && { authorization: 'Bearer ' + tok }), 'cf-connecting-ip': ip }, body: body && JSON.stringify(body) }); return { s: r.status, ...(await r.json()) }; };
const reg = async (name, k) => { ipn++; return call('register', { name, key: key(k) }); };
const A = await reg('Florian', 'a'), B = await reg('Änna B.', 'b'), C = await reg('Caro', 'c');
test.after(() => mf.dispose());
test('Konten', async () => {
  a.equal(A.s, 200); a.equal(B.s, 200);
  a.equal((await reg('FLORIAN', 'd')).s, 409); a.equal((await reg('<b>x</b>', 'd')).s, 400); a.equal((await call('register', { name: 'Neu', key: 'kurz' })).s, 400);
  a.equal((await call('login', { name: 'florian', key: key('a') })).s, 200); a.equal((await call('login', { name: 'florian', key: key('b') })).s, 403); a.equal((await call('login', { name: 'niemand', key: key('b') })).s, 403);
  a.equal((await call('me')).s, 401); a.equal((await call('me', null, 'x'.repeat(40))).s, 401);
  const r = await call('reset', { name: 'Caro', code: C.recovery.toUpperCase(), key: key('e') }); a.equal(r.s, 200);
  a.equal((await call('me', null, C.token)).s, 401); a.equal((await call('login', { name: 'Caro', key: key('c') })).s, 403); a.equal((await call('login', { name: 'Caro', key: key('e') })).s, 200);
  a.equal((await call('reset', { name: 'Caro', code: C.recovery, key: key('f') })).s, 403);
});
test('Passwort raten wird gebremst', async () => { let s; for (let i = 0; i < 11; i++) s = (await call('login', { name: 'Änna B.', key: key('0') }, null, '9.9.9.9')).s; a.equal(s, 429); });
test('Partie zu zweit mit Computer', async () => {
  const t = await call('table', { opt: { dice: 'app' }, bots: [3] }, A.token), c = 'table/' + t.g.id, st = x => call(c, x.b, x.t);
  a.equal((await call(c, null, B.token)).s, 403);
  a.equal((await call(c, { act: 'join' }, B.token)).me, 2);
  let v = await call(c, null, A.token); a.ok(!JSON.stringify(v).includes('uid'));
  a.equal((await call(c, { act: 'start', v: v.v }, B.token)).s, 403); a.equal((await call(c, { act: 'start', v: v.v - 1 }, A.token)).s, 409);
  v = await call(c, { act: 'start', v: v.v }, A.token); a.equal(v.g.turn, 0);
  a.equal((await call(c, { act: 'roll', hold: [], v: v.v }, B.token)).s, 400); a.equal((await call(c, { act: 'enter', k: 12, v: v.v }, A.token)).s, 400);
  a.equal((await call(c, { act: 'roll', hold: ['x'], v: v.v }, A.token)).s, 400);
  a.equal((await call(c, { act: 'skip', v: v.v }, B.token)).s, 400);
  for (let k = 0; k < 13; k++) for (const T of [A.token, B.token]) { v = await call(c, { act: 'roll', hold: [], v: v.v }, T); a.equal(v.s, 200, v.error); v = await call(c, { act: 'enter', k, dice: [6, 6, 6, 6, 6], v: v.v }, T); a.equal(v.s, 200, v.error); a.notEqual(v.g.pl[v.me].last.v, k === 11 ? 50 : -1); }
  a.ok(v.g.done); const b = (await call('best')).rows; a.equal(b.length, 2); a.equal(b[0].elo + b[1].elo, 2000); a.equal(b[0].games, 1);
  a.equal((await call(c, { act: 'roll', hold: [], v: v.v }, A.token)).s, 400);
});
test('Gleichzeitige Züge zählen einmal', async () => { const t = await call('table', { opt: {}, bots: [1] }, A.token), c = 'table/' + t.g.id; let v = await call(c, { act: 'start', v: 1 }, A.token); const r = await Promise.all([1, 2, 3].map(() => call(c, { act: 'roll', hold: [], v: v.v }, A.token))); a.deepEqual(r.map(x => x.s).sort(), [200, 409, 409]); });
test('Echte Würfel, Aussteigen, Löschen', async () => {
  const t = await call('table', { opt: { dice: 'echt' } }, A.token), c = 'table/' + t.g.id; await call(c, { act: 'join' }, B.token);
  let v = await call(c, { act: 'start', v: 2 }, A.token); a.equal((await call(c, { act: 'roll', hold: [], v: v.v }, A.token)).s, 400); a.equal((await call(c, { act: 'enter', k: 5, dice: [6, 6, 6, 6, 9], v: v.v }, A.token)).s, 400);
  v = await call(c, { act: 'enter', k: 5, dice: [6, 6, 6, 6, 1], v: v.v }, A.token); a.equal(v.g.pl[0].sc[5], 24);
  a.ok((await call(c, { act: 'leave' }, B.token)).left); v = await call(c, null, A.token); a.equal(v.g.turn, 0); a.ok(v.g.pl[1].gone); a.equal((await call(c, null, B.token)).s, 403);
  a.equal((await call('delete', { key: key('9') }, A.token)).s, 403); a.equal((await call('delete', { key: key('a') }, A.token)).s, 200); a.equal((await call('me', null, A.token)).s, 401);
  for (const T of ['users', 'tables', 'seats', 'sessions']) a.ok(!JSON.stringify((await db.prepare('SELECT * FROM ' + T).all()).results).includes('Florian'), T);
});
test('Nochmal am selben Tisch', async () => {
  const D = await reg('Dora', 'd'), F = await reg('Fritz', 'f'), G = await reg('Gabi', 'e'), t = await call('table', { opt: {}, bots: [1] }, D.token), code = t.g.id, c = 'table/' + code;
  await call(c, { act: 'join' }, F.token); let v = await call(c, { act: 'start', v: 2 }, D.token);
  a.equal((await call(c, { act: 'again', v: v.v }, D.token)).s, 400);
  for (let k = 0; k < 13; k++) for (const T of [D.token, F.token]) { v = await call(c, { act: 'roll', hold: [], v: v.v }, T); v = await call(c, { act: 'enter', k, v: v.v }, T); a.equal(v.s, 200, v.error); }
  a.ok(v.g.done); const sums = v.g.pl.map(p => p.name).sort(), old = v.v;
  a.equal((await call(c, { act: 'join' }, G.token)).s, 400); a.equal((await call(c, { act: 'again', v: old }, G.token)).s, 403);
  const r = await Promise.all([call(c, { act: 'again', v: old }, D.token), call(c, { act: 'again', v: old }, F.token)]); a.deepEqual(r.map(x => x.s).sort(), [200, 409]);
  v = await call(c, null, D.token); a.equal(v.g.id, code); a.ok(!v.g.started && !v.g.done && v.g.host); a.deepEqual(v.g.last.map(x => x.name).sort(), sums); a.ok(v.g.pl.every(p => p.sc.every(x => x === null)));
  a.ok(!JSON.stringify(v).includes('uid')); a.equal((await db.prepare('SELECT status FROM tables WHERE code=?').bind(code).first()).status, 'play');
  for (const T of [D.token, F.token]) { const m = (await call('me', null, T)).tables; a.equal(m.length, 2); const x = m.find(x => x.g.arch); a.ok(x.g.done); a.equal((await call('table/' + x.g.id, { act: 'again', v: x.v }, T)).s, 400); }
  a.equal((await call(c, { act: 'join' }, G.token)).s, 200); v = await call(c, null, D.token); v = await call(c, { act: 'start', v: v.v }, D.token); a.ok(v.g.started); a.equal((await call('best')).rows.find(x => x.name === 'Dora').games, 1);
});
