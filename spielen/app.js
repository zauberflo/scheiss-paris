import * as E from './engine.js';
import { sprite, cardSvg, cardName, miniSvg, backSvg } from './karten.js';

const $ = id => document.getElementById(id), main = document.querySelector('main'), blatt = $('blatt');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
let tt; function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 2400); }
document.body.insertAdjacentHTML('afterbegin', sprite());

/* S.bots = Stärke je Computergegner; S.g = laufende Partie allein {pl:[{name,bot}], rounds:[Reihenfolgen], d: Runde aus engine.js, done};
   S.tables = Online-Tische dieses Handys {code, token, info, st} */
const KEY = 'paris.spielen.v1', S = { mode: 'allein', name: '', bots: [2, 2], bilanz: { n: 0, w: 0, oa: 0 }, g: null, tables: [], ...read(KEY, {}) };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { toast('Speichern fehlgeschlagen!'); } };
/* So lange bleiben die Karten nach einem Stich oder am Ende der Runde liegen */
const LIEGEN = 2000;
let sel = [], timer = 0, sure = false, busy = false, code = '', raeumen = false, schluss = null;   /* schluss = Ende der vorigen Partie, wenn am Tisch schon jemand „Nochmal“ getippt hat; raeumen = „Tische entfernen“ ist offen */
let ichWars = false;   /* ich selbst habe „Nochmal“ getippt */
let ganzerStich = false;   /* im Blatt steht gerade der ganze Stich statt des Spielstands */
let O = null;   /* offener Online-Tisch: Antwort des Dienstes, dazu at = Zeitpunkt der Antwort */
if (window.EINLADUNG) { code = window.EINLADUNG; S.mode = 'online'; history.replaceState(null, '', location.pathname); }

/* Was gerade auf dem Tisch liegt. Allein sitzt der Mensch immer auf Platz 0. */
const cur = () => O ? O.g : S.g, me = () => O ? O.me : 0;
const nm = (g, p) => esc(g.pl[p].name);
/* „Du legst“ oder „Rosl legt“ */
const satz = (g, p, a, b) => p === me() ? 'Du ' + a : nm(g, p) + ' ' + b;
/* Tausch, der noch nicht bestätigt ist */
const runde = g => (O ? g.id : '') + '|' + g.rounds.length;
const tausch = g => !g.d.over && S.seen !== runde(g) && g.d.swap.some(x => x.from === me() || x.to === me());
const dran = g => !g.d.over && !g.d.sweep && g.d.turn === me();
const meinZug = g => dran(g) && !tausch(g) && !g.pl[me()].auto;

