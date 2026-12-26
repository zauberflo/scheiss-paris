import * as E from './engine.js';

const $ = id => document.getElementById(id), main = document.querySelector('main');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { toast('Speichern fehlgeschlagen!'); } };
let tt; function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 2600); }
navigator.storage?.persist?.().catch(() => {});

/* ---------- Zustand ---------- */
const S = read('kniffel.v1', { names: [], games: {} }), save = () => write('kniffel.v1', S);
let K = read('kniffel.konto', null);          /* {token, user} */
const pref = read('kniffel.pref', { mode: 'hier', dice: 'app', joker: false }), savePref = () => write('kniffel.pref', pref);
const ui = { tab: 'spiel', sel: [], bots: [], hold: [], real: [], cat: null, fin: null, sure: null, open: null, best: 'hier', konto: 'login', recovery: '', invite: '', busy: false };
let O = null;                                 /* offener Online-Tisch: Antwort des Dienstes */
let mine = null, best = null, offline = false;
{ const m = location.hash.match(/^#tisch=([a-z0-9]{5})$/i); if (m) { ui.invite = m[1].toLowerCase(); pref.mode = 'online'; history.replaceState(null, '', location.pathname); } }

const active = () => Object.values(S.games).find(g => !g.done);
/* Was gerade auf dem Tisch liegt: Online-Tisch, laufende oder eben beendete Partie an diesem Handy */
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
    throw Object.assign(Error(j.error || 'Da ist etwas schiefgelaufen'), { status: r.status });
  }
  return j;
}
/* Eine Aktion zur Zeit; Fehler landen als kurze Meldung */
async function run(f) { if (ui.busy) return; ui.busy = true; try { await f(); } catch (e) { toast(e.message); if (e.status === 409 && O) await poll(true); } finally { ui.busy = false; render(); } }
const move = o => run(async () => take(await api('table/' + O.g.id, { ...o, v: O.v })));
function take(t) {
  if (t.left) { O = null; clearTurn(); mine = null; loadMine(); return; }
  if (!O || O.g.id !== t.g.id || O.g.turn !== t.g.turn || E.filled(O.g.pl[O.g.turn]) !== E.filled(t.g.pl[O.g.turn])) clearTurn();
  O = t;
}
async function poll(force) {
  if (!O || !force && (ui.busy || document.hidden || O.g.done)) return;
  const id = O.g.id, v = O.v;
  try { const t = await api('table/' + id + '?v=' + v); if (O && O.g.id === id && O.v === v && t.g) { take(t); render(); } }
  catch (e) { if (e.status === 403 || e.status === 404) { O = null; toast(e.message); loadMine(); render(); } }
}
setInterval(poll, 2000);
async function loadMine() { if (!K) return; try { const r = await api('me'); mine = r.tables; K.user = r.user; write('kniffel.konto', K); } catch { } render(); }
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
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  main.querySelectorAll('.dice .cube').forEach((el, i) => {
    if (c.g.held.includes(i)) return;
    const [x, y] = SHOW[el.dataset.n], s = Math.random() < .5 ? -1 : 1;
    el.animate([{ transform: turn(x + s * 720 + Math.random() * 90, y + 540 + Math.random() * 180) }, { transform: turn(x, y) }], { duration: 650 + i * 90, easing: 'cubic-bezier(.15,.7,.3,1)' });
  });
}

