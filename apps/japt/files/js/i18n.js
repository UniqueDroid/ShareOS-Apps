// Translations (German & English). Missing English strings fall back to German.
const de = {
  // General
  home: 'Startseite', open: 'Öffnen', close: 'Schließen', cancel: 'Abbrechen', ok: 'OK', back: 'Zurück', save: 'Speichern',
  saveAs: 'Speichern unter …', print: 'Drucken', menu: 'Menü', search: 'Suchen', yes: 'Ja', no: 'Nein', remove: 'Entfernen',
  page: 'Seite', pages: 'Seiten', 'page.short': 'S', preview: 'Vorschau', font: 'Schrift', size: 'Größe', color: 'Farbe',
  opacity: 'Deckkraft', position: 'Position', format: 'Format', resolution: 'Auflösung', password: 'Passwort',
  undo: 'Rückgängig', planned: 'Geplant', language: 'Sprache: Deutsch / English', install: 'Als App installieren',
  toolbar: 'Werkzeugleiste', modes: 'Bereiche', panels: 'Seitenleisten', openDocs: 'Geöffnete Dokumente',
  unsaved: 'Ungespeicherte Änderungen', closeDoc: '{name} schließen', closeDocShort: 'Dokument schließen',
  addFiles: 'Dateien hinzufügen', addImages: 'Bilder hinzufügen', moveLeft: 'Nach vorne', moveRight: 'Nach hinten',
  viewTools: 'Ansichtswerkzeuge', 'tool.select': 'Auswählen', 'tool.hand': 'Hand (verschieben)',
  'drop.here': 'Dateien hier ablegen – sie bleiben auf deinem Gerät',
  'offline.badge': 'Lokal', 'offline.tip': 'Alle Dateien werden ausschließlich in diesem Browser verarbeitet. Nach dem ersten Laden funktioniert JAPT auch offline.',
  'theme.toggle': 'Hell/Dunkel umschalten', about: 'Über JAPT',
  'about.text': 'JAPT ist ein PDF-Werkzeug, das vollständig im Browser läuft. Es gibt keinen Server, der deine Dateien sieht.',
  'about.p1': 'Keine Uploads: Dateien werden nur lokal verarbeitet.',
  'about.p2': 'Offline nutzbar: Nach dem ersten Aufruf ist alles zwischengespeichert.',
  'about.p3': 'Kein Konto, keine Telemetrie, keine Cookies.',
  'about.licenses': 'Verwendet pdf.js (Apache-2.0), pdf-lib (MIT) und Lucide-Icons (ISC).',
  'about.shortcuts': 'Tastenkürzel: Strg+O öffnen · Strg+S speichern · Strg+F suchen · Strg+K Befehle · Strg+Z rückgängig · Strg +/− zoomen',
  'update.ready': 'Eine neue Version ist bereit – zum Aktualisieren die Seite neu laden.',

  // Mode bar
  'mode.all': 'Alle Werkzeuge', 'mode.read': 'Lesen', 'mode.edit': 'Bearbeiten', 'mode.convert': 'Konvertieren', 'mode.sign': 'Unterschreiben',
  'cmd.placeholder': 'Werkzeuge und Befehle finden', 'cmd.none': 'Nichts gefunden', 'cmd.open': 'Datei öffnen …',
  'tools.all': 'Alle Werkzeuge', 'tools.more': 'Mehr anzeigen',

  // Home
  'home.title': 'PDF öffnen', 'home.drop': 'PDF oder Bilder hierher ziehen oder klicken, um Dateien auszuwählen',
  'home.choose': 'Datei auswählen', 'home.privacy': 'Deine Dateien verlassen nie dein Gerät – alles passiert lokal im Browser.',
  'home.open': 'Geöffnet',

  // Side panels
  'panel.pages': 'Seiten', 'panel.outline': 'Lesezeichen', 'panel.attachments': 'Anhänge', 'panel.info': 'Dokumenteigenschaften',
  'outline.none': 'Dieses Dokument hat keine Lesezeichen.', 'attachments.none': 'Dieses Dokument hat keine Anhänge.',
  'info.file': 'Datei', 'info.size': 'Dateigröße', 'info.pages': 'Seiten', 'info.pageSize': 'Seitengröße', 'info.version': 'Version',
  'info.created': 'Erstellt', 'info.modified': 'Geändert', 'info.encrypted': 'Verschlüsselt', 'info.forms': 'Formular',
  'page.current': 'Aktuelle Seite', 'page.prev': 'Vorherige Seite', 'page.next': 'Nächste Seite',
  'zoom.in': 'Vergrößern', 'zoom.out': 'Verkleinern', 'zoom.width': 'Seitenbreite', 'zoom.fit': 'Ganze Seite', 'zoom.auto': 'Automatisch',
  'zoom.menu': 'Zoomstufe wählen', 'view.rotate': 'Ansicht drehen',
  'search.placeholder': 'Im Dokument suchen', 'search.none': 'Keine Treffer', 'search.prev': 'Vorheriger Treffer', 'search.next': 'Nächster Treffer',
  'forms.banner': 'Dieses Dokument enthält {n} interaktive Formularfelder.', 'forms.highlight': 'Felder hervorheben', 'forms.unhighlight': 'Hervorhebung aus',

  // Documents
  saved: '„{name}" gespeichert.', applied: '{label}: übernommen. Mit Strg+Z rückgängig machen.', undone: 'Rückgängig: {label}',
  'undo.nothing': 'Nichts zum Rückgängigmachen.',
  'close.unsavedTitle': 'Änderungen speichern?', 'close.unsavedText': '„{name}" hat ungespeicherte Änderungen.', 'close.discard': 'Verwerfen',
  'pw.title': 'Passwortgeschütztes PDF', 'pw.text': '„{name}" ist geschützt. Bitte gib das Passwort ein.', 'pw.wrong': 'Das Passwort ist falsch.',

  // Progress
  'busy.opening': '„{name}" wird geöffnet …', 'busy.working': 'Wird bearbeitet …', 'busy.combining': 'Dateien werden kombiniert …',
  'busy.compressing': 'Wird komprimiert …', 'busy.creating': 'PDF wird erstellt …', 'busy.rendering': 'Seiten werden gerendert …',
  'busy.redacting': 'Wird geschwärzt …', 'busy.searching': 'Wird durchsucht …',
  'busy.fileOf': 'Datei {i} von {n}', 'busy.pageOf': 'Seite {i} von {n}', 'busy.imageOf': 'Bild {i} von {n}',

  // Errors
  'err.open': '„{name}" konnte nicht geöffnet werden. Ist es ein gültiges PDF?', 'err.openShort': 'Kann nicht geöffnet werden',
  'err.password': 'Ohne Passwort kann das Dokument nicht geöffnet werden.',
  'err.encrypted': 'Dieses PDF ist verschlüsselt. Bearbeiten ist für verschlüsselte Dateien noch nicht möglich – Anzeigen, Drucken, „Als Bilder exportieren" und „Text exportieren" funktionieren.',
  'err.encryptedShort': 'Verschlüsselt', 'err.encryptedFile': '„{name}" ist verschlüsselt und kann nicht verarbeitet werden.',
  'err.unsupported': 'Nicht unterstützt: {name}', 'err.notPdf': '„{name}" ist kein PDF.', 'err.notImage': '„{name}" ist kein Bild.',
  'err.image': 'Das Bild „{name}" konnte nicht gelesen werden.', 'err.save': 'Speichern fehlgeschlagen.',
  'err.generic': 'Das hat nicht geklappt: {msg}',
  'err.range': '„{part}" ist keine gültige Seitenangabe.', 'err.rangeBounds': '„{part}" liegt außerhalb von 1–{n}.', 'err.rangeEmpty': 'Bitte Seiten angeben.',
  'err.charset': 'Der Text enthält Zeichen, die die Standardschriften nicht darstellen können (z. B. Emoji oder nicht-lateinische Schrift).',

  // Page selection
  'pages.which': 'Seiten', 'pages.placeholder': 'Alle Seiten (1–{n})', 'pages.hint': 'z. B. 1-3, 5, 8- · leer = alle Seiten',

  // Tools
  'tool.fillSign': 'Ausfüllen & Unterschreiben', 'tool.fillSign.desc': 'Formulare ausfüllen, Text, Datum, Häkchen und Unterschriften auf Seiten setzen.',
  'tool.combine': 'Dateien kombinieren', 'tool.combine.desc': 'Mehrere PDFs in der gewünschten Reihenfolge zu einem Dokument zusammenführen.',
  'tool.organize': 'Seiten organisieren', 'tool.organize.desc': 'Seiten umsortieren, drehen, löschen, duplizieren und einfügen.',
  'tool.split': 'PDF teilen', 'tool.split.desc': 'Seiten extrahieren oder ein PDF in mehrere Dateien aufteilen.',
  'tool.compress': 'PDF komprimieren', 'tool.compress.desc': 'Dateigröße verringern – verlustfrei oder stark durch Neuaufbau der Seiten.',
  'tool.watermark': 'Wasserzeichen', 'tool.watermark.desc': 'Einen Text wie „VERTRAULICH" über die Seiten legen.',
  'tool.pageNumbers': 'Seitenzahlen', 'tool.pageNumbers.desc': 'Seitenzahlen in Kopf- oder Fußzeile einfügen.',
  'tool.rotate': 'Seiten drehen', 'tool.rotate.desc': 'Seiten dauerhaft um 90° oder 180° drehen.',
  'tool.delete': 'Seiten löschen', 'tool.delete.desc': 'Einzelne Seiten oder Bereiche entfernen.',
  'tool.redact': 'Schwärzen', 'tool.redact.desc': 'Vertrauliche Inhalte dauerhaft unkenntlich machen.',
  'tool.fromImages': 'Bilder in PDF', 'tool.fromImages.desc': 'JPG, PNG und andere Bilder zu einem PDF zusammenfügen.',
  'tool.toImages': 'PDF in Bilder', 'tool.toImages.desc': 'Seiten als PNG oder JPEG exportieren.',
  'tool.toText': 'Text exportieren', 'tool.toText.desc': 'Den enthaltenen Text als .txt-Datei speichern.',
  'tool.metadata': 'Eigenschaften bearbeiten', 'tool.metadata.desc': 'Titel, Autor, Betreff und Stichwörter ändern oder entfernen.',
  'tool.protect': 'PDF schützen', 'tool.protect.desc': 'Mit Passwort verschlüsseln.',
  'tool.unlock': 'Schutz entfernen', 'tool.unlock.desc': 'Passwortschutz aufheben.',
  'planned.text': 'Dieses Werkzeug ist geplant und noch nicht verfügbar.',
  'planned.protect': 'Verschlüsseln und Entschlüsseln ist geplant. Die verwendete PDF-Bibliothek unterstützt das noch nicht, und JAPT soll nichts als „geschützt" ausgeben, was es nicht ist. Geschützte PDFs kannst du bereits mit Passwort öffnen, ansehen, drucken und als Bilder oder Text exportieren.',

  // Split
  'split.extract': 'Seiten extrahieren', 'split.extract.hint': 'Gewählte Seiten als ein neues PDF.',
  'split.ranges': 'Nach Bereichen teilen', 'split.ranges.hint': 'Jeder Bereich wird eine eigene Datei, z. B. 1-3, 4-6.',
  'split.every': 'Alle N Seiten teilen', 'split.every.hint': 'Gleich große Teile.',
  'split.single': 'Jede Seite einzeln', 'split.single.hint': '{n} einzelne Dateien.',
  'split.everyN': 'Seiten pro Datei', 'split.openTab': 'Ergebnis in neuem Tab öffnen',
  'split.note': 'Mehrere Dateien werden als ZIP heruntergeladen.', 'split.run': 'Teilen', 'split.zipName': 'geteilt',

  // Rotate / delete
  'rotate.right': 'Im Uhrzeigersinn drehen', 'rotate.left': 'Gegen den Uhrzeigersinn drehen', 'rotate.180': 'Um 180° drehen', 'rotate.run': 'Drehen',
  'delete.which': 'Zu löschende Seiten', 'delete.run': 'Seiten löschen', 'delete.all': 'Es kann nicht jede Seite gelöscht werden.',

  // Compress
  'compress.current': 'Aktuelle Größe: {size}',
  'compress.lossless': 'Verlustfrei', 'compress.lossless.hint': 'Struktur neu schreiben (Objekt-Streams). Inhalt bleibt unverändert, Ersparnis meist gering.',
  'compress.raster': 'Stark', 'compress.raster.hint': 'Seiten als JPEG neu aufbauen. Ideal für Scans und bildlastige PDFs.',
  'compress.raster.warn': 'Bei „Stark" wird Text zu Bild: Er ist danach nicht mehr markier- oder durchsuchbar, Links und Formulare entfallen.',
  'compress.dpi': 'Auflösung', 'compress.quality': 'Bildqualität', 'compress.run': 'Komprimieren',
  'compress.result': 'Von {before} auf {after} verkleinert ({pct} % kleiner).',
  'compress.noGain': 'Keine Verkleinerung möglich ({before} → {after}). Das Original bleibt unverändert.', 'compress.kept': 'Original beibehalten.',

  // Watermark
  'watermark.text': 'Text', 'watermark.default': 'VERTRAULICH', 'watermark.angle': 'Ausrichtung', 'watermark.diagonal': 'Diagonal ↗',
  'watermark.diagonalDown': 'Diagonal ↘', 'watermark.horizontal': 'Waagerecht', 'watermark.vertical': 'Senkrecht',
  'watermark.empty': 'Bitte einen Text eingeben.', 'watermark.run': 'Wasserzeichen einfügen',
  'pos.center': 'Mitte', 'pos.top': 'Oben', 'pos.bottom': 'Unten',
  'pos.bottomCenter': 'Unten mittig', 'pos.bottomRight': 'Unten rechts', 'pos.bottomLeft': 'Unten links',
  'pos.topCenter': 'Oben mittig', 'pos.topRight': 'Oben rechts', 'pos.topLeft': 'Oben links',

  // Page numbers
  'pn.format': 'Format', 'pn.fmtPage': 'Seite {n}', 'pn.fmtPageOf': 'Seite {n} von {total}', 'pn.custom': 'Eigenes Muster …',
  'pn.pattern': 'Muster', 'pn.patternHint': '{n} = Seitenzahl, {total} = Gesamtzahl', 'pn.margin': 'Rand (mm)', 'pn.start': 'Beginnen mit',
  'pn.run': 'Seitenzahlen einfügen',

  // Images
  'images.drop': 'Bilder hierher ziehen oder klicken', 'images.dropHint': 'JPG, PNG, WebP, GIF, BMP – Reihenfolge per Ziehen ändern',
  'images.list': 'Bilder', 'images.pageSize': 'Seitengröße', 'images.sizeFit': 'Wie Bild', 'images.orientation': 'Ausrichtung',
  'images.orientAuto': 'Automatisch', 'images.portrait': 'Hochformat', 'images.landscape': 'Querformat', 'images.margin': 'Rand',
  'images.marginNone': 'Kein Rand', 'images.marginSmall': 'Schmal', 'images.marginLarge': 'Breit',
  'images.run': 'PDF erstellen', 'images.summary': '{n} Bilder', 'images.resultName': 'Bilder.pdf',
  'toImages.run': 'Bilder exportieren',

  // Text
  'toText.markers': 'Seitentrenner einfügen', 'toText.preview': 'Vorschau anzeigen', 'toText.run': 'Als .txt speichern',
  'toText.empty': '(Kein Text gefunden – das PDF enthält vermutlich nur Bilder.)',
  'toText.ocr': 'Nur eingebetteter Text wird exportiert. Gescannte Seiten benötigen Texterkennung (OCR), die noch nicht enthalten ist.',

  // Combine
  'combine.files': 'Dateien', 'combine.drop': 'PDFs hierher ziehen oder klicken', 'combine.dropHint': 'Reihenfolge per Ziehen oder mit den Pfeilen ändern',
  'combine.intro': 'Pro Datei kannst du optional Seiten angeben (z. B. 1-3, 7). Leer bedeutet alle Seiten.',
  'combine.addOpen': 'Geöffnete hinzufügen', 'combine.allPages': 'Alle Seiten', 'combine.rangeFor': 'Seiten aus {name}',
  'combine.run': 'Kombinieren', 'combine.summary': '{files} Dateien · {pages} Seiten', 'combine.resultName': 'Kombiniert.pdf',

  // Organize
  'organize.pages': 'Seiten', 'organize.toolbar': 'Seitenaktionen', 'organize.duplicate': 'Duplizieren', 'organize.delete': 'Löschen',
  'organize.blank': 'Leere Seite einfügen', 'organize.insertFile': 'PDF einfügen', 'organize.selectAll': 'Alle auswählen',
  'organize.reverse': 'Reihenfolge umkehren', 'organize.thumbSize': 'Vorschaugröße', 'organize.apply': 'Übernehmen',
  'organize.intro': 'Klicken zum Auswählen (Strg/⇧ für mehrere), ziehen zum Verschieben. Tastatur: Pfeile, Leertaste, Entf, R drehen, Strg+Pfeil verschieben.',
  'organize.count': '{n} Seiten', 'organize.selected': '{n} von {total} ausgewählt',

  // Fill & Sign
  'fs.formsHint': 'Formularfelder kannst du direkt im Dokument ausfüllen. Für alles andere: Element wählen und auf die Seite klicken.',
  'fs.add': 'Hinzufügen', 'fs.text': 'Text', 'fs.date': 'Datum', 'fs.check': 'Häkchen',
  'fs.placeHint': 'Auf die Seite klicken, um das Element zu platzieren (⇧ gedrückt halten für mehrere).',
  'fs.signature': 'Unterschrift', 'fs.createSig': 'Unterschrift erstellen', 'fs.newSig': 'Neue Unterschrift', 'fs.placeSig': 'Unterschrift platzieren',
  'fs.mySig': 'Meine Unterschrift', 'fs.forgetSig': 'Gespeicherte Unterschrift löschen',
  'fs.flatten': 'Formularfelder fixieren (nicht mehr bearbeitbar)', 'fs.flattenFailed': 'Formular konnte nicht fixiert werden.',
  'fs.apply': 'Übernehmen', 'fs.nothing': 'Es wurde nichts hinzugefügt.', 'fs.count': '{n} Elemente platziert',
  'fs.draw': 'Zeichnen', 'fs.type': 'Tippen', 'fs.upload': 'Bild', 'fs.drawArea': 'Zeichenfläche für die Unterschrift',
  'fs.drawHint': 'Mit Maus, Finger oder Stift unterschreiben', 'fs.clear': 'Leeren', 'fs.typeName': 'Dein Name',
  'fs.fontScript': 'Schreibschrift', 'fs.fontHand': 'Handschrift', 'fs.fontSerif': 'Klassisch',
  'fs.uploadBtn': 'Bild wählen', 'fs.uploadHint': 'Foto oder Scan einer Unterschrift; weißer Hintergrund wird entfernt.',
  'fs.black': 'Schwarz', 'fs.blue': 'Blau', 'fs.red': 'Rot', 'fs.remember': 'Auf diesem Gerät merken',
  'fs.rememberFailed': 'Unterschrift konnte nicht gespeichert werden.', 'fs.useSig': 'Verwenden', 'fs.emptySig': 'Bitte zuerst eine Unterschrift erstellen.',
  'ov.text': 'Textfeld', 'ov.image': 'Unterschrift', 'ov.check': 'Häkchen', 'ov.rect': 'Schwärzungsbereich',

  // Redact
  'redact.howto': 'Rechtecke direkt auf der Seite aufziehen oder Begriffe suchen lassen. Bereiche lassen sich verschieben und löschen.',
  'redact.byText': 'Text suchen und markieren', 'redact.term': 'Suchbegriff', 'redact.searchPh': 'z. B. Name, IBAN, E-Mail',
  'redact.case': 'Groß-/Kleinschreibung beachten', 'redact.find': 'Alle Treffer markieren', 'redact.found': '{n} Bereiche markiert.',
  'redact.options': 'Optionen', 'redact.black': 'Schwarz', 'redact.white': 'Weiß',
  'redact.warn': 'Seiten mit Schwärzungen werden als Bild neu aufgebaut. Dort ist Text danach nicht mehr markierbar; Lesezeichen und Formulare des Dokuments entfallen.',
  'redact.clear': 'Alle Markierungen entfernen', 'redact.apply': 'Schwärzung anwenden',
  'redact.count': '{n} Bereiche auf {pages} Seiten', 'redact.none': 'Noch keine Bereiche markiert.',

  // Properties
  'meta.title': 'Titel', 'meta.author': 'Autor', 'meta.subject': 'Betreff', 'meta.keywords': 'Stichwörter', 'meta.keywordsHint': 'Durch Komma getrennt',
  'meta.creator': 'Erstellt mit', 'meta.producer': 'PDF-Erzeuger', 'meta.clear': 'Alle Angaben entfernen', 'meta.run': 'Speichern',
};

