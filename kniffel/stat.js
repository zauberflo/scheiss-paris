/* Bestenliste, gerechnet wie bei Scheiss Paris: Elo über Paarvergleiche jeder Partie, dazu Rekorde und Besetzungen */
import * as E from './engine.js';

export const BASE = 1000, K = 32, MINP = 5;
export const keyOf = g => g.pl.map(p => p.name).sort((a, b) => a.localeCompare(b)).join('|');
export const COLS = [['elo', 'Wertung'], ['g', 'Partien'], ['q', 'Platz-%'], ['w', 'Siege'], ['l', 'Letzter'], ['avg', 'Schnitt'], ['best', 'Bestes'], ['kn', 'Kniffel'], ['bo', 'Bonus-%']];
export const val = (x, k) => k === 'q' ? (x.m ? x.q / x.m : -1) : k === 'avg' ? x.sum / x.g : k === 'bo' ? x.bo / x.g : x[k];
export const fmt = (x, k) => { const v = val(x, k); return k === 'q' || k === 'bo' ? (v < 0 ? '–' : Math.round(100 * v) + ' %') : k === 'elo' || k === 'avg' ? Math.round(v) : v; };

/* games: beendete Partien. Allein gespielte zählen für Schnitt und Rekord, aber nicht für die Wertung.
   Wer aussteigt, gilt als Letzter, die Punkte des Computers danach zählen nicht für die eigenen Zahlen. */
export function compute(games, filt = 'all') {
  const P = Object.create(null), recs = { best: null, win: null, last: null, lead: null }, run = Object.create(null);
  const more = (k, v, name, at) => { if (!recs[k] || v > recs[k].v) recs[k] = { v, name, at }; };
  for (const g of games.filter(g => filt === 'all' || keyOf(g) === filt).sort((a, b) => a.ended - b.ended)) {
    const n = g.pl.length, H = g.pl.map(p => {
      const t = E.totals(p), x = P[p.name] ||= { name: p.name, elo: BASE, prev: BASE, g: 0, m: 0, q: 0, w: 0, l: 0, sum: 0, best: 0, kn: 0, bo: 0 };
      return { p, t, x, s: p.gone ? -1 : t.sum, elo: x.elo };
    });
    for (const { p, t, x } of H) {
      x.prev = x.elo; if (p.gone) continue;
      x.g++; x.sum += t.sum; x.best = Math.max(x.best, t.sum); if (t.bonus) x.bo++;
      if (p.sc[11] === 50) x.kn += 1 + (p.x || 0);
      more('best', t.sum, p.name, g.ended);
    }
    if (n < 2) continue;
    const S = H.map(h => h.s), hi = Math.max(...S), lo = Math.min(...S), order = [...S].sort((a, b) => b - a);
    for (const h of H) {
      let d = 0, q = 0;
      for (const o of H) if (o !== h) { const r = h.s > o.s ? 1 : h.s === o.s ? .5 : 0; q += r; d += K * (r - 1 / (1 + 10 ** ((o.elo - h.elo) / 400))) / (n - 1); }
      const x = h.x, u = run[x.name] ||= { w: 0, l: 0 }, w = h.s === hi && !h.p.gone, l = h.s === lo && lo < hi;
      x.elo += d; x.m++; x.q += q / (n - 1); if (w) x.w++; if (l) x.l++;
      u.w = w ? u.w + 1 : 0; u.l = l ? u.l + 1 : 0;
      if (u.w) more('win', u.w, x.name, g.ended); if (u.l) more('last', u.l, x.name, g.ended);
    }
    if (order[1] >= 0 && hi > order[1]) more('lead', hi - order[1], H.find(h => h.s === hi).p.name, g.ended);
  }
  return { rows: Object.values(P).filter(x => x.g || x.m), recs };
}
export function lineups(games) {
  const m = Object.create(null);
  for (const g of games) if (g.pl.length > 1) { const k = keyOf(g); (m[k] ||= { k, c: 0, names: g.pl.map(p => p.name).sort((a, b) => a.localeCompare(b)) }).c++; }
  return Object.values(m).filter(x => x.c > 1).sort((a, b) => b.c - a.c);
}
/* Prüft eine Partie aus einer Sicherungsdatei */
const num = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
export const valid = g => !!g && /^[a-z0-9]{3,24}$/.test(g.id) && Number.isFinite(g.created) && Number.isFinite(g.ended) && g.done === true && Array.isArray(g.pl) && num(g.pl.length, 1, E.MAXP) &&
  g.pl.every(p => p && typeof p.name === 'string' && p.name.length <= 40 && Array.isArray(p.sc) && p.sc.length === 13 && p.sc.every(v => num(v, 0, 50)) && num(p.x ?? 0, 0, 13));
