// Writes text edits back into the page's content streams.
// Text the original font can draw keeps that font (and its size, colour and spacing); other text is
// set in the closest standard font at the same position. Only the edited operators change.
import { PDFLib } from '../engine.js';
import { hexString, nameToken, num } from './lexer.js';
import { t } from '../i18n.js';

const { PDFName, PDFArray, StandardFonts } = PDFLib;
const N = (s) => PDFName.of(s);
const enc = new TextEncoder();

/**
 * edits: Map pageIndex → [{ line, text }] where line comes from analyzePage() on the same pdf-lib doc.
 * analyses: Map pageIndex → result of analyzePage(page)
 * Returns { fallbackLines } – number of lines that had to use a substitute font.
 */
export async function applyTextEdits(doc, analyses, edits) {
  const fallbackFonts = new Map(); // standard font key → PDFFont
  let fallbackLines = 0;

  for (const [pageIndex, list] of edits) {
    const page = doc.getPage(pageIndex);
    const analysis = analyses.get(pageIndex);
    const splices = new Map(); // stream index → [{ start, end, text }]
    const add = (si, start, end, text) => {
      if (!splices.has(si)) splices.set(si, []);
      splices.get(si).push({ start, end, text });
    };
    const pageFontKeys = new Map();

    for (const { line, text } of list) {
      const encoded = line.font.encode(text);
      const [first, ...rest] = line.runs;
      // Every run after the first becomes empty; the first one carries the whole new text.
      for (const r of rest) add(r.stream, ...emptyRange(r));
      if (!text) { add(first.stream, ...emptyRange(first)); continue; }

      if (encoded.bytes) {
        add(first.stream, ...replaceRange(first, encoded.bytes));
        continue;
      }
      // Characters the embedded font cannot draw are set in the closest standard font; everything
      // else keeps the original font. Spaces missing from a subset (common in browser-made PDFs)
      // become a gap of one space width, as the original layout did.
      const key = line.font.fallbackStandard();
      if (!fallbackFonts.has(key)) fallbackFonts.set(key, await doc.embedFont(StandardFonts[key]));
      const pdfFont = fallbackFonts.get(key);
      const canFallback = (ch) => { try { pdfFont.encodeText(ch); return true; } catch { return false; } };
      const segments = [];
      const bad = [];
      for (const ch of text) {
        let kind;
        if (line.font.encode(ch).bytes) kind = 'own';
        else if (ch === ' ') kind = 'gap';
        else if (canFallback(ch)) kind = 'fb';
        else { bad.push(ch); continue; }
        const last = segments.at(-1);
        if (last && last.kind === kind) last.text += ch; else segments.push({ kind, text: ch });
      }
      if (bad.length) throw new Error(t('te.cannotEncode', { chars: [...new Set(bad)].join(' '), text: line.text.slice(0, 40) }));
      const usesFallback = segments.some((seg) => seg.kind === 'fb');
      if (usesFallback && !pageFontKeys.has(key)) pageFontKeys.set(key, page.node.newFontDictionary(`JAPT${key}`, pdfFont.ref));
      const fbName = usesFallback ? nameToken(pageFontKeys.get(key).decodeText()) : '';
      const origName = nameToken(line.fontName);
      const size = num(first.size);
      const gap = Math.round(line.font.spaceWidth());
      const out = [];
      let arr = [];
      const flush = () => { if (arr.length) { out.push(`[${arr.join(' ')}] TJ`); arr = []; } };
      for (const seg of segments) {
        if (seg.kind === 'own') arr.push(hexString(line.font.encode(seg.text).bytes));
        else if (seg.kind === 'gap') arr.push(String(-gap * seg.text.length));
        else { flush(); out.push(`${fbName} ${size} Tf ${pdfFont.encodeText(seg.text).toString()} Tj ${origName} ${size} Tf`); }
      }
      flush();
      const pre = { "'": 'T* ', '"': `${num(first.op.args[0]?.v ?? 0)} Tw ${num(first.op.args[1]?.v ?? 0)} Tc T* ` }[first.op.op] || '';
      add(first.stream, first.op.start, first.op.end, pre + out.join(' '));
      if (!usesFallback) continue;
      fallbackLines++;
    }

    commitSplices(doc, page, analysis, splices);
  }
  return { fallbackLines };
}

/**
 * Applies byte-range replacements to a page's content streams and stores the changed streams.
 * splices: Map stream index → [{ start, end, text }]
 */
export function commitSplices(doc, page, analysis, splices) {
  for (const [si, list] of splices) {
    const stream = analysis.streams[si];
    list.sort((a, b) => b.start - a.start); // from the end, so earlier offsets stay valid
    let bytes = stream.bytes;
    for (const s of list) {
      const ins = enc.encode(s.text);
      const next = new Uint8Array(bytes.length - (s.end - s.start) + ins.length);
      next.set(bytes.subarray(0, s.start), 0);
      next.set(ins, s.start);
      next.set(bytes.subarray(s.end), s.start + ins.length);
      bytes = next;
    }
    const ref = doc.context.register(doc.context.flateStream(bytes));
    // pdf-lib may have wrapped /Contents into an array meanwhile (adding resources normalizes the
    // page), so find the original stream where it is now.
    const contents = page.node.context.lookup(page.node.get(N('Contents')));
    if (contents instanceof PDFArray) {
      const idx = contents.asArray().findIndex((item) => page.node.context.lookup(item) === stream.source);
      if (idx < 0) throw new Error('content stream moved');
      contents.set(idx, ref);
    } else {
      page.node.set(N('Contents'), ref);
    }
  }
}

/** Byte range and replacement that put `bytes` in place of the run's text operand(s). */
function replaceRange(run, bytes) {
  const o = run.op;
  if (o.op === 'TJ') { const arr = o.args[0]; return [arr.start, arr.end, `[${hexString(bytes)}]`]; }
  const s = o.op === '"' ? o.args[2] : o.args[0];
  return [s.start, s.end, hexString(bytes)];
}

/** Byte range and replacement that leave the run's operator in place but show nothing. */
function emptyRange(run) {
  const o = run.op;
  if (o.op === 'TJ') { const arr = o.args[0]; return [arr.start, arr.end, '[]']; }
  const s = o.op === '"' ? o.args[2] : o.args[0];
  return [s.start, s.end, '<>'];
}
