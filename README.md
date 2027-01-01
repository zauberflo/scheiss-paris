# Scheiss Paris!

Strichliste für das Kartenspiel *Scheiss Paris!* (Vorarlberger Jasskarten), 2–9 Spieler.
Läuft im Handy-Browser, lässt sich auf den Home-Bildschirm legen und funktioniert auch offline.

## Spielesammlung

Ein Tipp auf den Titel oben links öffnet die Spielauswahl (`spiele.js`). Die App startet mit dem zuletzt gespielten Spiel.

- **Scheiss Paris!** liegt in `index.html`.
- **Scheiss Paris spielen!** liegt im Ordner `spielen/`: Scheiss Paris mit Karten in der App, 2 bis 6 Spieler. Allein gegen Computer in drei Stärken
  (ganz ohne Dienst) oder mit Freunden, jeder am eigenen Handy. Die Regeln stehen in `engine.js`, die selbst gezeichneten Karten in `karten.js`.
  Online-Tische laufen über den Cloudflare-Worker `paris-spielen` unter `/api/paris/`, Quelltext in [`spielen-dienst/`](spielen-dienst/README.md).
  Die Partien dort zählen nicht in der Bestenliste der Strichliste.
- **Scheiss Kniffel!** liegt im Ordner `kniffel/`. Partien an einem Handy laufen ganz ohne Dienst. Konten, Online-Tische und
  Online-Bestenliste kommen vom Cloudflare-Worker `kniffel` (derselbe wie auf kniffel.fglab.dev). Die App ruft ihn unter
  `/api/` auf. Dafür braucht es in Cloudflare die Worker-Route `scheiss-paris.fglab.dev/api/*` → `kniffel`.
  Der Quelltext des Dienstes liegt in [`kniffel-dienst/`](kniffel-dienst/README.md).

**Große Ansicht:** In der Spielauswahl gibt es einen Schalter für alle, die ohne Lesebrille spielen wollen. Er gilt am jeweiligen Gerät für alle Spiele:
größere Schrift und Knöpfe, kräftigere Farben, weniger Beiwerk, beim Kartenspiel Karten mit großem Rang und großer Farbe (`gross.css`, Karten in `spielen/karten.js`).

### Töne

Alle drei Spiele haben passende Geräusche (Karten, Würfel, Kreide, Säcke), erzeugt in `klang.js` ohne Tondateien. Der Lautsprecher in der
Kopfzeile schaltet sie für alle Spiele zugleich stumm, das Gerät merkt sich das. Am iPhone schweigen sie auch im Stumm-Modus des Geräts.
Ein Spiel spielt einen Ton mit `klang('name')`.

## 1. Auf GitHub Pages veröffentlichen

1. Auf github.com ein neues Repository anlegen, z. B. `scheiss-paris` (Public).
2. „Add file → Upload files“, **alle Dateien** dieses Ordners samt den Unterordnern `kniffel` und `spielen` hineinziehen → „Commit changes“.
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
7. Links **Build → Authentication → Los geht's → Sign-in method → Anonym** → aktivieren → Speichern.
   (Niemand muss sich registrieren. Die App bekommt so nur eine Geräte-Kennung, damit Admin und Passwort funktionieren.)

### Tische

Alles rund um Tische liegt im Reiter **Tisch** (auch oben rechts antippbar).

- **Neuen Tisch erstellen:** Name eingeben, auf Wunsch ein Passwort (mind. 6 Zeichen). Der Tischcode wird automatisch erzeugt.
  Wer den Tisch erstellt, ist Admin und bekommt einen **Admin-Code** – bitte aufbewahren.
- **Beitreten:** Tischcode eingeben oder Einladungslink/QR-Code öffnen, bei geschützten Tischen dazu das Passwort.
- **Bestehenden Tisch absichern:** Tisch öffnen → „Tisch absichern“. Alle Partien bleiben erhalten.
  Wer das zuerst macht, wird Admin – also möglichst bald selbst erledigen.

| | Mitspieler | Admin |
|---|---|---|
| Spieler hinzufügen, Partie starten, Runden und Extra-Säcke eintragen | ja | ja |
| Laufende Partie korrigieren (letzte Runde löschen, beenden) | ja | ja |
| Abgeschlossene Partie ändern, fortsetzen oder löschen | nein | ja |
| Partien importieren, Passwort ändern | nein | ja |

