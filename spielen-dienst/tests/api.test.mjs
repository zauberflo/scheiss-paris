import test from 'node:test'; import a from 'node:assert/strict'; import { start } from '../tools/serve.mjs'; import * as E from '../../spielen/engine.js';
const { mf, db, url } = await start(); test.after(() => mf.dispose());
const call = async (p, body, tok, ip = '1.1.1.1') => { const r = await fetch(url + '/api/paris/' + p, { method: body ? 'POST' : 'GET', headers: { ...(body && { 'content-type': 'application/json' }), ...(tok && { authorization: 'Bearer ' + tok }), 'cf-connecting-ip': ip }, body: body && JSON.stringify(body) }); return { s: r.status, ...(await r.json()) }; };
/* Wartezeiten überspringen */
const jetzt = async (code, x = {}) => { const r = await db.prepare('SELECT * FROM tables WHERE code=?').bind(code).first(), g = JSON.parse(r.state); if (g.due) g.due = Date.now() - 1; await db.prepare('UPDATE tables SET state=?,updated=? WHERE code=?').bind(JSON.stringify(g), x.updated ?? r.updated, code).run(); return g; };
const tisch = async (names, bots = []) => { const t = await call('table', { name: names[0], bots }), c = 'table/' + t.g.id, T = [t.token]; for (const n of names.slice(1)) { const r = await call(c, { act: 'join', name: n }); a.equal(r.s, 200, r.error); T.push(r.token); } return { c, code: t.g.id, T }; };

