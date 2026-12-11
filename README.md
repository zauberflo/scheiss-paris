# Scheiss Paris!

Strichliste für das Kartenspiel *Scheiss Paris!* (Vorarlberger Jasskarten), 2–9 Spieler.
Läuft im Handy-Browser und lässt sich auf den Home-Bildschirm legen. Funktioniert auch offline.

## Auf GitHub Pages veröffentlichen

1. Auf github.com ein neues Repository anlegen, z. B. `scheiss-paris` (Public).
2. „Add file → Upload files“, den **Inhalt** dieses Ordners hineinziehen (index.html, manifest.webmanifest, sw.js, Ordner icons) und committen.
3. Settings → Pages → Source: „Deploy from a branch“, Branch `main`, Ordner `/ (root)` → Save.
4. Nach ca. 1 Minute läuft die App unter `https://<dein-name>.github.io/scheiss-paris/`.

## Auf den Home-Bildschirm

- **iPhone (Safari):** Teilen-Symbol → „Zum Home-Bildschirm“.
- **Android (Chrome):** Menü ⋮ → „App installieren“ bzw. „Zum Startbildschirm hinzufügen“.

## Daten

Alle Spieler und Partien liegen nur auf dem Gerät (im Browser-Speicher). Unter „Partien → Exportieren“
lässt sich eine Sicherung als Datei speichern und auf einem anderen Gerät wieder importieren.

## Updates

Nach einer Änderung in `sw.js` die Zeile `const C = 'scheiss-paris-v5'` hochzählen,
damit die Handys die neue Version laden.