/* ---------- Ansichten ---------- */
const seg = (k, v, o) => '<div class="seg">' + o.map(([x, l]) => '<button data-set="' + k + ':' + x + '" class="' + (x === v ? 'on' : '') + '" aria-pressed="' + (x === v) + '">' + l + '</button>').join('') + '</div>';
function botRows(L, k, names) {
  return '<div class="wirte">' + L.map((l, i) => l && '<div role="group" aria-label="Stärke von ' + names[i] + '"><b>' + names[i] + '</b>' + seg(k + i, l, Object.entries(E.BOTS).map(([x, t]) => [+x, t])) + '</div>').filter(Boolean).join('') + '</div>';
}
const FAN = () => '<div class="fan">' + [5, 26, 9, 34, 16].map((c, i) => cardSvg(c).replace('<svg ', '<svg style="transform:rotate(' + (i - 2) * 9 + 'deg)" ')).join('') + '</div>';
const MODE = () => seg('mode', S.mode, [['allein', 'Allein'], ['online', 'Mit Freunden']]);
function vSetup() {
  const n = S.bots.length + 1, k = E.deckFor(n).length / n, b = S.bilanz, names = [];
  while (names.length < S.bots.length) names.push(E.botName(names));
  return '<div class="setup">' + FAN() + MODE() + '<div class="card"><h3>Wie viele Computergegner?</h3>' + seg('bots', S.bots.length, [1, 2, 3, 4, 5].map(x => [x, x])) + '<h3>Wie stark spielen sie?</h3>' + botRows(S.bots, 'l', names) +
    '<div class="btns"><button class="pri" data-a="start">Partie starten</button></div><p class="hint">Jeder bekommt ' + k + ' Karten' + (n === 5 ? ', der Weli kommt weg.' : '.') + '</p></div>' +
    (b.n ? '<div class="card"><h3>Deine Partien</h3><div>' + b.n + (b.n === 1 ? ' Partie' : ' Partien') + ', ' + b.w + '-mal gewonnen, ' + b.oa + '-mal Oberarschloch</div></div>' : '') + REGELN + '</div>';
}
function vOnline() {
  const T = S.tables;
  return '<div class="setup">' + FAN() + MODE() + (T.length ? '<div class="card"><h3>Deine Tische</h3>' + T.map(t => { const c = t.code.toUpperCase(), i = '<b>' + c + '</b><span>' + esc(t.info) + (t.st ? '<small>' + esc(t.st) + '</small>' : '') + '</span>';
      return raeumen ? '<div class="item">' + i + '<button class="ghost" data-weg="' + t.code + '" aria-label="Tisch ' + c + ' entfernen">' + (sure === t.code ? 'Wirklich?' : 'Entfernen') + '</button></div>' : '<button class="item" data-t="' + t.code + '">' + i + '</button>'; }).join('') +
      (raeumen ? '<p class="hint">Läuft dort noch eine Partie, spielt der Computer für dich fertig.</p>' : '') + '<div class="btns"><button class="ghost" data-a="raeumen">' + (raeumen ? 'Fertig' : 'Tische entfernen') + '</button></div></div>' : '') + '<div class="card"><h3><label for="name">Dein Name</label></h3><input id="name" value="' + esc(S.name) + '" placeholder="So sehen dich die anderen" maxlength="16" autocomplete="nickname">' +
    '<h3><label for="code">Einem Tisch beitreten</label></h3><form class="row"><input id="code" value="' + esc(code) + '" placeholder="Tischcode" maxlength="5" autocapitalize="none" autocomplete="off" spellcheck="false"><button class="pri">Beitreten</button></form>' +
    '<div class="btns"><button class="sec" data-a="scan">QR-Code scannen</button></div>' +
    '<h3>Oder selbst einen Tisch eröffnen</h3><button class="sec w" data-a="table">Neuen Tisch eröffnen</button><p class="hint">Jeder spielt am eigenen Handy, höchstens ' + E.MAXP + ' am Tisch. Computergegner könnt ihr dazusetzen.</p></div>' + REGELN + '</div>';
}
function vLobby(g) {
  const host = O.host === me(), L = g.pl.map(p => host && p.bot || 0);
  return '<div class="setup"><h2>Tisch ' + g.id.toUpperCase() + '</h2><div class="cols"><div class="card"><h3>Freunde einladen</h3><div class="code">' + g.id.toUpperCase() + '</div><div class="btns"><a class="wa abtn" href="https://wa.me/?text=' + encodeURIComponent(einladung()) + '" target="_blank" rel="noopener">Per WhatsApp einladen</a><button class="sec" data-a="qr">QR-Code zeigen</button><button class="sec" data-a="copy">Link kopieren</button></div>' +
    '<p class="hint">Wer die App als Icon am iPhone hat, scannt den QR-Code dort unter „Mit Freunden“ oder gibt den Tischcode ein.</p></div>' +
    '<div class="card"><h3>Am Tisch (' + g.pl.length + ' von ' + E.MAXP + ')</h3>' + g.pl.map((p, i) => '<div class="platz"><b>' + nm(g, i) + '</b><span>' + (i === me() ? 'das bist du' : p.bot ? 'Computer, ' + E.BOTS[p.bot] : 'Mitspieler') + '</span>' + (host && i !== me() ? '<button class="ghost" data-kick="' + i + '" aria-label="' + nm(g, i) + ' vom Tisch nehmen">✕</button>' : '') + '</div>').join('') +
    (host ? (g.pl.length < E.MAXP ? '<div class="btns"><button class="sec" data-a="bot">Computer dazusetzen</button></div>' : '') + (L.some(Boolean) ? '<h3>Wie stark spielen sie?</h3>' + botRows(L, 'o', g.pl.map((_, i) => nm(g, i))) : '') +
      '<div class="btns"><button class="pri" data-a="ostart"' + (g.pl.length < 2 ? ' disabled' : '') + '>Partie starten</button></div>' + (g.pl.length < 2 ? '<p class="hint">Es fehlt noch jemand am Tisch.</p>' : '')
      : '<p class="hint">' + nm(g, O.host) + ' startet die Partie.</p>') + '</div></div><div class="btns"><button class="sec" data-a="zurueck">Zur Übersicht</button><button class="sec" data-a="' + (sure ? 'raus' : 'sure') + '">' + (sure ? 'Wirklich verlassen?' : 'Tisch verlassen') + '</button></div>' + letzte(g) + '</div>';
}
const letzte = g => g.last ? '<h3>Letzte Partie</h3>' + endstand(g.last.map(x => ({ ...x, ich: x.name === g.pl[me()].name, m: marks(Math.max(x.v, 0), Math.max(-x.v, 0)) }))) : '';
const REGELN = '<div class="card"><h3>So geht es</h3><ul><li>Alle 36 Karten werden verteilt. In der ersten Runde beginnt, wer den Weli hat. Zu fünft legt er ihn weg, damit alle gleich viele haben.</li><li>Du spielst eine Karte oder mehrere gleiche aus, etwa drei Sechser.</li><li>Wer geben will, braucht gleich viele gleiche Karten, die höher sind, also mindestens drei Siebner.</li><li>Reihenfolge: 6, 7, 8, 9, 10, Unter, Ober, König, Ass.</li><li>Passen geht immer. Kommst du nochmal dran, darfst du wieder geben.</li><li>Passen alle anderen, spielst du neu aus. Stiche zählen nichts.</li><li>Wer zuerst keine Karten mehr hat, gewinnt die Runde: 2 Striche. Der Zweite bekommt 1 Strich, das Arschloch 1 Sack, das Oberarschloch 2 Säcke. Alle anderen sind gschloffa. Zu zweit und zu dritt gibt es nur Erster und Oberarschloch.</li><li>Vor der nächsten Runde gibt der Letzte dem Ersten seine zwei besten Karten und bekommt dessen zwei schlechteste. Ab vier Spielern tauschen auch der Zweitletzte und der Zweite je eine Karte. Dann beginnt das Oberarschloch.</li><li>Striche und Säcke heben sich auf. Schluss ist, wenn jemand ' + E.LIMIT + ' Striche oder ' + E.LIMIT + ' Säcke hat.</li></ul></div>';

/* Nur noch Computer im Spiel: Dann darf der Rest der Runde in einem Zug fertig werden */
const nurComputer = g => !g.d.over && g.pl.every((p, i) => p.bot || p.auto || !g.d.hands[i].length);
const said = (g, p) => { const a = g.d.act[p], o = g.d.out.indexOf(p); return g.pl[p].gone && !a && o < 0 ? 'ist weg' : a === 'passt' ? 'passt' : a ? (a.length > 1 ? a.length + ' ' : '') + E.rankName(E.rank(a[0]), a.length) : o >= 0 ? 'ist raus' : ''; };
/* Plätze am Tisch, ich sitze unten. Gespielt wird wie beim Jassen gegen den Uhrzeigersinn, der Nächste sitzt also rechts von mir.
   Je Gegnerzahl die Plätze der Reihe nach als [x, y] von 0 bis 1: erst für hohe, dann für breite Tische. */
