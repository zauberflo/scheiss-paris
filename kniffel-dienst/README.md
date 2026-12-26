# Online-Dienst von Scheiss Kniffel!

Konten, Online-Tische und Online-Bestenliste. Läuft als Cloudflare-Worker `kniffel` mit eigener D1-Datenbank `kniffel`.
Dieses Verzeichnis ist die einzige Quelle dafür.

| | |
|---|---|
| `worker.js`, `schema.sql` | Dienst und Datenbank |
| `public/`, `files.js` | Oberfläche von kniffel.fglab.dev, wird vom Dienst mit ausgeliefert |
| `tests/` | Tests für Regeln, Konten und Tische |
| `tools/` | lokaler Start, Build, Icon, Berechnung der Computergegner |
| `wrangler.jsonc` | Einstellungen bei Cloudflare |

Die Spielesammlung hat ihre eigene Oberfläche in `../kniffel/` und ruft denselben Dienst unter `/api/` auf.
Die Spielregeln (`engine.js`) müssen an beiden Stellen gleich sein, das prüft ein Test.

    npm install
    npm test          # Tests
    npm start         # Dienst lokal auf Port 8787, mit leerer Datenbank
    npm run deploy    # veröffentlichen (fragt nach der Anmeldung bei Cloudflare)

Ein Merge auf GitHub veröffentlicht den Dienst nicht, das macht nur `npm run deploy`.
Das Geheimnis `PEPPER` liegt nur bei Cloudflare. Es darf nie ins Repo und sich nie ändern, sonst gelten alle Passwörter nicht mehr.
