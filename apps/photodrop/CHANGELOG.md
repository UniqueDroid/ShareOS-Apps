# Changelog

## [1.1.1] - 2026-12-16
### Entfernt
- Die Verknüpfung mit Dateitypen (`opens`) im Manifest: Die App liest keine Datei, mit der sie aus dem Dateibrowser geöffnet wird, und wurde dort trotzdem unter *Öffnen mit* für jede passende Datei angeboten (z. B. für jede `.json`). Ihre eigenen Daten bleiben unverändert.

## [1.1.0] - 2026-12-04
### Neu
- **Upload-Ordner wählbar** ([#67](https://github.com/UniqueDroid/ShareOS-Apps/issues/67)): ⚙️ → *Ordner wählen …* nimmt jeden Ordner der Box (Dateidialog der Box), *Standard* geht zurück zu `photos`. Unterordner: Monat (`2026-12`), Jahr und Monat (`2026/12`) oder keine. Gespeichert pro Konto in diesem Browser.
- **Galerie über alle Monate:** Auswahl *Zeitraum* mit allen Monatsordnern, neueste zuerst; Bilder direkt im gewählten Ordner als „Hauptordner“. Gibt es den aktuellen Monat noch nicht, zeigt sie den neuesten – am 1. sieht die App nicht mehr leer aus.

### Behoben
- **Kein zweiter Ordner `photos` neben `Photos`:** Ein vorhandener Ordner gleichen Namens in anderer Schreibweise wird genommen (über SMB sind für Windows beide derselbe Name).
- **Ordner erst beim Upload:** Beim Öffnen der App legt PhotoDrop keine Ordner mehr an, erst beim ersten Upload.

## [1.0.2] - 2026-10-26
### Geändert
- Folgt den Farben von ShareOS: hell/dunkel und Akzentfarbe (bisher immer das eigene dunkle Farbschema); das Layout bleibt.
- Englisch, wenn die ShareOS-Oberfläche nicht auf Deutsch steht ([#74](https://github.com/UniqueDroid/ShareOS/issues/74)).

## [1.0.1] - 2026-10-23
### Behoben
- Auf dem Handy bricht die Kopfleiste um, statt seitlich zu scrollen: Suche bzw. Mitte in eigener Zeile, Kontoname gekürzt, Versionsnummer ausgeblendet.

## [1.0.0] - 2026-10-23
### Hinzugefügt
- Erstveröffentlichung von PhotoDrop für ShareOS.
- Direkter Multi-Upload für Smartphone und Desktop.
- Automatische Organisation in Monatsordnern auf der Box (`photos/YYYY-MM/`) via `ShareOS.fs`.
- Responsive Raster-Galerie mit Hover-Metadaten und Vollbild-Lightbox inklusive Löschfunktion.