/* ---------- Spieltisch ---------- */
const SHORT = ['Einser', 'Zweier', 'Dreier', 'Vierer', 'Fünfer', 'Sechser', 'Dreierpasch', 'Viererpasch', 'Full House', 'Kl. Straße', 'Gr. Straße', 'Kniffel', 'Chance'];
function tray(c) {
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
    (c.on && !p.bot && Date.now() - O.updated > 72e5 ? '<div class="btns"><button class="sec" data-a="skip">Zug vom Computer spielen lassen</button></div>' : '') + '</div>';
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
const text = g => 'Scheiss Kniffel! – ' + new Date(g.created).toLocaleDateString('de-AT', { day: 'numeric', month: 'short', year: 'numeric' }) + '\n\n' + E.ranking(g).map(r => r.rank + '. ' + g.pl[r.i].name + ': ' + r.sum).join('\n');
const lastMove = g => { if (!g.pl.some(p => p.last)) return null; const p = g.pl[(g.turn + g.pl.length - 1) % g.pl.length]; return p.last && { p, ...p.last }; };

function vGame(c) {
  const g = c.g;
  if (c.on && !g.started) return vLobby(g);
  if (g.done) return '<div class="cols"><div><div class="felt"><div class="hd"><b style="color:var(--gold);font-size:24px">Partie vorbei!</b></div>' + rank(g) + '<div class="btns">' + (c.on ? '' : '<button class="pri" data-a="again">Nochmal</button>') + '<button class="wa" data-share="' + g.id + '">Teilen</button><button class="sec" data-a="close">Fertig</button></div></div></div><div>' + sheet(g) + '</div></div>';
  const l = lastMove(g);
  return '<div class="cols g"><div class="a">' + tray(c) + (l || ui.undo?.id === g.id ? '<div class="lastm"><span class="hint">' + (l ? esc(l.p.name) + ': ' + (l.v ? E.CATS[l.k] + ', <b>' + l.v + '</b>' : E.CATS[l.k] + ' gestrichen') : '') + '</span>' + (!c.on && ui.undo?.id === g.id ? '<button class="ghost" data-a="undo">Zurücknehmen</button>' : '') + '</div>' : '') + '</div><div class="b">' + tiles(c) + '</div><div class="c">' + sheet(g) +
    '<div class="btns" style="margin-top:0">' + (c.on ? '<button class="sec" data-a="back">Zur Übersicht</button><button class="sec" data-a="leave">' + (ui.sure === 'leave' ? 'Wirklich aussteigen?' : 'Aussteigen') + '</button>' : '<button class="sec" data-a="quit">' + (ui.sure === 'quit' ? 'Wirklich verwerfen?' : 'Partie abbrechen') + '</button>') + '</div>' + (c.on ? '<p class="hint">Steigst du aus, spielt der Computer für dich weiter und die Partie zählt als verloren.</p>' : '') + '</div></div>';
}
const optText = o => (o.dice === 'echt' ? 'echte Würfel' : 'App würfelt') + (o.joker ? ', weitere Kniffel zählen' : '');
function vLobby(g) {
  return '<h2>Tisch ' + g.id.toUpperCase() + '</h2><div class="cols"><div><div class="card"><div class="hint">Tischcode zum Weitergeben</div><div class="code">' + g.id.toUpperCase() + '</div><div class="btns">' + waLink(inviteText()) + '<button class="sec" data-a="invite">Anders teilen</button><button class="sec" data-a="copy">Link kopieren</button></div>' +
    '<p class="hint" style="margin-bottom:0">Wer die App schon als Icon am iPhone hat, gibt dort einfach den Tischcode ein.</p></div></div><div><div class="card"><h3>Am Tisch (' + g.pl.length + ' von ' + E.MAXP + ')</h3>' + g.pl.map((p, i) => '<div class="item"><span><b>' + esc(p.name) + '</b><small>' + (p.bot ? 'Computer, ' + E.BOTS[p.bot].l : i === O.me ? 'das bist du' : 'Mitspieler') + '</small></span>' + (g.host && i !== O.me ? '<button class="ghost" data-kick="' + i + '" aria-label="' + esc(p.name) + ' entfernen">✕</button>' : '') + '</div>').join('') +
    (g.host ? '<h3>Computer dazusetzen</h3><div class="chips">' + [1, 2, 3].map(b => '<button class="chip" data-bot="' + b + '">' + E.BOTS[b].name + ' <small>' + E.BOTS[b].l + '</small></button>').join('') + '</div><div class="btns"><button class="pri" data-a="start"' + (g.pl.length < 2 ? ' disabled' : '') + '>Partie starten</button></div>' : '<p class="hint">Gleich geht es los. Starten kann, wer den Tisch eröffnet hat.</p>') +
    '<p class="hint">Gespielt wird so: ' + optText(g.opt) + '.</p><div class="btns"><button class="sec" data-a="back">Zur Übersicht</button><button class="sec" data-a="leave">' + (ui.sure === 'leave' ? 'Wirklich verlassen?' : 'Tisch verlassen') + '</button></div></div></div></div>';
}

/* ---------- Neue Partie ---------- */
const HERO = '<svg class="hero" viewBox="0 0 300 118" role="img" aria-label="Fünf Würfel">' + [[1, 8, 34, -12], [5, 62, 12, 7], [6, 120, 34, -5], [3, 178, 10, 11], [4, 232, 38, -9]].map(([n, x, y, r]) => '<g transform="translate(' + x + ' ' + y + ') rotate(' + r + ' 29 29)"><rect y="4" width="58" height="58" rx="11" opacity=".18"/><rect width="58" height="58" rx="11" fill="' + (n === 1 ? '#c8302c' : '#fffdf7') + '" stroke="#cfc6b0"/>' + PIPS[n].map(p => '<circle cx="' + (14 + (p - 1) % 3 * 15) + '" cy="' + (14 + (Math.ceil(p / 3) - 1) * 15) + '" r="' + (n === 1 ? 9 : 5.5) + '" fill="' + (n === 1 ? '#f5d21c' : '#1d1a14') + '"/>').join('') + '</g>').join('') + '</svg>';
const RULES = '<details class="card" id="rules"><summary>Regeln kurz erklärt</summary><ul><li>Pro Zug hast du bis zu drei Würfe. Zwischendurch lässt du liegen, was passt.</li><li>Danach trägst du genau ein Feld ein. Passt nichts, streichst du eines mit 0.</li><li>Oben zählen nur die jeweiligen Augen. Ab 63 Punkten oben gibt es 35 Bonus.</li><li>Dreier- und Viererpasch und Chance: alle Augen. Full House 25, kleine Straße 30, große Straße 40, Kniffel 50.</li><li>Nach 13 Runden gewinnt die höchste Summe.</li><li>Hausregel „Weitere Kniffel zählen“: Hast du beim Kniffel schon 50 stehen, bringt jeder weitere 50 Extrapunkte. Ist das obere Feld seiner Zahl schon voll, gilt er auch als Full House oder Straße.</li></ul></details>';
const seg = (k, v, o) => '<div class="seg">' + o.map(([x, t]) => '<button data-seg="' + k + ':' + x + '" aria-pressed="' + (v === x) + '" class="' + (v === x ? 'on' : '') + '">' + t + '</button>').join('') + '</div>';
const botChips = () => '<div class="chips">' + [1, 2, 3].map(b => { const n = ui.bots.filter(x => x === b).length; return '<button class="chip' + (n ? ' on' : '') + '" data-pb="' + b + '" aria-pressed="' + !!n + '">' + E.BOTS[b].name + ' <small>' + E.BOTS[b].l + '</small></button>'; }).join('') + '</div>';
const optForm = () => '<h3>Würfel</h3>' + seg('dice', pref.dice, [['app', 'App würfelt'], ['echt', 'Echte Würfel']]) + '<div class="hint">' + (pref.dice === 'app' ? 'Der Würfel-Simulator würfelt, du tippst an, was liegen bleibt.' : 'Ihr würfelt am Tisch und tippt den fertigen Wurf ein. Computergegner würfeln weiter in der App.') + '</div><label class="chk"><input type="checkbox" id="joker"' + (pref.joker ? ' checked' : '') + '><span>Weitere Kniffel zählen (50 Extrapunkte und Joker)</span></label>';
function vStart() {
  let h = '<div class="cols"><div>' + HERO + seg('mode', pref.mode, [['hier', 'An diesem Handy'], ['online', 'Online']]);
  if (pref.mode === 'hier') {
    const N = S.names.filter(n => !n.hidden).sort((a, b) => b.used - a.used), all = ui.sel.length + ui.bots.length;
    h += '<div class="card"><h3>Wer spielt?</h3>' + (N.length ? '<div class="chips">' + N.map(n => { const i = ui.sel.indexOf(n.n); return '<button class="chip' + (i >= 0 ? ' on' : '') + '" data-p="' + esc(n.n) + '" aria-pressed="' + (i >= 0) + '">' + (i >= 0 ? '<b>' + (i + 1) + '</b>' : '') + esc(n.n) + (ui.edit ? ' <span data-hide="' + esc(n.n) + '">✕</span>' : '') + '</button>'; }).join('') + '</div>' : '<div class="hint">Trag dich und deine Mitspieler ein.</div>') +
      '<form class="row" id="addf"><input id="newn" aria-label="Neuer Spieler" placeholder="Name" maxlength="16" autocomplete="off" enterkeyhint="done"><button class="sec">Dazu</button></form>' + (N.length ? '<button class="ghost" data-a="edit">' + (ui.edit ? 'Fertig' : 'Namen entfernen') + '</button>' : '') +
      '<h3>Computer</h3>' + botChips() + optForm() + '<div class="btns"><button class="pri" data-a="go"' + (ui.sel.length && all <= E.MAXP ? '' : ' disabled') + '>Partie starten' + (all ? ' (' + all + ')' : '') + '</button></div>' + (all > E.MAXP ? '<p class="err">Höchstens ' + E.MAXP + ' am Tisch.</p>' : '') + '</div>';
  } else if (!K) h += (ui.invite ? '<div class="card"><b>Du bist an Tisch ' + esc(ui.invite.toUpperCase()) + ' eingeladen.</b><div class="hint">Melde dich an oder leg dir ein Konto an, dann sitzt du gleich dabei.</div></div>' : '') + vLogin();
  else {
    const run = (mine || []).filter(t => !t.g.done);
    h += (offline ? '<p class="err">Gerade keine Verbindung.</p>' : '') + (run.length ? '<div class="card"><h3>Deine Tische</h3>' + run.map(t => { const g = t.g, my = g.started && g.turn === t.me; return '<button class="item' + (my ? ' me' : '') + '" data-tab="' + g.id + '"><span><b>' + g.pl.map(p => esc(p.name)).join(', ') + '</b><small>' + (!g.started ? 'wartet auf den Start' : my ? 'Du bist dran' : esc(g.pl[g.turn].name) + ' ist dran') + ', Tisch ' + g.id.toUpperCase() + '</small></span>›</button>'; }).join('') + '</div>' : '') +
      '<div class="card"><h3>Mit Tischcode beitreten</h3><form class="row" id="joinf"><input id="tc" aria-label="Tischcode" placeholder="Tischcode" maxlength="5" autocapitalize="none" autocomplete="off" spellcheck="false" value="' + esc(ui.invite) + '"><button class="pri">Beitreten</button></form></div>' +
      '<div class="card"><h3>Neuen Tisch eröffnen</h3><h3>Computer</h3>' + botChips() + optForm() + '<div class="btns"><button class="pri" data-a="table">Tisch eröffnen</button></div><p class="hint" style="margin-bottom:0">In die Online-Bestenliste kommen Partien mit mindestens zwei Menschen, bei denen die App würfelt.</p></div>';
  }
  return h + '</div><div>' + RULES + '</div></div>';
}

/* ---------- Partien, Bestenliste, Konto ---------- */
function vPartien() {
  const L = [...Object.values(S.games).filter(g => g.done).map(g => ({ g })), ...(mine || []).filter(t => t.g.done).map(t => ({ g: t.g, on: true }))].sort((a, b) => b.g.ended - a.g.ended);
  return '<h2>Partien</h2>' + (L.length ? L.map(({ g, on }) => {
    const R = E.ranking(g), o = ui.open === g.id;
    return '<div class="card"><button class="item" style="margin:0;border:0;background:none;padding:0" data-open="' + g.id + '" aria-expanded="' + o + '"><span><b>' + R.filter(r => r.rank === 1).map(r => esc(g.pl[r.i].name)).join(' und ') + ' mit ' + R[0].sum + '</b><small>' + new Date(g.ended).toLocaleDateString('de-AT', { weekday: 'short', day: 'numeric', month: 'short' }) + (on ? ', online' : '') + ' · ' + R.map(r => esc(g.pl[r.i].name) + ' ' + r.sum).join(', ') + '</small></span>' + (o ? '⌃' : '⌄') + '</button>' +
      (o ? '<div style="margin-top:10px">' + sheet(g) + '</div><div class="btns" style="margin-top:0"><button class="wa" data-share="' + g.id + '">Teilen</button>' + (on ? '' : '<button class="sec" data-del="' + g.id + '">' + (ui.sure === g.id ? 'Wirklich löschen?' : 'Löschen') + '</button>') + '</div>' : '') + '</div>';
  }).join('') : '<div class="card hint">Noch keine Partie zu Ende gespielt.</div>');
}
function vStat() {
  let rows, h = '<h2>Bestenliste</h2>' + seg('best', ui.best, [['hier', 'Dieses Handy'], ['online', 'Online']]);
  if (ui.best === 'hier') {
    const P = {};
    for (const g of Object.values(S.games)) if (g.done) for (const r of E.ranking(g)) {
      const p = g.pl[r.i], x = P[p.name] ||= { name: p.name, games: 0, wins: 0, sum: 0, best: 0, kn: 0 };
      x.games++; x.sum += r.sum; x.best = Math.max(x.best, r.sum); if (r.rank === 1 && g.pl.length > 1) x.wins++; if (p.sc[11] === 50) x.kn += 1 + p.x;
    }
    rows = Object.values(P).map(x => ({ ...x, v: Math.round(x.sum / x.games), sub: x.games + (x.games === 1 ? ' Partie' : ' Partien') + ', ' + x.wins + ' gewonnen, bestes Ergebnis ' + x.best + ', ' + x.kn + ' Kniffel' })).sort((a, b) => b.v - a.v);
    h += '<p class="hint">Gereiht nach Punkteschnitt.</p>';
  } else {
    if (typeof best === 'string') return h + '<div class="card err">' + esc(best) + '</div>';
    if (!best) return h + '<div class="card hint">Lädt …</div>';
    rows = best.map(x => ({ ...x, v: x.elo, sub: x.games + (x.games === 1 ? ' Partie' : ' Partien') + ', ' + x.wins + ' gewonnen, Schnitt ' + x.avg + ', bestes Ergebnis ' + x.best }));
    h += '<p class="hint">Gereiht nach Wertung wie beim Schach: Alle starten mit 1000, Siege gegen Stärkere bringen mehr.</p>';
  }
  return h + (rows.length ? '<div class="felt"><ol class="rk">' + rows.map((x, i) => '<li><span class="p">' + (i + 1) + '</span><span><span class="nm" style="display:block">' + esc(x.name) + '</span><small>' + x.sub + '</small></span><span class="v">' + x.v + '</span></li>').join('') + '</ol></div>' : '<div class="card hint">Hier steht noch niemand. Spiel eine Partie zu Ende.</div>');
}
function vLogin() {
  const m = ui.konto, f = (id, l, a) => '<label>' + l + '<input id="' + id + '" required ' + a + '></label>';
  return '<div class="card">' + seg('konto', m, [['login', 'Anmelden'], ['register', 'Neues Konto']]) + '<form class="f" id="kf">' + f('kn', 'Name', 'maxlength="16" autocomplete="username" autocapitalize="words" spellcheck="false"') +
    (m === 'reset' ? f('kc', 'Notfallcode', 'autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="z. B. abcd-efgh-jkmn"') : '') + f('kp', m === 'reset' ? 'Neues Passwort' : 'Passwort', 'type="password" ' + (m === 'login' ? 'autocomplete="current-password"' : 'minlength="8" placeholder="mindestens 8 Zeichen" autocomplete="new-password"')) +
    '<button class="pri"' + (ui.busy ? ' disabled' : '') + '>' + (ui.busy ? 'Moment …' : { login: 'Anmelden', register: 'Konto anlegen', reset: 'Passwort neu setzen' }[m]) + '</button></form>' + (m === 'register' ? '<p class="hint" style="margin-bottom:0">Den Namen sehen alle in der Bestenliste. Eine E-Mail-Adresse brauchst du nicht.</p>' : m === 'login' ? '<button class="ghost" data-seg="konto:reset">Passwort vergessen</button>' : '') + '</div>';
}
const PRIV = '<details class="card" id="priv"><summary>Was gespeichert wird</summary><p>Partien an diesem Handy bleiben auf diesem Handy.</p><p>Für Online-Partien speichert der Dienst bei Cloudflare (Datenbank in der EU) deinen Namen, einen aus dem Passwort gerechneten Schlüssel, deine Tische und deine Ergebnisse. Das Passwort selbst wird nie übertragen. Gegen Missbrauch wird deine IP-Adresse kurz und nur verschlüsselt gezählt.</p><p>Beendete Tische werden nach 90 Tagen gelöscht. Löschst du dein Konto, verschwinden Name, Anmeldung und Ergebnisse sofort; an alten Tischen steht dann „Gelöscht“.</p></details>';
function vKonto() {
  if (!K) return '<h2>Konto</h2><p class="hint">Brauchst du nur für Online-Partien. An diesem Handy spielst du auch ohne.</p>' + vLogin() + PRIV;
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
  const c = cur(), v = ui.tab + (ui.tab === 'spiel' ? (c ? c.g.id + c.g.done : pref.mode) : '');
  main.innerHTML = ui.tab === 'spiel' ? (c ? vGame(c) : vStart()) : { partien: vPartien, stat: vStat, konto: vKonto }[ui.tab]();
  if (v !== lastView) { main.scrollTop = 0; lastView = v; }
  else main.querySelectorAll('.scroll').forEach((e, i) => e.scrollLeft = sx[i] || 0);
  op.forEach(id => { const e = $(id); if (e) e.open = true; });
  for (const id in keep) { const e = $(id); if (e && keep[id]) e.value = keep[id]; }
  if (foc && keep[foc] !== undefined) $(foc)?.focus({ preventScroll: true });
  if (ui.tab === 'spiel') rollAnim(c);
  botStep();
}
/* Computergegner an diesem Handy: ein Schritt nach dem anderen, damit man zusehen kann */
let bt = null;
function botStep() {
  const g = active();
  if (bt || O || !g || !g.pl[g.turn].bot) return;
  const turnNo = g.turn, id = g.id, next = (ms, f) => bt = setTimeout(() => { bt = null; const h = S.games[id]; if (h && !h.done && h.turn === turnNo && !O) f(h); }, ms);
  if (!g.dice) return next(900, h => { ui.hold = []; E.roll(h); save(); render(); });
  if (ui.plan?.n === g.rolls && ui.plan.id === id) return next(900, h => { const hold = ui.plan.hold; ui.plan = null; E.roll(h, hold); save(); render(); });
  next(1300, h => {
    const m = E.botMove(h, h.pl[h.turn].bot);
    if (m.hold) { ui.hold = m.hold; ui.plan = { id, n: h.rolls, hold: m.hold }; }
    else { E.enter(h, m.cat); clearTurn(); if (h.done) ui.fin = h.id; }
    save(); render();
  });
}

/* ---------- Bedienung ---------- */
/* Einladung direkt an WhatsApp übergeben, ohne Umweg über das Teilen-Menü des iPhones */
const waLink = t => '<a class="wa abtn" href="https://wa.me/?text=' + encodeURIComponent(t) + '" target="_blank" rel="noopener">Per WhatsApp einladen</a>';
async function share(t) { if (navigator.share) { try { await navigator.share({ text: t }); } catch (e) { if (e.name !== 'AbortError') toast('Teilen hat nicht geklappt'); } } else open('https://wa.me/?text=' + encodeURIComponent(t), '_blank', 'noopener'); }
const copy = t => navigator.clipboard.writeText(t).then(() => toast('Kopiert'), () => toast('Kopieren geht hier nicht'));
const link = () => location.origin + location.pathname + '#tisch=' + O.g.id;
const inviteText = () => 'Komm an meinen Kniffel-Tisch:\n' + link() + '\n\nOder in der App den Tischcode eingeben: ' + O.g.id.toUpperCase();
const sure = (k, f) => { if (ui.sure === k) { ui.sure = null; f(); } else { ui.sure = k; render(); } };
const join = code => run(async () => { O = null; take(await api('table/' + code, { act: 'join' })); ui.invite = ''; });
function start(pl, opt) { const g = E.newGame(uid(), pl, opt); S.games[g.id] = g; ui.fin = ui.undo = ui.plan = null; clearTurn(); save(); render(); }
const A = {
  roll() { const c = cur(); if (c.on) return move({ act: 'roll', hold: ui.hold }); E.roll(c.g, ui.hold); ui.cat = null; ui.undo = null; save(); render(); },
  enter() {
    const c = cur(), k = ui.cat; if (k == null) return;
    if (c.on) return move({ act: 'enter', k, dice: c.g.dice });
    ui.undo = { id: c.g.id, s: JSON.stringify(c.g), real: ui.real, hold: ui.hold }; E.enter(c.g, k); clearTurn(); if (c.g.done) { ui.fin = c.g.id; ui.undo = null; } save(); render();
  },
  undo() { const u = ui.undo; clearTimeout(bt); bt = null; ui.plan = null; S.games[u.id] = JSON.parse(u.s); ui.real = u.real; ui.hold = u.hold; ui.cat = null; ui.undo = null; const g = S.games[u.id]; shown = [g.id, g.turn, E.filled(g.pl[g.turn]), g.rolls].join(); save(); render(); },
  go() {
    const n = {}, pl = ui.sel.map(x => ({ name: x })), t = Date.now();
    S.names.forEach(x => { if (ui.sel.includes(x.n)) x.used = t - ui.sel.indexOf(x.n); });
    for (const b of ui.bots) { n[b] = (n[b] || 0) + 1; pl.push({ name: E.BOTS[b].name + (ui.sel.includes(E.BOTS[b].name) ? ' (Computer)' : ''), bot: b }); }
    start(pl, { dice: pref.dice, joker: pref.joker });
  },
  again() { const g = cur().g; start([...g.pl.slice(1), g.pl[0]].map(({ name, bot }) => bot ? { name, bot } : { name }), g.opt); },
  close() { ui.fin = null; if (O) { O = null; loadMine(); } clearTurn(); render(); },
  back() { O = null; clearTurn(); loadMine(); render(); },
  quit() { sure('quit', () => { delete S.games[active().id]; ui.plan = null; clearTurn(); save(); render(); }); },
  leave() { sure('leave', () => move({ act: 'leave' })); },
  skip() { move({ act: 'skip' }); }, start() { move({ act: 'start' }); },
  table() { run(async () => { O = null; take(await api('table', { opt: { dice: pref.dice, joker: pref.joker }, bots: ui.bots })); }); },
  invite() { share(inviteText()); },
  copy() { copy(link()); }, copyrec() { copy(ui.recovery); }, recok() { ui.recovery = ''; if (ui.invite) { ui.tab = 'spiel'; join(ui.invite); } else render(); },
  edit() { ui.edit = !ui.edit; render(); },
  logout() { const f = api('logout', {}).catch(() => {}); f.finally(() => { K = null; O = null; mine = null; ui.recovery = ''; write('kniffel.konto', null); render(); }); }
};
document.addEventListener('click', e => {
  const b = e.target.closest('button,[data-hide]'); if (!b || b.disabled) return; const d = b.dataset;
  if (ui.sure && !(d.a === ui.sure || d.del === ui.sure)) ui.sure = null;
  if (b.id === 'who') { ui.tab = 'konto'; return render(); }
  if (d.hide) { S.names.find(n => n.n === d.hide).hidden = true; ui.sel = ui.sel.filter(x => x !== d.hide); save(); return render(); }
  if (d.t) { ui.tab = d.t; render(); if (d.t === 'stat' && ui.best === 'online') loadBest(); if (d.t !== 'stat' && K && !O) loadMine(); return; }
  if (d.a) return A[d.a]();
  if (d.seg) { const [k, v] = d.seg.split(':'); if (k === 'mode' || k === 'dice') { pref[k] = v; savePref(); if (v === 'online') loadMine(); } else { ui[k] = v; if (k === 'best' && v === 'online') loadBest(); } return render(); }
  if (d.p) { const i = ui.sel.indexOf(d.p); i >= 0 ? ui.sel.splice(i, 1) : ui.sel.push(d.p); return render(); }
  if (d.pb) { const n = +d.pb; ui.bots = ui.bots.includes(n) ? ui.bots.filter(x => x !== n) : [...ui.bots, n]; return render(); }
  if (d.die) { const i = +d.die, c = cur(); if (c.g.opt.dice === 'echt') { ui.real.splice(i, 1); c.g.dice = null; c.g.rolls = 0; ui.cat = null; if (!c.on) save(); } else ui.hold = ui.hold.includes(i) ? ui.hold.filter(x => x !== i) : [...ui.hold, i]; return render(); }
  if (d.real) { const c = cur(); ui.real = [...ui.real, +d.real].slice(0, 5); if (ui.real.length === 5) { E.setDice(c.g, ui.real); if (!c.on) { ui.undo = null; save(); } } return render(); }
  if (d.cat) { ui.cat = ui.cat === +d.cat ? null : +d.cat; return render(); }
  if (d.bot) return move({ act: 'bot', level: +d.bot });
  if (d.kick) return move({ act: 'kick', i: +d.kick });
  if (d.tab) return run(async () => { O = null; take(await api('table/' + d.tab)); });
  if (d.open) { ui.open = ui.open === d.open ? null : d.open; return render(); }
  if (d.share) { const g = O?.g.id === d.share ? O.g : S.games[d.share] || mine?.find(t => t.g.id === d.share)?.g; return g && share(text(g)); }
  if (d.del) return sure(d.del, () => { delete S.games[d.del]; if (ui.fin === d.del) ui.fin = null; save(); render(); });
});
document.addEventListener('change', e => { if (e.target.id === 'joker') { pref.joker = e.target.checked; savePref(); } });
document.addEventListener('submit', e => {
  e.preventDefault(); const id = e.target.id, val = x => $(x).value;
  if (id === 'addf') {
    const n = val('newn').trim().replace(/\s+/g, ' ').slice(0, 16); if (!n) return; $('newn').value = '';
    const x = S.names.find(y => y.n.toLowerCase() === n.toLowerCase()), name = x ? x.n : n;
    if (x) x.hidden = false; else S.names.push({ n, used: Date.now() });
    if (!ui.sel.includes(name)) ui.sel.push(name); save(); render(); $('newn')?.focus();
  }
  if (id === 'joinf') { const c = val('tc').trim().toLowerCase(); $('tc').blur(); if (/^[a-z0-9]{5}$/.test(c)) join(c); else toast('Der Tischcode hat 5 Zeichen'); }
  if (id === 'kf') {
    const m = ui.konto, name = val('kn').normalize('NFC'), pw = val('kp'), code = m === 'reset' ? val('kc') : undefined; document.activeElement?.blur();
    if (m !== 'login' && pw.length < 8) return toast('Das Passwort braucht mindestens 8 Zeichen');
    run(async () => { render(); signIn(await api(m, { name, key: await derive(name, pw), code })); ui.konto = 'login'; if (ui.recovery) ui.tab = 'konto'; }).then(() => { if (K && ui.invite && !ui.recovery) { ui.tab = 'spiel'; join(ui.invite); } });
  }
  if (id === 'delf') { const pw = val('dp'); run(async () => { await api('delete', { key: await derive(K.user.name, pw) }); K = O = mine = null; ui.recovery = ''; write('kniffel.konto', null); toast('Dein Konto ist gelöscht'); }); }
});
/* Hält das System seitlich eine Leiste mit Uhr und Akku frei (iPhone Duo), zieht die Navigation dorthin */
{
  const p = $('probe'), root = document.documentElement, place = () => { const [l, r] = [...p.children].map(e => e.offsetWidth); if (p.clientHeight < 520 || Math.abs(r - l) < 60) delete root.dataset.rail; else root.dataset.rail = r > l ? 'right' : 'left'; };
  place(); const ro = new ResizeObserver(place);[p, ...p.children].forEach(e => ro.observe(e));
}
{ const g = active(); if (g?.dice && g.opt.dice === 'echt') ui.real = [...g.dice]; }
render(); if (K) loadMine().then(() => { if (ui.invite) join(ui.invite); });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('../sw.js').catch(() => {});
