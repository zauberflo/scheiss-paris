# Online-Dienst von „Scheiss Paris spielen“

Online-Tische, an denen jeder am eigenen Handy spielt. Eigener Cloudflare-Worker `paris-spielen` mit eigener D1-Datenbank
`paris-spielen`, getrennt von Kniffel. Die App ruft ihn unter `/api/paris/` auf.

- **Keine Konten:** Wer beitritt, gibt nur einen Namen an. Das Handy bekommt dafür einen geheimen Schlüssel für seinen Platz.
- **Niemand sieht fremde Karten:** Gemischt und gespielt wird im Dienst. Jedes Handy bekommt nur die eigenen Karten und von den anderen die Anzahl.
- **Computer spielen Zug für Zug:** Ist ein Computer an der Reihe, führt die nächste Abfrage eines Handys den fälligen Zug aus.
- **Aufräumen:** Tische verschwinden 30 Tage nach dem letzten Zug.

Die Spielregeln stehen nur in `../spielen/engine.js`, der Build packt sie dazu.

    npm install
    npm test          # Tests
    npm start         # Dienst lokal auf Port 8788, mit leerer Datenbank
    npm run deploy    # veröffentlichen

Ein Merge auf GitHub veröffentlicht den Dienst nicht. Ändern sich die Regeln in `engine.js`, muss auch der Dienst neu veröffentlicht werden.
