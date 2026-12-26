/* Online-Tische für „Scheiss Paris spielen“. Gemischt und gespielt wird hier, jedes Handy sieht nur die eigenen Karten. */
import * as E from '../spielen/engine.js';

const DAY = 864e5, SKIP = 45e3, NAME = /^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,15}$/u, CODE = /^[a-z0-9]{5}$/;
/* So lange bleibt ein Zug des Computers oder ein fertiger Stich liegen, damit alle zusehen können */
const PAUSE = { bot: 1100, stich: 1700, tausch: 5000, rest: 500 };
/* Weniger Durchläufe als am Handy, weil Cloudflare die Rechenzeit je Abfrage begrenzt */
const DURCHLAEUFE = 20;
const ABC = 'abcdefghjkmnpqrstuvwxyz23456789';
class Err extends Error { constructor(s, m) { super(m); this.status = s; } }
const rnd = n => { let s = ''; while (s.length < n) for (const x of crypto.getRandomValues(new Uint8Array(n))) if (x < 248 && s.length < n) s += ABC[x % 31]; return s; };
const hash = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(x => x.toString(16).padStart(2, '0')).join('');
/* Zufall zum Mischen, nicht vorhersagbar */
const rand = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

async function limit(env, k, max, ms) {
  const now = Date.now(), key = (await hash('try|' + k)).slice(0, 32);
  const r = await env.DB.prepare('INSERT INTO tries(k,n,reset) VALUES(?1,1,?2) ON CONFLICT(k) DO UPDATE SET n=CASE WHEN reset<?3 THEN 1 ELSE n+1 END, reset=CASE WHEN reset<?3 THEN ?2 ELSE reset END RETURNING n').bind(key, now + ms, now).first();
  if (r.n > max) throw new Err(429, 'Zu viele Versuche. Probier es später noch einmal.');
}

/* ---------- Tische ----------
   g = {id, pl, started, rounds, d, done, due}. pl = {name, tok} für Menschen, {name, bot} für Computer.
   last = Endstand der vorigen Partie an diesem Tisch [{name, v}], v wie E.standing.
   auto = der Computer spielt vorübergehend für den Menschen, gone = hat den Tisch verlassen. due = wann der nächste Schritt von selbst fällig ist. */
async function load(env, code) {
  const r = CODE.test(code) && await env.DB.prepare('SELECT * FROM tables WHERE code=?').bind(code).first();
  if (!r) throw new Err(404, 'Diesen Tisch gibt es nicht');
  return { v: r.v, updated: r.updated, g: JSON.parse(r.state) };
}
async function store(env, t) {
  const now = Date.now(); plan(t.g, now);
  const r = await env.DB.prepare('UPDATE tables SET v=v+1,state=?,updated=? WHERE code=? AND v=?').bind(JSON.stringify(t.g), now, t.g.id, t.v).run();
  if (!r.meta.changes) throw new Err(409, 'Der Tisch hat sich gerade geändert');
  t.v++; t.updated = now;
}
const human = p => !p.bot && !p.gone, drives = p => p.bot || p.auto;
const host = g => g.pl.findIndex(human);
function plan(g, now) {
  const d = g.d;
  if (!g.started || !d || d.over) g.due = 0;
  else if (d.sweep) g.due = now + PAUSE.stich;
  else if (!drives(g.pl[d.turn])) g.due = 0;
  else g.due = now + (!d.played.length && d.swap.length ? PAUSE.tausch : g.pl.some((p, i) => human(p) && d.hands[i].length) ? PAUSE.bot : PAUSE.rest);
}
/* Führt den fälligen Schritt aus. Fragen mehrere Handys gleichzeitig, gewinnt eines, die anderen lesen dessen Stand. */
async function advance(env, t) {
  const g = t.g, now = Date.now();
  if (!g.due || now < g.due) return t;
  if (g.d.sweep) E.clear(g.d);
  else {
    /* Hängt der Zug schon länger, war die Rechenzeit vielleicht zu knapp: dann nach einfachen Regeln spielen */
    const l = g.pl[g.d.turn].bot || 2;
    E.turn(g, E.botMove(g.d, now - g.due > 6000 ? Math.min(l, 2) : l, rand, DURCHLAEUFE, 1e9));
  }
  try { await store(env, t); return t; } catch (e) { if (e.status !== 409) throw e; return load(env, g.id); }
}
/* Was ein Handy sehen darf: eigene Karten, von den anderen nur die Anzahl, und nur den eigenen Tausch */
function view(t, me) {
  const { d, due, pl, ...g } = t.g;
  return { v: t.v, me, host: host(t.g), idle: Date.now() - t.updated, wait: due ? Math.max(0, due - Date.now()) : null,
    g: { ...g, pl: pl.map(({ tok, ...p }) => p), d: d && { ...d, hands: d.hands.map((h, i) => i === me ? h : h.map(() => null)), swap: d.swap.map(s => s.from === me || s.to === me ? s : { ...s, cards: null }) } } };
}
function newRound(g) { g.d = E.deal(g.pl.length, rand, g.rounds.at(-1)); }
function begin(g) { g.started = true; g.done = false; g.rounds = []; newRound(g); }
function name(s, pl) {
  const n = String(s || '').trim().replace(/\s+/g, ' ');
  if (!NAME.test(n)) throw new Err(400, 'Der Name braucht 1 bis 16 Zeichen: Buchstaben, Ziffern, Leerzeichen, Punkt oder Strich');
  if (pl.some(p => p.name.toLowerCase() === n.toLowerCase())) throw new Err(409, 'So heißt am Tisch schon jemand');
  return n;
}
const level = l => { if (![1, 2, 3].includes(l)) throw new Err(400, 'Diese Stärke gibt es nicht'); return l; };
function addBot(pl, l) { full(pl); pl.push({ name: E.botName(pl.map(p => p.name)), bot: level(l) }); }
function full(pl) { if (pl.length >= E.MAXP) throw new Err(400, 'Der Tisch ist voll'); }