const en = {
  home: 'Home', open: 'Open', close: 'Close', cancel: 'Cancel', ok: 'OK', back: 'Back', save: 'Save',
  saveAs: 'Save as …', print: 'Print', menu: 'Menu', search: 'Search', yes: 'Yes', no: 'No', remove: 'Remove',
  page: 'Page', pages: 'pages', 'page.short': 'p', preview: 'Preview', font: 'Font', size: 'Size', color: 'Colour',
  opacity: 'Opacity', position: 'Position', format: 'Format', resolution: 'Resolution', password: 'Password',
  undo: 'Undo', planned: 'Planned', language: 'Language: Deutsch / English', install: 'Install as app',
  toolbar: 'Toolbar', modes: 'Areas', panels: 'Side panels', openDocs: 'Open documents',
  unsaved: 'Unsaved changes', closeDoc: 'Close {name}', closeDocShort: 'Close document',
  addFiles: 'Add files', addImages: 'Add images', moveLeft: 'Move earlier', moveRight: 'Move later',
  viewTools: 'View tools', 'tool.select': 'Select', 'tool.hand': 'Hand (pan)',
  'drop.here': 'Drop files here – they stay on your device',
  'offline.badge': 'Local', 'offline.tip': 'Files are processed only in this browser. After the first visit JAPT also works offline.',
  'theme.toggle': 'Toggle light/dark', about: 'About JAPT',
  'about.text': 'JAPT is a PDF tool that runs entirely in your browser. There is no server that sees your files.',
  'about.p1': 'No uploads: files are processed locally only.',
  'about.p2': 'Works offline: everything is cached after the first visit.',
  'about.p3': 'No account, no telemetry, no cookies.',
  'about.licenses': 'Uses pdf.js (Apache-2.0), pdf-lib (MIT) and Lucide icons (ISC).',
  'about.shortcuts': 'Shortcuts: Ctrl+O open · Ctrl+S save · Ctrl+F find · Ctrl+K commands · Ctrl+Z undo · Ctrl +/− zoom',
  'update.ready': 'A new version is ready – reload the page to update.',
  'mode.all': 'All tools', 'mode.read': 'Read', 'mode.edit': 'Edit', 'mode.convert': 'Convert', 'mode.sign': 'Sign',
  'cmd.placeholder': 'Find tools and commands', 'cmd.none': 'No matches', 'cmd.open': 'Open file …',
  'tools.all': 'All tools', 'tools.more': 'View more',
  'home.title': 'Open a PDF', 'home.drop': 'Drag a PDF or images here, or click to choose files',
  'home.choose': 'Choose file', 'home.privacy': 'Your files never leave your device – everything happens locally in the browser.',
  'home.open': 'Open',
  'panel.pages': 'Pages', 'panel.outline': 'Bookmarks', 'panel.attachments': 'Attachments', 'panel.info': 'Document properties',
  'outline.none': 'This document has no bookmarks.', 'attachments.none': 'This document has no attachments.',
  'info.file': 'File', 'info.size': 'File size', 'info.pages': 'Pages', 'info.pageSize': 'Page size', 'info.version': 'Version',
  'info.created': 'Created', 'info.modified': 'Modified', 'info.encrypted': 'Encrypted', 'info.forms': 'Form',
  'page.current': 'Current page', 'page.prev': 'Previous page', 'page.next': 'Next page',
  'zoom.in': 'Zoom in', 'zoom.out': 'Zoom out', 'zoom.width': 'Page width', 'zoom.fit': 'Whole page', 'zoom.auto': 'Automatic',
  'zoom.menu': 'Choose zoom level', 'view.rotate': 'Rotate view',
  'search.placeholder': 'Find in document', 'search.none': 'No matches', 'search.prev': 'Previous match', 'search.next': 'Next match',
  'forms.banner': 'This document contains {n} interactive form fields.', 'forms.highlight': 'Highlight fields', 'forms.unhighlight': 'Stop highlighting',
  saved: 'Saved “{name}”.', applied: '{label}: applied. Press Ctrl+Z to undo.', undone: 'Undone: {label}',
  'undo.nothing': 'Nothing to undo.',
  'close.unsavedTitle': 'Save changes?', 'close.unsavedText': '“{name}” has unsaved changes.', 'close.discard': 'Discard',
  'pw.title': 'Password-protected PDF', 'pw.text': '“{name}” is protected. Please enter the password.', 'pw.wrong': 'The password is incorrect.',
  'busy.opening': 'Opening “{name}” …', 'busy.working': 'Working …', 'busy.combining': 'Combining files …',
  'busy.compressing': 'Compressing …', 'busy.creating': 'Creating PDF …', 'busy.rendering': 'Rendering pages …',
  'busy.redacting': 'Redacting …', 'busy.searching': 'Searching …',
  'busy.fileOf': 'File {i} of {n}', 'busy.pageOf': 'Page {i} of {n}', 'busy.imageOf': 'Image {i} of {n}',
  'err.open': '“{name}” could not be opened. Is it a valid PDF?', 'err.openShort': 'Cannot be opened',
  'err.password': 'The document cannot be opened without its password.',
  'err.encrypted': 'This PDF is encrypted. Editing encrypted files is not supported yet – viewing, printing, “Export as images” and “Export text” work.',
  'err.encryptedShort': 'Encrypted', 'err.encryptedFile': '“{name}” is encrypted and cannot be processed.',
  'err.unsupported': 'Not supported: {name}', 'err.notPdf': '“{name}” is not a PDF.', 'err.notImage': '“{name}” is not an image.',
  'err.image': 'The image “{name}” could not be read.', 'err.save': 'Saving failed.',
  'err.generic': 'That did not work: {msg}',
  'err.range': '“{part}” is not a valid page range.', 'err.rangeBounds': '“{part}” is outside 1–{n}.', 'err.rangeEmpty': 'Please enter pages.',
  'err.charset': 'The text contains characters the standard fonts cannot show (for example emoji or non-Latin scripts).',
  'pages.which': 'Pages', 'pages.placeholder': 'All pages (1–{n})', 'pages.hint': 'e.g. 1-3, 5, 8- · empty = all pages',
  'tool.fillSign': 'Fill & Sign', 'tool.fillSign.desc': 'Fill in forms; place text, dates, check marks and signatures on pages.',
  'tool.combine': 'Combine files', 'tool.combine.desc': 'Merge several PDFs into one document in the order you choose.',
  'tool.organize': 'Organize pages', 'tool.organize.desc': 'Reorder, rotate, delete, duplicate and insert pages.',
  'tool.split': 'Split a PDF', 'tool.split.desc': 'Extract pages or split a PDF into several files.',
  'tool.compress': 'Compress a PDF', 'tool.compress.desc': 'Reduce file size – losslessly, or strongly by rebuilding the pages.',
  'tool.watermark': 'Watermark', 'tool.watermark.desc': 'Lay a text such as “CONFIDENTIAL” across pages.',
  'tool.pageNumbers': 'Page numbers', 'tool.pageNumbers.desc': 'Add page numbers to the header or footer.',
  'tool.rotate': 'Rotate pages', 'tool.rotate.desc': 'Rotate pages permanently by 90° or 180°.',
  'tool.delete': 'Delete pages', 'tool.delete.desc': 'Remove single pages or ranges.',
  'tool.redact': 'Redact', 'tool.redact.desc': 'Permanently black out confidential content.',
  'tool.fromImages': 'Images to PDF', 'tool.fromImages.desc': 'Combine JPG, PNG and other images into a PDF.',
  'tool.toImages': 'PDF to images', 'tool.toImages.desc': 'Export pages as PNG or JPEG.',
  'tool.toText': 'Export text', 'tool.toText.desc': 'Save the text the PDF contains as a .txt file.',
  'tool.metadata': 'Edit properties', 'tool.metadata.desc': 'Change or remove title, author, subject and keywords.',
  'tool.protect': 'Protect a PDF', 'tool.protect.desc': 'Encrypt with a password.',
  'tool.unlock': 'Remove protection', 'tool.unlock.desc': 'Remove password protection.',
  'planned.text': 'This tool is planned and not available yet.',
  'planned.protect': 'Encryption and decryption are planned. The PDF library in use does not support them yet, and JAPT should never label something “protected” that is not. You can already open protected PDFs with their password to view, print and export them as images or text.',
  'split.extract': 'Extract pages', 'split.extract.hint': 'Chosen pages as one new PDF.',
  'split.ranges': 'Split by ranges', 'split.ranges.hint': 'Each range becomes its own file, e.g. 1-3, 4-6.',
  'split.every': 'Split every N pages', 'split.every.hint': 'Equal-sized parts.',
  'split.single': 'Every page separately', 'split.single.hint': '{n} separate files.',
  'split.everyN': 'Pages per file', 'split.openTab': 'Open result in a new tab',
  'split.note': 'Several files are downloaded as a ZIP.', 'split.run': 'Split', 'split.zipName': 'split',
  'rotate.right': 'Rotate clockwise', 'rotate.left': 'Rotate counter-clockwise', 'rotate.180': 'Rotate 180°', 'rotate.run': 'Rotate',
  'delete.which': 'Pages to delete', 'delete.run': 'Delete pages', 'delete.all': 'You cannot delete every page.',
  'compress.current': 'Current size: {size}',
  'compress.lossless': 'Lossless', 'compress.lossless.hint': 'Rewrite the structure (object streams). Content unchanged; savings are usually small.',
  'compress.raster': 'Strong', 'compress.raster.hint': 'Rebuild pages as JPEG. Ideal for scans and image-heavy PDFs.',
  'compress.raster.warn': 'With “Strong”, text becomes an image: it can no longer be selected or searched, and links and forms are dropped.',
  'compress.dpi': 'Resolution', 'compress.quality': 'Image quality', 'compress.run': 'Compress',
  'compress.result': 'Reduced from {before} to {after} ({pct} % smaller).',
  'compress.noGain': 'No reduction possible ({before} → {after}). The original is kept.', 'compress.kept': 'Original kept.',
  'watermark.text': 'Text', 'watermark.default': 'CONFIDENTIAL', 'watermark.angle': 'Direction', 'watermark.diagonal': 'Diagonal ↗',
  'watermark.diagonalDown': 'Diagonal ↘', 'watermark.horizontal': 'Horizontal', 'watermark.vertical': 'Vertical',
  'watermark.empty': 'Please enter a text.', 'watermark.run': 'Add watermark',
  'pos.center': 'Centre', 'pos.top': 'Top', 'pos.bottom': 'Bottom',
  'pos.bottomCenter': 'Bottom centre', 'pos.bottomRight': 'Bottom right', 'pos.bottomLeft': 'Bottom left',
  'pos.topCenter': 'Top centre', 'pos.topRight': 'Top right', 'pos.topLeft': 'Top left',
  'pn.format': 'Format', 'pn.fmtPage': 'Page {n}', 'pn.fmtPageOf': 'Page {n} of {total}', 'pn.custom': 'Custom pattern …',
  'pn.pattern': 'Pattern', 'pn.patternHint': '{n} = page number, {total} = total', 'pn.margin': 'Margin (mm)', 'pn.start': 'Start at',
  'pn.run': 'Add page numbers',
  'images.drop': 'Drag images here or click', 'images.dropHint': 'JPG, PNG, WebP, GIF, BMP – drag to reorder',
  'images.list': 'Images', 'images.pageSize': 'Page size', 'images.sizeFit': 'Same as image', 'images.orientation': 'Orientation',
  'images.orientAuto': 'Automatic', 'images.portrait': 'Portrait', 'images.landscape': 'Landscape', 'images.margin': 'Margin',
  'images.marginNone': 'None', 'images.marginSmall': 'Narrow', 'images.marginLarge': 'Wide',
  'images.run': 'Create PDF', 'images.summary': '{n} images', 'images.resultName': 'Images.pdf',
  'toImages.run': 'Export images',
  'toText.markers': 'Insert page separators', 'toText.preview': 'Show preview', 'toText.run': 'Save as .txt',
  'toText.empty': '(No text found – the PDF probably contains only images.)',
  'toText.ocr': 'Only embedded text is exported. Scanned pages need text recognition (OCR), which is not included yet.',
  'combine.files': 'Files', 'combine.drop': 'Drag PDFs here or click', 'combine.dropHint': 'Reorder by dragging or with the arrows',
  'combine.intro': 'Optionally enter pages per file (e.g. 1-3, 7). Empty means all pages.',
  'combine.addOpen': 'Add open documents', 'combine.allPages': 'All pages', 'combine.rangeFor': 'Pages from {name}',
  'combine.run': 'Combine', 'combine.summary': '{files} files · {pages} pages', 'combine.resultName': 'Combined.pdf',
  'organize.pages': 'Pages', 'organize.toolbar': 'Page actions', 'organize.duplicate': 'Duplicate', 'organize.delete': 'Delete',
  'organize.blank': 'Insert blank page', 'organize.insertFile': 'Insert PDF', 'organize.selectAll': 'Select all',
  'organize.reverse': 'Reverse order', 'organize.thumbSize': 'Thumbnail size', 'organize.apply': 'Apply',
  'organize.intro': 'Click to select (Ctrl/⇧ for several), drag to move. Keyboard: arrows, Space, Delete, R rotate, Ctrl+arrow move.',
  'organize.count': '{n} pages', 'organize.selected': '{n} of {total} selected',
  'fs.formsHint': 'Fill in form fields directly in the document. For anything else: choose an item and click on the page.',
  'fs.add': 'Add', 'fs.text': 'Text', 'fs.date': 'Date', 'fs.check': 'Check mark',
  'fs.placeHint': 'Click on the page to place the item (hold ⇧ to place several).',
  'fs.signature': 'Signature', 'fs.createSig': 'Create signature', 'fs.newSig': 'New signature', 'fs.placeSig': 'Place signature',
  'fs.mySig': 'My signature', 'fs.forgetSig': 'Delete saved signature',
  'fs.flatten': 'Flatten form fields (no longer editable)', 'fs.flattenFailed': 'The form could not be flattened.',
  'fs.apply': 'Apply', 'fs.nothing': 'Nothing was added.', 'fs.count': '{n} items placed',
  'fs.draw': 'Draw', 'fs.type': 'Type', 'fs.upload': 'Image', 'fs.drawArea': 'Signature drawing area',
  'fs.drawHint': 'Sign with mouse, finger or pen', 'fs.clear': 'Clear', 'fs.typeName': 'Your name',
  'fs.fontScript': 'Script', 'fs.fontHand': 'Handwriting', 'fs.fontSerif': 'Classic',
  'fs.uploadBtn': 'Choose image', 'fs.uploadHint': 'Photo or scan of a signature; a white background is removed.',
  'fs.black': 'Black', 'fs.blue': 'Blue', 'fs.red': 'Red', 'fs.remember': 'Remember on this device',
  'fs.rememberFailed': 'The signature could not be saved.', 'fs.useSig': 'Use', 'fs.emptySig': 'Please create a signature first.',
  'ov.text': 'Text box', 'ov.image': 'Signature', 'ov.check': 'Check mark', 'ov.rect': 'Redaction area',
  'redact.howto': 'Drag rectangles directly on the page or let JAPT find terms. Areas can be moved and deleted.',
  'redact.byText': 'Find and mark text', 'redact.term': 'Search term', 'redact.searchPh': 'e.g. name, IBAN, e-mail',
  'redact.case': 'Match case', 'redact.find': 'Mark all matches', 'redact.found': '{n} areas marked.',
  'redact.options': 'Options', 'redact.black': 'Black', 'redact.white': 'White',
  'redact.warn': 'Pages with redactions are rebuilt as images. Text on them can no longer be selected; the document\'s bookmarks and forms are dropped.',
  'redact.clear': 'Remove all marks', 'redact.apply': 'Apply redaction',
  'redact.count': '{n} areas on {pages} pages', 'redact.none': 'No areas marked yet.',
  'meta.title': 'Title', 'meta.author': 'Author', 'meta.subject': 'Subject', 'meta.keywords': 'Keywords', 'meta.keywordsHint': 'Separated by commas',
  'meta.creator': 'Created with', 'meta.producer': 'PDF producer', 'meta.clear': 'Remove all properties', 'meta.run': 'Save',
};

const CATALOGS = { de, en };
export const LANGS = Object.keys(CATALOGS);

let lang = (() => {
  try {
    const saved = localStorage.getItem('japt.lang');
    if (saved && CATALOGS[saved]) return saved;
  } catch { /* private mode */ }
  return (navigator.language || 'de').toLowerCase().startsWith('de') ? 'de' : 'en';
})();
document.documentElement.lang = lang;

export function getLang() { return lang; }
export function setLang(l) {
  if (!CATALOGS[l]) return;
  lang = l;
  document.documentElement.lang = l;
  try { localStorage.setItem('japt.lang', l); } catch { /* not critical */ }
}

/** Look up the text for a key and replace {placeholders}. */
export function t(key, vars) {
  let s = CATALOGS[lang][key] ?? de[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}
