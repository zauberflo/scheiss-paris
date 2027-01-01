import * as E from './engine.js';
import * as T from './stat.js';

const $ = id => document.getElementById(id), main = document.querySelector('main');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { toast('Speichern fehlgeschlagen!'); } };
let tt; function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 2600); }
navigator.storage?.persist?.().catch(() => {});

/* ---------- Zustand ---------- */
const S = read('kniffel.v1', { names: [], games: {} }), save = () => write('kniffel.v1', S);
S.online ||= {};                              /* beendete Online-Partien, damit die Bestenliste sie auch nach 90 Tagen noch kennt */
let K = read('kniffel.konto', null);          /* {token, user} */
const pref = read('kniffel.pref', { mode: 'hier', dice: 'app', joker: false }), savePref = () => write('kniffel.pref', pref);
const ui = { tab: 'spiel', sel: [], bots: [], hold: [], real: [], cat: null, fin: null, sure: null, open: null, need: '', best: 'hier', filt: 'all', sort: 'elo', konto: 'login', recovery: '', invite: '', busy: false };
let O = null;                                 /* offener Online-Tisch: Antwort des Dienstes */
let mine = null, best = null, offline = false;
{ const m = location.hash.match(/^#tisch=([a-z0-9]{5})$/i); if (m) { ui.invite = m[1].toLowerCase(); pref.mode = 'online'; history.replaceState(null, '', location.pathname); } }

const active = () => Object.values(S.games).find(g => !g.done);
/* Was gerade auf dem Tisch liegt: Online-Tisch, laufende oder eben beendete Partie an diesem Gerät */
function cur() {
  if (O) return { g: O.g, on: true, me: O.me };
  const g = active() || (ui.fin && S.games[ui.fin]);
  return g ? { g, on: false, me: g.turn } : null;
}
const myTurn = c => !c.g.done && (c.on ? c.g.started && c.g.turn === c.me : !c.g.pl[c.g.turn].bot);
const clearTurn = () => { ui.hold = []; ui.real = []; ui.cat = null; };

/* ---------- Dienst ---------- */
async function api(path, body) {
  const h = {}; if (K) h.authorization = 'Bearer ' + K.token; if (body) h['content-type'] = 'application/json';
  let r, j;
  try { r = await fetch('/api/' + path, { method: body ? 'POST' : 'GET', headers: h, body: body && JSON.stringify(body) }); j = await r.json(); }
  catch { offline = true; throw Error('Keine Verbindung'); }
  offline = false;
  if (!r.ok) {
    if (r.status === 401 && K) { K = null; write('kniffel.konto', null); O = null; mine = null; render(); }
    throw Object.assign(Error(j.error || 'Da ist etwas schiefgelaufen'), { status: r.status, pw: j.pw });
  }
  return j;
}
/* Eine Aktion zur Zeit; Fehler landen als kurze Meldung */
async function run(f) { if (ui.busy) return; ui.busy = true; try { await f(); } catch (e) { toast(e.message); if (e.status === 409 && O) await poll(true); } finally { ui.busy = false; render(); } }
const move = o => run(async () => take(await api('table/' + O.g.id, { ...o, v: O.v })));
/* Computerzüge am Online-Tisch kommen fertig vom Dienst. Der letzte Wurf jedes Computers bleibt hier kurz liegen. */
const ZEIG = 1000; let zeig = [], zt = null;
function zeigNeu(a, b) {
  if (!a || a.id !== b.id || a.pl.length !== b.pl.length) return;
  for (let j = 0; j < b.pl.length; j++) { const i = (a.turn + j) % b.pl.length, p = b.pl[i]; if (p.bot && p.last && E.filled(p) > E.filled(a.pl[i])) zeig.push({ id: b.id, p }); }
}
function zeigWeiter() { clearTimeout(zt); zt = null; zeig.shift(); render(); }
function take(t) {
  if (t.left) { O = null; clearTurn(); mine = null; loadMine(); return; }
  if (!O || O.g.id !== t.g.id || O.g.turn !== t.g.turn || E.filled(O.g.pl[O.g.turn]) !== E.filled(t.g.pl[O.g.turn])) clearTurn();
  zeigNeu(O?.g, t.g); O = t; if (t.g.done) keepOnline([t]);
}
async function poll(force) {
  if (!O || !force && (ui.busy || document.hidden)) return;
  const id = O.g.id, v = O.v;
  try { const t = await api('table/' + id + '?v=' + v); if (O && O.g.id === id && O.v === v && t.g) { take(t); render(); } }
  catch (e) { if (e.status === 403 || e.status === 404) { O = null; toast(e.message); loadMine(); render(); } }
}
setInterval(poll, 2000);
/* Eine Partie behält Beginn und Ende, auch wenn sie mit „Nochmal“ ins Archiv zieht. Das ist ihr Schlüssel. */
function keepOnline(L = mine) { for (const { g } of L) if (g.done) S.online[g.created + '-' + g.ended] = g; save(); }
const finished = () => [...Object.values(S.games).filter(g => g.done).map(g => ({ g })), ...Object.entries(S.online).map(([key, g]) => ({ g, key, on: true }))];
async function loadMine() { if (!K) return; try { const r = await api('me'); mine = r.tables; K.user = r.user; keepOnline(); write('kniffel.konto', K); } catch { } render(); }
setInterval(() => { if (!document.hidden && !O && K && ui.tab === 'spiel' && pref.mode === 'online' && !active()) loadMine(); }, 15000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { poll(true); if (!O) loadMine(); } });
async function loadBest() { try { best = (await api('best')).rows; } catch (e) { best = e.message; } render(); }
/* Das Passwort verlässt das Handy nie, nur dieser daraus gerechnete Schlüssel */
async function derive(name, pw) {
  const te = new TextEncoder(), k = await crypto.subtle.importKey('raw', te.encode(pw.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  const b = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: te.encode('scheiss-kniffel|' + name.trim().replace(/\s+/g, ' ').toLowerCase()), iterations: 600000 }, k, 256);
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
function signIn(r) { K = { token: r.token, user: r.user }; write('kniffel.konto', K); ui.recovery = r.recovery || ''; mine = null; loadMine(); }

/* ---------- Würfel ---------- */
const PIPS = [[], [5], [1, 9], [1, 5, 9], [1, 3, 7, 9], [1, 3, 5, 7, 9], [1, 3, 4, 6, 7, 9]];
const face = (n, st = '') => '<span class="fc n' + n + '" style="' + st + '">' + PIPS[n].map(p => '<s style="grid-area:' + Math.ceil(p / 3) + '/' + ((p - 1) % 3 + 1) + '"></s>').join('') + '</span>';
const ON = { 1: '', 2: 'rotateY(90deg)', 3: 'rotateX(90deg)', 4: 'rotateX(-90deg)', 5: 'rotateY(-90deg)', 6: 'rotateY(180deg)' };
const SHOW = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] };
const turn = (x, y) => 'translateZ(calc(var(--d)/-2)) rotateX(' + x + 'deg) rotateY(' + y + 'deg)';
const cube = n => '<span class="cube" data-n="' + n + '" style="transform:' + turn(...SHOW[n]) + '">' + [1, 2, 3, 4, 5, 6].map(k => face(k, 'transform:' + ON[k] + ' translateZ(calc(var(--d)/2))')).join('') + '</span>';
let shown = '';
/* Nur nach einem neuen Wurf rollen, nicht bei jedem Neuzeichnen */
function rollAnim(c) {
  if (!c || !c.g.dice || c.g.opt.dice === 'echt' && !c.g.pl[c.g.turn].bot) { shown = ''; return; }
  const key = [c.g.id, c.g.turn, E.filled(c.g.pl[c.g.turn]), c.g.rolls].join();
  if (key === shown) return; shown = key;
  klang('wuerfel', 5 - c.g.held.length);
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  main.querySelectorAll('.dice .cube').forEach((el, i) => {
    if (c.g.held.includes(i)) return;
    const [x, y] = SHOW[el.dataset.n], s = Math.random() < .5 ? -1 : 1;
    el.animate([{ transform: turn(x + s * 720 + Math.random() * 90, y + 540 + Math.random() * 180) }, { transform: turn(x, y) }], { duration: 650 + i * 90, easing: 'cubic-bezier(.15,.7,.3,1)' });
  });
}