async function create(env, b) {
  const now = Date.now(), code = rnd(5), token = rnd(40), pl = [{ name: name(b.name, []), tok: await hash(token) }];
  for (const l of Array.isArray(b.bots) ? b.bots.slice(0, E.MAXP) : []) addBot(pl, l);
  const g = { id: code, pl, started: false, rounds: [], d: null, done: false, due: 0 };
  await env.DB.batch([
    env.DB.prepare('INSERT INTO tables(code,v,state,updated) VALUES(?,1,?,?)').bind(code, JSON.stringify(g), now),
    env.DB.prepare('DELETE FROM tables WHERE updated<?').bind(now - 30 * DAY),
    env.DB.prepare('DELETE FROM tries WHERE reset<?').bind(now)]);
  return { token, ...view({ v: 1, updated: now, g }, 0) };
}
async function leave(env, t, me) {
  const g = t.g;
  if (!g.started) g.pl.splice(me, 1);
  else { delete g.pl[me].tok; delete g.pl[me].auto; Object.assign(g.pl[me], { bot: 2, gone: true }); }
  if (host(g) < 0) await env.DB.prepare('DELETE FROM tables WHERE code=? AND v=?').bind(g.id, t.v).run();
  else await store(env, t);
  return { left: true };
}
/* Sind alle Menschen raus, spielen die Computer die Runde in einem Zug fertig, nach einfachen Regeln wegen der Rechenzeit.
   Die Handys schieben den Tisch dabei laufend weiter, deshalb zählt der Stand v nicht, sondern nur, ob es noch passt. */
async function schnell(env, t, me) {
  for (let k = 0; ; k++) {
    const g = t.g, d = g.d;
    if (!g.started || !d.over && g.pl.some((p, i) => !drives(p) && d.hands[i].length)) throw new Err(400, 'Es spielen noch nicht nur Computer');
    if (d.over) return view(t, me);
    while (!d.over) d.sweep ? E.clear(d) : E.turn(g, E.botMove(d, Math.min(g.pl[d.turn].bot || 2, 2), rand));
    try { await store(env, t); return view(t, me); } catch (e) { if (e.status !== 409 || k > 3) throw e; t = await load(env, g.id); }
  }
}
async function act(env, t, me, b) {
  const g = t.g, d = g.d, p = g.pl[me];
  if (b.act === 'leave') return leave(env, t, me);
  if (b.act === 'schnell') return schnell(env, t, me);
  if (b.v !== t.v) throw new Err(409, 'Der Tisch hat sich gerade geändert');
  const lobby = () => { if (g.started) throw new Err(400, 'Das geht nur vor dem Start'); if (host(g) !== me) throw new Err(403, 'Das kann nur, wer den Tisch eröffnet hat'); };
  const other = () => { const o = Number.isInteger(b.i) && g.pl[b.i]; if (!o || b.i === me) throw new Err(400, 'Das geht nicht'); return o; };
  switch (b.act) {
    case 'bot': lobby(); addBot(g.pl, b.level); break;
    case 'level': { lobby(); const o = other(); if (!o.bot) throw new Err(400, 'Das geht nicht'); o.bot = level(b.level); break; }
    case 'kick': lobby(); other(); g.pl.splice(b.i, 1); break;
    case 'start': lobby(); if (g.pl.length < 2) throw new Err(400, 'Es fehlt noch jemand am Tisch'); begin(g); break;
    case 'play': if (!g.started || d.over || d.sweep || d.turn !== me) throw new Err(400, 'Du bist gerade nicht dran');
      if (b.cards !== null && !(Array.isArray(b.cards) && b.cards.length <= 4 && b.cards.every(Number.isInteger))) throw new Err(400, 'Ungültige Anfrage');
      delete p.auto; E.turn(g, b.cards); break;
    /* Rührt sich jemand nicht, dürfen die anderen den Computer übernehmen lassen, bis er zurück ist */
    case 'skip': { const o = g.started && !d.over && !d.sweep && g.pl[d.turn]; if (!o || drives(o) || d.turn === me || Date.now() - t.updated < SKIP) throw new Err(400, 'Dafür ist es noch zu früh'); o.auto = true; break; }
    case 'back': delete p.auto; break;
    case 'next': if (!g.started || !d.over || g.done) throw new Err(400, 'Die Runde läuft noch'); newRound(g); break;
    /* Nochmal: alle, die noch da sind, warten wieder am selben Tisch */
    case 'again': if (!g.done) throw new Err(400, 'Die Partie läuft noch'); g.last = E.standing(g.pl.length, g.rounds).map((v, i) => ({ name: g.pl[i].name, v })).sort((x, y) => y.v - x.v); g.pl = g.pl.filter(x => !x.gone); g.pl.forEach(x => delete x.auto); Object.assign(g, { started: false, done: false, rounds: [], d: null }); break;
    default: throw new Err(400, 'Ungültige Anfrage');
  }
  await store(env, t);
  return view(t, g.pl.indexOf(p));
}

