// Font information needed to read and rewrite text in a content stream:
// character codes ↔ Unicode, glyph widths, ascent/descent and a style hint for the preview.
import { PDFLib } from '../engine.js';

const { PDFName, PDFDict, PDFArray, PDFNumber, PDFStream, PDFRawStream, decodePDFRawStream, parseToUnicode, StandardFontEmbedder, StandardFonts } = PDFLib;

/* ---------- Encodings ---------- */

const helv = StandardFontEmbedder.for(StandardFonts.Helvetica);
const WINANSI = new Map(); // code → { uni, name }
const GLYPH_TO_UNI = new Map(); // glyph name → unicode
for (const cp of helv.encoding.supportedCodePoints) {
  const { code, name } = helv.encoding.encodeUnicodeCodePoint(cp);
  if (!WINANSI.has(code)) WINANSI.set(code, { uni: String.fromCodePoint(cp), name });
  if (!GLYPH_TO_UNI.has(name)) GLYPH_TO_UNI.set(name, String.fromCodePoint(cp));
}

// Mac OS Roman, codes 0x80–0xFF (ISO 32000-2 Annex D)
const MAC_HIGH = 'ÄÅÇÉÑÖÜáàâäãåçéèêëíìîïñóòôöõúùûü†°¢£§•¶ß®©™´¨≠ÆØ∞±≤≥¥µ∂∑∏π∫ªºΩæø¿¡¬√ƒ≈∆«»… ÀÃÕŒœ–—“”‘’÷◊ÿŸ⁄€‹›ﬁﬂ‡·‚„‰ÂÊÁËÈÍÎÏÌÓÔÒÚÛÙıˆ˜¯˘˙˚¸˝˛ˇ';

function baseEncoding(name) {
  const map = new Map();
  for (let c = 32; c < 127; c++) map.set(c, String.fromCharCode(c));
  if (name === 'MacRomanEncoding') {
    [...MAC_HIGH].forEach((ch, k) => map.set(0x80 + k, ch));
  } else if (name === 'StandardEncoding') {
    map.set(0x27, '’');
    map.set(0x60, '‘');
  } else {
    for (const [code, { uni }] of WINANSI) map.set(code, uni);
  }
  return map;
}

function glyphNameToUnicode(name) {
  if (GLYPH_TO_UNI.has(name)) return GLYPH_TO_UNI.get(name);
  let m = name.match(/^uni([0-9A-Fa-f]{4})/);
  if (m) return String.fromCharCode(parseInt(m[1], 16));
  m = name.match(/^u([0-9A-Fa-f]{4,6})$/);
  if (m) return String.fromCodePoint(parseInt(m[1], 16));
  const base = name.split('.')[0];
  if (base !== name && GLYPH_TO_UNI.has(base)) return GLYPH_TO_UNI.get(base);
  return undefined;
}

/* ---------- Helpers for pdf-lib objects ---------- */

const N = (s) => PDFName.of(s);
const nameOf = (o) => (o instanceof PDFName ? o.decodeText() : undefined);
const numOf = (o) => (o instanceof PDFNumber ? o.asNumber() : undefined);

export function streamBytes(stream) {
  if (stream instanceof PDFRawStream) return decodePDFRawStream(stream).decode();
  if (typeof stream.getUnencodedContents === 'function') return stream.getUnencodedContents();
  return stream.getContents();
}

/** Standard 14 font names (and common aliases) → pdf-lib StandardFonts key. */
const STD14 = {
  Helvetica: 'Helvetica', 'Helvetica-Bold': 'HelveticaBold', 'Helvetica-Oblique': 'HelveticaOblique', 'Helvetica-BoldOblique': 'HelveticaBoldOblique',
  'Times-Roman': 'TimesRoman', 'Times-Bold': 'TimesRomanBold', 'Times-Italic': 'TimesRomanItalic', 'Times-BoldItalic': 'TimesRomanBoldItalic',
  Courier: 'Courier', 'Courier-Bold': 'CourierBold', 'Courier-Oblique': 'CourierOblique', 'Courier-BoldOblique': 'CourierBoldOblique',
  Arial: 'Helvetica', 'Arial,Bold': 'HelveticaBold', 'Arial-BoldMT': 'HelveticaBold', ArialMT: 'Helvetica',
  TimesNewRoman: 'TimesRoman', TimesNewRomanPSMT: 'TimesRoman', 'TimesNewRoman,Bold': 'TimesRomanBold', CourierNew: 'Courier', CourierNewPSMT: 'Courier',
};

/* ---------- FontInfo ---------- */

