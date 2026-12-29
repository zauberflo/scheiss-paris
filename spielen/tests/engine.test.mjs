import test from 'node:test'; import a from 'node:assert/strict'; import fs from 'node:fs';
import * as E from '../engine.js';
const rng = s => () => (s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0, ((s ^ s >>> 13) >>> 0) / 2 ** 32);
const C = (s, r) => s * 9 + r;
const round = (hands, turn = 0) => ({ hands, turn, top: null, passes: 0, act: hands.map(() => null), played: [], out: [], sweep: false, over: false });
test('Der laufende Stich merkt sich, wer was gelegt hat, auch wenn der Spieler danach passt', () => {
  const d = round([[C(0, 0), C(0, 4)], [C(1, 1), C(1, 5)], [C(2, 2), C(2, 6)]]);
  E.play(d, [C(0, 0)]); E.play(d, [C(1, 1)]); E.play(d, [C(2, 2)]); E.play(d, null); E.play(d, null);
  a.ok(d.sweep); a.deepEqual(d.stich, [{ p: 0, cards: [C(0, 0)] }, { p: 1, cards: [C(1, 1)] }, { p: 2, cards: [C(2, 2)] }]);
  E.clear(d); a.deepEqual(d.stich, []);
});

test('Gleich viele Karten für alle, Weli nur weg, wenn es sonst nicht aufgeht', () => {
  const size = { 2: 18, 3: 12, 4: 9, 5: 7, 6: 6 };
  for (let n = 2; n <= E.MAXP; n++) {
    const d = E.deal(n, rng(n)), all = d.hands.flat();
    d.hands.forEach(h => a.equal(h.length, size[n])); a.equal(new Set(all).size, all.length);
    a.equal(all.includes(E.WELI), n !== 5);
    if (all.includes(E.WELI)) a.ok(d.hands[d.turn].includes(E.WELI));
  }
});
test('Ab der zweiten Runde: Tausch, dann beginnt das Oberarschloch', () => {
  for (let n = 2; n <= E.MAXP; n++) for (let k = 0; k < 20; k++) {
    const prev = E.shuffle([...Array(n).keys()], rng(k + 1)), a0 = E.deal(n, rng(k)).hands, d = E.deal(n, rng(k), prev), [hi, lo] = [prev[0], prev.at(-1)];
    a.equal(d.turn, lo); a.equal(d.swap.length, n >= 4 ? 4 : 2);
    d.hands.forEach((h, i) => a.equal(h.length, a0[i].length)); a.deepEqual(d.hands.flat().sort(), a0.flat().sort());
    a.deepEqual(d.swap[0], { from: lo, to: hi, cards: a0[lo].slice(-2) }); a.deepEqual(d.swap[1], { from: hi, to: lo, cards: a0[hi].slice(0, 2) });
    d.swap[0].cards.forEach(c => a.ok(d.hands[hi].includes(c)));
    if (n >= 4) { a.deepEqual(d.swap[2], { from: prev.at(-2), to: prev[1], cards: a0[prev.at(-2)].slice(-1) }); a.equal(d.swap[3].cards[0], a0[prev[1]][0]); }
  }
});
test('Drei Sechser brauchen drei gleiche höhere', () => {
  const d = round([[C(0, 0), C(1, 0), C(2, 0), C(0, 5)], [C(0, 1), C(1, 1), C(2, 1), C(3, 1), C(0, 8), C(1, 8)]]);
  E.play(d, [C(0, 0), C(1, 0), C(2, 0)]);
  a.ok(!E.legal(d, [C(0, 1), C(1, 1)])); a.ok(!E.legal(d, [C(0, 1), C(1, 1), C(2, 1), C(3, 1)]));
  a.ok(!E.legal(d, [C(0, 1), C(0, 8), C(1, 8)])); a.ok(!E.legal(d, [C(0, 8)]));
  a.ok(E.legal(d, [C(0, 1), C(1, 1), C(2, 1)])); a.equal(E.moves(d).length, 1);
});
test('Gleich hohe Karten überbieten nicht', () => {
  const d = round([[C(0, 3), C(0, 4)], [C(1, 3), C(1, 4)]]); E.play(d, [C(0, 3)]);
  a.ok(!E.legal(d, [C(1, 3)])); a.ok(E.legal(d, [C(1, 4)]));
});
test('Nach dem Passen darf man im selben Stich wieder geben, danach spielt der Stecher aus', () => {
  const d = round([[C(0, 1), C(0, 6), C(0, 7)], [C(1, 5), C(1, 7), C(1, 0)], [C(2, 2), C(2, 6), C(2, 0)]]);
  E.play(d, [C(0, 1)]); E.play(d, null); E.play(d, [C(2, 2)]); E.play(d, null); a.equal(d.turn, 1);
  E.play(d, [C(1, 5)]); a.ok(!d.sweep); E.play(d, null); E.play(d, null); a.ok(d.sweep);
  E.clear(d); a.equal(d.turn, 1); a.throws(() => E.play(d, null));
});
test('Ist der Stecher fertig, spielt der Nächste aus; am Ende steht die Reihenfolge', () => {
  const d = round([[C(0, 7)], [C(1, 1), C(1, 2)], [C(2, 1), C(2, 8)]]);
  E.play(d, [C(0, 7)]); E.play(d, null); a.ok(!d.sweep); E.play(d, [C(2, 8)]); a.ok(d.sweep); E.clear(d); a.equal(d.turn, 2);
  E.play(d, [C(2, 1)]); a.ok(d.over); a.deepEqual(d.out, [0, 2, 1]);
});
test('Stecher fertig und alle passen', () => {
  const d = round([[C(0, 7)], [C(1, 1), C(1, 2)], [C(2, 1), C(2, 3)]]);
  E.play(d, [C(0, 7)]); E.play(d, null); E.play(d, null); a.ok(d.sweep); E.clear(d); a.equal(d.turn, 1);
});
test('Wertung ist dieselbe wie in der Strichliste', () => {
  const src = fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8').match(/function award\(n,p\)\{[\s\S]*?\n\}/)[0];
  const award = new Function(src + 'return award')();
  for (let n = 2; n <= 9; n++) for (let p = 1; p <= n; p++) a.deepEqual(E.award(n, p), award(n, p));
});
test('Partie endet bei 10 Strichen oder 10 Säcken, beides hebt sich auf', () => {
  a.deepEqual(E.standing(5, [[0, 1, 2, 3, 4], [4, 3, 2, 1, 0]]), [0, 0, 0, 0, 0]); a.deepEqual(E.standing(5, [[0, 1, 2, 3, 4]]), [2, 1, 0, -1, -2]);
  const r = [0, 1, 2, 3]; a.ok(!E.finished(E.standing(4, Array(4).fill(r)))); a.ok(E.finished(E.standing(4, Array(5).fill(r))));
});
test('Ganze Runden laufen mit allen Stärken durch', () => {
  for (let n = 2; n <= E.MAXP; n++) for (let l = 1; l <= 3; l++) for (let k = 0; k < (l === 3 ? 2 : 60); k++) {
    const r = rng(n * 1000 + l * 100 + k), d = E.deal(n, r); let s = 0;
    while (!d.over) { a.ok(++s < 500); d.sweep ? E.clear(d) : E.play(d, E.botMove(d, l, r, 8, 1e9)); }
    a.deepEqual([...d.out].sort(), [...Array(n).keys()]);
  }
});
test('Der starke Computer schaut nicht in fremde Karten', () => {
  for (let k = 0; k < 20; k++) {
    const d = E.deal(3, rng(k)), x = structuredClone(d), [p, q] = [0, 1, 2].filter(i => i !== d.turn);
    [x.hands[p], x.hands[q]] = [x.hands[q], x.hands[p]];
    a.deepEqual(E.botMove(d, 3, rng(5), 10, 1e9), E.botMove(x, 3, rng(5), 10, 1e9));
  }
});
test('Titel am Ende: Vorletzter ist Arschloch, ab vier Spielern', () => {
  a.deepEqual(E.titel([10, 3, -2, -2, -3, -6]), ['w', '', '', '', 'a', 'oa']);
  a.deepEqual(E.titel([10, -2, -2, -6]), ['w', 'a', 'a', 'oa']);
  a.deepEqual(E.titel([10, 1, -5, -5]), ['w', '', 'oa', 'oa']);
  a.deepEqual(E.titel([4, 4, 4, -12]), ['w', 'w', 'w', 'oa']);
  a.deepEqual(E.titel([10, 0, -10]), ['w', '', 'oa']);
  a.deepEqual(E.titel([10, -10]), ['w', 'oa']);
});
