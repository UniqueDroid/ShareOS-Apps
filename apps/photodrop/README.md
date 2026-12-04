# PhotoDrop (`photodrop`)

Mobiler Foto-Upload und Galerie für das [ShareOS-Apps](https://github.com/UniqueDroid/ShareOS-Apps) Ökosystem.

## Features
- **Mobile First**: Schnappschüsse unterwegs per Drag & Drop oder über die Kamera direkt auf die heimische Box laden.
- **Automatisches Sortieren**: Legt Fotos nach Monaten ab, standardmäßig in `photos/YYYY-MM/` im persönlichen Ordner. Gibt es dort schon einen Ordner `Photos` (gleich welche Schreibweise), wird er genommen statt einen zweiten anzulegen; Ordner entstehen erst beim ersten Upload.
- **Eigener Upload-Ordner**: Über ⚙️ lässt sich jeder Ordner der Box wählen (z. B. ein mit Syncthing abgeglichener Foto-Ordner), dazu die Unterordner `YYYY-MM`, `YYYY/MM` oder keine. Die Wahl gilt pro Konto in diesem Browser.
- **Alle Monate**: Die Galerie zeigt den gewählten Monat – den aktuellen oder, wenn es den noch nicht gibt, den neuesten; Bilder direkt im gewählten Ordner erscheinen als „Hauptordner“.
- **Lightbox-Viewer**: Fotos in voller Auflösung betrachten und verwalten.
- **ShareOS 0.2.0-beta.1+ Konform**: Native Integration von `ShareOS.fs` und Berechtigung `files`.
