// Edits behind the context menu: text markup annotations, deleting part of the text,
// replacing and deleting images. All work on a pdf-lib document and a page analysis.
import { PDFLib } from '../engine.js';
import { charsInRect } from './layout.js';
import { applyTextEdits, commitSplices } from './apply.js';
import { nameToken, num } from './lexer.js';

const { PDFString } = PDFLib;

const MARKUP = {
  highlight: { subtype: 'Highlight', color: [1, 0.86, 0.2] },
  underline: { subtype: 'Underline', color: [0.16, 0.45, 0.95] },
  strikeout: { subtype: 'StrikeOut', color: [0.85, 0.15, 0.15] },
};

/**
 * Adds a text markup annotation (highlight, underline, strike-out) over user-space rectangles,
 * with an appearance stream so every viewer shows it the same way (ISO 32000-2 §12.5.6.10).
 */
export function addMarkup(doc, pageIndex, kind, rects) {
  const page = doc.getPage(pageIndex);
  const { subtype, color } = MARKUP[kind];
  const ctx = doc.context;
  const x1 = Math.min(...rects.map((r) => r[0])), y1 = Math.min(...rects.map((r) => r[1]));
  const x2 = Math.max(...rects.map((r) => r[2])), y2 = Math.max(...rects.map((r) => r[3]));
  const quads = rects.flatMap(([a, b, c, d]) => [a, d, c, d, a, b, c, b]); // TL TR BL BR, as Acrobat writes them
  const [r, g, bl] = color.map(num);
  let ops = `${r} ${g} ${bl} rg ${r} ${g} ${bl} RG `;
  for (const [a, b, c, d] of rects) {
    const h = d - b;
    if (kind === 'highlight') ops += `${num(a)} ${num(b)} ${num(c - a)} ${num(h)} re f `;
    else {
      const y = kind === 'underline' ? b + h * 0.08 : b + h * 0.45;
      ops += `${num(Math.max(0.5, h * 0.07))} w ${num(a)} ${num(y)} m ${num(c)} ${num(y)} l S `;
    }
  }
  const ap = ctx.flateStream(kind === 'highlight' ? `/GS0 gs ${ops}` : ops, {
    Type: 'XObject', Subtype: 'Form', BBox: [x1, y1, x2, y2],
    Resources: kind === 'highlight' ? { ExtGState: { GS0: { BM: 'Multiply', CA: 1, ca: 1 } } } : {},
  });
  const annot = ctx.obj({
    Type: 'Annot', Subtype: subtype, Rect: [x1, y1, x2, y2], QuadPoints: quads, C: color,
    F: 4, CA: 1, P: page.ref, AP: { N: ctx.register(ap) },
    NM: PDFString.of(`japt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`),
    M: PDFString.fromDate(new Date()),
  });
  page.node.addAnnot(ctx.register(annot));
}

/**
 * Deletes the characters inside the given rectangles from the page's text lines.
 * Returns the number of lines changed.
 */
export async function deleteTextInRects(doc, analysis, pageIndex, rects) {
  const edits = [];
  for (const line of analysis.lines) {
    if (!line.editable) continue;
    const hit = new Set(rects.flatMap((rect) => charsInRect(line, rect)));
    if (!hit.size) continue;
    let text = line.chars.filter((_, i) => !hit.has(i)).map((c) => c.ch).join('');
    text = text.replace(/ {2,}/g, ' ');
    if (!text.trim()) text = '';
    edits.push({ line, text });
  }
  if (edits.length) await applyTextEdits(doc, new Map([[pageIndex, analysis]]), new Map([[pageIndex, edits]]));
  return edits.length;
}

/** Image under a user-space point (topmost first), or null. */
export function imageAt(analysis, x, y) {
  for (let i = analysis.images.length - 1; i >= 0; i--) {
    const im = analysis.images[i];
    const [a, b, c, d] = im.bbox;
    if (x >= a && x <= c && y >= b && y <= d && (c - a) > 2 && (d - b) > 2) return im;
  }
  return null;
}

/** Text line under a user-space point, or null. */
export function lineAt(analysis, x, y) {
  return analysis.lines.find((l) => l.editable && x >= l.bbox[0] && x <= l.bbox[2] && y >= l.bbox[1] && y <= l.bbox[3]) || null;
}

/** Removes an image from the page (its drawing operator; shared image data stays for other uses). */
export function deleteImage(doc, analysis, pageIndex, image) {
  commitSplices(doc, doc.getPage(pageIndex), analysis, new Map([[image.stream, [{ start: image.op.start, end: image.op.end, text: '' }]]]));
}

/**
 * Draws a new picture in place of an image, fitted into the same box with its aspect ratio kept.
 * picture: { kind: 'png'|'jpg', bytes }
 */
export async function replaceImage(doc, analysis, pageIndex, image, picture) {
  const page = doc.getPage(pageIndex);
  const embedded = picture.kind === 'png' ? await doc.embedPng(picture.bytes) : await doc.embedJpg(picture.bytes);
  const key = page.node.newXObject('JAPTImg', embedded.ref);
  const boxW = Math.hypot(image.ctm[0], image.ctm[1]) || 1;
  const boxH = Math.hypot(image.ctm[2], image.ctm[3]) || 1;
  const ratio = (embedded.width / embedded.height) / (boxW / boxH);
  let sx = 1, sy = 1, tx = 0, ty = 0;
  if (ratio > 1) { sy = 1 / ratio; ty = (1 - sy) / 2; } else { sx = ratio; tx = (1 - sx) / 2; }
  const snippet = `q ${num(sx)} 0 0 ${num(sy)} ${num(tx)} ${num(ty)} cm ${nameToken(key.decodeText())} Do Q`;
  commitSplices(doc, page, analysis, new Map([[image.stream, [{ start: image.op.start, end: image.op.end, text: snippet }]]]));
}

