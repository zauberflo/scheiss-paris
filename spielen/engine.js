/* Regeln von Scheiss Paris zum Spielen in der App, ohne Oberfläche.
   Karte = Farbe * 9 + Rang. Farben: 0 Eichel, 1 Schelle, 2 Herz, 3 Laub. Ränge: 0 = Sechser … 8 = Ass. */
export const RANKS = 9, ASS = 8, WELI = 9, MAXP = 6, LIMIT = 10;
export const rank = c => c % 9, suit = c => Math.floor(c / 9);
export const rankName = (r, n = 1) => n > 1 && r > 6 ? ['Könige', 'Asse'][r - 7] : ['Sechser', 'Siebner', 'Achter', 'Neuner', 'Zehner', 'Unter', 'Ober', 'König', 'Ass'][r];
const ALL = Array.from({ length: 36 }, (_, c) => c);

/* Alle bekommen gleich viele Karten. Zu fünft geht es mit 36 nicht auf, dann kommt der Weli weg. */
export const deckFor = n => 36 % n ? ALL.filter(c => c !== WELI) : ALL;

export function shuffle(a, rand = Math.random) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const sorted = h => h.sort((a, b) => rank(a) - rank(b) || a - b);

/* Eine Runde: hands = Karten je Spieler, top = was zu überbieten ist, act = letzte Handlung je Spieler im Stich,
   stich = alles, was im laufenden Stich gelegt wurde [{p, cards}], das Oberste zuletzt,
   out = Reihenfolge, in der die Spieler fertig werden, sweep = Stich ist vorbei und liegt noch da.
   prev = Reihenfolge der vorigen Runde. In der ersten Runde beginnt, wer den Weli hat, danach nach dem Tausch das Oberarschloch.
   Kommt der Weli weg, dann erst, wenn feststeht, wer ihn hat. Wer ihn bekommt, ist Zufall, darum wird er hier gleich ausgelost. */
export function deal(n, rand = Math.random, prev = null) {
  const deck = shuffle(deckFor(n), rand), k = deck.length / n;
  const hands = Array.from({ length: n }, (_, i) => sorted(deck.slice(i * k, (i + 1) * k)));
  const w = hands.findIndex(h => h.includes(WELI)), swap = prev ? exchange(hands, prev) : [];
  return { hands, turn: prev ? prev.at(-1) : w < 0 ? Math.floor(rand() * n) : w, swap, top: null, passes: 0, act: Array(n).fill(null), stich: [], played: [], out: [], sweep: false, over: false };
}
/* Der Letzte gibt dem Ersten seine zwei besten Karten und bekommt dessen zwei schlechteste, ab vier Spielern ebenso
   der Zweitletzte und der Zweite mit je einer Karte. */
function exchange(hands, prev) {
  const n = prev.length, L = [];
  for (const [hi, lo, k] of n >= 4 ? [[prev[0], prev[n - 1], 2], [prev[1], prev[n - 2], 1]] : [[prev[0], prev[n - 1], 2]])
    L.push({ from: lo, to: hi, cards: hands[lo].slice(-k) }, { from: hi, to: lo, cards: hands[hi].slice(0, k) });
  for (const { from, to, cards } of L) { hands[from] = hands[from].filter(c => !cards.includes(c)); hands[to] = sorted([...hands[to], ...cards]); }
  return L;
}
const activeCount = d => d.hands.filter(h => h.length).length;
function after(d, p) { do p = (p + 1) % d.hands.length; while (!d.hands[p].length); return p; }

export function legal(d, cards) {
  if (d.sweep || d.over || !cards.length || new Set(cards).size !== cards.length) return false;
  const r = rank(cards[0]);
  return cards.every(c => rank(c) === r && d.hands[d.turn].includes(c)) && (!d.top || cards.length === d.top.cards.length && r > rank(d.top.cards[0]));
}
/* Spielt Karten aus; cards = null heißt passen. Wer gepasst hat, darf im selben Stich später wieder geben. */
export function play(d, cards) {
  const p = d.turn;
  if (!cards) {
    if (!d.top || d.sweep || d.over) throw Error('Passen geht hier nicht');
    d.act[p] = 'passt'; d.passes++;
  } else {
    if (!legal(d, cards)) throw Error('Diese Karten gehen hier nicht');
    d.hands[p] = d.hands[p].filter(c => !cards.includes(c));
    d.top = { p, cards }; d.stich = [...d.stich || [], d.top]; d.act[p] = cards; d.passes = 0; d.played.push(...cards);
    if (!d.hands[p].length) d.out.push(p);
    if (activeCount(d) === 1) { d.out.push(d.hands.findIndex(h => h.length)); d.over = true; return d; }
  }
  /* Über ein Ass kann niemand mehr geben, der Stich ist sofort vorbei */
  const others = d.hands.filter((h, i) => h.length && i !== d.top.p).length;
  if (d.passes >= others || rank(d.top.cards[0]) === ASS) d.sweep = true; else d.turn = after(d, p);
  return d;
}
/* Räumt den Stich weg. Der Stecher spielt aus, ist er schon fertig, der Nächste nach ihm. */
export function clear(d) {
  const p = d.top.p;
  d.turn = d.hands[p].length ? p : after(d, p);
  d.top = null; d.stich = []; d.passes = 0; d.sweep = false; d.act.fill(null);
  return d;
}