Der **Admin-Code** macht jedes Gerät zum Admin (Tisch → „Ich bin Admin an diesem Tisch“). Nötig z. B. bei neuem Handy,
gelöschten Browserdaten oder wenn man von Safari auf das Homescreen-Icon wechselt – das sind für das iPhone zwei getrennte Apps.
Geht er verloren, hilft nur die Firebase-Konsole (`tische/<code>/geheim/config`).

Die Werte in `config.js` dürfen öffentlich sein, das ist bei Firebase so vorgesehen. Geschützt wird über `firestore.rules`.
Tische ohne Admin (von früher) funktionieren weiter: Dort kann jeder mit dem Code alles ändern.

## 3. Live-API für Anzeigen (Ulanzi / AWTRIX)

Wie bei der Carrom-App wird der aktuelle Spielstand jedes Tisches als einfaches JSON bereitgestellt
(Firebase **Realtime Database**, im selben Projekt):

1. Firebase-Konsole → **Build → Realtime Database → Datenbank erstellen**, Standort **Belgien (europe-west1)**, „Im gesperrten Modus starten“.
2. Reiter **Regeln**: Inhalt von `database.rules.json` einfügen → **Veröffentlichen**.
3. Oben steht die Datenbank-URL, z. B. `https://scheiss-paris-default-rtdb.europe-west1.firebasedatabase.app`.
   Sie ist in `config.js` als `databaseURL` schon eingetragen – nur anpassen, falls sie anders lautet.

Endpunkt pro Tisch (in der App unter Tisch → „Live-API für Anzeigen“, tippen zum Kopieren):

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

Lesen darf jeder, der den Tischcode kennt. Bei Tischen mit Passwort steht statt des Tischcodes ein geheimer Schlüssel in der
Adresse, der sich mit jedem Passwortwechsel ändert (dann in der Anzeige neu eintragen). Eine Liste aller Tische lässt sich nicht abrufen.

### Kniffel

Online-Tische von Kniffel haben dieselbe Schnittstelle, ganz ohne Firebase. Die Adresse steht am Tisch unter „Live-API für Anzeigen“:

    https://scheiss-paris.fglab.dev/api/live/<tischcode>

`active`, `finished`, `round`, `players`, `leader`, `last_move`, `winner`, `loser`, `text` und `awtrix` funktionieren wie oben, statt `stand` gibt es
`punkte` und dazu `am_zug`. Der Tischcode bleibt über „Nochmal“ hinweg gleich, die Anzeige muss also nur einmal eingerichtet werden.
Bei Tischen mit Passwort enthält die Adresse einen geheimen Teil, der sich mit dem Passwort ändert. Im Home-Assistant-Beispiel oben
nur die Adresse austauschen und für die Ulanzi `name=kniffel` nehmen.

## Displays

Das Layout richtet sich nach der Fenstergröße, nicht nach dem Gerät: eine Spalte am Handy, kompakter auf kleinen Displays
(iPhone Duo zugeklappt, Flip-Außendisplay), zwei Spalten ab 640 px (Duo und Fold aufgeklappt, Querformat, Tablet).
Meldet der Browser den Falz (Chrome ab 138), liegen die Spalten genau links und rechts davon.
Meldet iOS seitlich eine Systemleiste mit Uhr und Akku (iPhone Duo, App vom Home-Bildschirm, iOS 27.1), sitzt die Navigation in
dieser Leiste. Unter iOS 27.2 und in Safari meldet iOS keine Leiste, dort bleibt die Navigation an ihrem normalen Platz.

## Extra-Säcke

Während der Partie unter den Karten auf „Extra-Sack“ tippen (abgehoben, vergeben, sonstiges).
Sie zählen zum Spielstand und können die Partie beenden, ändern aber die Elo-Wertung nicht.

## Auf den Home-Bildschirm

- **iPhone (Safari):** Teilen-Symbol → „Zum Home-Bildschirm“.
- **Android (Chrome):** Menü ⋮ → „App installieren“ bzw. „Zum Startbildschirm hinzufügen“.

## Updates

Nach einer Änderung in `sw.js` die Zeile `const C = 'scheiss-paris-v48'` hochzählen,
damit die Handys die neue Version laden.

Neues Icon: Den Icon-Dateien neue Namen geben (z. B. `-v3`) und überall eintragen, auch im Manifest.
Bei gleichem Namen übernimmt Chrome das neue Bild für installierte Apps nicht.