const PLATZ = {
  1: [[[.5, 0]], [[.5, 0]]],
  2: [[[1, .25], [0, .25]], [[.94, .2], [.06, .2]]],
  3: [[[1, .5], [.5, 0], [0, .5]], [[1, .6], [.5, 0], [0, .6]]],
  4: [[[1, .62], [.86, 0], [.14, 0], [0, .62]], [[1, .8], [.82, 0], [.18, 0], [0, .8]]],
  5: [[[1, .76], [1, .27], [.5, 0], [0, .27], [0, .76]], [[1, .9], [.85, 0], [.5, 0], [.15, 0], [0, .9]]]
};
/* Wer nach dem jetzigen Zug gefragt wird */
function danach(d) { if (d.over || d.sweep) return -1; let p = d.turn; do p = (p + 1) % d.hands.length; while (!d.hands[p].length && p !== d.turn); return p === d.turn ? -1 : p; }
/* Aus dieser Richtung gleiten die Karten in die Mitte: vom Platz dessen, der sie legt */
function woher(g) {
  if (!g.d.top || g.d.top.p === me()) return '--fx:0px;--fy:80px';
  const n = g.pl.length, [x, y] = PLATZ[n - 1][0][(g.d.top.p - me() - 1 + n) % n];
  return '--fx:' + Math.round((x - .5) * 140) + 'px;--fy:' + Math.round((y - .5) * 110) + 'px';
}
/* Der abgeräumte Stich gleitet zu dem, der ihn gemacht hat. Kopien der Karten fliegen über dem Tisch, darunter geht es schon weiter. */
let lag = null;   /* was beim letzten Zeichnen lag: {id, p} */
const stichId = g => g.d.top && runde(g) + '|' + (g.d.stich?.[0] || g.d.top).cards;
function abraeumen(g) {
  const alt = lag, id = stichId(g), main1 = main.querySelector('.rund'); lag = id ? { id, p: g.d.top.p, r: runde(g) } : null;
  if (!alt || alt.id === id || alt.r !== runde(g) || !main1 || document.hidden || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const n = g.pl.length, ziel = alt.p === me() ? main.querySelector('.mehd') : main1.querySelectorAll('.opp')[(alt.p - me() - 1 + n) % n], z = ziel.getBoundingClientRect(), box = document.createElement('div');
  box.className = 'flug'; box.setAttribute('aria-hidden', 'true');
  const rahmen = main1.querySelector('.stich').getBoundingClientRect();
  for (const s of main1.querySelectorAll('.stich svg,.pile svg')) {
    const r = s.getBoundingClientRect(); if (!r.width || s.closest('.stich') && (r.top < rahmen.top - 1 || r.left < rahmen.left - 1 || r.bottom > rahmen.bottom + 1)) continue;
    const c = s.cloneNode(true); c.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px'; box.append(c);
    c.animate([{ transform: 'none', opacity: 1 }, { opacity: 1, offset: .55 }, { transform: 'translate(' + (z.left + z.width / 2 - r.left - r.width / 2) + 'px,' + (z.top + z.height / 2 - r.top - r.height / 2) + 'px) scale(.3)', opacity: 0 }], { duration: 520, easing: 'cubic-bezier(.5,0,.6,1)', fill: 'forwards' });
  }
  document.body.append(box); setTimeout(() => box.remove(), 540);
}
/* Was im laufenden Stich schon überboten wurde, das Neueste zuerst, also gleich neben den obersten Karten */
const drunter = g => { const L = (g.d.stich || []).slice(0, -1).reverse(); return '<div class="stich">' + L.map(x => '<div role="img" aria-label="' + nm(g, x.p) + ': ' + legt(x.cards) + '"><span>' + x.cards.map(miniSvg).join('') + '</span><small>' + nm(g, x.p) + '</small></div>').join('') + '</div>'; };
function vOpp(g, p, i, nxt) {
  const d = g.d, n = d.hands[p].length, o = d.out.indexOf(p), now = !d.over && !d.sweep && d.turn === p, [a, b] = PLATZ[g.pl.length - 1].map(P => P[i]);
  return '<div class="opp' + (now ? ' now' : nxt === p ? ' next' : '') + (o >= 0 ? ' gone' : '') + '" style="--x:' + a[0] + ';--y:' + a[1] + ';--bx:' + b[0] + ';--by:' + b[1] + '"><em>' + (now ? 'dran' : nxt === p ? 'danach' : '') + '</em><b>' + nm(g, p) + '</b><span class="backs">' + (o >= 0 ? '<i>' + (o + 1) + '.</i>' : backSvg.repeat(Math.min(n, 4)) + '<i aria-label="' + n + (n === 1 ? ' Karte">' : ' Karten">') + n + '</i>') + '</span><span class="said">' + said(g, p) + '</span></div>';
}
/* Hand sortiert nach Rang; ab zehn Karten zwei Reihen, geteilt zwischen zwei Rängen */
function vHand(g) {
  const d = g.d, h = d.hands[me()], ok = meinZug(g) ? new Set(E.moves(d).map(m => E.rank(m[0]))) : null;
  let cut = h.length;
  if (h.length > 9) { const mid = h.length / 2; cut = Math.ceil(mid); for (let i = 1; i < h.length; i++) if (E.rank(h[i]) !== E.rank(h[i - 1]) && i <= 10 && h.length - i <= 10 && (E.rank(h[cut]) === E.rank(h[cut - 1]) || Math.abs(i - mid) < Math.abs(cut - mid))) cut = i; }
  return '<div class="hands">' + [h.slice(0, cut), h.slice(cut)].filter(r => r.length).map(r => '<div class="hand" style="grid-template-columns:' + (r.length > 1 ? 'repeat(' + (r.length - 1) + ',minmax(0,calc(var(--cw) + 5px))) ' : '') + 'var(--cw)">' +
    r.map(c => '<button class="k' + (sel.includes(c) ? ' sel' : '') + (ok && !ok.has(E.rank(c)) ? ' no' : '') + '" data-c="' + c + '" aria-label="' + cardName(c) + '" aria-pressed="' + sel.includes(c) + '"' + (ok && ok.has(E.rank(c)) ? '' : ' disabled') + '>' + cardSvg(c) + '</button>').join('') + '</div>').join('') + '</div>';
}
const legt = c => (c.length > 1 ? c.length + ' ' : '') + E.rankName(E.rank(c[0]), c.length);
function anfang(g) {
  const d = g.d, p = d.turn, du = p === me();
  if (d.swap.length) return satz(g, p, 'beginnst', 'beginnt') + ' als Oberarschloch.';
  return satz(g, p, 'hast', 'hat') + ' den Weli' + (E.deckFor(g.pl.length).includes(E.WELI) ? ' und ' : ', ' + (du ? 'legst' : 'legt') + ' ihn weg und ') + (du ? 'beginnst.' : 'beginnt.');
}
function vTable(g) {
  const d = g.d, m = me(), n = g.pl.length, my = meinZug(g), opps = Array.from({ length: n - 1 }, (_, i) => (m + 1 + i) % n);
  if (tausch(g)) {
    const bek = d.swap.find(x => x.to === m), gib = d.swap.find(x => x.from === m), K = x => '<div class="pile">' + x.cards.map(cardSvg).join('') + '</div>';
    return '<div class="table tausch"><div class="mid"><div class="tw"><h2>Kartentausch</h2><div><div>Du bekommst von <b>' + nm(g, bek.from) + '</b></div>' + K(bek) + '</div><div><div>Du gibst <b>' + nm(g, gib.to) + '</b></div>' + K(gib) + '</div></div></div>' +
      '<div class="me"><div class="mehd"><b>Deine Karten nach dem Tausch</b></div>' + vHand(g) + '<div class="act"><button class="pri one" data-a="getauscht">Weiter</button></div></div></div>';
  }
  const auto = !d.over && g.pl[m].auto, t = d.turn, wartet = !d.over && !d.sweep && !dran(g) && !g.pl[t].bot && !g.pl[t].auto;
  const msg = d.over ? (g.done ? 'Die Partie ist vorbei.' : 'Die Runde ist vorbei.') : d.sweep ? '<b>' + satz(g, d.top.p, 'machst', 'macht') + ' den Stich.</b>'
    : !d.played.length && !(my && d.swap.length) ? '<b>' + anfang(g) + '</b>'
    : my ? '<b>Du bist dran.</b> ' + (!d.top ? 'Spiel eine oder mehrere gleiche aus.' : E.moves(d).length ? (d.top.cards.length > 1 ? d.top.cards.length + ' gleiche, höher als ' : 'Höher als ') + E.rankName(E.rank(d.top.cards[0])) + '.' : 'Du kannst nicht geben.')
    : auto && t === m ? 'Der Computer spielt für dich.' : nm(g, t) + (g.pl[t].bot ? ' überlegt …' : g.pl[t].auto ? ': Der Computer springt ein …' : ' ist dran.');
  const can = my && sel.length && E.legal(d, sel), o = d.out.indexOf(m);
  const nxt = danach(d);
  return '<div class="table"><div class="rund g' + (n - 1) + '"><div class="ring" aria-hidden="true"><i></i><i></i><i></i><i></i></div>' + opps.map((p, i) => vOpp(g, p, i, nxt)).join('') +
    '<div class="sitz' + (dran(g) ? ' now' : nxt === m ? ' next' : '') + '" aria-hidden="true">Du</div>' +
    '<div class="mitte' + (d.stich?.length > 1 ? ' voll' : '') + '" style="--k:' + (d.top?.cards.length || 1) + ';' + woher(g) + '">' + drunter(g) + (d.top ? '<div class="pile" data-liegt="' + g.rounds.length + ':' + d.top.cards + '" role="img" aria-label="Auf dem Tisch: ' + legt(d.top.cards) + '">' + d.top.cards.map(cardSvg).join('') + '</div><div class="wer">' + satz(g, d.top.p, 'legst', 'legt') + ' ' + legt(d.top.cards) + '</div>' : '<div class="leer"></div><div class="wer"></div>') + '<button class="lupe" data-a="stich" aria-label="Ganzen Stich groß zeigen"' + (d.top ? '' : ' hidden') + '></button></div></div>' +
    '<div class="stat"><div class="msg" aria-live="polite">' + msg + '</div>' + (O && wartet && idle() > SKIP ? '<button class="sec" data-a="skip">Computer für ' + nm(g, t) + ' spielen lassen</button>' : '') + '</div>' +
    '<div class="me"><div class="mehd"><b>Deine Karten</b><span>' + (o >= 0 ? 'Du bist ' + (o + 1) + '.' : (nxt === m ? 'Danach du, ' : '') + d.hands[m].length + (d.hands[m].length === 1 ? ' Karte' : ' Karten')) + '</span></div>' + vHand(g) +
    '<div class="act">' + (d.over ? '<button class="pri one" data-a="erg">' + (g.done ? 'Endergebnis' : 'Ergebnis') + ' ansehen</button>'
      : auto ? '<button class="pri one" data-a="back">Selbst weiterspielen</button>'
      : o >= 0 ? (O && !nurComputer(g) ? '' : '<button class="sec one" data-a="schnell">Runde schnell fertig spielen</button>')
      : '<button class="sec" data-a="pass"' + (my && d.top ? '' : ' disabled') + '>Passen</button><button class="pri" data-a="legen"' + (can ? '' : ' disabled') + '>' + (can ? legt(sel) + ' legen' : 'Karten legen') + '</button>') + '</div></div></div>';
}
function tally(n) {
  let h = '';
  for (; n > 0; n -= 5) h += n >= 5 ? '<svg class="ty" viewBox="0 0 34 28" aria-hidden="true"><path d="M5 3v22M12 3v22M19 3v22M26 3v22M1 21L33 7"/></svg>' : '<svg class="ty" viewBox="0 0 ' + (n * 7 + 3) + ' 28" aria-hidden="true"><path d="' + Array.from({ length: n }, (_, i) => 'M' + (5 + i * 7) + ' 3v22').join('') + '"/></svg>';
  return h;
}
const sack = weg => '<svg class="sk' + (weg ? ' x' : '') + '" viewBox="0 0 24 26" aria-hidden="true"><path d="M8 1h8l-2.500 5h-3z"/><path d="M9.500 7C2 10.500 1 18 3.200 22c1.200 2.200 3.800 2.800 8.800 2.800s7.600-.6 8.800-2.800C23 18 22 10.500 14.500 7z"/>' + (weg ? '<path class="xs" d="M2 23L22 3"/>' : '') + '</svg>';
/* Wie in der Strichliste: Jeder Strich streicht einen Sack durch, dahinter steht, was übrig bleibt */
const marks = (t, s) => { const c = Math.min(t, s); return (c ? '<span class="xg">' + sack(true).repeat(Math.min(c, 15)) + (c > 15 ? ' <b>×' + c + '</b>' : '') + '</span>' : '') + (t > s ? tally(t - s) : sack().repeat(s - t)); };
const summen = (n, rounds) => { const T = Array.from({ length: n }, () => ({ t: 0, s: 0 })); for (const o of rounds) o.forEach((p, i) => { const a = E.award(n, i + 1); T[p].t += a.t; T[p].s += a.s; }); return T; };
const bal = v => v > 0 ? v + (v > 1 ? ' Striche' : ' Strich') : v < 0 ? -v + (v < -1 ? ' Säcke' : ' Sack') : '±0';
const KRONE = '<svg viewBox="0 0 58 44" aria-hidden="true"><path fill="#d9a521" d="M6 34L2 10l14 10L29 3l13 17 14-10-4 24z"/><path fill="#a8780f" d="M6 36h46v6H6z"/><g fill="#c8302c"><circle cx="29" cy="28" r="3.500"/><circle cx="16" cy="29" r="2.500"/><circle cx="42" cy="29" r="2.500"/></g></svg>';
/* Endstand der ganzen Partie, L = [{name, v, ich, m}] der Reihe nach. Gleichstand teilt sich den Platz, m sind die gezeichneten Striche und Säcke. */
const TITEL = { w: 'Sieger', a: 'Arschloch', oa: 'Oberarschloch' };
const endstand = L => '<ul class="board">' + L.map((x, i) => { const rang = L.findIndex(y => y.v === x.v) + 1, t = E.titel(L.map(y => y.v))[i];
  return '<li class="' + (x.ich ? 'ich' : '') + '"><span class="n"><span class="platzz">' + rang + '.</span>' + esc(x.name) + (t ? '<span class="tag t-' + t + '">' + TITEL[t] + '</span>' : '') + '</span><span class="v">' + bal(x.v) + '</span><span class="marks">' + x.m + '</span></li>'; }).join('') + '</ul>';
function vEnde(g, m) {
  const n = g.pl.length, B = E.standing(n, g.rounds), T = summen(n, g.rounds), last = g.rounds.at(-1);
  const L = [...B.keys()].sort((a, b) => B[b] - B[a]).map(p => ({ name: g.pl[p].name, v: B[p], ich: p === m, m: marks(T[p].t, T[p].s) })), S1 = L.filter(x => x.v === L[0].v);
  return '<h2>Endergebnis</h2><div class="sieger">' + KRONE + '<b>' + S1.map(x => esc(x.name)).join(' und ') + '</b><span>' + (S1.length > 1 ? 'gewinnen' : S1[0].ich && !O && !schluss ? 'gewinnst' : 'gewinnt') + ' die Partie nach ' + g.rounds.length + ' Runden</span></div>' + endstand(L) +
    '<p class="hint">Letzte Runde: ' + last.map((p, i) => (i + 1) + '. ' + nm(g, p)).join(', ') + '</p>';
}
/* Alles, was im laufenden Stich gelegt wurde, der Reihe nach */
function vStich(g) {
  const L = g.d.stich?.length ? g.d.stich : [g.d.top];
  return '<h2>Dieser Stich</h2><ol class="ganz">' + L.map((x, i) => '<li' + (i === L.length - 1 ? ' class="oben"' : '') + '><span><b>' + nm(g, x.p) + '</b><small>' + legt(x.cards) + (i === L.length - 1 ? ', liegt oben' : '') + '</small></span><span class="kk" role="img" aria-label="' + x.cards.map(cardName).join(', ') + '">' + x.cards.map(cardSvg).join('') + '</span></li>').join('') + '</ol><div class="btns"><button class="pri" data-a="zu">Zurück zum Spiel</button></div>';
}
function vBlatt(g) {
  if (schluss) return vEnde(schluss.g, schluss.me) + '<p class="hint">Am Tisch geht es schon weiter.</p><div class="btns"><button class="pri" data-a="zu">Zum Tisch</button></div>';
  if (ganzerStich) return vStich(g);
  const n = g.pl.length, B = E.standing(n, g.rounds), T = summen(n, g.rounds), last = g.rounds.at(-1), over = g.d.over;
  const order = over ? last : [...B.keys()].sort((a, b) => B[b] - B[a]);
  const weg = O ? 'zurueck' : 'ende';
  return (g.done ? vEnde(g, me()) : '<h2>' + (over ? 'Runde ' + g.rounds.length : !g.rounds.length ? 'Noch keine Runde gespielt' : 'Stand nach ' + g.rounds.length + (g.rounds.length === 1 ? ' Runde' : ' Runden')) + '</h2>' +
    '<ul class="board">' + order.map((p, i) => { const a = E.award(n, i + 1), v = B[p]; return '<li><span class="n">' + (over ? i + 1 + '. ' : '') + nm(g, p) + (over ? '<span class="tag t-' + a.k + '">' + a.l + '</span>' : '') + '</span><span class="v">' + bal(v) + '</span><span class="marks">' + (marks(T[p].t, T[p].s) || '<span class="leise">noch nichts</span>') + (T[p].t && !v ? '<span class="leise">ausgeglichen</span>' : '') + '</span></li>'; }).join('') + (T.some(x => x.t && x.s) ? '<li class="legende">' + sack(true) + ' Sack durch Strich aufgehoben</li>' : '') + '</ul>' +
    '<p class="hint">Striche und Säcke heben sich auf. Schluss ist bei ' + E.LIMIT + '.</p>') +
    (O && g.done && !sure ? '<p class="hint">Der Tisch bleibt stehen. Mit „Nochmal“ spielt ihr in derselben Runde weiter.</p>' : O && sure && !g.done ? '<p class="hint">Der Computer spielt dann für dich fertig.</p>' : '') +
    '<div class="btns">' +
    (g.done ? (O ? '<button class="sec" data-a="' + (sure ? 'raus' : 'sure') + '">' + (sure ? 'Wirklich verlassen?' : 'Tisch verlassen') + '</button>' : '') + '<button class="sec" data-a="' + weg + '">' + (O ? 'Zur Übersicht' : 'Neue Einstellungen') + '</button><button class="pri" data-a="nochmal">Nochmal</button>'
    : (O && !over ? '<button class="sec" data-a="zurueck">Zur Übersicht</button>' : '') + '<button class="sec" data-a="' + (sure ? O ? 'raus' : 'ende' : 'sure') + '">' + (sure ? O ? 'Wirklich verlassen?' : 'Wirklich beenden?' : O ? 'Tisch verlassen' : 'Partie beenden') + '</button>' +
      (over ? '<button class="pri" data-a="weiter">Nächste Runde</button>' : '<button class="pri" data-a="zu">Weiterspielen</button>')) + '</div>';
}
/* Geräusche: vergleicht mit dem Stand beim letzten Zeichnen, dadurch klingt es allein und online gleich */
let ohr = null;
function horch(g) {
  const d = g?.d, m = me(), alt = ohr;
  ohr = d ? { tisch: O?.g.id || '', runden: g.rounds.length, over: d.over, gelegt: d.played.length, passt: d.act.filter(a => a === 'passt').length, liegt: !!d.top, dran: meinZug(g) } : null;
  if (!ohr || !alt || alt.tisch !== ohr.tisch) { if (ohr && !ohr.gelegt && !ohr.over) klang('mischen'); return; }
  if (ohr.over) {
    if (alt.over && alt.runden === ohr.runden) return;
    const n = g.pl.length, t = g.done ? E.titel(E.standing(n, g.rounds))[m] : E.award(n, g.rounds.at(-1).indexOf(m) + 1).k;
    klang('karte');
    return setTimeout(() => klang(g.done ? t === 'w' ? 'sieg' : 'verloren' : t === 'w' || t === 'z' ? 'gut' : t === 'g' ? 'stich' : 'schlecht'), 350);
  }
  if (alt.over || ohr.gelegt < alt.gelegt) return klang('mischen');
  if (ohr.gelegt > alt.gelegt) klang('karte', d.top?.cards.length);
  else if (ohr.passt > alt.passt) klang('passt');
  else if (alt.liegt && !ohr.liegt) klang('stich');
  if (ohr.dran && !alt.dran) setTimeout(() => klang('dran'), 260);
}
/* Ändert nur, was sich geändert hat. Sonst liefe die Lege-Animation auch dann neu, wenn jemand bloß passt. */
function angleichen(alt, neu) {
  if (alt.isEqualNode(neu)) return;
  if (alt.nodeName !== neu.nodeName || alt.childNodes.length !== neu.childNodes.length || alt.dataset?.c !== neu.dataset?.c || alt.dataset?.liegt !== neu.dataset?.liegt) return alt.replaceWith(neu);
  if (alt.nodeType === 3) { alt.data = neu.data; return; }
  for (const { name } of [...alt.attributes]) if (!neu.hasAttribute(name)) alt.removeAttribute(name);
  for (const { name, value } of neu.attributes) if (alt.getAttribute(name) !== value) alt.setAttribute(name, value);
  const N = [...neu.childNodes]; [...alt.childNodes].forEach((k, i) => angleichen(k, N[i]));
}
function render() {
  const g = cur(), foc = document.activeElement?.dataset?.c, id = document.activeElement?.id, keep = ['name', 'code'].map(k => [k, $(k)?.value]), top = main.scrollTop, tisch = g && (!O || g.started);
  $('stand').hidden = !tisch;
  horch(tisch ? g : null);
  if (tisch) abraeumen(g); else lag = null;
  if (tisch && main.querySelector('.table')) { const t = document.createElement('template'); t.innerHTML = vTable(g); angleichen(main.firstElementChild, t.content.firstElementChild); }
  else main.innerHTML = tisch ? vTable(g) : O ? vLobby(g) : S.mode === 'online' ? vOnline() : vSetup();
  if (!tisch) { main.scrollTop = top; keep.forEach(([k, v]) => { if (v && $(k)) $(k).value = v; }); if (id && $(id)) $(id).focus({ preventScroll: true }); }
  if (foc) main.querySelector('[data-c="' + foc + '"]')?.focus({ preventScroll: true });
  if (ganzerStich && !schluss && !(tisch && g.d.top)) blatt.close();
  else if (blatt.open) tisch || schluss ? blatt.innerHTML = vBlatt(g) : blatt.close();
}
function showBlatt(stich) { sure = false; ganzerStich = stich === true; blatt.innerHTML = vBlatt(cur()); blatt.tabIndex = -1; if (!blatt.open) blatt.showModal(); blatt.focus(); blatt.scrollTop = 0; }

/* ---------- Allein: ein Schritt nach dem anderen, damit man zusehen kann ---------- */
function start(pl) { S.g = { pl, rounds: [], d: E.deal(pl.length), done: false }; S.seen = ''; sel = []; save(); render(); main.scrollTop = 0; tick(900); }
function put(cards) {
  const g = S.g; E.turn(g, cards); sel = [];
  if (g.done) { const v = E.standing(g.pl.length, g.rounds)[0]; S.bilanz.n++; if (v >= E.LIMIT) S.bilanz.w++; if (v <= -E.LIMIT) S.bilanz.oa++; }
  save();
}
function tick(ms = 1000) {
  clearTimeout(timer);
  const g = S.g; if (O || !g || tausch(g) || dran(g)) return;
  timer = setTimeout(() => {
    if (blatt.open && !g.d.over || document.hidden) return tick(400);
    if (g.d.over) return showBlatt();
    if (g.d.sweep) { E.clear(g.d); save(); } else put(E.botMove(g.d, g.pl[g.d.turn].bot));
    render(); tick(g.d.sweep || g.d.over ? LIEGEN : 1000);
  }, ms);
}

/* ---------- Online: der Dienst mischt und spielt, hier kommt nur an, was dieses Handy sehen darf ---------- */
const SKIP = 45e3, idle = () => O.idle + Date.now() - O.at;
const token = c => S.tables.find(t => t.code === c)?.token;
async function api(path, body, tok) {
  let r, j;
  try { r = await fetch('/api/paris/' + path, { method: body ? 'POST' : 'GET', headers: { ...(body && { 'content-type': 'application/json' }), ...(tok && { authorization: 'Bearer ' + tok }) }, body: body && JSON.stringify(body) }); j = await r.json(); }
  catch { throw Error('Keine Verbindung'); }
  if (!r.ok) throw Object.assign(Error(j.error || 'Da ist etwas schiefgelaufen'), { status: r.status });
  return j;
}
const mit = (g, m) => g.pl.filter((_, i) => i !== m).map(p => p.name).join(', ') || 'noch niemand dabei';
const status = (g, m) => g.done ? 'Partie vorbei' : !g.started ? 'wartet auf den Start' : g.d.over ? 'Runde vorbei' : g.d.sweep ? 'Partie läuft' : g.d.turn === m ? 'Du bist dran' : g.pl[g.d.turn].name + ' ist dran';
/* Bringt „Deine Tische“ auf den neuesten Stand und nimmt Tische heraus, die es nicht mehr gibt */
async function ladeTische() {
  if (O || S.mode !== 'online' || !S.tables.length) return;
  await Promise.all(S.tables.map(async ({ code: c, token: k }) => {
    let r, tot; try { r = await api('table/' + c, null, k); } catch (e) { tot = e.status === 403 || e.status === 404; }
    const t = S.tables.find(x => x.code === c); if (O || t?.token !== k) return;
    if (tot) S.tables = S.tables.filter(x => x !== t); else if (r) Object.assign(t, { info: mit(r.g, r.me), st: status(r.g, r.me) });
  }));
  if (!O) { save(); if (S.mode === 'online') render(); }
}
/* Kommt am Online-Tisch der nächste Stand, bevor man den fertigen Stich gesehen hat, wartet er noch so lange (ms) */
let stichSeit = 0;
const nochLiegen = t => O?.g.d?.sweep && t.g && !t.g.d?.sweep ? Math.max(0, stichSeit + LIEGEN - 300 - Date.now()) : 0;
function take(t) {
  const war = O;
  if (!t.g) { if (O?.v === t.v) Object.assign(O, { idle: t.idle, wait: t.wait, at: Date.now() }); return; }
  if (war?.g.id === t.g.id && t.v < war.v) return;
  O = { ...t, at: Date.now() };
  if (O.g.d?.sweep && !war?.g.d?.sweep) stichSeit = Date.now();
  const g = O.g, info = mit(g, O.me);
  const alt = S.tables.find(x => x.code === g.id);
  S.tables = [{ code: g.id, token: t.token || alt.token, info, st: status(g, O.me) }, ...S.tables.filter(x => x !== alt)].slice(0, 12); save();
  if (!g.started || !dran(g) || !sel.every(c => g.d.hands[O.me].includes(c)) || sel.length && !E.legal(g.d, sel)) sel = [];
  /* Neue Runde, die jemand anderer gestartet hat: Ergebnis schließen. Runde vorbei: kurz liegen lassen, dann zeigen. */
  if (war?.g.done && !g.done && war.g.id === g.id && !ichWars) { schluss = { g: war.g, me: war.me }; if (!blatt.open) setTimeout(() => { if (schluss) showBlatt(); }); }
  else if (blatt.open && !schluss && war?.g.d?.over && !g.d?.over) blatt.close();
  if (g.d?.over && !(war?.g.d?.over && war.g.rounds.length === g.rounds.length)) { const k = runde(g); setTimeout(() => { if (O && O.g.d?.over && runde(O.g) === k) showBlatt(); }, LIEGEN); }
}
function weg(c) { S.tables = S.tables.filter(t => t.code !== c); save(); O = null; if (blatt.open) blatt.close(); }
/* Eine Aktion zur Zeit; Fehler landen als kurze Meldung */
async function run(f) { if (busy) return; busy = true; try { await f(); } catch (e) { toast(e.message); if (e.status === 409 && O) { try { take(await api('table/' + O.g.id, null, token(O.g.id))); } catch { } } } finally { busy = false; render(); poll(); } }
const move = o => run(async () => take(await api('table/' + O.g.id, { ...o, v: O.v }, token(O.g.id))));
/* Fragt nach, sobald der nächste Schritt fällig ist. Wartet der Tisch auf einen Mitspieler, öfter, wartet er auf mich, seltener. */
let pt = 0, fehlt = 0;
function poll(ms) {
  clearTimeout(pt); if (!O) return;
  pt = setTimeout(async () => {
    if (!O || busy || document.hidden) return poll(500);
    const c = O.g.id, v = O.v, alt = idle() > SKIP;
    try { const t = await api('table/' + c + '?v=' + v, null, token(c)); fehlt = 0; const w = nochLiegen(t); if (w) await new Promise(r => setTimeout(r, w)); if (O?.g.id === c && !busy) { take(t); if (O.v !== v || alt !== idle() > SKIP) render(); } }
    catch (e) { if (e.status === 403 || e.status === 404) { if (O?.g.id === c) { weg(c); toast(e.message); render(); } } else if (++fehlt === 3) toast('Keine Verbindung. Ich versuche es weiter.'); }
    poll();
  }, ms ?? (O.wait != null ? Math.max(250, O.wait - (Date.now() - O.at)) + Math.random() * 250 : fehlt ? 3000 : O.g.done || O.g.d && dran(O.g) ? 4000 : O.g.started ? 1200 : 2000));
}
window.addEventListener('gross', render);   /* die Karten werden in der großen Ansicht anders gezeichnet */
document.addEventListener('visibilitychange', () => { if (!document.hidden) { poll(0); ladeTische(); } });
function meinName() {
  const v = ($('name')?.value ?? S.name).trim();
  if (!v) { $('name')?.focus(); throw Error('Sag zuerst, wie du heißt'); }
  S.name = v; save(); return v;
}
const oeffne = c => run(async () => { O = null; raeumen = sure = false; try { take(await api('table/' + c, null, token(c))); } catch (e) { if (e.status === 403 || e.status === 404) weg(c); throw e; } main.scrollTop = 0; });
const beitreten = c => { if (!/^[a-z0-9]{5}$/.test(c)) return toast('Der Tischcode hat 5 Zeichen'); code = c; if (token(c)) { code = ''; return oeffne(c); } run(async () => { take(await api('table/' + c, { act: 'join', name: meinName() })); code = ''; main.scrollTop = 0; }); };
const link = () => location.origin + location.pathname + '#tisch=' + O.g.id;
const einladung = () => 'Komm an meinen Scheiss-Paris-Tisch:\n' + link() + '\n\nOder in der App unter „Scheiss Paris spielen“ den Tischcode eingeben: ' + O.g.id.toUpperCase();
function zeigeQR() {
  const m = window.makeQR(link()), n = m.length + 6, d = document.createElement('dialog');
  let p = ''; m.forEach((r, y) => r.forEach((v, x) => { if (v) p += 'M' + (x + 3) + ' ' + (y + 3) + 'h1v1h-1z'; }));
  d.id = 'qr'; d.setAttribute('aria-label', 'QR-Code zum Tisch');
  d.innerHTML = '<div>In der App unter „Mit Freunden“ scannen oder mit der Handykamera</div><svg viewBox="0 0 ' + n + ' ' + n + '" shape-rendering="crispEdges"><path d="' + p + '" fill="#0f4d34"/></svg><b>' + O.g.id.toUpperCase() + '</b><button class="sec">Schließen</button>';
  d.addEventListener('click', e => { if (e.target === d || e.target.closest('button')) d.close(); }); d.addEventListener('close', () => d.remove());
  document.body.append(d); d.showModal();
}

/* ---------- Bedienung ---------- */
const spiele = cards => { if (O) return move({ act: 'play', cards }); put(cards); render(); tick(S.g.d.sweep || S.g.d.over ? LIEGEN : 900); };
const ACT = {
  start() { const pl = [{ name: 'Du' }]; for (const bot of S.bots) pl.push({ name: E.botName(pl.map(p => p.name)), bot }); start(pl); },
  pass() { spiele(null); },
  legen() { if (E.legal(cur().d, sel)) spiele([...sel]); },
  getauscht() { S.seen = runde(cur()); save(); render(); tick(); },
  schnell() { if (O) return move({ act: 'schnell' }); const g = S.g; clearTimeout(timer); while (!g.d.over) g.d.sweep ? E.clear(g.d) : put(E.botMove(g.d, g.pl[g.d.turn].bot, Math.random, 30, 40)); render(); showBlatt(); },
  erg() { showBlatt(); },
  stich() { showBlatt(true); },
  sure() { sure = true; render(); },
  zu() { blatt.close(); },
  weiter() { blatt.close(); if (O) return move({ act: 'next' }); S.g.d = E.deal(S.g.pl.length, Math.random, S.g.rounds.at(-1)); sel = []; save(); render(); tick(); },
  nochmal() { blatt.close(); if (O) { ichWars = true; return move({ act: 'again' }).finally(() => { ichWars = false; }); } start(S.g.pl); },
  ende() { blatt.close(); clearTimeout(timer); S.g = null; save(); render(); },
  table() { run(async () => { take(await api('table', { name: meinName(), bots: [] })); main.scrollTop = 0; }); },
  scan() { scanTisch(beitreten); },
  bot() { move({ act: 'bot', level: 2 }); },
  ostart() { move({ act: 'start' }); },
  skip() { move({ act: 'skip' }); },
  back() { move({ act: 'back' }); },
  qr: zeigeQR,
  copy() { navigator.clipboard.writeText(link()).then(() => toast('Link kopiert'), () => toast(link())); },
  zurueck() { O = null; sure = false; clearTimeout(pt); if (blatt.open) blatt.close(); S.mode = 'online'; save(); render(); main.scrollTop = 0; ladeTische(); },
  raeumen() { raeumen = !raeumen; sure = false; render(); },
  raus() { sure = false; const c = O.g.id; run(async () => { await api('table/' + c, { act: 'leave' }, token(c)); weg(c); }); }
};
/* Tipp auf eine Karte nimmt gleich alle nötigen gleichen dazu; einzelne lassen sich wieder abwählen */
function pick(c) {
  const d = cur().d, r = E.rank(c), same = d.hands[me()].filter(x => E.rank(x) === r), n = d.top ? d.top.cards.length : same.length;
  if (sel.includes(c)) sel = d.top ? [] : sel.filter(x => x !== c);
  else if (!d.top && sel.length && E.rank(sel[0]) === r) sel.push(c);
  else sel = [c, ...same.filter(x => x !== c)].slice(0, n);
  klang('tipp');
  render();
}
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  const D = b.dataset;
  if (D.a) return ACT[D.a]();
  if (D.c) return pick(+D.c);
  if (D.t) return oeffne(D.t);
  if (D.weg) {
    if (sure !== D.weg) { sure = D.weg; return render(); }
    sure = false;
    return run(async () => {
      try { await api('table/' + D.weg, { act: 'leave' }, token(D.weg)); } catch (e) { if (e.status !== 403 && e.status !== 404) throw e; }
      S.tables = S.tables.filter(t => t.code !== D.weg); if (!S.tables.length) raeumen = false; save(); toast('Tisch entfernt');
    });
  }
  if (D.kick) return move({ act: 'kick', i: +D.kick });
  if (D.set) {
    const [k, v] = D.set.split(':');
    if (/^o\d/.test(k)) return move({ act: 'level', i: +k.slice(1), level: +v });
    if (k === 'mode') S.mode = v; else if (k === 'bots') S.bots = Array.from({ length: +v }, (_, i) => S.bots[i] || S.bots.at(-1) || 2); else S.bots[k.slice(1)] = +v;
    save(); render(); return k === 'mode' ? ladeTische() : undefined;
  }
  if (b.id === 'stand') showBlatt();
});
document.addEventListener('submit', e => { e.preventDefault(); beitreten($('code').value.trim().toLowerCase()); });
document.addEventListener('change', e => { if (e.target.id === 'name') { S.name = e.target.value.trim(); save(); } });
blatt.addEventListener('click', () => { if (ganzerStich && !schluss) blatt.close(); });
blatt.addEventListener('close', () => { sure = ganzerStich = false; schluss = null; if (cur()) render(); });
render(); tick(); if (!code) ladeTische();
/* Einladung zu einem Tisch: Ist der Name schon bekannt, gleich hinsetzen */
if (code && (S.name || token(code))) beitreten(code);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('../sw.js').catch(() => {});
