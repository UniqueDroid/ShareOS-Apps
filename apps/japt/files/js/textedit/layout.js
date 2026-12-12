// Walks a page's content streams like a renderer (text and graphics state only) and returns the
// text runs with their position, font and source operator – grouped into editable lines.
import { PDFLib } from '../engine.js';
import { lexContent } from './lexer.js';
import { FontInfo, streamBytes } from './fonts.js';

const { PDFName, PDFDict, PDFArray, PDFStream } = PDFLib;
const N = (s) => PDFName.of(s);

const mul = (m, n) => [
  m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3],
  m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3],
  m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5],
];
const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const invert = (m) => {
  const det = m[0] * m[3] - m[1] * m[2] || 1e-9;
  return [m[3] / det, -m[1] / det, -m[2] / det, m[0] / det, (m[2] * m[5] - m[3] * m[4]) / det, (m[1] * m[4] - m[0] * m[5]) / det];
};
const I = [1, 0, 0, 1, 0, 0];

/** Inherited page attribute (Resources can sit on a parent /Pages node). */
function inherited(node, key) {
  let n = node;
  for (let depth = 0; n && depth < 32; depth++) {
    const v = n.lookup(N(key));
    if (v) return v;
    n = n.lookup(N('Parent'));
  }
  return undefined;
}

/** The page's content streams: [{ bytes, source }] – source is the stream object, to find and replace it later. */
export function pageStreams(page) {
  const node = page.node;
  const raw = node.get(N('Contents'));
  const contents = node.context.lookup(raw);
  const out = [];
  if (contents instanceof PDFStream) out.push({ bytes: streamBytes(contents), source: contents });
  else if (contents instanceof PDFArray) {
    contents.asArray().forEach((item) => {
      const s = node.context.lookup(item);
      if (s instanceof PDFStream) out.push({ bytes: streamBytes(s), source: s });
    });
  }
  return out;
}

const cssColor = (fill) => {
  const c = fill.comps;
  const to255 = (v) => Math.round(Math.max(0, Math.min(1, v)) * 255);
  if (c.length === 1) { const g = to255(c[0]); return `rgb(${g},${g},${g})`; }
  if (c.length === 3) return `rgb(${to255(c[0])},${to255(c[1])},${to255(c[2])})`;
  if (c.length === 4) {
    const k = c[3];
    return `rgb(${to255((1 - c[0]) * (1 - k))},${to255((1 - c[1]) * (1 - k))},${to255((1 - c[2]) * (1 - k))})`;
  }
  return 'rgb(0,0,0)';
};

/**
 * Analyses one page. Returns { streams, lines, skippedForms } where each line has:
 *   runs, text, font, size, matrix (text→user space at line start), bbox [x1,y1,x2,y2] in user space,
 *   color (CSS), fontSizeUser (glyph height in user space), editable, reason
 */
