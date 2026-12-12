// Right-click menu on document pages: actions for selected text, a line of text, an image or the page.
import { el, icon, toast, pickFiles, downloadBlob, baseName } from './util.js';
import { t } from './i18n.js';
import { PDFLib, savePdfLib, renderPageCanvas, imageForEmbedding } from './engine.js';
import { analyzePage } from './textedit/layout.js';
import { addMarkup, deleteTextInRects, imageAt, lineAt, deleteImage, replaceImage } from './textedit/page-actions.js';
import { reportError } from './tools/common.js';

/** Installs the menu on one open document (entry = { doc, viewer }). */
export function installContextMenu(app, entry) {
  const root = entry.viewer.root;
  root.addEventListener('contextmenu', (e) => {
    // Keyboard (Shift+F10 / menu key) on the focused viewer has no page target: use the current page.
    const target = e.target.closest?.('.page') || (e.target === root ? entry.viewer.pages[entry.viewer.currentPage - 1]?.wrap : null);
    if (!target && !hasSelectionIn(root)) return;
    e.preventDefault();
    openFor(app, entry, e, target).catch((err) => reportError(err));
  });
}

function hasSelectionIn(root) {
  const sel = window.getSelection();
  return sel && !sel.isCollapsed && sel.rangeCount && root.contains(sel.getRangeAt(0).commonAncestorContainer);
}

/** pdf.js viewport at scale 1 for converting between page fractions and PDF user space. */
async function pageViewport(entry, pageIndex) {
  const page = await entry.doc.pdf.getPage(pageIndex + 1);
  return page.getViewport({ scale: 1, rotation: page.rotate });
}

/** Converts a client rectangle on a page wrapper to a user-space rectangle [x1, y1, x2, y2]. */
function clientRectToPdf(rect, wrapRect, vp, shrinkY = 0) {
  const fx1 = (rect.left - wrapRect.left) / wrapRect.width, fx2 = (rect.right - wrapRect.left) / wrapRect.width;
  let fy1 = (rect.top - wrapRect.top) / wrapRect.height, fy2 = (rect.bottom - wrapRect.top) / wrapRect.height;
  if (shrinkY) { const m = (fy1 + fy2) / 2, h = (fy2 - fy1) * (1 - shrinkY) / 2; fy1 = m - h; fy2 = m + h; }
  const [ax, ay] = vp.convertToPdfPoint(fx1 * vp.width, fy1 * vp.height);
  const [bx, by] = vp.convertToPdfPoint(fx2 * vp.width, fy2 * vp.height);
  return [Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by)];
}

