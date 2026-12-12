# Third-party components

All components are included unmodified in `vendor/` and served locally.

| Component | Version | Licence | Files | Licence text |
|---|---|---|---|---|
| [pdf.js](https://github.com/mozilla/pdf.js) (`pdfjs-dist`, legacy build) | 6.5.438 | Apache-2.0 | `vendor/pdfjs/pdf.min.mjs`, `pdf.worker.min.mjs`, `pdf_viewer.css`, `images/`, `cmaps/`, `standard_fonts/`, `iccs/` | `vendor/pdfjs/LICENSE` |
| OpenJPEG (WebAssembly in pdf.js) | – | BSD-2-Clause | `vendor/pdfjs/wasm/openjpeg*` | `vendor/pdfjs/wasm/LICENSE_OPENJPEG`, `LICENSE_PDFJS_OPENJPEG` |
| JBIG2 decoder from PDFium (WebAssembly in pdf.js) | – | BSD-3-Clause | `vendor/pdfjs/wasm/jbig2*` | `vendor/pdfjs/wasm/LICENSE_JBIG2`, `LICENSE_PDFJS_JBIG2` |
| qcms (WebAssembly in pdf.js) | – | MIT | `vendor/pdfjs/wasm/qcms_bg.wasm` | `vendor/pdfjs/wasm/LICENSE_QCMS`, `LICENSE_PDFJS_QCMS` |
| pdf.js standard fonts (Foxit, Liberation) | – | BSD / SIL OFL 1.1 | `vendor/pdfjs/standard_fonts/` | in `standard_fonts/` |
| [@cantoo/pdf-lib](https://github.com/cantoo-scribe/pdf-lib) – fork of [pdf-lib](https://github.com/Hopding/pdf-lib) with encryption support | 2.11.1 | MIT | `vendor/pdf-lib/pdf-lib.esm.min.js` | `vendor/pdf-lib/LICENSE.md` |
| [Lucide](https://lucide.dev) icons (`lucide-static`) | 1.87.0 | ISC | embedded in `js/icons.js` | `vendor/LICENSE-lucide.txt` |

The brand assets in `docs/brand/` (also copied to `icons/`) are original work.
