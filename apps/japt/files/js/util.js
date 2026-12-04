// Small helpers for DOM, files, page ranges and ZIP – no external dependencies.
import { ICONS } from './icons.js';
import { t } from './i18n.js';

/** Creates an element: el('button.btn.primary', { onclick }, 'Text', child) */
export function el(spec, attrs = {}, ...children) {
  const [tag, ...classes] = spec.split('.');
  const node = document.createElement(tag || 'div');
  if (classes.length) node.className = classes.join(' ');
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') {
      for (const [sk, sv] of Object.entries(v)) {
        if (sk.startsWith('--')) node.style.setProperty(sk, sv);
        else node.style[sk] = sv;
      }
    }
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else if (k === 'html') node.innerHTML = v;
    else if (k in node && typeof v !== 'string') node[k] = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
}

/** Inline SVG of a Lucide icon. */
export function icon(name, size = 18, extraClass = '') {
  const span = document.createElement('span');
  span.className = `icon ${extraClass}`.trim();
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>`;
  return span;
}

/** Icon button with tooltip and accessible name. */
export function iconButton(name, label, onclick, opts = {}) {
  const b = el('button.icon-btn', { type: 'button', title: label, 'aria-label': label, onclick, ...opts.attrs });
  if (opts.className) b.classList.add(...opts.className.split(' '));
  b.append(icon(name, opts.size || 18));
  return b;
}

export function clear(node) { while (node.firstChild) node.firstChild.remove(); return node; }

export function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  const units = ['KB', 'MB', 'GB'];
  let i = -1;
  do { n /= 1024; i++; } while (n >= 1024 && i < units.length - 1);
  return `${n.toLocaleString(undefined, { maximumFractionDigits: n < 10 ? 1 : 0 })} ${units[i]}`;
}

export function baseName(name) { return name.replace(/\.[^.]+$/, ''); }

/** Reads a file as Uint8Array. */
export async function readFileBytes(file) { return new Uint8Array(await file.arrayBuffer()); }

/** Starts a download in the browser (local only, no upload). */
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: filename, style: { display: 'none' } });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function downloadBytes(bytes, filename, type = 'application/pdf') {
  downloadBlob(new Blob([bytes], { type }), filename);
}

/** Opens the file dialog and returns the chosen files. */
export function pickFiles({ accept = 'application/pdf,.pdf', multiple = false } = {}) {
  return new Promise((resolve) => {
    const input = el('input', { type: 'file', accept, multiple, style: { display: 'none' } });
    input.addEventListener('change', () => { resolve([...input.files]); input.remove(); });
    input.addEventListener('cancel', () => { resolve([]); input.remove(); });
    document.body.append(input);
    input.click();
  });
}

/**
 * Turns "1-3, 5, 8-" into a sorted list of 0-based page indices.
 * Empty text = all pages. Throws an error with a readable message.
 */
export function parsePageRanges(text, pageCount, { keepOrder = false } = {}) {
  const groups = parseRangeGroups(text, pageCount);
  const flat = groups.flat();
  if (keepOrder) return flat;
  return [...new Set(flat)].sort((a, b) => a - b);
}

/** Like parsePageRanges, but one list per comma group ("1-3, 4-6" → [[0,1,2],[3,4,5]]). */
export function parseRangeGroups(text, pageCount) {
  const src = (text || '').trim();
  if (!src) return [Array.from({ length: pageCount }, (_, i) => i)];
  const groups = [];
  for (const raw of src.split(/[,;]/)) {
    const part = raw.trim();
    if (!part) continue;
    const m = part.match(/^(\d*)\s*[-–]\s*(\d*)$/);
    let from, to;
    if (m) {
      from = m[1] ? parseInt(m[1], 10) : 1;
      to = m[2] ? parseInt(m[2], 10) : pageCount;
    } else if (/^\d+$/.test(part)) {
      from = to = parseInt(part, 10);
    } else {
      throw new Error(t('err.range', { part }));
    }
    if (from < 1 || to < 1 || from > pageCount || to > pageCount) {
      throw new Error(t('err.rangeBounds', { part, n: pageCount }));
    }
    const g = [];
    if (from <= to) for (let i = from; i <= to; i++) g.push(i - 1);
    else for (let i = from; i >= to; i--) g.push(i - 1);
    groups.push(g);
  }
  if (!groups.length) throw new Error(t('err.rangeEmpty'));
  return groups;
}

/* ---------- ZIP (method "stored", no compression) ---------- */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Builds a ZIP file from [{ name, bytes }]. PDFs/JPEGs are already compressed, hence "stored". */
export function makeZip(files) {
  const enc = new TextEncoder();
  const chunks = [];
  const central = [];
  let offset = 0;
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  for (const f of files) {
    const name = enc.encode(f.name);
    const data = f.bytes instanceof Uint8Array ? f.bytes : new Uint8Array(f.bytes);
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // UTF-8 file names
    local.setUint16(8, 0, true);
    local.setUint16(10, dosTime, true);
    local.setUint16(12, dosDate, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true);
    local.setUint16(28, 0, true);
    chunks.push(new Uint8Array(local.buffer), name, data);
    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true);
    cd.setUint16(4, 20, true);
    cd.setUint16(6, 20, true);
    cd.setUint16(8, 0x0800, true);
    cd.setUint16(10, 0, true);
    cd.setUint16(12, dosTime, true);
    cd.setUint16(14, dosDate, true);
    cd.setUint32(16, crc, true);
    cd.setUint32(20, data.length, true);
    cd.setUint32(24, data.length, true);
    cd.setUint16(28, name.length, true);
    cd.setUint32(42, offset, true);
    central.push(new Uint8Array(cd.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((s, c) => s + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
}

/* ---------- Feedback ---------- */

export function toast(message, kind = 'info', ms = 4000) {
  let host = document.getElementById('toasts');
  const node = el(`div.toast.${kind}`, { role: kind === 'error' ? 'alert' : 'status' },
    icon(kind === 'error' ? 'circle-alert' : 'check', 18), el('span', {}, message));
  host.append(node);
  setTimeout(() => { node.classList.add('leaving'); setTimeout(() => node.remove(), 300); }, ms);
}

/** Modal dialog. Returns a promise with the value of the chosen action. */
export function modal({ title, body, actions = [], wide = false, onOpen }) {
  return new Promise((resolve) => {
    const dlg = el('dialog.modal' + (wide ? '.wide' : ''), { 'aria-label': title });
    const close = (value) => { dlg.close(); dlg.remove(); resolve(value); };
    const footer = el('div.modal-actions');
    for (const a of actions) {
      footer.append(el(`button.btn${a.primary ? '.primary' : ''}${a.danger ? '.danger' : ''}`, {
        type: 'button',
        onclick: async () => {
          if (a.value === undefined && a.onClick) { const v = await a.onClick(); if (v !== false) close(v); return; }
          if (a.onClick) { const v = await a.onClick(); if (v === false) return; }
          close(a.value);
        },
      }, a.label));
    }
    dlg.append(
      el('div.modal-head', {}, el('h2', {}, title), iconButton('x', t('close'), () => close(undefined))),
      el('div.modal-body', {}, body),
      footer,
    );
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(undefined); });
    document.body.append(dlg);
    dlg.showModal();
    onOpen?.(dlg);
  });
}

/** Waits one frame so progress indicators get painted. */
export const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

export function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

/** Hex colour (#rrggbb) → {r,g,b} in the range 0..1 */
export function hexToRgb01(hex) {
  const m = hex.replace('#', '').match(/^([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!m) return { r: 0, g: 0, b: 0 };
  return { r: parseInt(m[1], 16) / 255, g: parseInt(m[2], 16) / 255, b: parseInt(m[3], 16) / 255 };
}

/** Canvas → Uint8Array (PNG or JPEG) */
export function canvasToBytes(canvas, type = 'image/png', quality = 0.85) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(async (blob) => {
      if (!blob) return reject(new Error('canvas.toBlob'));
      resolve(new Uint8Array(await blob.arrayBuffer()));
    }, type, quality);
  });
}
