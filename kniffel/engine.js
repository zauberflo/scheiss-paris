/* Spielregeln und Computergegner. Läuft unverändert im Browser und im Online-Dienst. */
export const CATS = ['Einser', 'Zweier', 'Dreier', 'Vierer', 'Fünfer', 'Sechser', 'Dreierpasch', 'Viererpasch', 'Full House', 'Kleine Straße', 'Große Straße', 'Kniffel', 'Chance'];
export const BOTS = [null, { name: 'Lotte', l: 'leicht' }, { name: 'Sepp', l: 'mittel' }, { name: 'Die Wirtin', l: 'stark' }];
export const MAXP = 6;

/* ---------- Wertung ---------- */
const count = d => { const c = [0, 0, 0, 0, 0, 0]; for (const x of d) c[x - 1]++; return c; };
function scoreCounts(c, k) {
  if (k < 6) return c[k] * (k + 1);
  const sum = c.reduce((s, n, i) => s + n * (i + 1), 0), m = Math.max(...c), eye = c.indexOf(m) + 1;
  let run = 0, best = 0;
  for (const n of c) { run = n ? run + 1 : 0; if (run > best) best = run; }
  switch (k) {
    /* Hausregel: Beim Pasch zählen nur die drei bzw. vier gleichen Würfel */
    case 6: return m >= 3 ? 3 * eye : 0;
    case 7: return m >= 4 ? 4 * eye : 0;
    case 8: return m === 3 && c.includes(2) ? 25 : 0;
    case 9: return best >= 4 ? 30 : 0;
    case 10: return best >= 5 ? 40 : 0;
    case 11: return m === 5 ? 50 : 0;
    default: return sum;
  }
}
export const score = (dice, k) => scoreCounts(count(dice), k);
/* Hausregel: weiterer Kniffel gibt 50 Extrapunkte und gilt als Joker, wenn das obere Feld seiner Zahl schon voll ist */
export const isExtra = (g, p, dice) => !!g.opt.joker && g.pl[p].sc[11] === 50 && score(dice, 11) === 50;
export function options(g) {
  const p = g.turn, sc = g.pl[p].sc, d = g.dice, o = {};
  if (!d) return o;
  const joker = isExtra(g, p, d) && sc[d[0] - 1] != null;
  for (let k = 0; k < 13; k++) if (sc[k] == null) o[k] = joker && k >= 8 && k <= 10 ? [25, 30, 40][k - 8] : score(d, k);
  return o;
}
export function totals(pl) {
  let up = 0, low = 0;
  pl.sc.forEach((v, k) => { if (v != null) k < 6 ? up += v : low += v; });
  const bonus = up >= 63 ? 35 : 0, extra = (pl.x || 0) * 50;
  return { up, bonus, low, extra, sum: up + bonus + low + extra };
}
export const filled = pl => pl.sc.filter(v => v != null).length;
export const round = g => Math.min(13, Math.min(...g.pl.map(filled)) + 1);
export const ranking = g => g.pl.map((p, i) => ({ i, sum: totals(p).sum })).sort((a, b) => b.sum - a.sum)
  .map((r, _, a) => ({ ...r, rank: a.findIndex(x => x.sum === r.sum) + 1 }));

/* ---------- Ablauf ---------- */
export const newGame = (id, pl, opt) => ({ id, created: Date.now(), opt, turn: 0, dice: null, held: [], rolls: 0, done: false,
  pl: pl.map(p => ({ ...p, sc: Array(13).fill(null), x: 0 })) });
const d6 = () => { const a = new Uint8Array(1); do crypto.getRandomValues(a); while (a[0] > 251); return a[0] % 6 + 1; };
/* hold: Stellen (0 bis 4), die liegen bleiben */
export function roll(g, hold = []) {
  if (g.done || g.rolls >= 3) throw Error('Kein Wurf mehr übrig');
  if (!g.dice) hold = [];
  if (hold.length === 5) throw Error('Alle Würfel sind gehalten');
  g.dice = [0, 1, 2, 3, 4].map(i => hold.includes(i) ? g.dice[i] : d6());
  g.held = hold; g.rolls++;
}
export function setDice(g, dice) {
  if (g.done || !Array.isArray(dice) || dice.length !== 5 || !dice.every(x => Number.isInteger(x) && x >= 1 && x <= 6)) throw Error('Fünf Würfel eintragen');
  g.dice = [...dice]; g.held = []; g.rolls = 3;
}
export function enter(g, k) {
  const o = options(g);
  if (!(k in o)) throw Error('Dieses Feld geht nicht');
  const p = g.pl[g.turn], dice = g.dice;
  if (isExtra(g, g.turn, dice)) p.x++;
  p.sc[k] = o[k]; p.last = { k: +k, v: o[k], d: [...dice].sort() };
  g.dice = null; g.held = []; g.rolls = 0;
  g.turn = (g.turn + 1) % g.pl.length;
  if (g.pl.every(q => filled(q) === 13)) { g.done = true; g.ended = Date.now(); }
}