/** Selected text grouped by page: Map pageIndex → { rects (client), text } */
function selectionByPage(entry) {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
  const range = sel.getRangeAt(0);
  if (!entry.viewer.root.contains(range.commonAncestorContainer)) return null;
  const pages = new Map();
  const seen = new Set();
  for (const r of range.getClientRects()) {
    if (r.width < 1 || r.height < 1) continue;
    const key = `${Math.round(r.left)}:${Math.round(r.top)}:${Math.round(r.width)}:${Math.round(r.height)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const p = entry.viewer.pages.find((pg) => { const w = pg.wrap.getBoundingClientRect(); return cx >= w.left && cx <= w.right && cy >= w.top && cy <= w.bottom; });
    if (!p) continue;
    if (!pages.has(p.index)) pages.set(p.index, []);
    pages.get(p.index).push(r);
  }
  return pages.size ? { pages, text: sel.toString() } : null;
}

async function openFor(app, entry, e, pageWrap) {
  const viewer = entry.viewer;
  const doc = entry.doc;
  const selection = selectionByPage(entry);
  let pageIndex = pageWrap ? +pageWrap.dataset.index : selection ? [...selection.pages.keys()][0] : viewer.currentPage - 1;
  const wrap = viewer.pages[pageIndex].wrap;
  const wr = wrap.getBoundingClientRect();
  // Keyboard-opened menus have no pointer position: use the selection or the page centre.
  let cx = e.clientX, cy = e.clientY;
  if (!cx && !cy) {
    const first = selection?.pages.get(pageIndex)?.[0];
    cx = first ? first.left : wr.left + wr.width / 2;
    cy = first ? first.bottom : Math.min(window.innerHeight / 2, wr.top + wr.height / 2);
  }
  const fx = Math.min(1, Math.max(0, (cx - wr.left) / wr.width));
  const fy = Math.min(1, Math.max(0, (cy - wr.top) / wr.height));
  const vp = await pageViewport(entry, pageIndex);
  const [px, py] = vp.convertToPdfPoint(fx * vp.width, fy * vp.height);

  // What is under the pointer (only when the document can be edited)
  let editable = true, reason = '';
  let line = null, image = null;
  try {
    const lib = await doc.openLib();
    const analysis = analyzePage(lib.getPage(pageIndex));
    image = imageAt(analysis, px, py);
    line = lineAt(analysis, px, py);
  } catch (err) {
    editable = false;
    reason = err?.code === 'RESTRICTED' ? t('err.restricted') : t('te.cannotOpen');
  }

  const name = baseName(doc.name);
  const items = [];
  const edit = (label, iconName, run, opts = {}) => items.push({ label, icon: iconName, run, disabled: !editable || opts.disabled, title: !editable ? reason : opts.title });
  const plain = (label, iconName, run, opts = {}) => items.push({ label, icon: iconName, run, ...opts });
  const sep = () => { if (items.length && items.at(-1) !== 'sep') items.push('sep'); };

  /** Runs a change on a fresh pdf-lib copy of the document and applies it as one undo step. */
  const change = (label, fn) => app.busy(t('busy.working'), async () => {
    try {
      const lib = await doc.openLib();
      const result = await fn(lib);
      if (result === false) return;
      await app.applyResult(entry, await savePdfLib(lib), label);
    } catch (err) { reportError(err); }
  });

  if (selection) {
    const sel = selection;
    const pdfRects = async (shrink) => {
      const out = new Map();
      for (const [pi, rects] of sel.pages) {
        const v = await pageViewport(entry, pi);
        const w = viewer.pages[pi].wrap.getBoundingClientRect();
        out.set(pi, rects.map((r) => clientRectToPdf(r, w, v, shrink)));
      }
      return out;
    };
    plain(t('cm.copy'), 'copy', () => copyText(sel.text), { key: 'Strg C' });
    plain(t('cm.search'), 'search', () => { app.toggleSearch(entry, true); entry.searchbar.input.value = sel.text.trim().slice(0, 80); entry.searchbar.input.dispatchEvent(new Event('input')); });
    sep();
    edit(t('cm.highlight'), 'highlighter', async () => { const r = await pdfRects(0); await change(t('cm.highlight'), (lib) => { for (const [pi, rs] of r) addMarkup(lib, pi, 'highlight', rs); }); });
    edit(t('cm.underline'), 'underline', async () => { const r = await pdfRects(0); await change(t('cm.underline'), (lib) => { for (const [pi, rs] of r) addMarkup(lib, pi, 'underline', rs); }); });
    edit(t('cm.strikeout'), 'strikethrough', async () => { const r = await pdfRects(0); await change(t('cm.strikeout'), (lib) => { for (const [pi, rs] of r) addMarkup(lib, pi, 'strikeout', rs); }); });
    sep();
    if (line) edit(t('cm.editText'), 'text-cursor-input', () => app.runTool('edit-text', { focus: { page: pageIndex, x: px, y: py } }));
    edit(t('cm.deleteText'), 'eraser', async () => {
      const r = await pdfRects(0.6);
      await change(t('cm.deleteText'), async (lib) => {
        let n = 0;
        for (const [pi, rs] of r) n += await deleteTextInRects(lib, analyzePage(lib.getPage(pi)), pi, rs);
        if (!n) { toast(t('cm.nothingDeleted')); return false; }
        return true;
      });
    });
    edit(t('cm.redact'), 'square-dashed', async () => {
      const rects = [];
      for (const [pi, rs] of sel.pages) {
        const w = viewer.pages[pi].wrap.getBoundingClientRect();
        for (const r of rs) rects.push({ page: pi, x: (r.left - w.left) / w.width, y: (r.top - w.top) / w.height, w: r.width / w.width, h: r.height / w.height });
      }
      window.getSelection().removeAllRanges();
      app.runTool('redact', { rects });
    });
  } else if (line) {
    plain(t('cm.copyLine'), 'copy', () => copyText(line.text));
    sep();
    edit(t('cm.editText'), 'text-cursor-input', () => app.runTool('edit-text', { focus: { page: pageIndex, x: px, y: py } }));
    edit(t('cm.highlightLine'), 'highlighter', () => change(t('cm.highlight'), (lib) => addMarkup(lib, pageIndex, 'highlight', [line.bbox])));
    edit(t('cm.deleteLine'), 'eraser', () => change(t('cm.deleteText'), async (lib) => {
      const a = analyzePage(lib.getPage(pageIndex));
      const l = lineAt(a, px, py);
      if (!l) return false;
      const { applyTextEdits } = await import('./textedit/apply.js');
      await applyTextEdits(lib, new Map([[pageIndex, a]]), new Map([[pageIndex, [{ line: l, text: '' }]]]));
      return true;
    }));
  }

  if (image) {
    sep();
    edit(t('cm.replaceImage'), 'image', async () => {
      const [file] = await pickFiles({ accept: 'image/*' });
      if (!file) return;
      let picture;
      try { picture = await imageForEmbedding(file); } catch { toast(t('err.image', { name: file.name }), 'error'); return; }
      await change(t('cm.replaceImage'), async (lib) => {
        const a = analyzePage(lib.getPage(pageIndex));
        const im = imageAt(a, px, py);
        if (!im) return false;
        await replaceImage(lib, a, pageIndex, im, picture);
        return true;
      });
    });
    plain(t('cm.saveImage'), 'download', () => app.busy(t('busy.rendering'), () => saveRegion(entry, pageIndex, image.bbox, `${name}_${t('cm.imageFile')}_${pageIndex + 1}.png`)));
    edit(t('cm.deleteImage'), 'trash-2', () => change(t('cm.deleteImage'), (lib) => {
      const a = analyzePage(lib.getPage(pageIndex));
      const im = imageAt(a, px, py);
      if (!im) return false;
      deleteImage(lib, a, pageIndex, im);
      return true;
    }));
  }

  sep();
  plain(t('cm.addText'), 'type', () => app.runTool('fill-sign', { placeText: { page: pageIndex, x: fx, y: fy } }), { disabled: !editable, title: !editable ? reason : undefined });
  edit(t('cm.rotatePage'), 'rotate-cw', () => change(t('tool.rotate'), (lib) => {
    const p = lib.getPage(pageIndex);
    p.setRotation(PDFLib.degrees((p.getRotation().angle + 90) % 360));
  }));
  edit(t('cm.insertBlank'), 'file-plus-2', () => change(t('organize.blank'), (lib) => {
    const p = lib.getPage(pageIndex);
    const { width, height } = p.getSize();
    lib.insertPage(pageIndex + 1, [width, height]);
  }));
  edit(t('cm.deletePage'), 'trash-2', () => change(t('tool.delete'), (lib) => { lib.removePage(pageIndex); }), { disabled: doc.numPages < 2 });
  plain(t('cm.savePage'), 'images', () => app.busy(t('busy.rendering'), async () => {
    const page = await doc.pdf.getPage(pageIndex + 1);
    const { canvas } = await renderPageCanvas(page, 150 / 72);
    canvas.toBlob((b) => b && downloadBlob(b, `${name}_${String(pageIndex + 1)}.png`), 'image/png');
  }));

  showMenu(items.filter((it, i, arr) => !(it === 'sep' && (i === arr.length - 1 || i === 0))), cx, cy);
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast(t('cm.copied')); }
  catch { document.execCommand?.('copy'); }
}

/** Renders a page region (user-space bbox) at 2× and downloads it as PNG. */
async function saveRegion(entry, pageIndex, bbox, filename) {
  const page = await entry.doc.pdf.getPage(pageIndex + 1);
  const scale = 2;
  const { canvas, viewport } = await renderPageCanvas(page, scale, { annotations: false });
  const [x1, y1] = viewport.convertToViewportPoint(bbox[0], bbox[1]);
  const [x2, y2] = viewport.convertToViewportPoint(bbox[2], bbox[3]);
  const left = Math.max(0, Math.floor(Math.min(x1, x2))), top = Math.max(0, Math.floor(Math.min(y1, y2)));
  const w = Math.min(canvas.width - left, Math.ceil(Math.abs(x2 - x1))), h = Math.min(canvas.height - top, Math.ceil(Math.abs(y2 - y1)));
  const out = document.createElement('canvas');
  out.width = Math.max(1, w); out.height = Math.max(1, h);
  out.getContext('2d').drawImage(canvas, left, top, w, h, 0, 0, w, h);
  await new Promise((resolve) => out.toBlob((b) => { if (b) downloadBlob(b, filename); resolve(); }, 'image/png'));
}

/** Popup menu with keyboard navigation (arrows, Home/End, Enter, Esc). */
function showMenu(items, x, y) {
  document.querySelector('.popup-menu.context')?.remove();
  const menu = el('div.popup-menu.context', { role: 'menu', 'aria-label': t('cm.menu') });
  const prevFocus = document.activeElement;
  const close = () => { menu.remove(); document.removeEventListener('pointerdown', outside, true); window.removeEventListener('blur', close); prevFocus?.focus?.({ preventScroll: true }); };
  const outside = (e) => { if (!menu.contains(e.target)) close(); };
  for (const it of items) {
    if (it === 'sep') { menu.append(el('div.menu-sep', { role: 'separator' })); continue; }
    menu.append(el('button.menu-item', {
      type: 'button', role: 'menuitem', disabled: !!it.disabled, title: it.title || null,
      onclick: () => { close(); it.run(); },
    }, icon(it.icon, 16), el('span', {}, it.label), it.key ? el('kbd', {}, it.key) : null));
  }
  menu.addEventListener('keydown', (e) => {
    const btns = [...menu.querySelectorAll('.menu-item:not(:disabled)')];
    const i = btns.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); btns[(i + 1) % btns.length]?.focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); btns[(i - 1 + btns.length) % btns.length]?.focus(); }
    else if (e.key === 'Home') { e.preventDefault(); btns[0]?.focus(); }
    else if (e.key === 'End') { e.preventDefault(); btns.at(-1)?.focus(); }
    else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); close(); }
  });
  document.body.append(menu);
  const mw = menu.offsetWidth, mh = menu.offsetHeight;
  menu.style.left = `${Math.max(4, Math.min(x, window.innerWidth - mw - 4))}px`;
  menu.style.top = `${Math.max(4, y + mh > window.innerHeight ? y - mh : y)}px`;
  menu.querySelector('.menu-item:not(:disabled)')?.focus({ preventScroll: true });
  setTimeout(() => { document.addEventListener('pointerdown', outside, true); window.addEventListener('blur', close); });
}
