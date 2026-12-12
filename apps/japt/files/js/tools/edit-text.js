// Edit text: click a line of existing text, retype it in place, apply.
// The change is written into the page's content stream (see js/textedit/), not drawn on top.
import { el, icon, toast } from '../util.js';
import { t } from '../i18n.js';
import { savePdfLib } from '../engine.js';
import { checkbox, note, primaryButton, runSafe, reportError } from './common.js';
import { analyzePage } from '../textedit/layout.js';
import { applyTextEdits } from '../textedit/apply.js';

export default {
  id: 'edit-text',
  label: 'tool.editText',
  desc: 'tool.editText.desc',
  icon: 'text-cursor-input',
  kind: 'panel',
  needsDoc: true,
  keywords: 'text ändern bearbeiten korrigieren edit change correct tippfehler typo ersetzen',
  open({ app, entry, focus }, body) {
    const viewer = entry.viewer;
    const root = viewer.root;
    let lib = null;
    let analyses = new Map();
    const edits = new Map(); // `${page}:${lineId}` → { page, line, text }
    let layers = [];
    let boxes = [];
    let closed = false;

    const status = el('p.small', { 'aria-live': 'polite' });
    const info = el('div.stack');
    const showAll = checkbox(t('te.showAll'), true);
    showAll.input.addEventListener('change', () => root.classList.toggle('te-show-all', showAll.input.checked));
    const applyBtn = primaryButton(t('te.apply'), () => apply(), 'check');
    const discardBtn = el('button.btn.block', { type: 'button', onclick: () => discardAll() }, icon('rotate-ccw', 16), t('te.discard'));

    const update = () => {
      status.textContent = edits.size ? t('te.count', { n: edits.size }) : t('te.none');
      applyBtn.disabled = !edits.size;
      discardBtn.disabled = !edits.size;
    };

    /* ---- analysis and overlays ---- */
    async function init() {
      clearLayers();
      edits.clear();
      update();
      if (viewer.rotation) { viewer.rotation = 0; viewer.laidOut = false; viewer.relayout(); }
      root.classList.add('te-active');
      root.classList.toggle('te-show-all', showAll.input.checked);
      try {
        lib = await entry.doc.openLib();
      } catch (e) {
        reportError(e);
        info.replaceChildren(note(e.code === 'RESTRICTED' ? t('err.restricted') : t('te.cannotOpen'), 'warn'));
        return;
      }
      analyses = new Map();
      let lines = 0, forms = 0, locked = 0;
      await runSafe(app, t('te.analyzing'), async (progress) => {
        const n = lib.getPageCount();
        for (let i = 0; i < n; i++) {
          if (closed) return;
          let a;
          try { a = analyzePage(lib.getPage(i)); } catch (e) { console.warn('page', i + 1, e); continue; }
          analyses.set(i, a);
          forms += a.skippedForms;
          const page = await entry.doc.pdf.getPage(i + 1);
          const vp = page.getViewport({ scale: 1, rotation: page.rotate });
          const layer = el('div.te-layer');
          for (const line of a.lines) {
            if (!line.editable) { locked++; continue; }
            lines++;
            const box = lineBox(i, line, vp);
            layer.append(box);
            boxes.push({ page: i, line, box });
          }
          viewer.pages[i]?.overlay.append(layer);
          layers.push(layer);
          if (i % 5 === 0) progress((i + 1) / n);
        }
      });
      const notes = [note(t('te.howto'))];
      if (!lines) notes.push(note(t('te.noText'), 'warn'));
      if (forms) notes.push(note(t('te.forms', { n: forms }), 'warn'));
      if (locked) notes.push(note(t('te.locked', { n: locked })));
      notes.push(note(t('te.limits')));
      info.replaceChildren(...notes);
    }

    function lineBox(pageIndex, line, vp) {
      const [x1, y1] = vp.convertToViewportPoint(line.bbox[0], line.bbox[1]);
      const [x2, y2] = vp.convertToViewportPoint(line.bbox[2], line.bbox[3]);
      const left = Math.min(x1, x2), top = Math.min(y1, y2);
      const w = Math.abs(x2 - x1), h = Math.abs(y2 - y1);
      const box = el('div.te-line', {
        role: 'button', tabindex: '0', title: line.text, 'aria-label': t('te.lineLabel', { text: line.text }),
        style: { left: `${(left / vp.width) * 100}%`, top: `${(top / vp.height) * 100}%`, width: `${(w / vp.width) * 100}%`, height: `${(h / vp.height) * 100}%` },
      });
      box.addEventListener('pointerdown', (e) => { e.stopPropagation(); });
      box.addEventListener('click', (e) => { e.preventDefault(); openEditor(pageIndex, line, box); });
      box.addEventListener('keydown', (e) => { if (e.target === box && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openEditor(pageIndex, line, box); } });
      return box;
    }

    function styleText(node, line) {
      node.style.fontSize = `calc(var(--scale-factor) * ${line.fontSizeUser}px)`;
      node.style.fontFamily = line.font.cssFamily();
      node.style.fontWeight = line.font.style.bold ? '700' : '400';
      node.style.fontStyle = line.font.style.italic ? 'italic' : 'normal';
      node.style.color = line.color;
      node.style.lineHeight = String(Math.max(1, line.font.ascent - line.font.descent));
    }

    function openEditor(pageIndex, line, box) {
      if (box.querySelector('.te-editor')) return;
      const key = `${pageIndex}:${line.id}`;
      const current = edits.get(key)?.text ?? line.text;
      const ed = el('div.te-editor', { contenteditable: 'plaintext-only', spellcheck: 'true', role: 'textbox', 'aria-label': t('te.editorLabel') });
      ed.textContent = current;
      styleText(ed, line);
      box.classList.add('editing');
      box.replaceChildren(ed);
      ed.focus();
      const sel = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(ed);
      sel.removeAllRanges();
      sel.addRange(range);
      let done = false;
      const finish = (commit) => {
        if (done) return;
        done = true;
        const text = ed.innerText.replace(/\u00a0/g, ' ').replace(/[\r\n]+/g, ' ').replace(/\s+$/, (m) => (line.text.endsWith(' ') ? m : ''));
        box.classList.remove('editing');
        if (commit && text !== line.text) edits.set(key, { page: pageIndex, line, text });
        else if (commit) edits.delete(key);
        renderBox(box, edits.get(key), line);
        update();
        box.focus();
      };
      ed.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') { e.preventDefault(); finish(true); }
        if (e.key === 'Escape') { e.preventDefault(); finish(false); }
      });
      ed.addEventListener('blur', () => finish(true));
      ed.addEventListener('pointerdown', (e) => e.stopPropagation());
    }

    function renderBox(box, edit, line) {
      box.replaceChildren();
      box.classList.toggle('edited', !!edit);
      if (edit) {
        const preview = el('span.te-preview', {}, edit.text || ' ');
        styleText(preview, line);
        box.append(preview);
        box.title = `${line.text} → ${edit.text}`;
      } else {
        box.title = line.text;
      }
    }

    function discardAll() {
      edits.clear();
      for (const layer of layers) for (const b of layer.querySelectorAll('.te-line.edited')) { b.classList.remove('edited'); b.replaceChildren(); }
      update();
    }

    function clearLayers() {
      for (const l of layers) l.remove();
      layers = [];
      boxes = [];
    }

    async function apply() {
      if (!edits.size || !lib) return;
      const byPage = new Map();
      for (const e of edits.values()) (byPage.get(e.page) || byPage.set(e.page, []).get(e.page)).push(e);
      applying = true;
      const result = await runSafe(app, t('busy.working'), async () => {
        const res = await applyTextEdits(lib, analyses, byPage);
        const bytes = await savePdfLib(lib);
        await app.applyResult(entry, bytes, t('tool.editText'));
        return res;
      });
      applying = false;
      if (!result) return;
      if (result.fallbackLines) toast(t('te.fallback', { n: result.fallbackLines }), 'info', 8000);
      await entry.viewer.reloadPromise;
      if (!closed) await init();
    }

    // Undo or another change replaces the document: start over on the new content.
    let applying = false;
    const off = entry.doc.on(async (type) => {
      if (type !== 'replaced' || applying || closed) return;
      await entry.viewer.reloadPromise;
      if (!closed) init();
    });

    body.append(
      el('p.muted', {}, t('tool.editText.desc')),
      showAll,
      info,
      status,
      discardBtn,
      applyBtn);
    init().then(() => {
      // Opened from the context menu: start editing the line under the pointer.
      if (!focus) return;
      const hit = boxes.find((b) => b.page === focus.page && focus.x >= b.line.bbox[0] && focus.x <= b.line.bbox[2] && focus.y >= b.line.bbox[1] && focus.y <= b.line.bbox[3]);
      if (hit) { hit.box.scrollIntoView({ block: 'nearest' }); openEditor(hit.page, hit.line, hit.box); }
    });

    return () => {
      closed = true;
      off();
      clearLayers();
      root.classList.remove('te-active', 'te-show-all');
      if (edits.size) toast(t('te.discarded', { n: edits.size }));
    };
  },
};
