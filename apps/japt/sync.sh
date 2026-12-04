#!/bin/sh
#
# Copies JAPT (https://github.com/UniqueDroid/JAPT) into files/ and adds the
# ShareOS integration (files/shareos/). JAPT itself stays unchanged except:
# index.html loads the ShareOS theme and SDK, the integration hooks into the
# running app (window.japt), and the web app manifest is left out (the box
# serves all apps from one origin); pdf.js ends in .js instead of .mjs (the
# box's web server would send .mjs with a type browsers refuse for modules).
#
#   apps/japt/sync.sh /path/to/a/JAPT/checkout
#
# Then raise "version" in app.json and add a section to CHANGELOG.md.
set -eu
SRC=${1:?usage: sync.sh /path/to/a/JAPT/checkout}
HERE=$(cd "$(dirname "$0")" && pwd)
F=$HERE/files
[ -f "$SRC/js/app.js" ] && [ -f "$SRC/index.html" ] || { echo "not a JAPT checkout: $SRC" >&2; exit 1; }

for d in css js icons vendor; do
	rm -rf "${F:?}/$d"
	cp -R "$SRC/$d" "$F/$d"
done
cp "$SRC/LICENSE" "$F/LICENSE"
cp "$SRC/THIRD-PARTY-NOTICES.md" "$F/THIRD-PARTY-NOTICES.md"
cp "$SRC/icons/brand/japt-mark.svg" "$F/icon.svg"

# The box's web server (uhttpd) sends .mjs as application/octet-stream, and
# browsers refuse a module script with that type: pdf.js gets the ending .js
python3 - "$F" <<'PY'
import os, sys
f = sys.argv[1]
for n in ('pdf.min', 'pdf.worker.min'):
    os.rename(f'{f}/vendor/pdfjs/{n}.mjs', f'{f}/vendor/pdfjs/{n}.js')
p = f + '/js/engine.js'
s = open(p, encoding='utf-8').read()
for a in ("'../vendor/pdfjs/pdf.min.mjs'", "'pdf.worker.min.mjs'"):
    if s.count(a) != 1:
        raise SystemExit('js/engine.js of JAPT changed, not found once: ' + a)
    s = s.replace(a, a.replace('.mjs', '.js'))
open(p, 'w', encoding='utf-8').write(s)
left = [os.path.join(d, n) for d, _, ns in os.walk(f) for n in ns if n.endswith('.mjs')]
if left:
    raise SystemExit('.mjs files the box cannot serve: ' + ', '.join(left))
PY

python3 - "$SRC/index.html" "$F/index.html" <<'PY'
import sys
src, dst = sys.argv[1], sys.argv[2]
s = open(src, encoding='utf-8').read()

def rep(a, b):
    global s
    if s.count(a) != 1:
        raise SystemExit('index.html of JAPT changed, not found once: ' + a)
    s = s.replace(a, b)

rep('  <link rel="manifest" href="manifest.webmanifest">\n', '')
rep('  <link rel="stylesheet" href="vendor/pdfjs/pdf_viewer.css">\n',
    '  <link rel="stylesheet" href="/_shareos/theme.css">\n'
    '  <link rel="stylesheet" href="vendor/pdfjs/pdf_viewer.css">\n')
rep('  <link rel="stylesheet" href="css/app.css">\n',
    '  <link rel="stylesheet" href="css/app.css">\n'
    '  <link rel="stylesheet" href="shareos/shareos.css">\n'
    '  <script src="/_shareos/app.js"></script>\n'
    '  <script src="shareos/before.js"></script>\n')
rep('  <script type="module" src="js/app.js"></script>\n',
    '  <script type="module" src="js/app.js"></script>\n'
    '  <script type="module" src="shareos/shareos.js"></script>\n')
open(dst, 'w', encoding='utf-8').write(s)
PY

if git -C "$SRC" rev-parse HEAD >/dev/null 2>&1; then
	printf 'https://github.com/UniqueDroid/JAPT\ncommit %s\n' "$(git -C "$SRC" rev-parse HEAD)" > "$HERE/UPSTREAM"
fi
echo "JAPT copied into $F"
