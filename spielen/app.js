import * as E from './engine.js';
import { sprite, cardSvg, cardName, backSvg } from './karten.js';

const $ = id => document.getElementById(id), main = document.querySelector('main'), blatt = $('blatt');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
let tt; function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 2400); }
document.body.insertAdjacentHTML('afterbegin', sprite());

/* S.bots = Stärke je Computergegner; S.g = laufende Partie {pl:[{name,bot}], rounds:[Reihenfolgen], d: Runde aus engine.js, log, done} */
const KEY = 'paris.spielen.v1', S = { names: [], sel: [], bots: [2, 2], bilanz: { n: 0, w: 0, oa: 0 }, g: null, ...read(KEY, {}) };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { toast('Speichern fehlgeschlagen!'); } };
const WIRTE = ['Gebhard', 'Rosl', 'Xaver', 'Vreni', 'Seppl', 'Kathi', 'Luggi', 'Burga', 'Tone'];
/* Der Computergegner i heißt immer gleich, solange kein Mensch so heißt */
const wirte = () => WIRTE.filter(w => !S.sel.includes(w));
let sel = [], shown = null, timer = 0, sure = false;   /* shown = welcher Mensch seine Karten gerade aufgedeckt hat */

const names = () => { /* eigene Namen und die aus der Strichliste an diesem Handy */
  const L = Object.values(read('scheissparis.v1', {}).players || {}).filter(p => !p.hidden).sort((a, b) => (b.used || 0) - (a.used || 0)).map(p => p.name);
  return [...new Set([...S.names, ...S.sel, ...L.slice(0, 8)])];
};
const humans = g => g.pl.map((p, i) => i).filter(i => !g.pl[i].bot), solo = g => humans(g).length === 1;
const du = (g, p) => solo(g) && !g.pl[p].bot && g.pl[p].name === 'Du';
const nm = (g, p) => esc(g.pl[p].name);
/* „Du legst“ oder „Rosl legt“ */
const satz = (g, p, a, b) => nm(g, p) + ' ' + (du(g, p) ? a : b);
/* Wessen Karten unten liegen: allein immer die eigenen, sonst die dessen, der dran ist und aufgedeckt hat */
const viewer = g => solo(g) ? humans(g)[0] : shown;
/* Tausch, den dieser Mensch noch nicht gesehen hat */
const tausch = (g, p) => p != null && !g.seen?.includes(p) && g.d.swap.some(x => x.from === p || x.to === p);
const myTurn = g => !g.d.over && !g.d.sweep && !g.pl[g.d.turn].bot;

