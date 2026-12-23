// Offline-Cache. Nach Änderungen an der App die Versionsnummer erhöhen.
const C = 'scheiss-paris-v21';
const FILES = ['./', 'index.html', 'config.js', 'qrcode.js', 'manifest.webmanifest', 'icon.svg', 'icon-180.png',
  'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'favicon-32.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  // Datenbank und Anmeldung nie zwischenspeichern (kümmert sich Firebase selbst drum).
  if (/(firestore|identitytoolkit|securetoken)\.googleapis\.com$|\.firebasedatabase\.app$|\.firebaseio\.com$/.test(new URL(e.request.url).hostname)) return;
  // Netz zuerst (damit Updates ankommen), sonst aus dem Cache – so läuft die App auch ohne Empfang.
  e.respondWith(
    fetch(e.request).then(r => {
      if (r.ok || r.type === 'opaque') { const copy = r.clone(); caches.open(C).then(c => c.put(e.request, copy)); }
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html')))
  );
});