/* Alle Züge des Spielers am Zug; welche Farben von gleichen Karten gehen, ist egal */
const groups = h => { const g = Array.from({ length: RANKS }, () => []); h.forEach(c => g[rank(c)].push(c)); return g; };
export function moves(d) {
  const g = groups(d.hands[d.turn]), L = [];
  if (d.top) { const n = d.top.cards.length; for (let r = rank(d.top.cards[0]) + 1; r < RANKS; r++) if (g[r].length >= n) L.push(g[r].slice(0, n)); }
  else for (const c of g) for (let n = c.length; n; n--) L.push(c.slice(0, n));
  return L;
}

/* ---------- Wertung wie in der Strichliste ---------- */
export function award(n, place) {
  if (place === n) return { s: 2, t: 0, k: 'oa', l: 'Oberarschloch' };
  if (place === n - 1 && n >= 4) return { s: 1, t: 0, k: 'a', l: 'Arschloch' };
  if (place === 1) return { s: 0, t: 2, k: 'w', l: 'Erster' };
  if (place === 2 && n >= 4) return { s: 0, t: 1, k: 'z', l: 'Zweiter' };
  return { s: 0, t: 0, k: 'g', l: 'gschloffa' };
}
/* Stand je Spieler: positiv = Striche, negativ = Säcke */
/* Titel am Ende der Partie aus den Ständen: die Letzten Oberarschloch, davor ab vier Spielern das Arschloch. Teilen sich mehrere den letzten Platz, gibt es kein Arschloch. */
export function titel(B) {
  const hi = Math.max(...B), lo = Math.min(...B), einer = B.filter(v => v === lo).length === 1, vor = Math.min(...B.filter(v => v !== lo));
  return B.map(v => v === hi ? 'w' : v === lo ? 'oa' : B.length >= 4 && einer && v === vor ? 'a' : '');
}
export const standing = (n, rounds) => { const B = Array(n).fill(0); for (const o of rounds) o.forEach((p, i) => { const a = award(n, i + 1); B[p] += a.t - a.s; }); return B; };
export const finished = B => B.some(v => Math.abs(v) >= LIMIT);

/* Ein Zug in einer Partie g = {pl, rounds, d, done}: Ist die Runde aus, kommt sie in die Wertung */
export function turn(g, cards) {
  play(g.d, cards);
  if (g.d.over) { g.rounds.push([...g.d.out]); g.done = finished(standing(g.pl.length, g.rounds)); }
}

/* ---------- Computergegner ---------- */
/* Namen der Computer, der nächste freie ist dran */
const WIRTE = ['Gebhard', 'Rosl', 'Xaver', 'Vreni', 'Seppl', 'Kathi', 'Luggi', 'Burga', 'Tone', 'Marile', 'Hannes'];
export const botName = taken => WIRTE.find(w => !taken.some(t => t.toLowerCase() === w.toLowerCase()));
export const BOTS = { 1: 'Leicht', 2: 'Normal', 3: 'Stark' };

/* Faustregeln: niedrige Karten zuerst, Gleiche zusammenlassen, hohe Karten nicht zu früh hergeben */
function simple(d, rand) {
  const h = d.hands[d.turn], g = groups(h), L = moves(d);
  const danger = Math.min(...d.hands.map((x, i) => i !== d.turn && x.length ? x.length : 99));
  const all = L.find(m => m.length === h.length);
  if (all) return all;
  if (!d.top) {
    const full = L.filter(m => m.length === g[rank(m[0])].length);
    if (danger === 1) return full.find(m => m.length > 1) || full.at(-1);
    return full.find(m => rank(m[0]) < 7) || full[0];
  }
  let best = null, low = 1e9;
  for (const m of L) {
    const r = rank(m[0]), rest = g[r].length - m.length, cost = r + rest * 3;
    if (cost < low) { low = cost; best = m; }
  }
  if (best && danger > 2 && h.length > 4 && (rank(best[0]) >= 7 || low > 9) && rand() < .6) return null;
  return best;
}
const copy = d => ({ ...d, hands: d.hands.map(h => [...h]), act: [...d.act], out: [...d.out], played: [...d.played] });

/* Stark: verteilt die ungesehenen Karten oft zufällig auf die Gegner und spielt jeden möglichen Zug zu Ende.
   Benutzt nur, was auch ein Mensch am Tisch weiß: eigene Karten, gespielte Karten und wie viele die anderen noch haben. */
function strong(d, rand, rounds, ms) {
  const me = d.turn, n = d.hands.length, C = d.top ? [null, ...moves(d)] : moves(d);
  if (C.length < 2) return C[0];
  const seen = new Set([...d.hands[me], ...d.played]), hidden = deckFor(n).filter(c => !seen.has(c)), score = C.map(() => 0), end = Date.now() + ms;
  for (let k = 0; k < rounds && (k < 8 || Date.now() < end); k++) {
    const mix = shuffle(hidden, rand); let at = 0;
    const hands = d.hands.map((h, i) => i === me ? h : mix.slice(at, at += h.length));
    C.forEach((m, i) => {
      const s = play(copy({ ...d, hands }), m);
      while (!s.over && !s.out.includes(me)) s.sweep ? clear(s) : play(s, simple(s, rand));
      const place = s.out.includes(me) ? s.out.indexOf(me) + 1 : n, a = award(n, place);
      score[i] += a.t - a.s - place * .1;
    });
  }
  return C[score.indexOf(Math.max(...score))];
}
export function botMove(d, level, rand = Math.random, rounds = 60, ms = 180) {
  if (level === 3) return strong(d, rand, rounds, ms);
  if (level === 1 && rand() < .35) { const L = d.top ? [null, ...moves(d)] : moves(d); return L[Math.floor(rand() * L.length)]; }
  return simple(d, rand);
}