/* ---------- Ansichten ---------- */
const seg = (k, v, o) => '<div class="seg">' + o.map(([x, l]) => '<button data-set="' + k + ':' + x + '" class="' + (x === v ? 'on' : '') + '" aria-pressed="' + (x === v) + '">' + l + '</button>').join('') + '</div>';
function vSetup() {
  const N = names(), h = Math.max(1, S.sel.length), all = h + S.bots.length, d = E.deckFor(Math.min(9, Math.max(2, all))), b = S.bilanz;
  const cards = [5, 26, 9, 34, 16].map((c, i) => cardSvg(c).replace('<svg ', '<svg style="transform:rotate(' + (i - 2) * 9 + 'deg)" ')).join('');
  return '<div class="setup"><div class="fan">' + cards + '</div><h2>Neue Partie</h2><div class="card"><h3>Computergegner</h3>' + seg('bots', S.bots.length, [0, 1, 2, 3, 4, 5, 6, 7, 8].map(x => [x, x])) +
    (S.bots.length ? '<h3>Wie stark spielen sie?</h3><div class="wirte">' + S.bots.map((l, i) => '<div role="group" aria-label="Stärke von ' + wirte()[i] + '"><b>' + wirte()[i] + '</b>' + seg('l' + i, l, Object.entries(E.BOTS).map(([k, t]) => [+k, t])) + '</div>').join('') + '</div>' : '') +
    '<h3>Wer spielt an diesem Handy?</h3><div class="chips">' + N.map(n => '<button class="chip' + (S.sel.includes(n) ? ' on' : '') + '" data-n="' + esc(n) + '" aria-pressed="' + S.sel.includes(n) + '">' + esc(n) + '</button>').join('') +
    '</div><form class="row"><input id="neu" placeholder="Name dazu" aria-label="Name dazu" maxlength="20" autocomplete="off" enterkeyhint="done"><button class="sec">Dazu</button></form>' +
    '<p class="hint">' + (S.sel.length > 1 ? 'Ihr gebt das Handy weiter. Die Karten sind verdeckt, bis der Nächste antippt.' : S.sel.length ? 'Du spielst allein gegen den Computer.' : 'Ohne Auswahl spielst du allein gegen den Computer.') + '</p>' +
    '<div class="btns"><button class="pri" data-a="start"' + (all < 2 || all > 9 ? ' disabled' : '') + '>Partie starten (' + all + ' Spieler)</button></div>' +
    '<p class="hint">' + (all < 2 ? 'Es braucht mindestens zwei Spieler.' : all > 9 ? 'Höchstens neun Spieler.' : 'Jeder bekommt ' + d.length / all + ' Karten' + (d.length === 36 ? '.' : d.length === 35 ? ', der Weli kommt weg.' : ', die Sechser bleiben draußen.')) + '</p></div>' +
    (b.n ? '<div class="card"><h3>Allein gegen den Computer</h3><div>' + b.n + (b.n === 1 ? ' Partie' : ' Partien') + ', ' + b.w + '-mal gewonnen, ' + b.oa + '-mal Oberarschloch</div></div>' : '') + REGELN + '</div>';
}
const REGELN = '<div class="card"><h3>So geht es</h3><ul><li>Alle 36 Karten werden verteilt. In der ersten Runde beginnt, wer den Weli hat. Geht es nicht gleichmäßig auf, legt er ihn weg.</li><li>Du spielst eine Karte oder mehrere gleiche aus, etwa drei Sechser.</li><li>Wer geben will, braucht gleich viele gleiche Karten, die höher sind, also mindestens drei Siebner.</li><li>Reihenfolge: 6, 7, 8, 9, 10, Unter, Ober, König, Ass.</li><li>Passen geht immer. Kommst du nochmal dran, darfst du wieder geben.</li><li>Passen alle anderen, spielst du neu aus. Stiche zählen nichts.</li><li>Wer zuerst keine Karten mehr hat, gewinnt die Runde.</li><li>Vor der nächsten Runde gibt der Letzte dem Ersten seine zwei besten Karten und bekommt dessen zwei schlechteste. Ab vier Spielern tauschen auch der Zweitletzte und der Zweite je eine Karte. Dann beginnt das Oberarschloch.</li><li>Striche und Säcke zählen wie in der Strichliste, bis jemand ' + E.LIMIT + ' hat.</li></ul></div>';