/* Geräusche beim Eintragen, am Ende und wenn ich online dran bin: vergleicht mit dem Stand beim letzten Zeichnen */
let ohr = null;
function horch(c) {
  const g = c && (!c.on || c.g.started) ? c.g : null, alt = ohr;
  ohr = g ? { id: g.id, created: g.created, felder: g.pl.map(E.filled), done: g.done, dran: c.on && myTurn(c) } : null;
  if (!ohr || alt?.id !== ohr.id || alt.created !== ohr.created) return;
  const neu = g.pl.filter((p, i) => ohr.felder[i] > alt.felder[i]), L = neu.map(p => p.last).filter(Boolean);
  if (g.done && !alt.done) { const ich = g.pl[c.me], erster = E.ranking(g).some(r => r.rank === 1 && (c.on ? g.pl[r.i] === ich : !g.pl[r.i].bot)); return klang(erster ? 'sieg' : 'verloren'); }
  if (L.length) klang(L.some(l => l.k === 11 && l.v) ? 'kniffel' : L.some(l => l.v) ? 'kreide' : 'streichen', 2);
  if (ohr.dran && !alt.dran) setTimeout(() => klang('dran'), 450);
}

/* ---------- Spieltisch ---------- */
const schau = c => c.on ? zeig[0]?.id === c.g.id ? { p: zeig[0].p, ...zeig[0].p.last } : null
  : ui.nimmt?.id === c.g.id && c.g.dice ? { p: c.g.pl[c.g.turn], k: ui.nimmt.k, v: E.options(c.g)[ui.nimmt.k], d: c.g.dice } : null;
const trayZeig = (g, z) => '<div class="felt"><div class="hd"><b>' + esc(z.p.name) + '</b><span>Runde ' + E.round(g) + ' von 13</span></div><div class="dice">' +
  z.d.map((n, i) => '<div class="die" role="img" aria-label="Würfel ' + (i + 1) + ': ' + n + '"><i>' + cube(n) + '</i><small>bleibt</small></div>').join('') +
  '</div><div class="hint">Letzter Wurf: ' + E.CATS[z.k] + (z.v ? ', <b>' + z.v + '</b>' : ' gestrichen') + '</div></div>';
const SHORT = ['Einser', 'Zweier', 'Dreier', 'Vierer', 'Fünfer', 'Sechser', 'Dreierpasch', 'Viererpasch', 'Full House', 'Kl. Straße', 'Gr. Straße', 'Kniffel', 'Chance'];
function tray(c) {
  const z = schau(c); if (z) return trayZeig(c.g, z);
  const g = c.g, p = g.pl[g.turn], my = myTurn(c), real = g.opt.dice === 'echt' && !p.bot, left = 3 - g.rolls;
  let h = '<div class="felt"><div class="hd"><b>' + (c.on && my ? 'Du bist dran' : esc(p.name) + ' ist dran') + '</b><span>Runde ' + E.round(g) + ' von 13</span></div><div class="dice">';
  const d = real && my ? ui.real : g.dice || [];
  for (let i = 0; i < 5; i++) {
    const on = my && !real && ui.hold.includes(i) || !my && ui.hold.includes(i);
    h += d[i] ? '<button class="die' + (on ? ' h' : '') + '" data-die="' + i + '"' + (my && (real || left) ? '' : ' disabled') + ' aria-pressed="' + on + '" aria-label="Würfel ' + (i + 1) + ': ' + d[i] + (real ? ', entfernen' : '') + '"><i>' + cube(d[i]) + '</i><small>bleibt</small></button>'
      : '<div class="die empty"><i></i><small>-</small></div>';
  }
  h += '</div>';
  if (!my) return h + '<div class="hint">' + (p.bot ? 'Der Computer überlegt …' : real ? 'Würfelt mit echten Würfeln' : g.rolls ? g.rolls + '. Wurf' : 'Noch nicht gewürfelt') + '</div>' +
    (c.on && Date.now() - O.updated > 72e5 ? '<div class="btns"><button class="sec" data-a="skip">Zug vom Computer spielen lassen</button></div>' : '') + '</div>';
  if (real) h += ui.real.length < 5 ? '<div class="hint">Tipp deinen fertigen Wurf ein</div><div class="pad">' + [1, 2, 3, 4, 5, 6].map(n => '<button data-real="' + n + '" aria-label="' + n + ' eintragen">' + face(n) + '</button>').join('') + '</div>'
    : '<div class="hint">' + (ui.cat == null ? 'Jetzt ein Feld wählen. Falsch getippt? Würfel antippen.' : '') + '</div>';
  else h += '<div class="hint">' + (!g.dice ? 'Drei Würfe hast du' : left ? 'Tipp an, was liegen bleibt' : 'Kein Wurf mehr übrig. Wähl ein Feld.') + '</div>';
  const o = E.options(g), sel = ui.cat != null && ui.cat in o;
  h += '<div class="btns">' + (real || !left ? '' : '<button class="' + (sel ? 'sec' : 'pri') + '" data-a="roll"' + (ui.busy || ui.hold.length === 5 ? ' disabled' : '') + '>' + (g.dice ? 'Nochmal (' + left + ')' : 'Würfeln') + '</button>') +
    (g.dice ? '<button class="pri" data-a="enter"' + (sel && !ui.busy ? '' : ' disabled') + '>' + (sel ? SHORT[ui.cat] + ': ' + (o[ui.cat] ? o[ui.cat] + ' eintragen' : 'streichen') : 'Eintragen') + '</button>' : '') + '</div>';
  return h + '</div>';
}
function tiles(c) {
  const g = c.g, my = myTurn(c), i = c.on ? c.me : g.turn, p = g.pl[i], o = my ? E.options(g) : {}, t = E.totals(p);
  const tile = k => {
    const v = p.sc[k], can = k in o, sel = can && ui.cat === k;
    return '<button class="tile ' + (v != null ? 'full' : sel ? 'sel' : can ? (o[k] ? 'can' : 'zero') : '') + '" data-cat="' + k + '"' + (can ? '' : ' disabled') + ' aria-pressed="' + sel + '" aria-label="' + E.CATS[k] + (v != null ? ', eingetragen: ' + v : can ? ', möglich: ' + o[k] : ', offen') + '">' +
      (k < 6 ? '<i class="mini">' + face(k + 1) + '</i>' : '') + '<span>' + SHORT[k] + '</span><b>' + (v ?? (can ? o[k] : '')) + '</b></button>';
  };
  return (c.on || g.pl.length > 1 ? '<h3 style="margin-top:4px">' + (c.on ? 'Dein Block' : 'Block von ' + esc(p.name)) + '</h3>' : '') + '<div class="tiles">' + [0, 1, 2, 3, 4, 5].map(tile).join('') +
    '<div class="tile bonus"><span>' + (t.up >= 63 ? 'Bonus geschafft' : 'Bonus ab 63') + '</span><b>' + (t.up >= 63 ? '+35' : t.up + '/63') + '</b></div>' + [6, 7, 8, 9, 10, 11, 12].map(tile).join('') + '</div>';
}
function sheet(g) {
  const T = g.pl.map(E.totals), row = (n, f, cl = '') => '<tr class="' + cl + '"><td>' + n + '</td>' + g.pl.map((p, i) => f(p, i)).join('') + '</tr>', td = v => '<td>' + v + '</td>';
  const cat = k => row(E.CATS[k], p => '<td class="' + (p.sc[k] == null ? 'nil' : p.last?.k === k && !g.done ? 'new' : '') + '">' + (p.sc[k] ?? '·') + '</td>');
  return '<div class="card t" style="padding:4px"><div class="scroll"><table><thead><tr><th>Block</th>' + g.pl.map((p, i) => '<th class="' + (i === g.turn && !g.done ? 'now' : '') + '">' + esc(p.name) + '</th>').join('') + '</tr></thead><tbody>' +
    [0, 1, 2, 3, 4, 5].map(cat).join('') + row('Bonus (ab 63)', (p, i) => td(T[i].bonus || '·')) + [6, 7, 8, 9, 10, 11, 12].map(cat).join('') +
    (g.opt.joker ? row('Weitere Kniffel', (p, i) => td(T[i].extra || '·')) : '') + row('Gesamt', (p, i) => td(T[i].sum), 'sum') + '</tbody></table></div></div>';
}
function rank(g) {
  const R = E.ranking(g);
  return '<ol class="rk">' + R.map(r => { const p = g.pl[r.i]; return '<li><span class="p">' + r.rank + '</span><span class="nm">' + esc(p.name) + (p.sc[11] === 50 ? '<span class="tag">Kniffel</span>' : '') + (g.done && R.length > 1 && r.rank === R.at(-1).rank && r.rank > 1 ? '<span class="tag r">Zahlt die Runde</span>' : '') + (p.gone ? '<small>ausgestiegen, Computer spielt weiter</small>' : '') + '</span><span class="v">' + r.sum + '</span></li>'; }).join('') + '</ol>';
}
const text = g => 'Scheiss Kniffel! – ' + new Date(g.created).toLocaleDateString('de-AT', { day: 'numeric', month: 'short', year: 'numeric' }) + '\n' + (g.done ? 'Endstand' : 'Zwischenstand nach Runde ' + E.round(g)) + '\n\n' + E.ranking(g).map(r => r.rank + '. ' + g.pl[r.i].name + ': ' + r.sum).join('\n');
const lastMove = g => { if (!g.pl.some(p => p.last)) return null; const p = g.pl[(g.turn + g.pl.length - 1) % g.pl.length]; return p.last && { p, ...p.last }; };