async function api(req, env, url) {
  const path = url.pathname.replace(/^\/api\/paris\//, ''), post = req.method === 'POST', ip = req.headers.get('cf-connecting-ip') || '-';
  let b = {};
  if (post) {
    if (!(req.headers.get('content-type') || '').startsWith('application/json')) throw new Err(415, 'Ungültige Anfrage');
    const s = await req.text(); if (s.length > 1000) throw new Err(413, 'Zu groß');
    try { b = JSON.parse(s); } catch { } if (!b || typeof b !== 'object') throw new Err(400, 'Ungültige Anfrage');
  } else if (req.method !== 'GET') throw new Err(405, 'Ungültige Anfrage');
  if (post && path === 'table') { await limit(env, 'neu|' + ip, 40, 36e5); return create(env, b); }
  const m = /^table\/([a-z0-9]{5})$/.exec(path); if (!m) throw new Err(404, 'Nicht gefunden');
  if (post && b.act === 'join') {
    await limit(env, 'join|' + ip, 60, 36e5);
    const t = await load(env, m[1]), pl = t.g.pl;
    if (t.g.started) throw new Err(400, t.g.done ? 'Die Partie ist vorbei. Beitreten geht, sobald am Tisch jemand „Nochmal“ tippt' : 'Diese Partie läuft schon');
    full(pl); const token = rnd(40); pl.push({ name: name(b.name, pl), tok: await hash(token) });
    await store(env, t); return { token, ...view(t, pl.length - 1) };
  }
  let t = await load(env, m[1]);
  const k = /^Bearer ([a-z0-9]{40})$/.exec(req.headers.get('authorization') || ''), h = k && await hash(k[1]), me = h ? t.g.pl.findIndex(p => p.tok === h) : -1;
  if (me < 0) throw new Err(403, 'Du sitzt nicht an diesem Tisch');
  if (post) return act(env, t, me, b);
  t = await advance(env, t);
  /* advance kann einen neueren Stand geladen haben, deshalb den Platz noch einmal suchen */
  const i = t.g.pl.findIndex(p => p.tok === h); if (i < 0) throw new Err(403, 'Du sitzt nicht an diesem Tisch');
  return +url.searchParams.get('v') === t.v ? { v: t.v, idle: Date.now() - t.updated, wait: t.g.due ? Math.max(0, t.g.due - Date.now()) : null } : view(t, i);
}
export default {
  async fetch(req, env) {
    const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' } });
    try { return J(await api(req, env, new URL(req.url))); }
    catch (e) {
      /* Einfache Fehler ohne Status kommen aus den Spielregeln, etwa „Diese Karten gehen hier nicht“ */
      const regel = e.constructor === Error && !/D1|SQL/i.test(e.message);
      if (!e.status && !regel) console.error(e.stack);
      return J({ error: e.status || regel ? e.message : 'Da ist etwas schiefgelaufen' }, e.status || (regel ? 400 : 500));
    }
  }
};
