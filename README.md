# Scheiss Paris!

Strichliste für das Kartenspiel *Scheiss Paris!* (Vorarlberger Jasskarten), 2–9 Spieler.
Läuft im Handy-Browser, lässt sich auf den Home-Bildschirm legen und funktioniert auch offline.

## 1. Auf GitHub Pages veröffentlichen

1. Auf github.com ein neues Repository anlegen, z. B. `scheiss-paris` (Public).
2. „Add file → Upload files“, **alle Dateien** dieses Ordners auswählen (es gibt keine Unterordner) → „Commit changes“.
3. Settings → Pages → Source: „Deploy from a branch“, Branch `main`, Ordner `/ (root)` → Save.
4. Nach ca. 1 Minute läuft die App unter `https://<dein-name>.github.io/scheiss-paris/`.

## 2. Online-Sync mit Firebase (alle sehen dasselbe, jeder kann eintragen)

1. https://console.firebase.google.com → **Projekt hinzufügen**, Name z. B. `scheiss-paris`, Google Analytics ausschalten.
2. Links **Build → Firestore Database → Datenbank erstellen**.
   Standort: `europe-west3 (Frankfurt)`, Modus: **Produktionsmodus**.
3. Reiter **Regeln**: alles löschen, den Inhalt der Datei `firestore.rules` hineinkopieren → **Veröffentlichen**.
4. Links oben auf das Zahnrad → **Projekteinstellungen** → unten bei „Meine Apps“ auf **</>** (Web) klicken,
   Spitzname `scheiss-paris`, Hosting **nicht** anhaken → **App registrieren**.
5. Firebase zeigt einen Block `const firebaseConfig = { apiKey: ..., ... }`.
   Die Werte in `config.js` übernehmen, sodass dort steht: `window.FIREBASE_CONFIG = { apiKey: "...", ... };`
6. Die geänderte `config.js` auf GitHub hochladen (überschreibt die alte).
7. In der App: **Partien → Gemeinsamer Tisch** → Tischcode eingeben (mind. 6 Zeichen) → Verbinden.
   Alle Mitspieler geben denselben Code ein. Mit „… Partien von diesem Handy übernehmen“ kommen bisherige Partien dazu.

Hinweis: Die Werte in `config.js` dürfen öffentlich sein, das ist bei Firebase so vorgesehen.
Geschützt wird über die Regeln: Nur wer den Tischcode kennt, sieht und ändert die Partien.
Den Code also wie ein Passwort behandeln. Der Gratistarif (Spark) reicht für Spielrunden locker.

## Auf den Home-Bildschirm

- **iPhone (Safari):** Teilen-Symbol → „Zum Home-Bildschirm“.
- **Android (Chrome):** Menü ⋮ → „App installieren“ bzw. „Zum Startbildschirm hinzufügen“.

## Updates

Nach einer Änderung in `sw.js` die Zeile `const C = 'scheiss-paris-v12'` hochzählen,
damit die Handys die neue Version laden.