/* ---------- Computergegner ----------
   MODEL nähert den Wert eines Spielstands (offene Felder, Punkte oben) an die exakt
   ausgerechnete beste Solo-Strategie an (tools/dp.c, tools/fit.py). */
const MODEL = [96,64,80,98,119,141,164,135,88,142,252,163,57,262,-8,-5,-1,2,5,5,3,13,6,20,4,-3,-5,-3,-1,0,5,3,12,7,19,7,0,-3,-3,-2,5,3,10,9,15,9,3,-4,-4,4,3,9,10,13,10,7,-6,3,2,9,13,12,11,10,4,0,9,13,11,12,12,13,6,8,8,14,4,13,8,14,12,5,8,7,16,10,37,10,6,18,16,3,-128,0,0,0,0,0,0,0,0,0,-121,-144,217,181,145,129,19,5,-118,-104,-151,-148,-131,255,182,185,140,77,-29,-111,-145,-151,-153,-64,218,193,195,166,107,-21,-123,-151,-152,-152,0,57,184,196,178,129,-11,-134,-154,-152,-150,0,0,0,0,181,148,-6,-154,-157,-169,0,0,0,0,0,0,0,-6,0,0,0,0];
const memo = new Map();
function value(mask, up) {
  const key = mask * 64 + up; let v = memo.get(key);
  if (v !== undefined) return v;
  if (!mask) return 0;
  v = MODEL[0];
  let q = 14, n = 0, cap = 0;
  for (let i = 0; i < 13; i++) {
    const a = mask >> i & 1;
    if (a) { v += MODEL[1 + i]; if (i < 6) { n++; cap += i + 1; } }
    for (let j = i + 1; j < 13; j++, q++) if (a && mask >> j & 1) v += MODEL[q];
  }
  const x = Math.min(10, 2 * (up >= 63 ? 0 : cap ? (63 - up) / cap : 5)), lo = Math.min(9, Math.floor(x)), b = 92 + n * 11 + lo;
  v = Math.max(0, v + MODEL[b] * (1 - x + lo) + MODEL[b + 1] * (x - lo)) / 10;
  memo.set(key, v); return v;
}
let T = null;
function tables() {
  if (T) return T;
  const keeps = [], kid = {}, fact = [1, 1, 2, 6, 24, 120];
  const gen = (c, left) => { if (c.length === 6) { kid[c.join('')] = keeps.length; keeps.push(c); return; } for (let i = 0; i <= left; i++) gen([...c, i], left - i); };
  gen([], 5);
  const size = c => c.reduce((s, x) => s + x, 0), rolls = keeps.filter(c => size(c) === 5), rid = {};
  rolls.forEach((c, i) => rid[c.join('')] = i);
  const next = keeps.map(k => {
    const free = 5 - size(k), out = [];
    for (const a of keeps) if (size(a) === free) { let p = fact[free] / 6 ** free; for (const x of a) p /= fact[x]; out.push([rid[a.map((x, i) => x + k[i]).join('')], p]); }
    return out;
  });
  const subs = rolls.map(r => keeps.map((k, i) => i).filter(i => keeps[i].every((x, j) => x <= r[j])));
  return T = { keeps, rolls, rid, next, subs, pts: rolls.map(r => CATS.map((_, k) => scoreCounts(r, k))) };
}
const NOISE = [0, 13, 5, 0];
/* Nächster Schritt des Computers: {hold} zum Weiterwürfeln oder {cat} zum Eintragen. Schwächere Gegner verschätzen sich. */
export function botMove(g, level) {
  const t = tables(), pl = g.pl[g.turn], c = count(g.dice), r0 = t.rid[c.join('')], noise = () => (Math.random() - .5) * 2 * NOISE[level];
  const up = Math.min(63, totals(pl).up), open = [];
  let mask = 0; pl.sc.forEach((v, k) => { if (v == null) { open.push(k); mask |= 1 << k; } });
  const worth = (k, s) => { const u = k < 6 ? Math.min(63, up + s) : up; return s + (up < 63 && u === 63 ? 35 : 0) + value(mask ^ 1 << k, u); };
  const real = options(g);
  let cat = open[0], best = -1e9;
  for (const k of open) { const v = worth(k, real[k]) + noise(); if (v > best) { best = v; cat = k; } }
  if (g.rolls >= 3) return { cat };
  let a = t.pts.map(p => { let b = 0; for (const k of open) { const v = worth(k, p[k]); if (v > b) b = v; } return b; }), e;
  const expect = () => t.next.map(n => { let s = 0; for (const [r, p] of n) s += p * a[r]; return s; });
  for (let i = g.rolls; i < 3; i++) { if (e) a = t.subs.map(s => { let b = 0; for (const k of s) if (e[k] > b) b = e[k]; return b; }); e = expect(); }
  let keep = null, bv = -1e9;
  for (const k of t.subs[r0]) { const v = e[k] + noise(); if (v > bv) { bv = v; keep = t.keeps[k]; } }
  const left = [...keep], hold = [];
  g.dice.forEach((d, i) => { if (left[d - 1] > 0) { left[d - 1]--; hold.push(i); } });
  return hold.length === 5 ? { cat } : { hold };
}