function vGame(c) {
  const g = c.g;
  if (c.on && !g.started) return vLobby(g);
  if (g.done && !schau(c)) return '<div class="cols"><div><div class="felt"><div class="hd"><b style="color:var(--gold);font-size:24px">Partie vorbei!</b></div>' + rank(g) + '<div class="btns">' + '<button class="pri" data-a="again">' + 'Nochmal' + '</button>' + '<button class="wa" data-share="' + g.id + '">Teilen</button><button class="sec" data-a="close">Fertig</button>' + '</div>' + (c.on && !g.arch ? '<div class="btns"><button class="sec" data-a="leave">' + (ui.sure === 'leave' ? 'Wirklich verlassen?' : 'Tisch verlassen') + '</button></div>' : '') + '</div></div><div>' + sheet(g) + (c.on && !g.arch ? verwalten(g) : '') + '</div></div>';
  const l = lastMove(g);
  return '<div class="cols g"><div class="a">' + tray(c) + (l || ui.undo?.id === g.id ? '<div class="lastm"><span class="hint">' + (l ? esc(l.p.name) + ': ' + (l.v ? E.CATS[l.k] + ', <b>' + l.v + '</b>' : E.CATS[l.k] + ' gestrichen') : '') + '</span>' + (!c.on && ui.undo?.id === g.id ? '<button class="ghost" data-a="undo">Zurücknehmen</button>' : '') + '</div>' : '') + '</div><div class="b">' + tiles(c) + '</div><div class="c">' + sheet(g) +
    '<div class="btns" style="margin-top:0"><button class="sec" data-share="' + g.id + '">Zwischenstand teilen</button>' + (c.on ? '<button class="sec" data-a="back">Zur Übersicht</button><button class="sec" data-a="leave">' + (ui.sure === 'leave' ? 'Wirklich aussteigen?' : 'Aussteigen') + '</button>' : '<button class="sec" data-a="quit">' + (ui.sure === 'quit' ? 'Wirklich verwerfen?' : 'Partie abbrechen') + '</button>') + '</div>' + (c.on ? '<p class="hint">Steigst du aus, spielt der Computer für dich weiter und die Partie zählt als verloren.</p>' + verwalten(g) : '') + '</div></div>';
}
const optText = o => (o.dice === 'echt' ? 'echte Würfel' : 'App würfelt') + (o.joker ? ', weitere Kniffel zählen' : '');
const letzte = g => g.last ? '<div class="felt"><div class="hd"><b>Letzte Partie</b></div><ol class="rk">' + g.last.map(r => '<li><span class="p">' + r.rank + '</span><span class="nm">' + esc(r.name) + '</span><span class="v">' + r.sum + '</span></li>').join('') + '</ol></div>' : '';
const rolle = (g, p, i) => (p.gone ? 'ausgestiegen' : p.left ? 'hat den Tisch verlassen' : p.bot ? 'Computer, ' + E.BOTS[p.bot].l : i === O.me ? 'das bist du' : 'Mitspieler') + (i === g.hostI ? ', Admin' : '');
/* Admin: Passwort, Mitspieler entfernen, Admin weitergeben. Alle am Tisch: Adresse für Anzeigen. */
function verwalten(g) {
  const L = g.pl.map((p, i) => ({ p, i })).filter(({ p, i }) => i !== O.me && !p.bot && !p.left);
  return (g.host ? '<details class="card" id="dverw"><summary>Tisch verwalten</summary><p>Du bist Admin. ' + (g.pw ? 'Der Tisch hat ein Passwort. Neue Mitspieler brauchen Tischcode und Passwort.' : 'Ohne Passwort kann jeder beitreten, der den Tischcode kennt.') + '</p><form class="f" id="tpf"><label>' + (g.pw ? 'Neues Passwort' : 'Passwort') + '<input id="tpw" type="text" autocapitalize="none" autocomplete="off" spellcheck="false" maxlength="60" placeholder="mindestens 6 Zeichen" required></label><button class="sec">Passwort speichern</button></form>' +
    (g.pw ? '<button class="ghost" data-a="pwoff">' + (ui.sure === 'pwoff' ? 'Wirklich entfernen?' : 'Passwort entfernen') + '</button>' : '') +
    (L.length ? '<h3>Mitspieler</h3>' + L.map(({ p, i }) => '<div class="item"><span><b>' + esc(p.name) + '</b></span><button class="ghost" data-adm="' + i + '">' + (ui.sure === 'adm' + i ? 'Wirklich?' : 'Zum Admin machen') + '</button>' + (g.started && !g.done ? '<button class="ghost" data-raus="' + i + '">' + (ui.sure === 'raus' + i ? 'Wirklich?' : 'Entfernen') + '</button>' : '') + '</div>').join('') + (g.started && !g.done ? '<p>Für entfernte Mitspieler spielt der Computer weiter.</p>' : '') : '') + '</details>' : '') +
    '<details class="card" id="dapi"><summary>Live-API für Anzeigen (z. B. Ulanzi)</summary><p>Liefert den aktuellen Spielstand dieses Tisches als JSON. ' + (g.pw ? 'Die Adresse ist geheim und ändert sich mit dem Passwort.' : 'Lesen kann sie jeder, der den Tischcode kennt.') + '</p><button class="sec" data-a="copyapi" style="width:100%;font-size:13px;word-break:break-all;padding:10px;text-align:left">' + esc(liveUrl()) + '<br><span class="hint">tippen zum Kopieren</span></button></details>';
}
function vLobby(g) {
  return '<h2>Tisch ' + g.id.toUpperCase() + '</h2><div class="cols"><div><div class="card"><div class="hint">Tischcode zum Weitergeben</div><div class="code">' + g.id.toUpperCase() + '</div><div class="btns">' + waLink(inviteText()) + '<button class="sec" data-a="invite">Anders teilen</button><button class="sec" data-a="qr">QR-Code zeigen</button><button class="sec" data-a="copy">Link kopieren</button></div>' +
    '<p class="hint" style="margin-bottom:0">Wer die App schon als Icon am iPhone hat, scannt den QR-Code dort unter „Online“ oder gibt den Tischcode ein.</p></div></div><div><div class="card"><h3>Am Tisch (' + g.pl.length + ' von ' + E.MAXP + ')' + (g.pw ? ' 🔒' : '') + '</h3>' + g.pl.map((p, i) => '<div class="item"><span><b>' + esc(p.name) + '</b><small>' + rolle(g, p, i) + '</small></span>' + (g.host && i !== O.me ? '<button class="ghost" data-kick="' + i + '" aria-label="' + esc(p.name) + ' entfernen">✕</button>' : '') + '</div>').join('') +
    (g.host ? '<h3>Computer dazusetzen</h3><div class="chips">' + [1, 2, 3].map(b => '<button class="chip" data-bot="' + b + '">' + E.BOTS[b].name + ' <small>' + E.BOTS[b].l + '</small></button>').join('') + '</div>' : '') + (g.host || g.last ? '<div class="btns"><button class="pri" data-a="start"' + (g.pl.length < 2 ? ' disabled' : '') + '>Partie starten</button></div>' : '<p class="hint">Gleich geht es los. Die erste Partie startet der Admin.</p>') +
    '<p class="hint">Gespielt wird so: ' + optText(g.opt) + '.</p><div class="btns"><button class="sec" data-a="back">Zur Übersicht</button><button class="sec" data-a="leave">' + (ui.sure === 'leave' ? 'Wirklich verlassen?' : 'Tisch verlassen') + '</button></div></div>' + letzte(g) + verwalten(g) + '</div></div>';
}

