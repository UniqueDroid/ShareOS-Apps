# Changelog

## [1.0.3] - 2026-12-16
### Entfernt
- Die Verknüpfung mit Dateitypen (`opens`) im Manifest: Die App liest keine Datei, mit der sie aus dem Dateibrowser geöffnet wird, und wurde dort trotzdem unter *Öffnen mit* für jede passende Datei angeboten (z. B. für jede `.json`). Ihre eigenen Daten bleiben unverändert.

## [1.0.2] - 2026-10-26
### Geändert
- Folgt den Farben von ShareOS: hell/dunkel und Akzentfarbe (bisher immer das eigene dunkle Farbschema); das Layout bleibt.
- Englisch, wenn die ShareOS-Oberfläche nicht auf Deutsch steht ([#74](https://github.com/UniqueDroid/ShareOS/issues/74)).

## [1.0.1] - 2026-10-25
### Behoben
- Nur noch echte Messwerte: Die Zeilen „Router“ und „DNS“ zeigten erfundene Werte (Ping zur Box × 0,85, „DNS Auflösung ok“) und sind entfernt; bei einer fehlgeschlagenen Durchsatzmessung steht „—“ statt eines geschätzten Werts; die Texte behaupten nichts mehr über ein VPN.

## [1.0.0] - 2026-10-23
### Hinzugefügt
- Erstveröffentlichung von SpeedCheck für das ShareOS-Ökosystem.
- Echtzeit-Latenzmessung (Ping), Jitter- und Durchsatz-Ermittlung zur heimischen Box.
- Visueller Canvas-Latenzgraph.
- Heimnetz-Knotenprüfung (Router, DNS, Dateisystem-I/O).
- Automatische Protokollierung der Messwerte unter `diagnostics/network_logs.json` via `ShareOS.fs`.
