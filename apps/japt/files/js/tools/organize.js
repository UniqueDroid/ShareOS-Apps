// Organize pages: reorder, rotate, delete, duplicate, insert blank pages and other PDFs.
import { el, icon, iconButton, clear, pickFiles, readFileBytes, toast } from '../util.js';
import { t } from '../i18n.js';
import { PDFLib, openWithPdfjs, openWithPdfLib, savePdfLib, renderPageCanvas, PAGE_SIZES } from '../engine.js';
import { runSafe } from './common.js';
import { makeSortable, moveItems } from './sortable.js';

export default {
  id: 'organize',
  label: 'tool.organize',
  desc: 'tool.organize.desc',
  icon: 'layout-grid',
  kind: 'workspace',
  needsDoc: true,
  keywords: 'sortieren reihenfolge anordnen einfügen insert reorder pages',
  async open({ app, entry }, body, head) {
    await entry.doc.commitForms();
    // Sources: 0 = current document, others = inserted files
    const sources = [{ name: entry.doc.name, bytes: entry.doc.bytes, pdf: entry.doc.pdf, own: false }];
    let pages = Array.from({ length: entry.doc.numPages }, (_, i) => ({ src: 0, index: i, rot: 0, baseRot: 0, key: `0:${i}` }));
    const selected = new Set();
    let anchor = null;
    let thumbSize = 160;
    const thumbs = new Map(); // key → { url, w, h, rotate }
    let changed = false;

    const grid = el('div.page-grid', { role: 'listbox', 'aria-multiselectable': 'true', 'aria-label': t('organize.pages') });
    const status = el('span.ws-summary', { 'aria-live': 'polite' });
    const applyBtn = el('button.btn.primary', { type: 'button', onclick: () => apply() }, icon('check', 16), t('organize.apply'));
    const selBtns = [];
    const tb = (iconName, label, fn, needsSel = true) => {
      const b = iconButton(iconName, label, fn);
      if (needsSel) selBtns.push(b);
      return b;
    };
    const toolbar = el('div.ws-toolbar', { role: 'toolbar', 'aria-label': t('organize.toolbar') },
      tb('rotate-ccw', t('rotate.left'), () => rotateSel(270)),
      tb('rotate-cw', t('rotate.right'), () => rotateSel(90)),
      tb('copy', t('organize.duplicate'), () => duplicateSel()),
      tb('trash-2', t('organize.delete'), () => deleteSel()),
      el('span.sep'),
      tb('file-plus-2', t('organize.blank'), () => insertBlank(), false),
      tb('file-input', t('organize.insertFile'), () => insertFile(), false),
      el('span.sep'),
      el('button.btn.sm', { type: 'button', onclick: () => { if (selected.size === pages.length) selected.clear(); else pages.forEach((_, i) => selected.add(i)); render(); } }, t('organize.selectAll')),
      el('button.btn.sm', { type: 'button', onclick: () => { pages.reverse(); selected.clear(); changed = true; render(); } }, t('organize.reverse')),
      el('div.spacer'),
      icon('zoom-out', 16),
      el('input.slider.thumb-size', { type: 'range', min: '90', max: '320', value: String(thumbSize), 'aria-label': t('organize.thumbSize'),
        oninput: (e) => { thumbSize = +e.target.value; grid.style.setProperty('--thumb', `${thumbSize}px`); } }),
      icon('zoom-in', 16));
    head.append(status, el('button.btn', { type: 'button', onclick: () => app.closeTool() }, t('cancel')), applyBtn);
    body.append(toolbar, el('p.muted.ws-intro', {}, t('organize.intro')), grid);
    grid.style.setProperty('--thumb', `${thumbSize}px`);

    /* ---- Thumbnails ---- */
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) loadThumb(e.target.dataset.key);
    }, { root: body.closest('.workspace-body') || null, rootMargin: '400px' });
    const pending = new Map();
    const loadThumb = (key) => {
      if (thumbs.has(key) || pending.has(key) || key.startsWith('blank')) return;
      const [s, i] = key.split(':').map(Number);
      const p = (async () => {
        const page = await sources[s].pdf.getPage(i + 1);
        const vp = page.getViewport({ scale: 1 });
        const { canvas } = await renderPageCanvas(page, 340 / Math.max(vp.width, vp.height));
        const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.85));
        thumbs.set(key, { url: URL.createObjectURL(blob), rotate: page.rotate });
        for (const img of grid.querySelectorAll(`img[data-key="${key}"]`)) img.src = thumbs.get(key).url;
      })().catch((e) => console.warn(e)).finally(() => pending.delete(key));
      pending.set(key, p);
    };

    /* ---- Rendering ---- */
    const render = (focusIndex) => {
      clear(grid);
      io.disconnect();
      pages.forEach((p, i) => {
        const isSel = selected.has(i);
        const img = el('img', { alt: '', draggable: 'false', dataset: { key: p.key } });
        if (thumbs.has(p.key)) img.src = thumbs.get(p.key).url;
        const inner = p.blank ? el('div.blank-page', { style: { aspectRatio: `${p.blank[0]} / ${p.blank[1]}` } }) : img;
        const card = el('div.page-card' + (isSel ? '.selected' : ''), {
          role: 'option', tabindex: i === (focusIndex ?? 0) ? '0' : '-1', draggable: 'true',
          'aria-selected': String(isSel), dataset: { index: i, key: p.key },
          'aria-label': `${t('page')} ${i + 1}${p.src > 0 ? ` (${sources[p.src].name})` : ''}${p.rot ? `, ${p.rot}°` : ''}`,
          onclick: (e) => select(i, e),
          onkeydown: (e) => keyNav(e, i),
        },
        el('div.page-thumb', {}, el('div.rot', { style: { transform: `rotate(${p.rot}deg)` } }, inner)),
        el('div.page-card-foot', {},
          el('span', {}, String(i + 1)),
          p.src > 0 ? el('small.src-tag', { title: sources[p.src].name }, 'B' + p.src) : null,
          el('div.card-actions', {},
            iconButton('rotate-cw', t('rotate.right'), (e) => { e.stopPropagation(); p.rot = (p.rot + 90) % 360; changed = true; render(i); }, { size: 15 }),
            iconButton('trash-2', t('organize.delete'), (e) => { e.stopPropagation(); pages.splice(i, 1); selected.clear(); changed = true; render(Math.min(i, pages.length - 1)); }, { size: 15 }))));
        grid.append(card);
        if (!p.blank) io.observe(card);
      });
      const n = selected.size;
      status.textContent = n ? t('organize.selected', { n, total: pages.length }) : t('organize.count', { n: pages.length });
      selBtns.forEach((b) => { b.disabled = !n; });
      applyBtn.disabled = !pages.length;
      if (focusIndex != null) grid.querySelector(`[data-index="${focusIndex}"]`)?.focus();
    };

    const select = (i, e) => {
      if (e.shiftKey && anchor != null) {
        if (!(e.ctrlKey || e.metaKey)) selected.clear();
        const [a, b] = [Math.min(anchor, i), Math.max(anchor, i)];
        for (let k = a; k <= b; k++) selected.add(k);
      } else if (e.ctrlKey || e.metaKey) {
        selected.has(i) ? selected.delete(i) : selected.add(i);
        anchor = i;
      } else {
        const only = selected.size === 1 && selected.has(i);
        selected.clear();
        if (!only) selected.add(i);
        anchor = i;
      }
      render(i);
    };

    const keyNav = (e, i) => {
      if (e.ctrlKey || e.metaKey) {
        if (e.key.toLowerCase() === 'a') { e.preventDefault(); pages.forEach((_, k) => selected.add(k)); render(i); }
        return; // Ctrl+arrow = move (sortable.js)
      }
      const cols = Math.max(1, Math.round(grid.clientWidth / (grid.firstChild?.offsetWidth + 16 || 1)));
      const move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols, Home: -Infinity, End: Infinity }[e.key];
      if (move !== undefined) {
        e.preventDefault();
        const j = Math.max(0, Math.min(pages.length - 1, i + (Number.isFinite(move) ? move : move < 0 ? -i : pages.length)));
        if (e.shiftKey) { selected.add(i); selected.add(j); }
        grid.querySelector(`[data-index="${i}"]`)?.setAttribute('tabindex', '-1');
        const next = grid.querySelector(`[data-index="${j}"]`);
        next?.setAttribute('tabindex', '0');
        next?.focus();
        if (e.shiftKey) render(j);
      } else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); select(i, { ctrlKey: true }); }
      else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); if (!selected.size) selected.add(i); deleteSel(); }
      else if (e.key === 'r' || e.key === 'R') { e.preventDefault(); if (!selected.size) selected.add(i); rotateSel(e.shiftKey ? 270 : 90); }
    };

    makeSortable(grid, {
      selected: () => selected,
      move: (idx, at, o) => {
        const pos = moveItems(pages, idx, at);
        selected.clear();
        pos.forEach((p) => selected.add(p));
        changed = true;
        render(o?.focus ? pos[0] : pos[0]);
      },
    });

    /* ---- Actions ---- */
    const sel = () => [...selected].sort((a, b) => a - b);
    function rotateSel(d) { for (const i of sel()) pages[i].rot = (pages[i].rot + d) % 360; changed = true; render(sel()[0]); }
    function deleteSel() {
      const s = new Set(sel());
      pages = pages.filter((_, i) => !s.has(i));
      const first = Math.min(...s);
      selected.clear();
      changed = true;
      render(Math.max(0, Math.min(first, pages.length - 1)));
    }
    function duplicateSel() {
      const s = sel();
      const copies = s.map((i) => ({ ...pages[i] }));
      const at = s.at(-1) + 1;
      pages.splice(at, 0, ...copies);
      selected.clear();
      copies.forEach((_, k) => selected.add(at + k));
      changed = true;
      render(at);
    }
    const insertPos = () => (selected.size ? sel().at(-1) + 1 : pages.length);
    async function insertBlank() {
      // Use the neighbouring page's size, otherwise A4
      const at = insertPos();
      let size = PAGE_SIZES.A4;
      const ref = pages[Math.max(0, at - 1)];
      if (ref && !ref.blank) {
        const page = await sources[ref.src].pdf.getPage(ref.index + 1);
        const [x0, y0, x1, y1] = page.view;
        size = (page.rotate + ref.rot) % 180 ? [y1 - y0, x1 - x0] : [x1 - x0, y1 - y0];
      } else if (ref?.blank) size = ref.blank;
      pages.splice(at, 0, { blank: size, rot: 0, key: `blank:${Math.random()}` });
      selected.clear();
      selected.add(at);
      changed = true;
      render(at);
    }
    async function insertFile() {
      const files = await pickFiles({ multiple: true });
      let at = insertPos();
      for (const f of files) {
        try {
          const bytes = await readFileBytes(f);
          const pdf = await openWithPdfjs(bytes);
          const s = sources.push({ name: f.name, bytes, pdf, own: true }) - 1;
          const add = Array.from({ length: pdf.numPages }, (_, i) => ({ src: s, index: i, rot: 0, key: `${s}:${i}` }));
          pages.splice(at, 0, ...add);
          selected.clear();
          add.forEach((_, k) => selected.add(at + k));
          at += add.length;
          changed = true;
        } catch (e) {
          toast(t('err.open', { name: f.name }), 'error');
        }
      }
      render(at - 1);
    }

    async function apply() {
      if (!changed) { app.closeTool(); return; }
      await runSafe(app, t('busy.working'), async (progress) => {
        const out = await PDFLib.PDFDocument.create();
        const libs = new Map();
        const lib = async (s) => {
          if (!libs.has(s)) {
            try { libs.set(s, s === 0 ? await entry.doc.openLib() : await openWithPdfLib(sources[s].bytes)); }
            catch (e) { if (e.code === 'ENCRYPTED' || e.code === 'WRONG_PASSWORD') throw new Error(t('err.encryptedFile', { name: sources[s].name })); throw e; }
          }
          return libs.get(s);
        };
        for (let k = 0; k < pages.length; k++) {
          const p = pages[k];
          let page;
          if (p.blank) page = out.addPage(p.blank);
          else {
            const [copied] = await out.copyPages(await lib(p.src), [p.index]);
            page = out.addPage(copied);
          }
          if (p.rot) page.setRotation(PDFLib.degrees((page.getRotation().angle + p.rot) % 360));
          if (k % 10 === 0) progress(k / pages.length);
        }
        const bytes = await savePdfLib(out);
        app.closeTool();
        await app.applyResult(entry, bytes, t('tool.organize'));
      });
    }

    render(0);
    return () => {
      io.disconnect();
      for (const th of thumbs.values()) URL.revokeObjectURL(th.url);
      for (const s of sources) if (s.own) s.pdf.loadingTask.destroy();
    };
  },
};