test('Eröffnen, beitreten, Rechte', async () => {
  const { c, T } = await tisch(['Florian', 'Anna'], [3]);
  let v = await call(c, null, T[1]); a.equal(v.me, 2); a.equal(v.host, 0); a.deepEqual(v.g.pl.map(p => p.name), ['Florian', 'Gebhard', 'Anna']); a.ok(!JSON.stringify(v).includes('tok'));
  a.equal((await call(c)).s, 403); a.equal((await call(c, null, 'x'.repeat(40))).s, 403); a.equal((await call('table/zzzzz', null, T[0])).s, 404);
  a.equal((await call(c, { act: 'join', name: 'anna' })).s, 409); a.equal((await call(c, { act: 'join', name: '<b>' })).s, 400);
  for (const x of ['start', 'kick', 'bot', 'level']) a.equal((await call(c, { act: x, v: v.v, i: 0, level: 1 }, T[1])).s, 403);
  v = await call(c, { act: 'level', i: 1, level: 1, v: v.v }, T[0]); a.equal(v.g.pl[1].bot, 1); a.equal((await call(c, { act: 'bot', level: 9, v: v.v }, T[0])).s, 400);
  for (let k = 0; k < 3; k++) { v = await call(c, { act: 'bot', level: 2, v: v.v }, T[0]); a.equal(v.s, 200); }
  a.equal(v.g.pl.length, 6); a.equal((await call(c, { act: 'bot', level: 2, v: v.v }, T[0])).s, 400); a.equal((await call(c, { act: 'join', name: 'Zuviel' })).s, 400);
  v = await call(c, { act: 'kick', i: 2, v: v.v }, T[0]); a.equal((await call(c, null, T[1])).s, 403);
  a.ok((await call(c, { act: 'leave' }, T[0])).left); a.equal((await call(c, null, T[0])).s, 404);
});
test('Ganze Partie zu dritt mit Computer: jeder sieht nur seine Karten', async () => {
  const { c, code, T } = await tisch(['Eva', 'Udo', 'Max'], [2]), sitz = [0, 2, 3]; let v = await call(c, null, T[0]); v = await call(c, { act: 'start', v: v.v }, T[0]); a.equal(v.s, 200, v.error);
  let runden = 0, n = 0;
  for (; !v.g.done; n++) {
    a.ok(n < 3000); const echt = await jetzt(code);
    const V = []; for (const t of T) V.push(await call(c, null, t));
    const now = JSON.parse((await db.prepare('SELECT state FROM tables WHERE code=?').bind(code).first()).state);
    V.forEach((x, k) => { a.equal(x.me, sitz[k]); x.g.d.hands.forEach((h, i) => i === x.me ? 0 : a.ok(h.every(y => y === null))); x.g.d.swap.forEach(s => a.equal(!!s.cards, s.from === x.me || s.to === x.me)); });
    a.deepEqual(V[2].g.d.hands[3], now.d.hands[3]);
    v = V[2]; const d = v.g.d;
    if (d.over) { if (v.g.done) break; runden++; const r = await Promise.all([1, 2].map(k => call(c, { act: 'next', v: v.v }, T[k]))); a.deepEqual(r.map(x => x.s).sort(), [200, 409]); const oa = v.g.rounds.at(-1).at(-1); v = r.find(x => x.s === 200); a.equal(v.g.d.turn, oa); a.equal(v.g.d.swap.length, 4); continue; }
    const k = sitz.indexOf(d.turn); if (k < 0 || d.sweep) continue;
    const my = V[k], L = E.moves(my.g.d), f = T[(k + 1) % 3]; a.equal((await call(c, { act: 'play', cards: L[0] || null, v: my.v }, f)).s, 400);
    v = await call(c, { act: 'play', cards: L[0] || null, v: my.v }, T[k]); a.equal(v.s, 200, v.error);
  }
  a.ok(runden >= 4); a.ok(E.finished(E.standing(4, v.g.rounds)));
  a.equal((await call(c, { act: 'join', name: 'Neu' })).s, 400);
  v = await call(c, { act: 'again', v: v.v }, T[1]); a.equal(v.s, 200, v.error); a.equal(v.g.started, false);
  /* Derselbe Tisch, dieselben Leute, der letzte Endstand bleibt sichtbar */
  a.equal(v.g.id, code); a.deepEqual(v.g.pl.map(p => p.name).sort(), v.g.last.map(x => x.name).sort()); a.ok(E.finished(v.g.last.map(x => x.v))); a.ok(v.g.last.every((x, i, L) => !i || L[i - 1].v >= x.v));
  a.equal((await call(c, { act: 'join', name: 'Neu' })).s, 200);
  v = await call(c, null, T[0]); v = await call(c, { act: 'start', v: v.v }, T[0]); a.equal(v.s, 200, v.error); a.equal(v.g.rounds.length, 0); a.equal(v.g.d.swap.length, 0);
});
test('Ungültige Züge', async () => {
  const { c, T } = await tisch(['A', 'B']); let v = await call(c, { act: 'start', v: 2 }, T[0]); const k = v.g.d.turn, my = await call(c, null, T[k]);
  a.equal((await call(c, { act: 'play', cards: null, v: v.v }, T[k])).s, 400); a.equal((await call(c, { act: 'play', cards: [99], v: v.v }, T[k])).s, 400); a.equal((await call(c, { act: 'play', cards: 'x', v: v.v }, T[k])).s, 400);
  a.equal((await call(c, { act: 'play', cards: [(await call(c, null, T[1 - k])).g.d.hands[1 - k][0]], v: v.v }, T[k])).s, 400);
  a.equal((await call(c, { act: 'play', cards: [my.g.d.hands[k][0]], v: v.v - 1 }, T[k])).s, 409); a.equal((await call(c, { act: 'skip', v: v.v }, T[1 - k])).s, 400);
});
test('Computer springt ein, zurückkommen, Tisch verlassen', async () => {
  const { c, code, T } = await tisch(['A', 'B', 'C']); let v = await call(c, { act: 'start', v: 3 }, T[0]); const k = v.g.d.turn, o = (k + 1) % 3;
  await jetzt(code, { updated: Date.now() - 60e3 }); v = await call(c, { act: 'skip', v: v.v }, T[o]); a.equal(v.s, 200, v.error); a.ok(v.g.pl[k].auto); a.ok(v.wait > 0);
  await jetzt(code); const w = await Promise.all(T.map(t => call(c + '?v=' + v.v, null, t))); a.ok(w.every(x => x.s === 200 && x.v === v.v + 1)); a.equal(w[0].g.d.played.length > 0, true);
  v = await call(c, { act: 'back', v: w[0].v }, T[k]); a.ok(!v.g.pl[k].auto);
  a.ok((await call(c, { act: 'leave' }, T[k])).left); v = await call(c, null, T[o]); a.ok(v.g.pl[k].gone); a.equal((await call(c, null, T[k])).s, 403);
  a.equal(v.host, [0, 1, 2].find(i => i !== k));
});
test('Runde schnell fertig spielen, wenn nur noch Computer Karten haben', async () => {
  const { c, code, T } = await tisch(['A', 'B'], [3, 2]); let v = await call(c, null, T[0]); a.equal((await call(c, { act: 'schnell' }, T[0])).s, 400);
  v = await call(c, { act: 'start', v: v.v }, T[0]); a.equal(v.s, 200, v.error); a.equal((await call(c, { act: 'schnell' }, T[0])).s, 400);
  /* Beide Menschen (Platz 0 und 3) sind raus, die Computer haben noch Karten */
  const setz = async f => { const r = await db.prepare('SELECT state FROM tables WHERE code=?').bind(code).first(), g = JSON.parse(r.state); f(g); await db.prepare('UPDATE tables SET state=? WHERE code=?').bind(JSON.stringify(g), code).run(); };
  await setz(g => { g.d.hands[3] = []; g.d.out = [3]; g.d.turn = 1; g.d.top = null; }); a.equal((await call(c, { act: 'schnell' }, T[1])).s, 400);
  await setz(g => { g.d.hands[0] = []; g.d.out = [3, 0]; });
  const r = await Promise.all(T.map(t => call(c, { act: 'schnell' }, t))); a.deepEqual(r.map(x => x.s), [200, 200], r.map(x => x.error).join());
  v = await call(c, null, T[0]); a.ok(v.g.d.over); a.equal(v.g.rounds.length, 1); a.deepEqual(v.g.rounds[0].slice(0, 2), [3, 0]); a.deepEqual([...v.g.rounds[0]].sort(), [0, 1, 2, 3]);
});
test('Tische eröffnen wird gebremst', async () => { let s; for (let i = 0; i < 41; i++) s = (await call('table', { name: 'X' }, null, '9.9.9.9')).s; a.equal(s, 429); });
