// Offline-Cache. Nach Änderungen an der App die Versionsnummer erhöhen.
const C = 'scheiss-paris-v49';
const FILES = ['./', 'index.html', 'config.js', 'qrcode.js', 'manifest.webmanifest', 'icon-v2.svg', 'icon-180-v2.png',
  'icon-192-v2.png', 'icon-512-v2.png', 'icon-maskable-512-v2.png', 'favicon-32-v2.png', 'strichliste.svg', 'spiele.js', 'gross.css', 'klang.js', 'scanner.js', 'jsqr.js',
  'kniffel/', 'kniffel/index.html', 'kniffel/style.css', 'kniffel/app.js', 'kniffel/engine.js', 'kniffel/stat.js', 'kniffel/icon.svg',
  'spielen/', 'spielen/index.html', 'spielen/style.css', 'spielen/app.js', 'spielen/engine.js', 'spielen/karten.js', 'spielen/icon.svg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(C).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  // Datenbank und Anmeldung nie zwischenspeichern (kümmert sich Firebase selbst drum).
  if (/(firestore|identitytoolkit|securetoken)\.googleapis\.com$|\.firebasedatabase\.app$|\.firebaseio\.com$/.test(new URL(e.request.url).hostname)) return;
  // Online-Dienst von Kniffel ebenso wenig.
  if (new URL(e.request.url).pathname.startsWith('/api/')) return;
  // Netz zuerst (damit Updates ankommen), sonst aus dem Cache – so läuft die App auch ohne Empfang.
  // Cloudflare lässt den Browser Skripte 4 Stunden behalten. Deshalb eigene Dateien immer nachprüfen, sonst mischen sich alte und neue.
  const own = e.request.mode !== 'navigate' && new URL(e.request.url).origin === location.origin;
  e.respondWith(
    (own ? fetch(e.request, { cache: 'no-cache' }) : fetch(e.request)).then(r => {
      if (r.ok || r.type === 'opaque') { const copy = r.clone(); caches.open(C).then(c => c.put(e.request, copy)); }
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html')))
  );
});