/* ---------- Neue Partie ---------- */
const HERO = '<svg class="hero" viewBox="0 0 300 118" role="img" aria-label="Fünf Würfel">' + [[1, 8, 34, -12], [5, 62, 12, 7], [6, 120, 34, -5], [3, 178, 10, 11], [4, 232, 38, -9]].map(([n, x, y, r]) => '<g transform="translate(' + x + ' ' + y + ') rotate(' + r + ' 29 29)"><rect y="4" width="58" height="58" rx="11" opacity=".18"/><rect width="58" height="58" rx="11" fill="' + (n === 1 ? '#c8302c' : '#fffdf7') + '" stroke="#cfc6b0"/>' + PIPS[n].map(p => '<circle cx="' + (14 + (p - 1) % 3 * 15) + '" cy="' + (14 + (Math.ceil(p / 3) - 1) * 15) + '" r="' + (n === 1 ? 9 : 5.5) + '" fill="' + (n === 1 ? '#f5d21c' : '#1d1a14') + '"/>').join('') + '</g>').join('') + '</svg>';
const RULES = '<details class="card" id="rules"><summary>Regeln kurz erklärt</summary><ul><li>Pro Zug hast du bis zu drei Würfe. Zwischendurch lässt du liegen, was passt.</li><li>Danach trägst du genau ein Feld ein. Passt nichts, streichst du eines mit 0.</li><li>Oben zählen nur die jeweiligen Augen. Ab 63 Punkten oben gibt es 35 Bonus.</li><li>Beim Dreierpasch zählen die drei gleichen Würfel, beim Viererpasch die vier gleichen, bei der Chance alle Augen. Full House 25, kleine Straße 30, große Straße 40, Kniffel 50.</li><li>Nach 13 Runden gewinnt die höchste Summe.</li><li>Hausregel „Weitere Kniffel zählen“: Hast du beim Kniffel schon 50 stehen, bringt jeder weitere 50 Extrapunkte. Ist das obere Feld seiner Zahl schon voll, gilt er auch als Full House oder Straße.</li></ul></details>';
const seg = (k, v, o) => '<div class="seg">' + o.map(([x, t]) => '<button data-seg="' + k + ':' + x + '" aria-pressed="' + (v === x) + '" class="' + (v === x ? 'on' : '') + '">' + t + '</button>').join('') + '</div>';
const botChips = () => '<div class="chips">' + [1, 2, 3].map(b => { const n = ui.bots.filter(x => x === b).length; return '<button class="chip' + (n ? ' on' : '') + '" data-pb="' + b + '" aria-pressed="' + !!n + '">' + E.BOTS[b].name + ' <small>' + E.BOTS[b].l + '</small></button>'; }).join('') + '</div>';
const optForm = () => '<h3>Würfel</h3>' + seg('dice', pref.dice, [['app', 'App würfelt'], ['echt', 'Echte Würfel']]) + '<div class="hint">' + (pref.dice === 'app' ? 'Der Würfel-Simulator würfelt, du tippst an, was liegen bleibt.' : 'Ihr würfelt am Tisch und tippt den fertigen Wurf ein. Computergegner würfeln weiter in der App.') + '</div><label class="chk"><input type="checkbox" id="joker"' + (pref.joker ? ' checked' : '') + '><span>Weitere Kniffel zählen (50 Extrapunkte und Joker)</span></label>';
const SCAN = '<div class="btns"><button class="sec" type="button" data-a="scan">QR-Code scannen</button></div>';
/* Beendete Tische bleiben zwei Wochen in der Liste, damit dieselbe Runde weiterspielen kann */
const offen = t => !t.g.arch && !t.g.pl[t.me]?.left && (!t.g.done || Date.now() - t.g.ended < 12096e5);
function vStart() {
  let h = '<div class="cols"><div>' + HERO + seg('mode', pref.mode, [['hier', 'An diesem Gerät'], ['online', 'Online']]);
  if (pref.mode === 'hier') {
    const N = S.names.filter(n => !n.hidden).sort((a, b) => b.used - a.used), all = ui.sel.length + ui.bots.length;
    h += '<div class="card"><h3>Wer spielt?</h3>' + (N.length ? '<div class="chips">' + N.map(n => { const i = ui.sel.indexOf(n.n); return '<button class="chip' + (i >= 0 ? ' on' : '') + '" data-p="' + esc(n.n) + '" aria-pressed="' + (i >= 0) + '">' + (i >= 0 ? '<b>' + (i + 1) + '</b>' : '') + esc(n.n) + (ui.edit ? ' <span data-hide="' + esc(n.n) + '">✕</span>' : '') + '</button>'; }).join('') + '</div>' : '<div class="hint">Trag dich und deine Mitspieler ein.</div>') +
      '<form class="row" id="addf"><input id="newn" aria-label="Neuer Spieler" placeholder="Name" maxlength="16" autocomplete="off" enterkeyhint="done"><button class="sec">Dazu</button></form>' + (N.length ? '<button class="ghost" data-a="edit">' + (ui.edit ? 'Fertig' : 'Namen entfernen') + '</button>' : '') +
      '<h3>Computer</h3>' + botChips() + optForm() + '<div class="btns"><button class="pri" data-a="go"' + (ui.sel.length && all <= E.MAXP ? '' : ' disabled') + '>Partie starten' + (all ? ' (' + all + ')' : '') + '</button></div>' + (all > E.MAXP ? '<p class="err">Höchstens ' + E.MAXP + ' am Tisch.</p>' : '') + '</div>';
  } else if (!K) h += (ui.invite ? '<div class="card"><b>Du bist an Tisch ' + esc(ui.invite.toUpperCase()) + ' eingeladen.</b><div class="hint">Melde dich an oder leg dir ein Konto an, dann sitzt du gleich dabei.</div></div>' : '<div class="card"><h3>Zu einem Tisch eingeladen?</h3><div class="hint">Scann den QR-Code und melde dich dann an.</div>' + SCAN + '</div>') + vLogin();
  else if (ui.need) h += '<div class="card"><h3>🔒 Tisch ' + esc(ui.need.toUpperCase()) + '</h3><div class="hint">Dieser Tisch ist mit einem Passwort geschützt. Frag den Admin des Tisches danach.</div><form class="f" id="jpf"><label>Passwort<input id="jpw" type="password" autocomplete="off" required></label><button class="pri"' + (ui.busy ? ' disabled' : '') + '>Beitreten</button></form><button class="ghost" data-a="needoff">Abbrechen</button></div>';
  else {
    const run = (mine || []).filter(offen);
    h += (offline ? '<p class="err">Gerade keine Verbindung.</p>' : '') + (run.length ? '<div class="card"><h3>Deine Tische</h3>' + run.map(t => { const g = t.g, my = !g.done && g.started && g.turn === t.me, x = ui.tedit; return (x ? '<div class="item">' : '<button class="item' + (my ? ' me' : '') + '" data-tab="' + g.id + '">') + '<span><b>' + g.pl.map(p => esc(p.name)).join(', ') + '</b><small>' + (g.done ? 'Partie vorbei' : !g.started ? 'wartet auf den Start' : my ? 'Du bist dran' : esc(g.pl[g.turn].name) + ' ist dran') + ', Tisch ' + g.id.toUpperCase() + '</small></span>' + (x ? '<button class="ghost" data-weg="' + g.id + '" aria-label="Tisch ' + g.id.toUpperCase() + ' entfernen">' + (ui.sure === 'weg' + g.id ? 'Wirklich?' : 'Entfernen') + '</button></div>' : '›</button>'); }).join('') +
      (ui.tedit && run.some(t => t.g.started && !t.g.done) ? '<p class="hint">Läuft die Partie noch, spielt der Computer für dich weiter und sie zählt als verloren.</p>' : '') + '<button class="ghost" data-a="tedit">' + (ui.tedit ? 'Fertig' : 'Tische entfernen') + '</button></div>' : '') +
      '<div class="card"><h3>Mit Tischcode beitreten</h3><form class="row" id="joinf"><input id="tc" aria-label="Tischcode" placeholder="Tischcode" maxlength="5" autocapitalize="none" autocomplete="off" spellcheck="false" value="' + esc(ui.invite) + '"><button class="pri">Beitreten</button></form>' + SCAN + '</div>' +
      '<div class="card"><h3>Neuen Tisch eröffnen</h3><h3>Computer</h3>' + botChips() + optForm() + '<div class="btns"><button class="pri" data-a="table">Tisch eröffnen</button></div><p class="hint" style="margin-bottom:0">In die Online-Bestenliste kommen Partien mit mindestens zwei Menschen, bei denen die App würfelt.</p></div>';
  }
  return h + '</div><div>' + RULES + '</div></div>';
}