export class FontInfo {
  /** @param {PDFDict} dict font dictionary  @param resName resource name (e.g. "F1") */
  constructor(dict, resName) {
    this.dict = dict;
    this.resName = resName;
    this.subtype = nameOf(dict.lookup(N('Subtype'))) || 'Type1';
    const rawBase = nameOf(dict.lookup(N('BaseFont'))) || resName;
    this.subset = /^[A-Z]{6}\+/.test(rawBase);
    this.baseFont = rawBase.replace(/^[A-Z]{6}\+/, '');
    this.isType0 = this.subtype === 'Type0';
    this.isType3 = this.subtype === 'Type3';
    this.codeBytes = 1;
    this.toUnicode = null;
    this.simple = null;
    this.reverse = new Map(); // unicode char → code, only for glyphs this font can draw
    this.problems = [];

    let descriptor;
    if (this.isType0) {
      const enc = nameOf(dict.lookup(N('Encoding')));
      this.codeBytes = 2;
      this.identity = enc === 'Identity-H' || enc === 'Identity-V';
      if (enc === 'Identity-V') this.problems.push('vertical');
      const desc = dict.lookup(N('DescendantFonts'), PDFArray);
      this.cid = desc ? desc.lookup(0, PDFDict) : null;
      this.dw = numOf(this.cid?.lookup(N('DW'))) ?? 1000;
      this.cidWidths = parseW(this.cid?.lookup(N('W')));
      descriptor = this.cid?.lookup(N('FontDescriptor'));
    } else {
      descriptor = dict.lookup(N('FontDescriptor'));
      this.firstChar = numOf(dict.lookup(N('FirstChar'))) ?? 0;
      const w = dict.lookup(N('Widths'));
      this.widths = w instanceof PDFArray ? w.asArray().map((x) => numOf(dict.context.lookup(x)) ?? 0) : null;
      this.missingWidth = numOf(descriptor instanceof PDFDict ? descriptor.lookup(N('MissingWidth')) : undefined) ?? 0;
      // simple encoding
      const enc = dict.lookup(N('Encoding'));
      let baseName = nameOf(enc);
      let diffs = null;
      if (enc instanceof PDFDict) {
        baseName = nameOf(enc.lookup(N('BaseEncoding')));
        diffs = enc.lookup(N('Differences'));
      }
      this.simple = baseEncoding(baseName);
      if (diffs instanceof PDFArray) {
        let code = 0;
        for (const item of diffs.asArray()) {
          const v = dict.context.lookup(item);
          if (v instanceof PDFNumber) code = v.asNumber();
          else if (v instanceof PDFName) {
            const uni = glyphNameToUnicode(v.decodeText());
            if (uni) this.simple.set(code, uni); else this.simple.delete(code);
            code++;
          }
        }
      }
      if (this.isType3) {
        const fm = dict.lookup(N('FontMatrix'));
        this.fontMatrixScale = fm instanceof PDFArray ? (numOf(fm.lookup(0)) ?? 0.001) * 1000 : 1;
      }
      const std = STD14[this.baseFont];
      this.standard = !(descriptor instanceof PDFDict && (descriptor.has(N('FontFile')) || descriptor.has(N('FontFile2')) || descriptor.has(N('FontFile3')))) && std ? std : null;
      if (this.standard) this.stdEmbedder = StandardFontEmbedder.for(StandardFonts[this.standard]);
    }
    this.descriptor = descriptor instanceof PDFDict ? descriptor : null;
    this.embedded = !!(this.descriptor && (this.descriptor.has(N('FontFile')) || this.descriptor.has(N('FontFile2')) || this.descriptor.has(N('FontFile3'))));
    this.ascent = (numOf(this.descriptor?.lookup(N('Ascent'))) || 800) / 1000;
    this.descent = (numOf(this.descriptor?.lookup(N('Descent'))) || -200) / 1000;
    if (this.ascent < 0.5 || this.ascent > 1.3) this.ascent = 0.8;
    if (this.descent > 0 || this.descent < -0.6) this.descent = -0.2;

    const tu = dict.lookup(N('ToUnicode'));
    if (tu instanceof PDFStream) {
      try { this.toUnicode = parseToUnicode(streamBytes(tu)); } catch { this.toUnicode = null; }
    }
    this.#buildReverse();

    const lower = this.baseFont.toLowerCase();
    const flags = numOf(this.descriptor?.lookup(N('Flags'))) ?? 0;
    this.style = {
      bold: /bold|black|heavy|semibold|demi/.test(lower) || (numOf(this.descriptor?.lookup(N('FontWeight'))) ?? 400) >= 600,
      italic: /italic|oblique/.test(lower) || !!(flags & 64),
      serif: /times|serif(?!.*sans)|georgia|garamond|cambria|book|roman|minion|palatino/.test(lower) && !/sans/.test(lower) || (!!(flags & 2) && !/sans|arial|helvet/.test(lower)),
      mono: /courier|mono|consol|code/.test(lower) || !!(flags & 1),
    };
  }

