import test from 'node:test'; import a from 'node:assert/strict'; import * as T from '../../kniffel/stat.js';
let n = 0; const G = (...r) => ({ id: 'g' + String(++n).padStart(4, '0'), created: n, ended: n, done: true, opt: {}, pl: r.map(([name, s, o]) => ({ name, x: 0, sc: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, s], ...o })) });
test('Elo wie bei Paris', () => {
  const { rows } = T.compute([G(['A', 30], ['B', 20])]), [x, y] = rows; a.equal(x.elo, 1016); a.equal(y.elo, 984);
  const r = T.compute([G(['A', 30], ['B', 20], ['C', 10])]).rows; a.deepEqual(r.map(x => x.elo), [1016, 1000, 984]); a.deepEqual(r.map(x => x.q), [1, .5, 0]);
  const m = T.compute([G(['A', 30], ['B', 20]), G(['A', 5], ['B', 9], ['C', 9])]).rows; a.ok(Math.abs(m.reduce((s, x) => s + x.elo, 0) - 3000) < 1e-9);
});
test('Gleichstand, allein, ausgestiegen', () => {
  let r = T.compute([G(['A', 9], ['B', 9])]).rows; a.deepEqual(r.map(x => [x.elo, x.w, x.l]), [[1000, 1, 0], [1000, 1, 0]]);
  r = T.compute([G(['A', 9])]); a.equal(r.rows[0].elo, 1000); a.equal(r.rows[0].m, 0); a.equal(T.fmt(r.rows[0], 'q'), '–'); a.equal(r.recs.best.v, 9);
  r = T.compute([G(['A', 9], ['B', 30, { gone: true, bot: 2 }])]); a.equal(r.rows[0].w, 1); a.equal(r.rows[1].l, 1); a.equal(r.rows[1].g, 0); a.equal(r.recs.best.v, 9); a.equal(r.recs.lead, null); a.ok(!T.fmt(r.rows[1], 'q').includes('NaN'));
});
test('Rekorde und Besetzung', () => {
  const L = [G(['A', 30], ['B', 20]), G(['B', 1], ['A', 28]), G(['A', 1], ['C', 25])], { recs } = T.compute(L); a.equal(recs.win.v, 2); a.equal(recs.win.name, 'A'); a.equal(recs.lead.v, 27); a.equal(recs.last.name, 'B');
  const l = T.lineups(L); a.equal(l.length, 1); a.equal(l[0].c, 2); a.equal(T.compute(L, l[0].k).rows.length, 2);
});
test('Sicherungsdatei wird geprüft', () => { const g = G(['A', 3]); a.ok(T.valid(g)); for (const b of [null, {}, { ...g, id: '"><img>' }, { ...g, pl: [{ name: 'x', sc: ['<b>'] }] }, { ...g, done: false }, { ...g, ended: 'x' }]) a.ok(!T.valid(b)); });