const said = (g, p) => { const a = g.d.act[p], o = g.d.out.indexOf(p); return a === 'passt' ? 'passt' : a ? (a.length > 1 ? a.length + ' ' : '') + E.rankName(E.rank(a[0]), a.length) : o >= 0 ? 'ist raus' : ''; };
function vOpp(g, p) {
  const d = g.d, n = d.hands[p].length, o = d.out.indexOf(p);
  return '<div class="opp' + (!d.over && !d.sweep && d.turn === p ? ' now' : '') + (o >= 0 ? ' gone' : '') + '"><b>' + nm(g, p) + '</b><span class="backs">' + (o >= 0 ? '<i>' + (o + 1) + '.</i>' : backSvg.repeat(Math.min(n, 4)) + '<i aria-label="' + n + (n === 1 ? ' Karte">' : ' Karten">') + n + '</i>') + '</span><span class="said">' + said(g, p) + '</span></div>';
}
/* Hand sortiert nach Rang; ab zehn Karten zwei Reihen, geteilt zwischen zwei Rängen */
function vHand(g, me) {
  const d = g.d, h = d.hands[me], ok = myTurn(g) && d.turn === me && !tausch(g, me) ? new Set(E.moves(d).map(m => E.rank(m[0]))) : null;
  let cut = h.length;
  if (h.length > 9) { const mid = h.length / 2; cut = Math.ceil(mid); for (let i = 1; i < h.length; i++) if (E.rank(h[i]) !== E.rank(h[i - 1]) && i <= 10 && h.length - i <= 10 && (E.rank(h[cut]) === E.rank(h[cut - 1]) || Math.abs(i - mid) < Math.abs(cut - mid))) cut = i; }
  return '<div class="hands">' + [h.slice(0, cut), h.slice(cut)].filter(r => r.length).map(r => '<div class="hand" style="grid-template-columns:' + (r.length > 1 ? 'repeat(' + (r.length - 1) + ',minmax(0,calc(var(--cw) + 5px))) ' : '') + 'var(--cw)">' +
    r.map(c => '<button class="k' + (sel.includes(c) ? ' sel' : '') + (ok && !ok.has(E.rank(c)) ? ' no' : '') + '" data-c="' + c + '" aria-label="' + cardName(c) + '" aria-pressed="' + sel.includes(c) + '"' + (ok && ok.has(E.rank(c)) ? '' : ' disabled') + '>' + cardSvg(c) + '</button>').join('') + '</div>').join('') + '</div>';
}
const legt = c => (c.length > 1 ? c.length + ' ' : '') + E.rankName(E.rank(c[0]), c.length);
function anfang(g) {
  const d = g.d, p = d.turn;
  if (d.swap.length) return satz(g, p, 'beginnst', 'beginnt') + ' als Oberarschloch.';
  return satz(g, p, 'hast', 'hat') + ' den Weli' + (E.deckFor(g.pl.length).includes(E.WELI) ? ' und ' : ', ' + (du(g, p) ? 'legst' : 'legt') + ' ihn weg und ') + (du(g, p) ? 'beginnst.' : 'beginnt.');
}
function vTable(g) {
  const d = g.d, me = viewer(g), n = g.pl.length, from = me ?? humans(g)[0], opps = Array.from({ length: n }, (_, i) => (from + i) % n).filter(p => p !== me), my = myTurn(g) && d.turn === me;
  const msg = d.over ? 'Die Runde ist vorbei.' : d.sweep ? '<b>' + satz(g, d.top.p, 'machst', 'macht') + ' den Stich.</b>'
    : !d.played.length && !(my && d.swap.length) ? '<b>' + anfang(g) + '</b>'
    : my ? '<b>Du bist dran.</b> ' + (!d.top ? 'Spiel eine oder mehrere gleiche aus.' : E.moves(d).length ? (d.top.cards.length > 1 ? d.top.cards.length + ' gleiche, höher als ' : 'Höher als ') + E.rankName(E.rank(d.top.cards[0])) + '.' : 'Du kannst nicht geben.')
    : nm(g, d.turn) + (g.pl[d.turn].bot ? ' überlegt …' : ' ist dran.');
  let low;
  if (tausch(g, me)) {
    const [bek, gib] = [d.swap.find(x => x.to === me), d.swap.find(x => x.from === me)], K = x => '<div class="pile">' + x.cards.map(cardSvg).join('') + '</div>';
    return '<div class="table tausch"><div class="mid"><h2>Kartentausch</h2><div><div>Du bekommst von <b>' + nm(g, bek.from) + '</b></div>' + K(bek) + '</div><div><div>Du gibst <b>' + nm(g, gib.to) + '</b></div>' + K(gib) + '</div></div>' +
      '<div class="me"><div class="mehd"><b>Deine Karten nach dem Tausch</b></div>' + vHand(g, me) + '<div class="act"><button class="pri one" data-a="getauscht">Weiter</button></div></div></div>';
  }
  if (me != null) {
    const can = my && sel.length && E.legal(d, sel);
    low = '<div class="mehd"><b>' + (solo(g) ? 'Deine Karten' : nm(g, me)) + '</b><span>' + (d.out.includes(me) ? 'Du bist ' + (d.out.indexOf(me) + 1) + '.' : d.hands[me].length + (d.hands[me].length === 1 ? ' Karte' : ' Karten')) + '</span></div>' + vHand(g, me) +
      '<div class="act">' + (d.over ? '<button class="pri one" data-a="erg">Ergebnis ansehen</button>'
      : d.out.includes(me) ? '<button class="sec one" data-a="schnell">Runde schnell fertig spielen</button>'
      : '<button class="sec" data-a="pass"' + (my && d.top ? '' : ' disabled') + '>Passen</button><button class="pri" data-a="legen"' + (can ? '' : ' disabled') + '>' + (can ? legt(sel) + ' legen' : 'Karten legen') + '</button>') + '</div>';
  } else low = '<div class="zu">' + (d.over ? '<button class="pri" data-a="erg">Ergebnis ansehen</button>' : myTurn(g) ? '<span>Handy an <b>' + nm(g, d.turn) + '</b> geben</span><button class="pri" data-a="auf">Ich bin ' + nm(g, d.turn) + ', Karten zeigen</button>' : '<span>Die Karten sind verdeckt.</span>') + '</div>';
  return '<div class="table"><div class="opps' + (opps.length > 4 ? ' many' : '') + '">' + opps.map(p => vOpp(g, p)).join('') + '</div>' +
    '<div class="mid">' + (d.top ? '<div class="pile' + (d.top.p === me ? ' mine' : '') + '" role="img" aria-label="Auf dem Tisch: ' + legt(d.top.cards) + '">' + d.top.cards.map(cardSvg).join('') + '</div><div>' + satz(g, d.top.p, 'legst', 'legt') + ' ' + legt(d.top.cards) + '</div>' : '<div class="leer"></div>') + '<div class="msg" aria-live="polite">' + msg + '</div></div>' +
    '<div class="me">' + low + '</div></div>';
}
function tally(n) {
  let h = '';
  for (; n > 0; n -= 5) h += n >= 5 ? '<svg class="ty" viewBox="0 0 34 28" aria-hidden="true"><path d="M5 3v22M12 3v22M19 3v22M26 3v22M1 21L33 7"/></svg>' : '<svg class="ty" viewBox="0 0 ' + (n * 7 + 3) + ' 28" aria-hidden="true"><path d="' + Array.from({ length: n }, (_, i) => 'M' + (5 + i * 7) + ' 3v22').join('') + '"/></svg>';
  return h;
}
const SACK = '<svg class="sk" viewBox="0 0 24 26" aria-hidden="true"><path d="M8 1h8l-2.500 5h-3z"/><path d="M9.500 7C2 10.500 1 18 3.200 22c1.200 2.200 3.800 2.800 8.800 2.800s7.600-.6 8.800-2.800C23 18 22 10.500 14.500 7z"/></svg>';
const bal = v => v > 0 ? v + (v > 1 ? ' Striche' : ' Strich') : v < 0 ? -v + (v < -1 ? ' Säcke' : ' Sack') : '±0';
function vBlatt(g) {
  const n = g.pl.length, B = E.standing(n, g.rounds), last = g.rounds.at(-1), over = g.d.over;
  const order = over ? last : [...B.keys()].sort((a, b) => B[b] - B[a]), hi = Math.max(...B), lo = Math.min(...B);
  const L = v => B.map((x, i) => x === v ? i : -1).filter(i => i >= 0).map(i => nm(g, i)).join(' und ');
  return '<h2>' + (g.done ? 'Partie vorbei!' : over ? 'Runde ' + g.rounds.length : 'Stand nach ' + g.rounds.length + (g.rounds.length === 1 ? ' Runde' : ' Runden')) + '</h2>' +
    (g.done ? '<p>' + (hi >= E.LIMIT ? 'Gewonnen: <b>' + L(hi) + '</b>. ' : '') + (lo <= -E.LIMIT ? 'Oberarschloch der Partie: <b>' + L(lo) + '</b>.' : '') + '</p>' : '') +
    '<ul class="board">' + order.map((p, i) => { const a = E.award(n, i + 1), v = B[p]; return '<li><span class="n">' + (over ? i + 1 + '. ' : '') + nm(g, p) + (over ? '<span class="tag t-' + a.k + '">' + a.l + '</span>' : '') + '</span><span class="v">' + bal(v) + '</span><span class="marks">' + (v > 0 ? tally(v) : SACK.repeat(-v)) + '</span></li>'; }).join('') + '</ul>' +
    '<p class="hint">Striche und Säcke heben sich auf. Schluss ist bei ' + E.LIMIT + '.</p><div class="btns">' +
    (g.done ? '<button class="sec" data-a="ende">Neue Einstellungen</button><button class="pri" data-a="nochmal">Nochmal</button>'
    : '<button class="sec" data-a="' + (sure ? 'ende' : 'sure') + '">' + (sure ? 'Wirklich beenden?' : 'Partie beenden') + '</button>' + (over ? '<button class="pri" data-a="weiter">Nächste Runde</button>' : '<button class="pri" data-a="zu">Weiterspielen</button>')) + '</div>';
}
function render() {
  const g = S.g, foc = document.activeElement?.dataset?.c, neu = $('neu')?.value, top = main.scrollTop;
  $('stand').hidden = !g;
  main.innerHTML = g ? vTable(g) : vSetup();
  if (!g) { main.scrollTop = top; if (neu) $('neu').value = neu; }
  if (foc) main.querySelector('[data-c="' + foc + '"]')?.focus({ preventScroll: true });
  if (blatt.open && g) blatt.innerHTML = vBlatt(g);
}
function showBlatt() { sure = false; blatt.innerHTML = vBlatt(S.g); blatt.tabIndex = -1; if (!blatt.open) blatt.showModal(); blatt.focus(); }

