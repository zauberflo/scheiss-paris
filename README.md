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

## 3. Live-API für Anzeigen (Ulanzi / AWTRIX)

Wie bei der Carrom-App wird der aktuelle Spielstand jedes Tisches als einfaches JSON bereitgestellt
(Firebase **Realtime Database**, im selben Projekt):

1. Firebase-Konsole → **Build → Realtime Database → Datenbank erstellen**, Standort **Belgien (europe-west1)**, „Im gesperrten Modus starten“.
2. Reiter **Regeln**: Inhalt von `database.rules.json` einfügen → **Veröffentlichen**.
3. Oben steht die Datenbank-URL, z. B. `https://scheiss-paris-default-rtdb.europe-west1.firebasedatabase.app`.
   Sie ist in `config.js` als `databaseURL` schon eingetragen – nur anpassen, falls sie anders lautet.

Endpunkt pro Tisch (in der App unter Partien → „Live-API für Anzeigen“, tippen zum Kopieren):

    https://scheiss-paris-default-rtdb.europe-west1.firebasedatabase.app/live_api/<tischcode>.json

Inhalt (Beispiel):

    {
      "tisch": "jass-wolfurt-7", "active": true, "finished": false, "round": 7, "limit": 10,
      "players": [ { "name": "Anna", "stand": 2, "striche": 2, "saecke": 0, "letzte_runde": "Zweiter" }, … ],
      "leader": { "name": "Anna", "stand": 2 }, "hinten": { "name": "Chris", "stand": -3 },
      "last_round": { "erster": "Eva", "oberarschloch": "Fritz" },
      "winner": null, "loser": null,
      "text": "R7 Anna +2  Dora +1  Ben 0  Chris -3",
      "awtrix": { "text": [ { "t": "R7 ", "c": "#FFD21C" }, { "t": "Anna ", "c": "#FFFFFF" }, { "t": "+2  ", "c": "#34C759" }, … ], "repeat": 1 },
      "last_update": 1765440000000
    }

`stand`: positiv = Striche, negativ = Säcke (bereits gegeneinander aufgerechnet).
`awtrix` ist fertig formatiert für die AWTRIX-3-Firmware (Ulanzi TC001) und kann direkt an
`http://<ulanzi-ip>/api/custom?name=scheissparis` geschickt werden, z. B. mit Home Assistant:

    rest:
      - resource: https://…firebasedatabase.app/live_api/<tischcode>.json
        scan_interval: 15
        sensor:
          - name: scheiss_paris
            value_template: "{{ value_json.text }}"
            json_attributes: [awtrix, active]
    rest_command:
      ulanzi_scheiss_paris:
        url: http://<ulanzi-ip>/api/custom?name=scheissparis
        method: POST
        content_type: application/json
        payload: "{{ state_attr('sensor.scheiss_paris','awtrix') | tojson }}"

Lesen darf jeder, der den Tischcode kennt; eine Liste aller Tische lässt sich nicht abrufen.

## Extra-Säcke

Während der Partie unter den Karten auf „+ Extra-Sack vergeben“ tippen (abgehoben, vergeben, sonstiges).
Sie zählen zum Spielstand und können die Partie beenden, ändern aber die Elo-Wertung nicht.

## Auf den Home-Bildschirm

- **iPhone (Safari):** Teilen-Symbol → „Zum Home-Bildschirm“.
- **Android (Chrome):** Menü ⋮ → „App installieren“ bzw. „Zum Startbildschirm hinzufügen“.

## Updates

Nach einer Änderung in `sw.js` die Zeile `const C = 'scheiss-paris-v17'` hochzählen,
damit die Handys die neue Version laden.