  #buildReverse() {
    const add = (code, uni) => {
      if (uni && [...uni].length === 1 && !this.reverse.has(uni) && this.#hasGlyph(code)) this.reverse.set(uni, code);
    };
    if (this.toUnicode) for (const [code, uni] of this.toUnicode) add(code, uni);
    if (this.simple && (!this.toUnicode || !this.subset)) for (const [code, uni] of this.simple) add(code, uni);
  }

  /** Whether the font program can draw this code (conservative for subsets). */
  #hasGlyph(code) {
    if (this.isType3) return false;
    if (this.isType0) return this.identity && code > 0;
    if (this.standard) {
      const uni = this.simple.get(code);
      return !!uni && this.stdEmbedder.encoding.canEncodeUnicodeCodePoint(uni.codePointAt(0));
    }
    if (!this.embedded) return true; // system font referenced by name: the viewer substitutes
    if (this.widths) {
      const w = this.widths[code - this.firstChar];
      if (this.subset && !(w > 0) && code !== 32) return false;
    }
    if (this.subset && this.toUnicode) return this.toUnicode.has(code);
    return true;
  }

  /** Width of a code in glyph space units (1/1000 em). */
  width(code) {
    if (this.isType0) return this.cidWidths.get(code) ?? this.dw;
    if (this.widths) {
      const w = this.widths[code - this.firstChar];
      if (w != null) return this.isType3 ? w * this.fontMatrixScale : w;
      return this.missingWidth;
    }
    if (this.stdEmbedder) {
      const uni = this.simple.get(code);
      if (uni) return this.stdEmbedder.widthOfTextAtSize(uni, 1000);
    }
    return this.missingWidth || 500;
  }

  /** Width of a space in glyph units (the font's own space if it has one). */
  spaceWidth() {
    const code = this.reverse.get(' ');
    if (code != null) return this.width(code) || 278;
    if (!this.isType0 && this.widths && this.widths[32 - this.firstChar] > 0) return this.widths[32 - this.firstChar];
    return 278;
  }

  /** Splits string bytes into glyphs: [{ code, uni, w, space }] */
  decode(bytes) {
    const out = [];
    const step = this.codeBytes;
    for (let i = 0; i + step <= bytes.length; i += step) {
      const code = step === 2 ? (bytes[i] << 8) | bytes[i + 1] : bytes[i];
      let uni = this.toUnicode?.get(code);
      if (uni == null && this.simple) uni = this.simple.get(code);
      if (uni == null) uni = '';
      out.push({ code, uni, w: this.width(code), space: step === 1 && code === 32 });
    }
    return out;
  }

  /** Encodes text in this font, or returns null with `missing` listing characters it cannot draw. */
  encode(text) {
    if (this.isType3 || (this.isType0 && !this.identity) || this.problems.length) return { bytes: null, missing: [...new Set(text)] };
    const out = [];
    const missing = [];
    for (const ch of text) {
      const code = this.reverse.get(ch) ?? (ch === ' ' ? this.reverse.get(' ') : undefined);
      if (code == null) { missing.push(ch); continue; }
      if (this.codeBytes === 2) out.push((code >> 8) & 0xff, code & 0xff);
      else out.push(code);
    }
    return missing.length ? { bytes: null, missing: [...new Set(missing)] } : { bytes: Uint8Array.from(out), missing: [] };
  }

  /** Closest standard font for text this font cannot draw. */
  fallbackStandard() {
    const { bold, italic, serif, mono } = this.style;
    if (mono) return bold ? (italic ? 'CourierBoldOblique' : 'CourierBold') : (italic ? 'CourierOblique' : 'Courier');
    if (serif) return bold ? (italic ? 'TimesRomanBoldItalic' : 'TimesRomanBold') : (italic ? 'TimesRomanItalic' : 'TimesRoman');
    return bold ? (italic ? 'HelveticaBoldOblique' : 'HelveticaBold') : (italic ? 'HelveticaOblique' : 'Helvetica');
  }

  /** CSS font for the on-screen editor. */
  cssFamily() {
    if (this.style.mono) return '"Courier New", Courier, monospace';
    if (this.style.serif) return '"Times New Roman", Times, serif';
    return 'Helvetica, Arial, sans-serif';
  }
}

/** Parses a CIDFont /W array into a Map cid → width. */
function parseW(w) {
  const map = new Map();
  if (!(w instanceof PDFArray)) return map;
  const ctx = w.context;
  const items = w.asArray().map((x) => ctx.lookup(x));
  for (let i = 0; i < items.length;) {
    const first = numOf(items[i]);
    const next = items[i + 1];
    if (next instanceof PDFArray) {
      next.asArray().forEach((x, k) => map.set(first + k, numOf(ctx.lookup(x)) ?? 0));
      i += 2;
    } else {
      const last = numOf(next);
      const width = numOf(items[i + 2]);
      if (first == null || last == null || width == null) break;
      for (let c = first; c <= last && c - first < 65536; c++) map.set(c, width);
      i += 3;
    }
  }
  return map;
}