/* ---------- Ablauf ---------- */
function start(pl) {
  S.g = { pl, rounds: [], d: E.deal(pl.length), done: false };
  sel = []; shown = null; clearTimeout(timer); save(); render(); main.scrollTop = 0; tick(900);
}
function put(cards) {
  const g = S.g; E.play(g.d, cards); sel = [];
  if (g.d.over) {
    g.rounds.push([...g.d.out]);
    const B = E.standing(g.pl.length, g.rounds);
    if (E.finished(B)) { g.done = true; if (solo(g)) { const v = B[humans(g)[0]]; S.bilanz.n++; if (v >= E.LIMIT) S.bilanz.w++; if (v <= -E.LIMIT) S.bilanz.oa++; } }
  }
  save();
}
/* Ein Schritt nach dem anderen, damit man zusehen kann */
function tick(ms = 1000) {
  clearTimeout(timer);
  const g = S.g; if (!g || myTurn(g) || solo(g) && tausch(g, viewer(g))) return;
  timer = setTimeout(() => {
    if (blatt.open && !g.d.over || document.hidden) return tick(400);
    if (g.d.over) return showBlatt();
    if (g.d.sweep) { E.clear(g.d); save(); } else put(E.botMove(g.d, g.pl[g.d.turn].bot));
    if (!solo(g) && myTurn(g) && shown !== g.d.turn) shown = null;
    render(); tick(g.d.sweep ? 1500 : g.d.over ? 1300 : 1000);
  }, ms);
}
const ACT = {
  start() {
    const H = S.sel.length ? S.sel : ['Du'], W = wirte();
    /* Menschen und Computer abwechselnd an den Tisch setzen */
    const pl = [], B = S.bots.map((bot, i) => ({ name: W[i], bot })), P = H.map(name => ({ name }));
    while (P.length || B.length) { if (P.length) pl.push(P.shift()); if (B.length) pl.push(B.shift()); }
    start(pl);
  },
  pass() { put(null); if (!solo(S.g)) shown = null; render(); tick(S.g.d.sweep ? 1500 : 800); },
  legen() { if (!E.legal(S.g.d, sel)) return; put([...sel]); if (!solo(S.g)) shown = null; render(); tick(S.g.d.sweep ? 1500 : 1000); },
  auf() { shown = S.g.d.turn; sel = []; render(); },
  getauscht() { const g = S.g; g.seen = [...(g.seen || []), viewer(g)]; save(); render(); tick(); },
  schnell() { const g = S.g; while (!g.d.over && !myTurn(g)) g.d.sweep ? E.clear(g.d) : put(E.botMove(g.d, g.pl[g.d.turn].bot, Math.random, 30, 40)); render(); if (g.d.over) showBlatt(); },
  erg: showBlatt,
  sure() { sure = true; blatt.innerHTML = vBlatt(S.g); },
  zu() { blatt.close(); },
  weiter() { blatt.close(); S.g.d = E.deal(S.g.pl.length, Math.random, S.g.rounds.at(-1)); S.g.seen = []; sel = []; shown = null; save(); render(); tick(); },
  nochmal() { blatt.close(); start(S.g.pl); },
  ende() { blatt.close(); clearTimeout(timer); S.g = null; save(); render(); }
};
/* Tipp auf eine Karte nimmt gleich alle nötigen gleichen dazu; einzelne lassen sich wieder abwählen */
function pick(c) {
  const d = S.g.d, r = E.rank(c), same = d.hands[d.turn].filter(x => E.rank(x) === r), n = d.top ? d.top.cards.length : same.length;
  if (sel.includes(c)) sel = d.top ? [] : sel.filter(x => x !== c);
  else if (!d.top && sel.length && E.rank(sel[0]) === r) sel.push(c);
  else sel = [c, ...same.filter(x => x !== c)].slice(0, n);
  render();
}
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  const D = b.dataset;
  if (D.a) return ACT[D.a]();
  if (D.c) return pick(+D.c);
  if (D.set) { const [k, v] = D.set.split(':'); if (k === 'bots') S.bots = Array.from({ length: +v }, (_, i) => S.bots[i] || S.bots.at(-1) || 2); else S.bots[k.slice(1)] = +v; save(); return render(); }
  if (D.n) { S.sel = S.sel.includes(D.n) ? S.sel.filter(x => x !== D.n) : [...S.sel, D.n]; save(); return render(); }
  if (b.id === 'stand') showBlatt();
});
document.addEventListener('submit', e => {
  e.preventDefault(); const v = $('neu').value.trim(); if (!v) return;
  if (!S.names.includes(v)) S.names.unshift(v); if (!S.sel.includes(v)) S.sel.push(v);
  $('neu').value = ''; save(); render();
});
blatt.addEventListener('close', () => { if (S.g) render(); });
render(); tick();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('../sw.js').catch(() => {});
