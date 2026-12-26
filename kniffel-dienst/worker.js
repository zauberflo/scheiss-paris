/* Online-Dienst: Konten, Tische, Bestenliste. Gewürfelt und gewertet wird hier, nicht im Browser. */
import * as E from './engine.js';
import { files } from './files.js';

const DAY = 864e5, SKIP = 2 * 36e5, HEX = /^[0-9a-f]{64}$/, NAME = /^[\p{L}\p{N}][\p{L}\p{N} ._-]{1,15}$/u;
const ABC = 'abcdefghjkmnpqrstuvwxyz23456789';
class Err extends Error { constructor(s, m) { super(m); this.status = s; } }
const te = new TextEncoder();
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const rnd = n => { let s = ''; while (s.length < n) for (const x of crypto.getRandomValues(new Uint8Array(n))) if (x < 248 && s.length < n) s += ABC[x % 31]; return s; };
const mac = async (env, s) => hex(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', te.encode(env.PEPPER), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), te.encode(s)));
const same = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
/* Das Handy schickt schon das Ergebnis von 600.000 PBKDF2-Runden, nie das Passwort. Hier kommt noch Salz und ein geheimer Schlüssel dazu. */
const pwHash = (env, salt, key) => mac(env, 'pw|' + salt + '|' + key);
const recHash = (env, id, code) => mac(env, 'rec|' + id + '|' + code.toLowerCase().replace(/[^a-z0-9]/g, ''));
const isKey = k => { if (typeof k !== 'string' || !HEX.test(k)) throw new Err(400, 'Ungültige Anfrage'); return k; };

async function limit(env, k, max, ms) {
  const now = Date.now(), key = (await mac(env, 'try|' + k)).slice(0, 32);
  const r = await env.DB.prepare('INSERT INTO tries(k,n,reset) VALUES(?1,1,?2) ON CONFLICT(k) DO UPDATE SET n=CASE WHEN reset<?3 THEN 1 ELSE n+1 END, reset=CASE WHEN reset<?3 THEN ?2 ELSE reset END RETURNING n').bind(key, now + ms, now).first();
  if (r.n > max) throw new Err(429, 'Zu viele Versuche. Probier es später noch einmal.');
}
async function session(env, uid) {
  const token = rnd(40);
  await env.DB.prepare('INSERT INTO sessions(th,uid,exp) VALUES(?,?,?)').bind(await mac(env, 's|' + token), uid, Date.now() + 180 * DAY).run();
  return token;
}
async function auth(req, env) {
  const m = /^Bearer ([a-z0-9]{40})$/.exec(req.headers.get('authorization') || '');
  const u = m && await env.DB.prepare('SELECT u.*, s.th FROM sessions s JOIN users u ON u.id=s.uid WHERE s.th=? AND s.exp>?').bind(await mac(env, 's|' + m[1]), Date.now()).first();
  if (!u) throw new Err(401, 'Bitte neu anmelden');
  return u;
}
const pub = u => ({ id: u.id, name: u.name, elo: Math.round(u.elo), games: u.games, wins: u.wins, avg: u.games ? Math.round(u.sum / u.games) : 0, best: u.best });
const byName = (env, n) => env.DB.prepare('SELECT * FROM users WHERE lname=?').bind(String(n || '').trim().toLowerCase()).first();

/* ---------- Tische ---------- */
async function load(env, code) {
  if (!/^[a-z0-9]{5}$/.test(code)) throw new Err(404, 'Diesen Tisch gibt es nicht');
  const r = await env.DB.prepare('SELECT * FROM tables WHERE code=?').bind(code).first();
  if (!r) throw new Err(404, 'Diesen Tisch gibt es nicht');
  return { v: r.v, updated: r.updated, g: JSON.parse(r.state) };
}
async function store(env, t) {
  const now = Date.now(), st = t.g.done ? 'done' : t.g.started || t.g.last ? 'play' : 'lobby';
  const r = await env.DB.prepare('UPDATE tables SET v=v+1,status=?,state=?,updated=? WHERE code=? AND v=?').bind(st, JSON.stringify(t.g), now, t.g.id, t.v).run();
  if (!r.meta.changes) throw new Err(409, 'Der Tisch hat sich gerade geändert');
  t.v++; t.updated = now;
}
const view = (t, uid) => ({ v: t.v, updated: t.updated, me: t.g.pl.findIndex(p => p.uid === uid), g: { ...t.g, host: t.g.host === uid, pl: t.g.pl.map(({ uid: _, ...p }) => p) } });
function playBot(g, level) {
  const p = g.turn;
  if (!g.dice) E.roll(g);
  while (g.turn === p && !g.done) { const m = E.botMove(g, level); m.hold ? E.roll(g, m.hold) : E.enter(g, m.cat); }
}
/* Computer am Zug spielen sofort durch. Sind keine Menschen mehr da, endet der Tisch. */
function runBots(g) { while (!g.done && g.pl[g.turn].bot) playBot(g, g.pl[g.turn].bot); }
/* Wertung wie in Scheiss Paris: Elo über Paarvergleiche. Zählt nur unter Menschen und nur, wenn die App gewürfelt hat. */
async function rate(env, g) {
  const H = g.pl.filter(p => p.uid).map(p => ({ id: p.uid, sum: E.totals(p).sum, bot: !!p.bot }));
  if (g.opt.dice !== 'app' || H.length < 2) return;
  const q = await env.DB.batch(H.map(h => env.DB.prepare('SELECT elo FROM users WHERE id=?').bind(h.id)));
  H.forEach((h, i) => { h.elo = q[i].results[0]?.elo ?? 1000; h.d = 0; if (h.bot) h.sum = -1; });
  for (const a of H) for (const b of H) if (a !== b) a.d += 32 * ((a.sum > b.sum ? 1 : a.sum === b.sum ? .5 : 0) - 1 / (1 + 10 ** ((b.elo - a.elo) / 400))) / (H.length - 1);
  const top = Math.max(...H.map(h => h.sum));
  await env.DB.batch(H.map(h => h.bot ? env.DB.prepare('UPDATE users SET elo=elo+? WHERE id=?').bind(h.d, h.id)
    : env.DB.prepare('UPDATE users SET elo=elo+?1,games=games+1,wins=wins+?2,sum=sum+?3,best=MAX(best,?3) WHERE id=?4').bind(h.d, h.sum === top ? 1 : 0, h.sum, h.id)));
}
const seat = (env, code, uid) => env.DB.prepare('INSERT OR IGNORE INTO seats(code,uid) VALUES(?,?)').bind(code, uid);

async function create(env, u, opt, bots = []) {
  await limit(env, 'table|' + u.id, 30, DAY);
  const code = rnd(5), now = Date.now();
  const pl = [{ name: u.name, uid: u.id }];
  for (const b of (Array.isArray(bots) ? bots : []).slice(0, 3)) addBot(pl, b);
  const g = { ...E.newGame(code, pl, { dice: opt?.dice === 'echt' ? 'echt' : 'app', joker: !!opt?.joker }), host: u.id, started: false };
  await env.DB.batch([
    env.DB.prepare('INSERT INTO tables(code,v,status,state,updated) VALUES(?,1,?,?,?)').bind(code, 'lobby', JSON.stringify(g), now),
    seat(env, code, u.id),
    /* Aufräumen nebenbei: alte Tische, abgelaufene Anmeldungen und Zähler */
    env.DB.prepare("DELETE FROM tables WHERE updated<? OR (status='lobby' AND updated<?)").bind(now - 90 * DAY, now - 7 * DAY),
    env.DB.prepare('DELETE FROM seats WHERE code NOT IN (SELECT code FROM tables)'),
    env.DB.prepare('DELETE FROM sessions WHERE exp<?').bind(now),
    env.DB.prepare('DELETE FROM tries WHERE reset<?').bind(now)]);
  return { v: 1, updated: now, g };
}
function addBot(pl, b) {
  if (![1, 2, 3].includes(b)) throw new Err(400, 'Diesen Gegner gibt es nicht');
  const n = pl.filter(p => p.bot === b).length;
  pl.push({ name: E.BOTS[b].name + (n ? ' ' + (n + 1) : ''), bot: b });
}
const fresh = p => ({ ...p, sc: Array(13).fill(null), x: 0 });
async function leave(env, t, u) {
  const g = t.g, i = g.pl.findIndex(p => p.uid === u.id);
  if (i >= 0 && !g.done) {
    if (!g.started) g.pl.splice(i, 1);
    else { g.pl[i].bot = 2; g.pl[i].gone = true; }
    const rest = g.pl.filter(p => p.uid && !p.gone);
    if (!rest.length) return void await env.DB.batch([env.DB.prepare('DELETE FROM tables WHERE code=? AND v=?').bind(g.id, t.v), env.DB.prepare('DELETE FROM seats WHERE code=?').bind(g.id)]);
    if (g.host === u.id) g.host = rest[0].uid;
    if (g.started) runBots(g);
    await store(env, t);
    if (g.done) await rate(env, g);
  }
  await env.DB.prepare('DELETE FROM seats WHERE code=? AND uid=?').bind(g.id, u.id).run();
}
/* Nochmal am selben Tisch: Die beendete Partie zieht unter einem eigenen Code ins Archiv, der Tisch wartet wieder auf den Start.
   Alles in einer Transaktion und nur, wenn der Tisch noch auf Stand v ist, sonst entstünde bei zwei Tipps eine doppelte Partie. */
async function again(env, t, u) {
  const { last: _, ...old } = t.g, code = old.id, ac = rnd(5), now = Date.now(), pl = old.pl.filter(p => !p.gone && (p.uid || p.bot));
  const g = { ...E.newGame(code, [...pl.slice(1), pl[0]].map(({ name, uid, bot }) => uid ? { name, uid } : { name, bot }), old.opt),
    host: pl.some(p => p.uid === old.host) ? old.host : u.id, started: false, last: E.ranking(old).map(r => ({ rank: r.rank, name: old.pl[r.i].name, sum: r.sum })) };
  const r = await env.DB.batch([
    env.DB.prepare("INSERT INTO tables(code,v,status,state,updated) SELECT ?,1,'done',?,updated FROM tables WHERE code=? AND v=?").bind(ac, JSON.stringify({ ...old, id: ac, arch: true }), code, t.v),
    env.DB.prepare('INSERT INTO seats(code,uid) SELECT ?1,uid FROM seats WHERE code=?2 AND EXISTS(SELECT 1 FROM tables WHERE code=?1)').bind(ac, code),
    env.DB.prepare("UPDATE tables SET v=v+1,status='play',state=?,updated=? WHERE code=? AND v=?").bind(JSON.stringify(g), now, code, t.v)]);
  if (!r[2].meta.changes) throw new Err(409, 'Der Tisch hat sich gerade geändert');
  return { v: t.v + 1, updated: now, g };
}
async function act(env, u, code, b) {
  const t = await load(env, code), g = t.g, me = g.pl.findIndex(p => p.uid === u.id && !p.gone);
  if (b.act === 'join') {
    if (me >= 0) return view(t, u.id);
    if (g.done) throw new Err(400, 'Die Partie ist vorbei. Beitreten geht, sobald am Tisch jemand „Nochmal“ tippt');
    if (g.started) throw new Err(400, 'Diese Partie läuft schon');
    if (g.pl.length >= E.MAXP) throw new Err(400, 'Der Tisch ist voll');
    g.pl.push(fresh({ name: u.name, uid: u.id }));
    await store(env, t); await seat(env, code, u.id).run();
    return view(t, u.id);
  }
  if (me < 0) throw new Err(403, 'Du sitzt nicht an diesem Tisch');
  if (b.act === 'leave') { await leave(env, t, u); return { left: true }; }
  if (b.v !== t.v) throw new Err(409, 'Der Tisch hat sich gerade geändert');
  if (b.act === 'again') { if (!g.done || g.arch) throw new Err(400, 'Diese Partie läuft noch'); return view(await again(env, t, u), u.id); }
  const host = () => { if (g.host !== u.id || g.started) throw new Err(403, 'Das kann nur, wer den Tisch eröffnet hat, und nur vor dem Start'); };
  const mine = () => { if (!g.started || g.done || g.turn !== me) throw new Err(400, 'Du bist gerade nicht dran'); };
  switch (b.act) {
    case 'bot': host(); if (g.pl.length >= E.MAXP) throw new Err(400, 'Der Tisch ist voll'); { const tmp = [...g.pl]; addBot(tmp, b.level); g.pl.push(fresh(tmp.at(-1))); } break;
    case 'kick': { host(); const p = g.pl[b.i]; if (!p || p.uid === u.id) throw new Err(400, 'Das geht nicht'); g.pl.splice(b.i, 1); if (p.uid) await env.DB.prepare('DELETE FROM seats WHERE code=? AND uid=?').bind(code, p.uid).run(); break; }
    case 'start': host(); if (g.pl.length < 2) throw new Err(400, 'Es fehlt noch jemand am Tisch'); g.started = true; g.created = Date.now(); break;
    case 'roll': mine(); if (g.opt.dice !== 'app') throw new Err(400, 'Hier wird mit echten Würfeln gespielt');
      if (!Array.isArray(b.hold) || new Set(b.hold).size !== b.hold.length || !b.hold.every(x => Number.isInteger(x) && x >= 0 && x < 5)) throw new Err(400, 'Ungültige Anfrage');
      E.roll(g, b.hold); break;
    case 'enter': mine(); if (g.opt.dice === 'echt') E.setDice(g, b.dice); E.enter(g, b.k); runBots(g); break;
    case 'skip': if (!g.started || g.done || g.turn === me || Date.now() - t.updated < SKIP) throw new Err(400, 'Dafür ist es noch zu früh'); playBot(g, 2); runBots(g); break;
    default: throw new Err(400, 'Ungültige Anfrage');
  }
  await store(env, t);
  if (g.done) await rate(env, g);
  return view(t, u.id);
}

/* ---------- Schnittstelle ---------- */
async function api(req, env, url) {
  const path = url.pathname.slice(5), post = req.method === 'POST';
  let b = {};
  if (post) {
    if (!(req.headers.get('content-type') || '').startsWith('application/json')) throw new Err(415, 'Ungültige Anfrage');
    const s = await req.text(); if (s.length > 4000) throw new Err(413, 'Zu groß');
    try { b = JSON.parse(s); } catch { } if (!b || typeof b !== 'object') throw new Err(400, 'Ungültige Anfrage');
  }
  const ip = req.headers.get('cf-connecting-ip') || '-';
  if (post && path === 'register') {
    await limit(env, 'reg|' + ip, 8, 36e5);
    const name = String(b.name || '').trim().replace(/\s+/g, ' ');
    if (!NAME.test(name)) throw new Err(400, 'Der Name braucht 2 bis 16 Zeichen: Buchstaben, Ziffern, Leerzeichen, Punkt oder Strich');
    const id = rnd(12), salt = rnd(16), code = rnd(12);
    const r = await env.DB.prepare('INSERT OR IGNORE INTO users(id,name,lname,salt,hash,rhash,created) VALUES(?,?,?,?,?,?,?)').bind(id, name, name.toLowerCase(), salt, await pwHash(env, salt, isKey(b.key)), await recHash(env, id, code), Date.now()).run();
    if (!r.meta.changes) throw new Err(409, 'Der Name ist schon vergeben');
    return { token: await session(env, id), user: pub(await byName(env, name)), recovery: code.match(/.{4}/g).join('-') };
  }
  if (post && path === 'login') {
    const n = String(b.name || '').trim().toLowerCase().slice(0, 40);
    await limit(env, 'ip|' + ip, 40, 9e5); await limit(env, 'login|' + n, 10, 9e5);
    const u = await byName(env, n), h = await pwHash(env, u?.salt || '-', isKey(b.key));
    if (!u || !same(h, u.hash)) throw new Err(403, 'Name oder Passwort stimmt nicht');
    return { token: await session(env, u.id), user: pub(u) };
  }
  if (post && path === 'reset') {
    const n = String(b.name || '').trim().toLowerCase().slice(0, 40);
    await limit(env, 'ip|' + ip, 40, 9e5); await limit(env, 'reset|' + n, 5, 36e5);
    const u = await byName(env, n), h = await recHash(env, u?.id || '-', String(b.code || '').slice(0, 40)), key = isKey(b.key);
    if (!u || !same(h, u.rhash)) throw new Err(403, 'Name oder Notfallcode stimmt nicht');
    const salt = rnd(16), code = rnd(12);
    await env.DB.batch([env.DB.prepare('UPDATE users SET salt=?,hash=?,rhash=? WHERE id=?').bind(salt, await pwHash(env, salt, key), await recHash(env, u.id, code), u.id), env.DB.prepare('DELETE FROM sessions WHERE uid=?').bind(u.id)]);
    return { token: await session(env, u.id), user: pub(u), recovery: code.match(/.{4}/g).join('-') };
  }
  if (!post && path === 'best') {
    const r = await env.DB.prepare('SELECT * FROM users WHERE games>0 ORDER BY elo DESC LIMIT 50').all();
    return { rows: r.results.map(pub) };
  }
  const u = await auth(req, env);
  if (!post && path === 'me') {
    const r = await env.DB.prepare('SELECT t.v,t.updated,t.state FROM seats s JOIN tables t ON t.code=s.code WHERE s.uid=? ORDER BY t.updated DESC LIMIT 30').bind(u.id).all();
    return { user: pub(u), tables: r.results.map(x => view({ v: x.v, updated: x.updated, g: JSON.parse(x.state) }, u.id)) };
  }
  if (post && path === 'logout') { await env.DB.prepare('DELETE FROM sessions WHERE th=?').bind(u.th).run(); return {}; }
  if (post && path === 'delete') {
    await limit(env, 'login|' + u.lname, 10, 9e5);
    if (!same(await pwHash(env, u.salt, isKey(b.key)), u.hash)) throw new Err(403, 'Passwort stimmt nicht');
    const r = await env.DB.prepare('SELECT code FROM seats WHERE uid=?').bind(u.id).all();
    for (const { code } of r.results) {
      try { await leave(env, await load(env, code), u); } catch (e) { if (e.status !== 404) throw e; }
      const t = await load(env, code).catch(() => null), p = t?.g.pl.find(p => p.uid === u.id);
      if (p) { p.name = 'Gelöscht'; delete p.uid; await store(env, t); }
    }
    await env.DB.batch(['DELETE FROM sessions WHERE uid=?', 'DELETE FROM seats WHERE uid=?', 'DELETE FROM users WHERE id=?'].map(q => env.DB.prepare(q).bind(u.id)));
    return {};
  }
  if (post && path === 'table') return view(await create(env, u, b.opt, b.bots), u.id);
  const m = /^table\/([a-z0-9]{5})$/.exec(path);
  if (m && post) { if (b.act === 'join') await limit(env, 'join|' + u.id, 60, 36e5); return act(env, u, m[1], b); }
  if (m) {
    const t = await load(env, m[1]);
    if (!t.g.pl.some(p => p.uid === u.id && !p.gone)) throw new Err(403, 'Du sitzt nicht an diesem Tisch');
    return +url.searchParams.get('v') === t.v ? { v: t.v } : view(t, u.id);
  }
  throw new Err(404, 'Nicht gefunden');
}

const HEAD = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'strict-transport-security': 'max-age=31536000',
  'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" };
/* Schriften laufen über diesen Dienst, damit die Handys der Spieler nichts bei Google abrufen */
const FONTS = 'https://fonts.googleapis.com/css2?family=Alfa+Slab+One&family=Inter:wght@400;600;700&display=swap';
async function font(url) {
  const css = url.pathname === '/f.css';
  if (!css && !/^\/f\/[a-z0-9]+\/v\d+\/[\w-]+\.woff2$/.test(url.pathname)) return new Response('', { status: 404 });
  const r = await fetch(css ? FONTS : 'https://fonts.gstatic.com/s/' + url.pathname.slice(3), { headers: css ? { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36' } : {}, cf: { cacheEverything: true, cacheTtl: 2592e3 } });
  if (!r.ok) return new Response('', { status: 502 });
  return new Response(css ? (await r.text()).replaceAll('https://fonts.gstatic.com/s/', '/f/') : r.body, { headers: { ...HEAD, 'content-type': css ? 'text/css' : 'font/woff2', 'cache-control': 'public,max-age=' + (css ? 86400 : 31536000) } });
}
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) {
      const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...HEAD, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
      try { return J(await api(req, env, url)); }
      catch (e) { if (!e.status) console.error(e.stack); return J({ error: e.status || !/D1|SQL/i.test(e.message) && e.constructor === Error ? e.message : 'Da ist etwas schiefgelaufen' }, e.status || (e.constructor === Error && !/D1|SQL/i.test(e.message) ? 400 : 500)); }
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('', { status: 405 });
    if (url.pathname === '/f.css' || url.pathname.startsWith('/f/')) return font(url);
    const f = files[url.pathname === '/' ? 'index.html' : url.pathname.slice(1)];
    if (!f) return new Response('Nicht gefunden', { status: 404, headers: HEAD });
    return new Response(f.b64 ? Uint8Array.from(atob(f.b64), c => c.charCodeAt(0)) : f.text, { headers: { ...HEAD, 'content-type': f.type, 'cache-control': 'no-cache' } });
  }
};