export function analyzePage(page) {
  const resources = inherited(page.node, 'Resources');
  const fontDict = resources instanceof PDFDict ? resources.lookup(N('Font')) : null;
  const fontCache = new Map();
  const getFont = (name) => {
    if (fontCache.has(name)) return fontCache.get(name);
    let info = null;
    const d = fontDict instanceof PDFDict ? fontDict.lookup(N(name)) : null;
    if (d instanceof PDFDict) {
      try { info = new FontInfo(d, name); } catch (e) { console.warn('font', name, e); }
    }
    fontCache.set(name, info);
    return info;
  };

  const streams = pageStreams(page).map((s) => ({ ...s, ops: lexContent(s.bytes) }));
  const runs = [];
  const images = [];
  let skippedForms = 0;
  let gs = { ctm: I, fill: { comps: [0] } };
  const stack = [];
  let ts = { font: null, fontName: null, size: 0, Tc: 0, Tw: 0, Th: 1, TL: 0, Ts: 0, Tr: 0 };
  let Tm = I, Tlm = I, bt = 0;
  const xobjects = resources instanceof PDFDict ? resources.lookup(N('XObject')) : null;

  const nums = (args) => args.map((a) => (a.t === 'num' ? a.v : 0));

  const show = (stream, opIndex, op, strArg, extraArr) => {
    const font = ts.font;
    if (!font) return;
    const start = Tm;
    let adv = 0;
    let text = '';
    const pieces = extraArr || [strArg];
    const chars = []; // { ch, x0, x1 } in text space, relative to the run start
    for (const piece of pieces) {
      if (piece.t === 'num') { adv -= (piece.v / 1000) * ts.size * ts.Th; continue; }
      if (piece.t !== 'str') continue;
      for (const g of font.decode(piece.bytes)) {
        text += g.uni;
        const x0 = adv;
        adv += ((g.w / 1000) * ts.size + ts.Tc + (g.space ? ts.Tw : 0)) * ts.Th;
        for (const ch of g.uni) chars.push({ ch, x0, x1: adv });
      }
    }
    Tm = mul([1, 0, 0, 1, adv, 0], Tm);
    const m = mul(start, gs.ctm);
    runs.push({
      stream, opIndex, op, font, fontName: ts.fontName, size: ts.size, Tc: ts.Tc, Th: ts.Th, Ts: ts.Ts, Tr: ts.Tr,
      matrix: m, adv, text, chars, bt, color: cssColor(gs.fill),
    });
  };

  streams.forEach((stream, si) => {
    stream.ops.forEach((o, oi) => {
      const a = o.args;
      switch (o.op) {
        case 'q': stack.push({ gs: { ...gs }, ts: { ...ts } }); break;
        case 'Q': { const s = stack.pop(); if (s) { gs = s.gs; ts = { ...ts, ...s.ts }; } break; }
        case 'cm': gs = { ...gs, ctm: mul(nums(a), gs.ctm) }; break;
        case 'g': gs = { ...gs, fill: { comps: nums(a) } }; break;
        case 'rg': gs = { ...gs, fill: { comps: nums(a) } }; break;
        case 'k': gs = { ...gs, fill: { comps: nums(a) } }; break;
        case 'sc': case 'scn': { const c = a.filter((x) => x.t === 'num').map((x) => x.v); if (c.length) gs = { ...gs, fill: { comps: c } }; break; }
        case 'cs': gs = { ...gs, fill: { comps: [0] } }; break;
        case 'BT': Tm = I; Tlm = I; bt++; break;
        case 'ET': break;
        case 'Tf': ts.fontName = a[0]?.v; ts.size = a[1]?.v ?? ts.size; ts.font = getFont(ts.fontName); break;
        case 'Tc': ts.Tc = a[0]?.v ?? 0; break;
        case 'Tw': ts.Tw = a[0]?.v ?? 0; break;
        case 'Tz': ts.Th = (a[0]?.v ?? 100) / 100; break;
        case 'TL': ts.TL = a[0]?.v ?? 0; break;
        case 'Ts': ts.Ts = a[0]?.v ?? 0; break;
        case 'Tr': ts.Tr = a[0]?.v ?? 0; break;
        case 'Td': Tlm = mul([1, 0, 0, 1, a[0]?.v ?? 0, a[1]?.v ?? 0], Tlm); Tm = Tlm; break;
        case 'TD': ts.TL = -(a[1]?.v ?? 0); Tlm = mul([1, 0, 0, 1, a[0]?.v ?? 0, a[1]?.v ?? 0], Tlm); Tm = Tlm; break;
        case 'Tm': Tlm = nums(a).slice(0, 6); Tm = Tlm; break;
        case 'T*': Tlm = mul([1, 0, 0, 1, 0, -ts.TL], Tlm); Tm = Tlm; break;
        case 'Tj': if (a[0]?.t === 'str') show(si, oi, o, a[0]); break;
        case 'TJ': if (a[0]?.t === 'arr') show(si, oi, o, null, a[0].items); break;
        case "'": Tlm = mul([1, 0, 0, 1, 0, -ts.TL], Tlm); Tm = Tlm; if (a[0]?.t === 'str') show(si, oi, o, a[0]); break;
        case '"': ts.Tw = a[0]?.v ?? ts.Tw; ts.Tc = a[1]?.v ?? ts.Tc; Tlm = mul([1, 0, 0, 1, 0, -ts.TL], Tlm); Tm = Tlm; if (a[2]?.t === 'str') show(si, oi, o, a[2]); break;
        case 'Do': {
          const x = xobjects instanceof PDFDict && a[0]?.t === 'name' ? xobjects.lookup(N(a[0].v)) : null;
          const sub = x instanceof PDFStream ? x.dict.lookup(N('Subtype'))?.decodeText?.() : null;
          if (sub === 'Form') skippedForms++;
          if (sub === 'Image') images.push(imageEntry(si, oi, o, gs.ctm, 'xobject', a[0].v));
          break;
        }
        case 'BI': images.push(imageEntry(si, oi, o, gs.ctm, 'inline')); break;
        default: break;
      }
    });
  });

  return { streams, lines: groupLines(runs), images, skippedForms };
}

