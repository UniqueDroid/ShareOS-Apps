# Changelog

## [1.0.3] - 2026-12-16
### Entfernt
- Die Verknüpfung mit Dateitypen (`opens`) im Manifest: Die App liest keine Datei, mit der sie aus dem Dateibrowser geöffnet wird, und wurde dort trotzdem unter *Öffnen mit* für jede passende Datei angeboten (z. B. für jede `.json`). Ihre eigenen Daten bleiben unverändert.

## [1.0.2] - 2026-11-08
### Hinzugefügt
- Portugiesische Übersetzung (`i18n/pt.json`) und Lokalisierung der App-Manifestdaten auf Portugiesisch.

## [1.0.1] - 2026-10-26
### Geändert
- Folgt den Farben von ShareOS: hell/dunkel und Akzentfarbe (bisher immer das eigene dunkle Farbschema); das Layout bleibt.
- Englisch, wenn die ShareOS-Oberfläche nicht auf Deutsch steht ([#74](https://github.com/UniqueDroid/ShareOS/issues/74)).

## [1.0.0] - 2026-10-23
### Hinzugefügt
- Erstveröffentlichung von RecipeVault für das ShareOS-Ökosystem.
- Digitales Kochbuch mit Rezeptverwaltung, Zutatenlisten und Zubereitungsschritten.
- Dynamischer Portionsrechner (Mengen skalieren bei Klick auf +/-).
- Ein-Klick-Export der Zutatenliste als Einkaufszettel in die Zwischenablage.
- Horizontale Sub-Header-Filterleiste nach Rezept-Kategorien.
- Persistente Speicherung unter `recipes/recipes.json` via `ShareOS.fs`.
