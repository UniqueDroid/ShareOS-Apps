# Changelog

## [1.1.0] - 2026-12-12
### Neu
- **JAPT auf Stand `4b0275f`:** „Text bearbeiten“ (vorhandenen Text direkt im PDF ändern), „PDF schützen“ und „Schutz entfernen“ (Passwort), Rechtsklick-Menü auf den Seiten, zuletzt benutzte PDFs auf der Startseite (im Browser, je Konto getrennt), pdf-lib aktualisiert.
### Geändert
- „Als App installieren“ und die Update-Prüfung von JAPT sind in ShareOS aus – neue Versionen kommen über den App Store; „Nach Updates suchen“ sagt das.

## [1.0.1] - 2026-12-04
### Behoben
- **Schwarze Seite auf der Box:** Der Webserver der Box liefert `.mjs` nicht als JavaScript aus, der Browser lud pdf.js deshalb nicht. pdf.js endet jetzt auf `.js`.

## [1.0.0] - 2026-12-04
### Neu
- **JAPT als ShareOS-App** – [JAPT – Just Another PDF Tool](https://github.com/UniqueDroid/JAPT) unverändert, Stand `72138c8`: Betrachter, Ausfüllen und Unterschreiben, Schwärzen, Zusammenfügen, Seiten ordnen, Teilen, Drehen und Löschen, Wasserzeichen, Seitenzahlen, Eigenschaften, Komprimieren, Bilder zu PDF, PDF zu Bildern, Text exportieren.
- **PDFs auf der Box:** „In JAPT öffnen“ im Dateibrowser von ShareOS; „Öffnen“ fragt: von der Box (Dateidialog der Box) oder von diesem Computer. „Speichern“ schreibt ein PDF von der Box in seine Datei zurück; andere und „Speichern unter“ fragen: auf die Box oder auf diesen Computer.
- Hell/Dunkel, Akzentfarbe und Sprache (Deutsch, sonst Englisch) folgen der ShareOS-Oberfläche.