function imageEntry(stream, opIndex, op, ctm, kind, name) {
  const pts = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => apply(ctm, x, y));
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return { stream, opIndex, op, kind, name, ctm, bbox: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
}

/** Joins neighbouring runs on the same baseline, in the same font, size and colour into lines. */
function groupLines(runs) {
  const lines = [];
  let cur = null;
  for (const r of runs) {
    if (!r.text && r.adv === 0) continue;
    if (cur && canJoin(cur, r)) {
      const inv = invert(cur.matrix);
      const [x] = apply(inv, ...apply(r.matrix, 0, 0));
      const gap = x - cur.end;
      if (gap > 0.15 * cur.size * cur.Th && !/\s$/.test(cur.text) && !/^\s/.test(r.text)) {
        cur.text += ' ';
        cur.chars.push({ ch: ' ', x0: cur.end, x1: x, synthetic: true });
      }
      cur.text += r.text;
      for (const c of r.chars) cur.chars.push({ ch: c.ch, x0: x + c.x0, x1: x + c.x1 });
      cur.runs.push(r);
      cur.end = x + r.adv;
      continue;
    }
    cur = { runs: [r], text: r.text, chars: r.chars.map((c) => ({ ...c })), font: r.font, fontName: r.fontName, size: r.size, Th: r.Th, Ts: r.Ts, matrix: r.matrix, end: r.adv, color: r.color, Tr: r.Tr, bt: r.bt, stream: r.stream };
    lines.push(cur);
  }
  return lines.map((l, id) => finishLine(l, id)).filter((l) => l.text.trim());
}

function canJoin(cur, r) {
  if (r.bt !== cur.bt || r.stream !== cur.stream || r.fontName !== cur.fontName || r.size !== cur.size || r.color !== cur.color || r.Tr !== cur.Tr) return false;
  const a = cur.matrix, b = r.matrix;
  const same = (p, q) => Math.abs(p - q) <= 1e-3 * Math.max(1, Math.abs(p), Math.abs(q));
  if (!same(a[0], b[0]) || !same(a[1], b[1]) || !same(a[2], b[2]) || !same(a[3], b[3])) return false;
  const [x, y] = apply(invert(a), ...apply(b, 0, 0));
  const em = Math.abs(cur.size) || 1;
  return Math.abs(y) < 0.1 * em && x > cur.end - 0.5 * em && x < cur.end + 1.2 * em;
}

function finishLine(l, id) {
  const f = l.font;
  const yTop = (f.ascent * l.size) + l.Ts;
  const yBot = (f.descent * l.size) + l.Ts;
  const corners = [[0, yBot], [l.end, yBot], [0, yTop], [l.end, yTop]].map(([x, y]) => apply(l.matrix, x, y));
  const xs = corners.map((c) => c[0]), ys = corners.map((c) => c[1]);
  const fontSizeUser = Math.hypot(l.matrix[2], l.matrix[3]) * Math.abs(l.size);
  const rotation = Math.atan2(l.matrix[1], l.matrix[0]) * 180 / Math.PI;
  let reason = null;
  if (l.Tr === 3 || l.Tr === 7) reason = 'invisible';
  else if (f.problems.includes('vertical')) reason = 'vertical';
  return {
    id, runs: l.runs, text: l.text, chars: l.chars, font: f, fontName: l.fontName, size: l.size, matrix: l.matrix, color: l.color,
    bbox: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
    origin: apply(l.matrix, 0, l.Ts), fontSizeUser, rotation, width: l.end,
    editable: !reason, reason, Ts: l.Ts,
  };
}

/** Indices of the line's characters whose middle lies inside a user-space rectangle. */
export function charsInRect(line, [x1, y1, x2, y2]) {
  const inv = invert(line.matrix);
  const pts = [[x1, y1], [x2, y1], [x1, y2], [x2, y2]].map(([x, y]) => apply(inv, x, y));
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const lo = Math.min(...xs), hi = Math.max(...xs), ylo = Math.min(...ys), yhi = Math.max(...ys);
  const top = line.font.ascent * line.size + line.Ts, bottom = line.font.descent * line.size + line.Ts;
  if (yhi < bottom || ylo > top) return [];
  const out = [];
  line.chars.forEach((c, i) => { const mid = (c.x0 + c.x1) / 2; if (mid >= lo && mid <= hi) out.push(i); });
  return out;
}