/* ---------- Partien, Bestenliste, Konto ---------- */
function vPartien() {
  const L = finished().sort((a, b) => b.g.ended - a.g.ended);
  return '<h2>Partien</h2>' + (L.length ? L.map(({ g, on }) => {
    const R = E.ranking(g), o = ui.open === g.id;
    return '<div class="card"><button class="item" style="margin:0;border:0;background:none;padding:0" data-open="' + g.id + '" aria-expanded="' + o + '"><span><b>' + R.filter(r => r.rank === 1).map(r => esc(g.pl[r.i].name)).join(' und ') + ' mit ' + R[0].sum + '</b><small>' + new Date(g.ended).toLocaleDateString('de-AT', { weekday: 'short', day: 'numeric', month: 'short' }) + (on ? ', online' : '') + ' · ' + R.map(r => esc(g.pl[r.i].name) + ' ' + r.sum).join(', ') + '</small></span>' + (o ? '⌃' : '⌄') + '</button>' +
      (o ? '<div style="margin-top:10px">' + sheet(g) + '</div><div class="btns" style="margin-top:0"><button class="wa" data-share="' + g.id + '">Teilen</button>' + (on ? '' : '<button class="sec" data-del="' + g.id + '">' + (ui.sure === g.id ? 'Wirklich löschen?' : 'Löschen') + '</button>') + '</div>' : '') + '</div>';
  }).join('') : '<div class="card hint">Noch keine Partie zu Ende gespielt.</div>') +
    '<div class="card"><h3>Daten sichern</h3><div class="hint">Sicherung als Datei, zum Aufheben oder um Partien von einem anderen Gerät zu übernehmen.</div><div class="btns"><button class="sec" data-a="exp">Exportieren</button><button class="sec" data-a="imp">Importieren</button></div></div>';
}
const day = t => new Date(t).toLocaleDateString('de-AT', { day: 'numeric', month: 'short', year: '2-digit' });
const parts = n => n + (n === 1 ? ' Partie' : ' Partien');
/* Rangliste: ab T.MINP Partien mit Platz, darunter Einspielphase */
function ladder(rows) {
  const li = (x, i) => '<li><span class="p">' + (i == null ? '–' : i + 1) + '</span><span><span class="nm" style="display:block">' + esc(x.name) + '</span><small>' + x.sub + '</small></span><span class="v">' + x.v + (x.tr ? '<span class="tr ' + (x.tr > 0 ? 'up">▲ +' : 'dn">▼ ') + x.tr + '</span>' : '') + '</span></li>';
  const ok = rows.filter(x => x.n >= T.MINP), pr = rows.filter(x => x.n < T.MINP);
  return '<div class="felt">' + (ok.length ? '<ol class="rk">' + ok.map(li).join('') + '</ol>' : '<div style="font-size:14px;opacity:.85">Noch niemand hat ' + T.MINP + ' Partien gespielt.</div>') +
    (pr.length ? '<div style="font-size:12px;opacity:.8;margin-top:12px">In der Einspielphase (unter ' + T.MINP + ' Partien)</div><ol class="rk prov">' + pr.map(x => li(x)).join('') + '</ol>' : '') + '</div>';
}
const WERTUNG = '<details class="card" id="wert"><summary>Wie wird gewertet?</summary><p><b>Wertung</b> wie beim Schach und wie bei Scheiss Paris: Alle starten mit ' + T.BASE + '. In jeder Partie zählst du als Sieger gegen alle, die weniger Punkte haben. Siege gegen Stärkere bringen mehr, Niederlagen gegen Schwächere kosten mehr.</p><p><b>Platz-%</b>: 100 % heißt immer Erster, 0 % immer Letzter, egal wie viele mitspielen.</p><p>In die Rangliste kommt man ab ' + T.MINP + ' Partien. Partien allein zählen nur für Schnitt und Rekord. Wer aussteigt, gilt als Letzter.</p><p>Unter „Meine Partien“ zählen alle Partien an diesem Gerät und deine Online-Partien, auch gegen den Computer. Unter „Online“ zählen nur Partien zwischen Menschen, bei denen die App würfelt.</p></details>';
function mineStat() {
  const G = finished().map(x => x.g), L = T.lineups(G); if (ui.filt !== 'all' && !L.some(l => l.k === ui.filt)) ui.filt = 'all';
  const { rows, recs } = T.compute(G, ui.filt); rows.sort((a, b) => b.elo - a.elo);
  return { L, recs, rows, list: rows.filter(x => x.m).map(x => ({ name: x.name, n: x.m, v: Math.round(x.elo), tr: Math.round(x.elo - x.prev), sub: parts(x.m) + ', ' + Math.round(100 * x.q / x.m) + ' % Platzquote' })) };
}
const onlineList = () => best.map(x => ({ name: x.name, n: x.games, v: x.elo, sub: parts(x.games) + ', ' + x.wins + ' gewonnen, Schnitt ' + x.avg + ', bestes Ergebnis ' + x.best }));
function vStat() {
  const h = '<h2>Bestenliste</h2>' + seg('best', ui.best, [['hier', 'Meine Partien'], ['online', 'Online']]), share = '<button class="wa" data-a="shst" style="width:100%;margin-bottom:14px">Bestenliste teilen</button>';
  if (ui.best === 'online') {
    if (typeof best === 'string') return h + '<div class="card err">' + esc(best) + '</div>';
    if (!best) return h + '<div class="card hint">Lädt …</div>';
    return h + (best.length ? ladder(onlineList()) + share : '<div class="card hint">Hier steht noch niemand. Spiel eine Online-Partie zu Ende.</div>') + WERTUNG;
  }
  const { L, recs, rows, list } = mineStat();
  if (!rows.length) return h + '<div class="card hint">Hier steht noch niemand. Spiel eine Partie zu Ende.</div>' + WERTUNG;
  const rec = (r, l, x = '') => r ? '<div class="rec"><b>' + r.v + x + '</b><span>' + l + ', ' + esc(r.name) + ', ' + day(r.at) + '</span></div>' : '';
  const T2 = [...rows].sort((a, b) => T.val(b, ui.sort) - T.val(a, ui.sort));
  return h + (L.length ? '<select id="filt" aria-label="Besetzung"><option value="all">Alle Partien, alle Besetzungen</option>' + L.map(l => '<option value="' + esc(l.k) + '"' + (ui.filt === l.k ? ' selected' : '') + '>' + esc(l.names.join(', ')) + ' (' + parts(l.c) + ')</option>').join('') + '</select>' : '') +
    '<div class="cols"><div>' + (list.length ? ladder(list) + share : '<div class="card hint">Eine Wertung gibt es ab der ersten Partie zu zweit oder gegen den Computer.</div>') + '</div><div><div class="card"><h3>Rekorde</h3><div class="recs">' +
    rec(recs.best, 'Höchstes Ergebnis') + rec(recs.win, 'Siege in Serie', '×') + rec(recs.last, 'Letzter in Serie', '×') + rec(recs.lead, 'Größter Vorsprung') + '</div></div></div></div>' +
    '<div class="card" style="padding:4px"><div class="scroll"><table class="st"><thead><tr><th>Spieler</th>' + T.COLS.map(c => '<th' + (ui.sort === c[0] ? ' aria-sort="descending"' : '') + '><button data-sort="' + c[0] + '">' + c[1] + '</button></th>').join('') + '</tr></thead><tbody>' +
    T2.map(x => '<tr><td>' + esc(x.name) + '</td>' + T.COLS.map(c => '<td>' + T.fmt(x, c[0]) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div></div>' + WERTUNG;
}
function statText() {
  const on = ui.best === 'online', l = on ? onlineList() : mineStat().list, li = x => x.name + ': ' + x.v + ' (' + parts(x.n) + ')', ok = l.filter(x => x.n >= T.MINP), pr = l.filter(x => x.n < T.MINP);
  return 'Scheiss Kniffel! – Bestenliste' + (on ? ' online' : '') + (!on && ui.filt !== 'all' ? '\nBesetzung: ' + ui.filt.split('|').join(', ') : '') + '\n' + (ok.length ? '\n' + ok.map((x, i) => (i + 1) + '. ' + li(x)).join('\n') + '\n' : '') + (pr.length ? '\nEinspielphase (unter ' + T.MINP + ' Partien):\n' + pr.map(li).join('\n') : '');
}
function vLogin() {
  const m = ui.konto, f = (id, l, a) => '<label>' + l + '<input id="' + id + '" required ' + a + '></label>';
  return '<div class="card">' + seg('konto', m, [['login', 'Anmelden'], ['register', 'Neues Konto']]) + '<form class="f" id="kf">' + f('kn', 'Name', 'maxlength="16" autocomplete="username" autocapitalize="words" spellcheck="false"') +
    (m === 'reset' ? f('kc', 'Notfallcode', 'autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="z. B. abcd-efgh-jkmn"') : '') + f('kp', m === 'reset' ? 'Neues Passwort' : 'Passwort', 'type="password" ' + (m === 'login' ? 'autocomplete="current-password"' : 'minlength="8" placeholder="mindestens 8 Zeichen" autocomplete="new-password"')) +
    '<button class="pri"' + (ui.busy ? ' disabled' : '') + '>' + (ui.busy ? 'Moment …' : { login: 'Anmelden', register: 'Konto anlegen', reset: 'Passwort neu setzen' }[m]) + '</button></form>' + (m === 'register' ? '<p class="hint" style="margin-bottom:0">Den Namen sehen alle in der Bestenliste. Eine E-Mail-Adresse brauchst du nicht.</p>' : m === 'login' ? '<button class="ghost" data-seg="konto:reset">Passwort vergessen</button>' : '') + '</div>';
}
const PRIV = '<details class="card" id="priv"><summary>Was gespeichert wird</summary><p>Partien an diesem Gerät bleiben auf diesem Gerät. Dort merkt sich die App auch deine beendeten Online-Partien für die Bestenliste.</p><p>Für Online-Partien speichert der Dienst bei Cloudflare (Datenbank in der EU) deinen Namen, einen aus dem Passwort gerechneten Schlüssel, deine Tische und deine Ergebnisse. Den Spielstand eines Tisches kann lesen, wer den Tischcode kennt, bei Tischen mit Passwort nur mit der geheimen Adresse vom Tisch. Das Passwort selbst wird nie übertragen. Gegen Missbrauch wird deine IP-Adresse kurz und nur verschlüsselt gezählt.</p><p>Beendete Tische werden nach 90 Tagen gelöscht. Löschst du dein Konto, verschwinden Name, Anmeldung und Ergebnisse sofort; an alten Tischen steht dann „Gelöscht“.</p></details>';
function vKonto() {
  if (!K) return '<h2>Konto</h2><p class="hint">Brauchst du nur für Online-Partien. An diesem Gerät spielst du auch ohne.</p>' + vLogin() + PRIV;
  const u = K.user;
  return '<h2>' + esc(u.name) + '</h2>' + (ui.recovery ? '<div class="card"><h3>Dein Notfallcode</h3><div class="hint">Schreib ihn auf. Nur damit kommst du wieder hinein, wenn du das Passwort vergisst. Er wird nicht noch einmal gezeigt.</div><div class="code">' + esc(ui.recovery) + '</div><div class="btns" style="margin-top:0"><button class="sec" data-a="copyrec">Kopieren</button><button class="pri" data-a="recok">Ist notiert</button></div></div>' : '') +
    '<div class="felt"><ol class="rk">' + [['Wertung', u.elo], ['Partien', u.games], ['Gewonnen', u.wins], ['Punkteschnitt', u.avg], ['Bestes Ergebnis', u.best]].map(([a, b]) => '<li style="grid-template-columns:1fr auto"><span>' + a + '</span><span class="v">' + b + '</span></li>').join('') + '</ol></div>' +
    '<div class="btns"><button class="sec" data-a="logout">Abmelden</button></div><br>' + PRIV + '<details class="card" id="ddel"><summary>Konto löschen</summary><p>Laufende Partien spielt der Computer für dich fertig. Das lässt sich nicht rückgängig machen.</p><form class="f" id="delf"><label>Passwort zur Bestätigung<input id="dp" type="password" autocomplete="current-password" required></label><button class="pri">Konto endgültig löschen</button></form></details>';
}

/* ---------- Zeichnen ---------- */
let lastView = '';
function render() {
  const keep = {}, foc = document.activeElement?.id, op = [...main.querySelectorAll('details[id][open]')].map(e => e.id), sx = [...main.querySelectorAll('.scroll')].map(e => e.scrollLeft);
  main.querySelectorAll('input[id]:not([type=checkbox])').forEach(e => keep[e.id] = e.value);
  document.querySelectorAll('nav button').forEach(b => { const on = b.dataset.t === ui.tab; b.classList.toggle('on', on); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
  $('who').innerHTML = K ? esc(K.user.name) + '<br>' + (offline ? 'offline' : 'angemeldet') : 'Online spielen<br>Anmelden ›';
  const c = cur(), v = ui.tab + (ui.tab === 'spiel' ? (c ? c.g.id + (c.g.done && !schau(c)) : pref.mode) : '');
  main.innerHTML = ui.tab === 'spiel' ? (c ? vGame(c) : vStart()) : { partien: vPartien, stat: vStat, konto: vKonto }[ui.tab]();
  if (v !== lastView) { main.scrollTop = 0; lastView = v; }
  else main.querySelectorAll('.scroll').forEach((e, i) => e.scrollLeft = sx[i] || 0);
  op.forEach(id => { const e = $(id); if (e) e.open = true; });
  for (const id in keep) { const e = $(id); if (e && keep[id]) e.value = keep[id]; }
  if (foc && keep[foc] !== undefined) $(foc)?.focus({ preventScroll: true });
  horch(c);
  if (ui.tab === 'spiel' && !(c?.on && schau(c))) rollAnim(c);
  botStep();
  if (!O) { clearTimeout(zt); zt = null; zeig = []; } else if (zeig.length && !zt) zt = setTimeout(zeigWeiter, ZEIG);
}
/* Computergegner an diesem Gerät: ein Schritt nach dem anderen, damit man zusehen kann */
let bt = null;
function botFertig(h) { E.enter(h, ui.nimmt.k); ui.nimmt = null; clearTurn(); if (h.done) ui.fin = h.id; save(); render(); }
function botStep() {
  const g = active();
  if (bt || O || !g || !g.pl[g.turn].bot) return;
  const turnNo = g.turn, id = g.id, next = (ms, f) => bt = setTimeout(() => { bt = null; const h = S.games[id]; if (h && !h.done && h.turn === turnNo && !O) f(h); }, ms);
  if (ui.nimmt?.id === id && g.dice) return next(ZEIG, botFertig);
  if (!g.dice) return next(900, h => { ui.hold = []; E.roll(h); save(); render(); });
  if (ui.plan?.n === g.rolls && ui.plan.id === id) return next(900, h => { const hold = ui.plan.hold; ui.plan = null; E.roll(h, hold); save(); render(); });
  next(1300, h => {
    const m = E.botMove(h, h.pl[h.turn].bot);
    if (m.hold) { ui.hold = m.hold; ui.plan = { id, n: h.rolls, hold: m.hold }; }
    else ui.nimmt = { id, k: m.cat };
    save(); render();
  });
}

/* ---------- Bedienung ---------- */
/* Einladung direkt an WhatsApp übergeben, ohne Umweg über das Teilen-Menü des iPhones */
const waLink = t => '<a class="wa abtn" href="https://wa.me/?text=' + encodeURIComponent(t) + '" target="_blank" rel="noopener">Per WhatsApp einladen</a>';
async function share(t) { if (navigator.share) { try { await navigator.share({ text: t }); } catch (e) { if (e.name !== 'AbortError') toast('Teilen hat nicht geklappt'); } } else open('https://wa.me/?text=' + encodeURIComponent(t), '_blank', 'noopener'); }
const copy = t => navigator.clipboard.writeText(t).then(() => toast('Kopiert'), () => toast('Kopieren geht hier nicht'));
const link = () => location.origin + location.pathname + '#tisch=' + O.g.id;
const inviteText = () => 'Komm an meinen Kniffel-Tisch:\n' + link() + '\n\nOder in der App den Tischcode eingeben: ' + O.g.id.toUpperCase() + (O.g.pw ? '\nDas Passwort bekommst du von mir.' : '');
function zeigeQR() {
  const m = window.makeQR(link()), n = m.length + 6, d = document.createElement('dialog');
  let p = ''; m.forEach((r, y) => r.forEach((v, x) => { if (v) p += 'M' + (x + 3) + ' ' + (y + 3) + 'h1v1h-1z'; }));
  d.id = 'qr'; d.setAttribute('aria-label', 'QR-Code zum Tisch');
  d.innerHTML = '<div>In der App unter „Online“ scannen oder mit der Handykamera</div><svg viewBox="0 0 ' + n + ' ' + n + '" shape-rendering="crispEdges"><path d="' + p + '" fill="#0f4d34"/></svg><b>' + O.g.id.toUpperCase() + '</b><button class="sec">Schließen</button>';
  d.addEventListener('click', e => { if (e.target === d || e.target.closest('button')) d.close(); }); d.addEventListener('close', () => d.remove());
  document.body.append(d); d.showModal();
}
const sure = (k, f) => { if (ui.sure === k) { ui.sure = null; f(); } else { ui.sure = k; render(); } };
const join = (code, pw) => run(async () => {
  O = null;
  try { take(await api('table/' + code, { act: 'join', key: pw && await derive('tisch|' + code, pw) })); ui.invite = ui.need = ''; }
  catch (e) { if (!e.pw) throw e; const again = ui.need === code; ui.need = code; ui.tab = 'spiel'; pref.mode = 'online'; if (again || pw) throw e; }
});
/* Wie beim Konto: Das Passwort selbst verlässt das Handy nie */
const setPw = pw => run(async () => { take(await api('table/' + O.g.id, { act: 'pw', key: pw && await derive('tisch|' + O.g.id, pw), v: O.v })); toast(pw ? 'Passwort gespeichert' : 'Passwort entfernt'); });
const liveUrl = () => location.origin + '/api/live/' + O.live;
function start(pl, opt) { const g = E.newGame(uid(), pl, opt); S.games[g.id] = g; ui.fin = ui.undo = ui.plan = null; clearTurn(); save(); render(); }
const A = {
  roll() { const c = cur(); if (c.on) return move({ act: 'roll', hold: ui.hold }); E.roll(c.g, ui.hold); ui.cat = null; ui.undo = null; save(); render(); },
  enter() {
    const c = cur(), k = ui.cat; if (k == null) return;
    if (c.on) return move({ act: 'enter', k, dice: c.g.dice });
    ui.undo = { id: c.g.id, s: JSON.stringify(c.g), real: ui.real, hold: ui.hold }; E.enter(c.g, k); clearTurn(); if (c.g.done) { ui.fin = c.g.id; ui.undo = null; } save(); render();
  },
  undo() { const u = ui.undo; clearTimeout(bt); bt = null; ui.plan = ui.nimmt = null; S.games[u.id] = JSON.parse(u.s); ui.real = u.real; ui.hold = u.hold; ui.cat = null; ui.undo = null; const g = S.games[u.id]; shown = [g.id, g.turn, E.filled(g.pl[g.turn]), g.rolls].join(); save(); render(); },
  go() {
    const n = {}, pl = ui.sel.map(x => ({ name: x })), t = Date.now();
    S.names.forEach(x => { if (ui.sel.includes(x.n)) x.used = t - ui.sel.indexOf(x.n); });
    for (const b of ui.bots) { n[b] = (n[b] || 0) + 1; pl.push({ name: E.BOTS[b].name + (ui.sel.includes(E.BOTS[b].name) ? ' (Computer)' : ''), bot: b }); }
    start(pl, { dice: pref.dice, joker: pref.joker });
  },
  again() { const c = cur(), g = c.g; if (c.on) return move({ act: 'again' }); start([...g.pl.slice(1), g.pl[0]].map(({ name, bot }) => bot ? { name, bot } : { name }), g.opt); },
  close() { ui.fin = null; if (O) { O = null; loadMine(); } clearTurn(); render(); },
  back() { O = null; clearTurn(); loadMine(); render(); },
  quit() { sure('quit', () => { delete S.games[active().id]; ui.plan = ui.nimmt = null; clearTurn(); save(); render(); }); },
  leave() { sure('leave', () => move({ act: 'leave' })); },
  skip() { move({ act: 'skip' }); }, start() { move({ act: 'start' }); },
  table() { run(async () => { O = null; take(await api('table', { opt: { dice: pref.dice, joker: pref.joker }, bots: ui.bots })); }); },
  invite() { share(inviteText()); },
  qr() { zeigeQR(); }, shst() { share(statText()); },
  exp() {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ kniffel: 1, names: S.names, games: Object.fromEntries(Object.entries(S.games).filter(([, g]) => g.done)), online: S.online }, null, 1)], { type: 'application/json' }));
    a.download = 'scheiss-kniffel-' + new Date().toLocaleDateString('sv') + '.json'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  },
  imp() {
    const i = document.createElement('input'); i.type = 'file'; i.accept = 'application/json,.json'; i.hidden = true; document.body.append(i);
    i.addEventListener('change', async () => {
      try {
        const d = JSON.parse(await i.files[0].text()); let n = 0; if (d.kniffel !== 1) throw 0;
        for (const g of Object.values(d.games || {})) if (T.valid(g) && !S.games[g.id]) { S.games[g.id] = { ...g, opt: g.opt || {} }; n++; }
        for (const g of Object.values(d.online || {})) { const k = g?.created + '-' + g?.ended; if (T.valid(g) && !S.online[k]) { S.online[k] = { ...g, opt: g.opt || {} }; n++; } }
        for (const x of d.names || []) if (typeof x?.n === 'string' && x.n.length <= 16 && !S.names.some(y => y.n.toLowerCase() === x.n.toLowerCase())) S.names.push({ n: x.n, used: +x.used || 0, hidden: !!x.hidden });
        save(); render(); toast('Importiert: ' + parts(n));
      } catch { toast('Datei nicht lesbar'); } finally { i.remove(); }
    });
    i.click();
  },
  scan() { scanTisch(c => { if (!/^[a-z0-9]{5}$/.test(c)) return toast('Diesen Tisch gibt es nicht'); pref.mode = 'online'; ui.invite = c; ui.tab = 'spiel'; if (K) join(c); else render(); }); },
  copy() { copy(link()); }, copyrec() { copy(ui.recovery); }, copyapi() { copy(liveUrl()); },
  pwoff() { sure('pwoff', () => setPw()); }, needoff() { ui.need = ui.invite = ''; render(); }, recok() { ui.recovery = ''; if (ui.invite) { ui.tab = 'spiel'; join(ui.invite); } else render(); },
  edit() { ui.edit = !ui.edit; render(); }, tedit() { ui.tedit = !ui.tedit; render(); },
  logout() { const f = api('logout', {}).catch(() => {}); f.finally(() => { K = null; O = null; mine = null; ui.recovery = ''; write('kniffel.konto', null); render(); }); }
};
document.addEventListener('click', e => {
  const b = e.target.closest('button,[data-hide]'); if (!b || b.disabled) return; const d = b.dataset;
  if (ui.sure && ![d.a, d.del, 'adm' + d.adm, 'raus' + d.raus, 'weg' + d.weg].includes(ui.sure)) ui.sure = null;
  if (b.id === 'who') { ui.tab = 'konto'; return render(); }
  if (d.hide) { S.names.find(n => n.n === d.hide).hidden = true; ui.sel = ui.sel.filter(x => x !== d.hide); save(); return render(); }
  if (d.t) { ui.tab = d.t; render(); if (d.t === 'stat' && ui.best === 'online') loadBest(); if (K && (d.t === 'partien' || d.t !== 'stat' && !O)) loadMine(); return; }
  if (d.a) return A[d.a]();
  if (d.seg) { const [k, v] = d.seg.split(':'); if (k === 'mode' || k === 'dice') { pref[k] = v; savePref(); if (v === 'online') loadMine(); } else { ui[k] = v; if (k === 'best' && v === 'online') loadBest(); } return render(); }
  if (d.p) { const i = ui.sel.indexOf(d.p); i >= 0 ? ui.sel.splice(i, 1) : ui.sel.push(d.p); return render(); }
  if (d.pb) { const n = +d.pb; ui.bots = ui.bots.includes(n) ? ui.bots.filter(x => x !== n) : [...ui.bots, n]; return render(); }
  if (d.die) { klang('tipp'); const i = +d.die, c = cur(); if (c.g.opt.dice === 'echt') { ui.real.splice(i, 1); c.g.dice = null; c.g.rolls = 0; ui.cat = null; if (!c.on) save(); } else ui.hold = ui.hold.includes(i) ? ui.hold.filter(x => x !== i) : [...ui.hold, i]; return render(); }
  if (d.real) { klang('tipp'); const c = cur(); ui.real = [...ui.real, +d.real].slice(0, 5); if (ui.real.length === 5) { E.setDice(c.g, ui.real); if (!c.on) { ui.undo = null; save(); } } return render(); }
  if (d.sort) { ui.sort = d.sort; return render(); }
  if (d.cat) { klang('tipp'); ui.cat = ui.cat === +d.cat ? null : +d.cat; return render(); }
  if (d.bot) return move({ act: 'bot', level: +d.bot });
  if (d.adm) return sure('adm' + d.adm, () => move({ act: 'admin', i: +d.adm }));
  if (d.raus) return sure('raus' + d.raus, () => move({ act: 'kick', i: +d.raus }));
  if (d.weg) return sure('weg' + d.weg, () => run(async () => { await api('table/' + d.weg, { act: 'leave' }); mine = mine.filter(t => t.g.id !== d.weg); if (!mine.some(offen)) ui.tedit = false; toast('Tisch entfernt'); loadMine(); }));
  if (d.kick) return move({ act: 'kick', i: +d.kick });
  if (d.tab) return run(async () => { O = null; take(await api('table/' + d.tab)); });
  if (d.open) { ui.open = ui.open === d.open ? null : d.open; return render(); }
  if (d.share) { const g = O?.g.id === d.share ? O.g : S.games[d.share] || Object.values(S.online).find(g => g.id === d.share) || mine?.find(t => t.g.id === d.share)?.g; return g && share(text(g)); }
  if (d.del) return sure(d.del, () => { delete S.games[d.del]; if (ui.fin === d.del) ui.fin = null; save(); render(); });
});
document.addEventListener('change', e => { if (e.target.id === 'joker') { pref.joker = e.target.checked; savePref(); } if (e.target.id === 'filt') { ui.filt = e.target.value; render(); } });
document.addEventListener('submit', e => {
  e.preventDefault(); const id = e.target.id, val = x => $(x).value;
  if (id === 'addf') {
    const n = val('newn').trim().replace(/\s+/g, ' ').slice(0, 16); if (!n) return; $('newn').value = '';
    const x = S.names.find(y => y.n.toLowerCase() === n.toLowerCase()), name = x ? x.n : n;
    if (x) x.hidden = false; else S.names.push({ n, used: Date.now() });
    if (!ui.sel.includes(name)) ui.sel.push(name); save(); render(); $('newn')?.focus();
  }
  if (id === 'joinf') { const c = val('tc').trim().toLowerCase(); $('tc').blur(); if (/^[a-z0-9]{5}$/.test(c)) join(c); else toast('Der Tischcode hat 5 Zeichen'); }
  if (id === 'jpf') { const p = val('jpw'); $('jpw').value = ''; $('jpw').blur(); join(ui.need, p); }
  if (id === 'tpf') { const p = val('tpw').trim(); if (p.length < 6) return toast('Das Passwort braucht mindestens 6 Zeichen'); $('tpw').value = ''; $('tpw').blur(); setPw(p); }
  if (id === 'kf') {
    const m = ui.konto, name = val('kn').normalize('NFC'), pw = val('kp'), code = m === 'reset' ? val('kc') : undefined; document.activeElement?.blur();
    if (m !== 'login' && pw.length < 8) return toast('Das Passwort braucht mindestens 8 Zeichen');
    run(async () => { render(); signIn(await api(m, { name, key: await derive(name, pw), code })); ui.konto = 'login'; if (ui.recovery) ui.tab = 'konto'; }).then(() => { if (K && ui.invite && !ui.recovery) { ui.tab = 'spiel'; join(ui.invite); } });
  }
  if (id === 'delf') { const pw = val('dp'); run(async () => { await api('delete', { key: await derive(K.user.name, pw) }); K = O = mine = null; S.online = {}; save(); ui.recovery = ''; write('kniffel.konto', null); toast('Dein Konto ist gelöscht'); }); }
});
/* Hält das System seitlich eine Leiste mit Uhr und Akku frei (iPhone Duo), zieht die Navigation dorthin */
{
  const p = $('probe'), root = document.documentElement, place = () => { const [l, r] = [...p.children].map(e => e.offsetWidth); if (p.clientHeight < 520 || Math.abs(r - l) < 60) delete root.dataset.rail; else root.dataset.rail = r > l ? 'right' : 'left'; };
  place(); const ro = new ResizeObserver(place);[p, ...p.children].forEach(e => ro.observe(e));
}
{ const g = active(); if (g?.dice && g.opt.dice === 'echt') ui.real = [...g.dice]; }
render(); if (K) loadMine().then(() => { if (ui.invite) join(ui.invite); });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('../sw.js').catch(() => {});
