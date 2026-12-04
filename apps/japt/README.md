# JAPT (`japt`)

[JAPT – Just Another PDF Tool](https://github.com/UniqueDroid/JAPT) als App für
ShareOS: PDFs ansehen, zusammenfügen, teilen, Seiten ordnen, ausfüllen,
unterschreiben, schwärzen, komprimieren und umwandeln. Alles läuft im Browser;
die Box liefert nur die Dateien.

## In ShareOS

- **Öffnen:** im Dateibrowser von ShareOS „In JAPT öffnen“, oder in JAPT
  „Öffnen“ (Strg+O) → von der Box (Dateidialog der Box) oder von diesem
  Computer.
- **Speichern** (Strg+S): Ein PDF von der Box geht in seine Datei zurück.
  Andere PDFs und „Speichern unter“ (Strg+Umschalt+S) fragen: auf die Box oder
  auf diesen Computer.
- Hell/Dunkel, Akzentfarbe und Sprache folgen der ShareOS-Oberfläche (JAPT
  kann Deutsch und Englisch).
- Berechtigung `files`: die Ordner, die das angemeldete Konto im Dateibrowser
  sieht. Ohne sie arbeitet JAPT wie für sich allein (Dateien vom Computer,
  Download).
- Werkzeuge mit mehreren Ergebnissen (Teilen als ZIP, PDF zu Bildern, Text
  exportieren) laden wie in JAPT herunter.

## Aufbau

- `files/` ist JAPT unverändert (`css/`, `js/`, `icons/`, `vendor/`), Stand
  siehe `UPSTREAM`. Weggelassen: Service Worker und Web-App-Manifest – die Box
  liefert alle Apps von einer Adresse aus.
- `files/shareos/` ist die Anbindung an ShareOS: `before.js` (Theme und
  Sprache, bevor JAPT startet), `shareos.js` (Öffnen und Speichern auf der Box,
  hängt sich in die laufende App `window.japt`), `shareos.css` (Akzentfarbe).
- `files/index.html` ist JAPTs Seite mit diesen Zusätzen.

## Aktualisieren

```sh
git clone --depth 1 https://github.com/UniqueDroid/JAPT /tmp/japt
apps/japt/sync.sh /tmp/japt
```

Danach `version` in `app.json` erhöhen und einen Abschnitt in `CHANGELOG.md`
anlegen. `sync.sh` bricht ab, wenn sich JAPTs `index.html` so geändert hat,
dass die Zusätze nicht mehr passen.

## Lizenz

JAPT: GPL-2.0-only (`files/LICENSE`). Mitgeliefert: pdf.js (Apache-2.0),
pdf-lib (MIT), Lucide-Symbole (ISC) – siehe `files/THIRD-PARTY-NOTICES.md`.
