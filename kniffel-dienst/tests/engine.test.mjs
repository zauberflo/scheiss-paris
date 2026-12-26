import test from 'node:test'; import a from 'node:assert/strict'; import * as E from '../public/engine.js';
const s = (d, k) => E.score([...d].map(Number), k);
test('Wertung', () => {
  for (const [d, k, v] of [['11234', 0, 2], ['66661', 5, 24], ['33312', 6, 9], ['44442', 6, 12], ['66666', 7, 24], ['33122', 6, 0], ['44441', 7, 16], ['44411', 7, 0], ['22333', 8, 25], ['33333', 8, 0], ['22334', 8, 0], ['12346', 9, 30], ['34556', 9, 30], ['12356', 9, 0], ['23456', 10, 40], ['12346', 10, 0], ['55555', 11, 50], ['55554', 11, 0], ['13566', 12, 21], ['12345', 9, 30]]) a.equal(s(d, k), v, d + ' ' + E.CATS[k]);
});
test('Bonus ab 63', () => { const p = { sc: [3, 6, 9, 12, 15, 18, ...Array(7).fill(null)], x: 0 }; a.equal(E.totals(p).sum, 98); p.sc[0] = 2; a.equal(E.totals(p).sum, 62); });
test('Joker nur mit Hausregel und vollem oberen Feld', () => {
  const mk = joker => { const g = E.newGame('t', [{ name: 'A' }], { joker }); g.pl[0].sc[11] = 50; E.setDice(g, [4, 4, 4, 4, 4]); return g; };
  let g = mk(false); g.pl[0].sc[3] = 12; a.equal(E.options(g)[10], 0); E.enter(g, 12); a.equal(g.pl[0].x, 0);
  g = mk(true); a.equal(E.options(g)[10], 0); g.pl[0].sc[3] = 12; a.equal(E.options(g)[10], 40); E.enter(g, 10); a.equal(E.totals(g.pl[0]).extra, 50);
});
test('Höchstens drei Würfe, gehaltene bleiben', () => { const g = E.newGame('t', [{ name: 'A' }], {}); E.roll(g); const d = [...g.dice]; E.roll(g, [0, 4]); a.equal(g.dice[0], d[0]); a.equal(g.dice[4], d[4]); E.roll(g, []); a.throws(() => E.roll(g, [])); E.enter(g, 12); a.throws(() => E.enter(g, 12)); });
test('Würfel sind gleichverteilt', () => { const c = [0, 0, 0, 0, 0, 0]; for (let i = 0; i < 12000; i++) { const g = E.newGame('t', [{ name: 'A' }], {}); E.roll(g); g.dice.forEach(x => c[x - 1]++); } const chi = c.reduce((s, n) => s + (n - 1e4) ** 2 / 1e4, 0); a.ok(chi < 30, 'chi ' + chi); });
test('Gegner spielen zu Ende, stärkere besser', () => { const avg = l => { let s = 0; for (let i = 0; i < 300; i++) { const g = E.newGame('t', [{ name: 'A' }], { joker: true }); while (!g.done) { if (!g.dice) { E.roll(g); continue; } const m = E.botMove(g, l); m.hold ? E.roll(g, m.hold) : E.enter(g, m.cat); } s += E.totals(g.pl[0]).sum; } return s / 300; }; const [x, y, z] = [1, 2, 3].map(avg); a.ok(x + 20 < y && y + 15 < z, [x, y, z].join()); });
