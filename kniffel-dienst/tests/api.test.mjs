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
test('Tischpasswort und Admin', async () => {
  const H = await reg('Hans', 'a'), I = await reg('Ida', 'b'), J = await reg('Jo', 'c'), t = await call('table', { opt: {} }, H.token), c = 'table/' + t.g.id;
  a.equal(t.g.pw, false); a.equal(t.g.hostI, 0); a.equal(t.live, t.g.id);
  a.equal((await call(c, { act: 'pw', key: 'kurz', v: t.v }, H.token)).s, 400); let v = await call(c, { act: 'pw', key: key('1'), v: t.v }, H.token); a.equal(v.g.pw, true); a.match(v.live, /^[a-z0-9]{5}-[0-9a-f]{16}$/);
  let r = await call(c, { act: 'join' }, I.token); a.equal(r.s, 403); a.equal(r.pw, true); r = await call(c, { act: 'join', key: key('2') }, I.token); a.equal(r.s, 403); a.equal(r.pw, true);
  a.equal((await call(c, null, I.token)).s, 403); r = await call(c, { act: 'join', key: key('1') }, I.token); a.equal(r.s, 200); a.equal(r.g.host, false); a.equal(r.g.hostI, 0);
  for (let i = 0; i < 9; i++) a.equal((await call(c, { act: 'join', key: key('2') }, J.token)).s, 403); a.equal((await call(c, { act: 'join', key: key('2') }, J.token)).s, 403); a.equal((await call(c, { act: 'join', key: key('1') }, J.token)).s, 429);
  a.equal((await call(c, { act: 'pw', v: r.v }, I.token)).s, 403); a.equal((await call(c, { act: 'admin', i: 1, v: r.v }, I.token)).s, 403); a.equal((await call(c, { act: 'kick', i: 0, v: r.v }, I.token)).s, 403);
  a.equal((await call('live/' + t.g.id)).s, 404); a.equal((await call('live/' + v.live)).s, 200); a.equal((await call('live/' + t.g.id + '-0000000000000000')).s, 404);
  const alt = v.live; v = await call(c, { act: 'pw', key: key('3'), v: r.v }, H.token); a.notEqual(v.live, alt); a.equal((await call('live/' + alt)).s, 404);
  v = await call(c, { act: 'admin', i: 1, v: v.v }, H.token); a.equal(v.g.host, false); a.equal(v.g.hostI, 1); a.equal((await call(c, { act: 'start', v: v.v }, H.token)).s, 403);
  v = await call(c, { act: 'start', v: v.v }, I.token); a.equal(v.s, 200); v = await call(c, { act: 'kick', i: 0, v: v.v }, I.token); a.equal(v.s, 200, v.error); a.ok(v.g.pl[0].gone); a.equal(v.g.turn, 1); a.equal((await call(c, null, H.token)).s, 403);
  a.ok(!JSON.stringify(v).includes('uid')); a.equal(typeof v.g.pw, 'boolean'); v = await call(c, { act: 'pw', v: v.v }, I.token); a.equal(v.g.pw, false); a.equal(v.live, t.g.id);
});
test('Live-API', async () => {
  const L = await reg('Lea', 'a'), M = await reg('Max', 'b'), t = await call('table', { opt: { dice: 'echt' } }, L.token), code = t.g.id, c = 'table/' + code; await call(c, { act: 'join' }, M.token);
  let x = await call('live/' + code); a.equal(x.active, false); a.equal(x.finished, false); a.match(x.text, /wartet/);
  let v = await call(c, { act: 'pw', key: key('1'), v: 2 }, L.token); v = await call(c, { act: 'start', v: v.v }, L.token); const url = 'live/' + v.live;
  v = await call(c, { act: 'enter', k: 5, dice: [6, 6, 6, 6, 1], v: v.v }, L.token);
  x = await call(url); a.equal(x.active, true); a.equal(x.am_zug, 'Max'); a.deepEqual(x.leader, { name: 'Lea', punkte: 24 }); a.deepEqual(x.last_move, { name: 'Lea', feld: 'Sechser', punkte: 24 }); a.equal(x.text, 'R1 Lea 24  Max 0'); a.equal(x.awtrix.text.map(f => f.t).join('').trim(), x.text); a.ok(!/uid|host|"pw"/.test(JSON.stringify(x)));
  for (let i = 0; !v.g.done; i++) { const T = v.g.turn ? M : L, k = v.g.pl[v.g.turn].sc.indexOf(null); v = await call(c, { act: 'enter', k, dice: [1, 2, 3, 4, 6], v: v.v }, T.token); a.equal(v.s, 200, v.error); }
  x = await call(url); a.equal(x.finished, true); a.deepEqual(x.winner, ['Lea']); a.deepEqual(x.loser, ['Max']); a.match(x.text, /^Vorbei! Lea \d+  Max zahlt$/);
  v = await call(c, { act: 'again', v: v.v }, M.token); a.equal(v.g.pw, true); x = await call(url); a.equal(x.s, 200); a.equal(x.active, false);
  const arch = (await call('me', null, L.token)).tables.find(x => x.g.arch); a.equal(arch.g.pw, false); a.equal((await call(c, { act: 'start', v: v.v }, M.token)).s, 200);
});
test('Beendeten Tisch entfernen', async () => {
  const N = await reg('Nora', 'a'), P = await reg('Paul', 'b'), t = await call('table', { opt: { dice: 'echt' } }, N.token), code = t.g.id, c = 'table/' + code; await call(c, { act: 'join' }, P.token);
  let v = await call(c, { act: 'start', v: 2 }, N.token);
  while (!v.g.done) { const T = v.g.turn ? P : N; v = await call(c, { act: 'enter', k: v.g.pl[v.g.turn].sc.indexOf(null), dice: [1, 2, 3, 4, 6], v: v.v }, T.token); a.equal(v.s, 200, v.error); }
  const best = JSON.stringify((await call('best')).rows);
  a.ok((await call(c, { act: 'leave' }, N.token)).left); a.equal(JSON.stringify((await call('best')).rows), best); a.equal((await call(c, null, N.token)).s, 403); a.equal((await call(c, { act: 'again', v: v.v + 1 }, N.token)).s, 403);
  const m = (await call('me', null, N.token)).tables; a.equal(m.length, 1); a.ok(m[0].g.done && m[0].g.pl[m[0].me].left);
  v = await call(c, null, P.token); a.equal(v.g.host, true); a.equal((await call(c, { act: 'admin', i: 0, v: v.v }, P.token)).s, 400);
  v = await call(c, { act: 'again', v: v.v }, P.token); a.equal(v.s, 200, v.error); a.deepEqual(v.g.pl.map(p => p.name), ['Paul']); a.equal(v.g.last.length, 2);
  const n = (await call('me', null, N.token)).tables; a.equal(n.length, 1); a.ok(n[0].g.arch); a.equal((await call('me', null, P.token)).tables.length, 2);
  a.equal((await call(c, { act: 'join' }, N.token)).s, 200); a.equal((await call(c, null, N.token)).g.pl.length, 2);
  a.equal((await call('delete', { key: key('a') }, N.token)).s, 200); for (const T of ['users', 'tables', 'seats']) a.ok(!JSON.stringify((await db.prepare('SELECT * FROM ' + T).all()).results).includes('Nora'), T);
});
test('Computer beginnt nach „Nochmal“', async () => {
  const Q = await reg('Quirin', 'a'), t = await call('table', { opt: { dice: 'echt' }, bots: [1, 2] }, Q.token), c = 'table/' + t.g.id; let v = await call(c, { act: 'start', v: 1 }, Q.token);
  while (!v.g.done) { v = await call(c, { act: 'enter', k: v.g.pl[0].sc.indexOf(null), dice: [1, 2, 3, 4, 6], v: v.v }, Q.token); a.equal(v.s, 200, v.error); }
  v = await call(c, { act: 'again', v: v.v }, Q.token); v = await call(c, { act: 'start', v: v.v }, Q.token); a.equal(v.g.turn, 2); a.equal(v.me, 2); a.ok(v.g.pl.slice(0, 2).every(p => p.last.d.length === 5));
});
