// Merge several PDFs into one document.
import { el, icon, iconButton, clear, pickFiles, readFileBytes, formatBytes, toast, parsePageRanges } from '../util.js';
import { t } from '../i18n.js';
import { PDFLib, openWithPdfjs, openWithPdfLib, savePdfLib, renderPageCanvas } from '../engine.js';
import { runSafe, textInput } from './common.js';
import { makeSortable, moveItems } from './sortable.js';

export default {
  id: 'combine',
  label: 'tool.combine',
  desc: 'tool.combine.desc',
  icon: 'files',
  kind: 'workspace',
  needsDoc: false,
  keywords: 'merge zusammenführen verbinden kombinieren',
  async open({ app }, body, head) {
    const items = []; // { name, bytes, pages, thumb, ranges, error }
    const list = el('div.card-grid', { role: 'list', 'aria-label': t('combine.files') });
    const empty = el('div.ws-drop', { role: 'button', tabindex: '0', onclick: () => add(), onkeydown: (e) => { if (e.key === 'Enter') add(); } },
      icon('upload', 32), el('p', {}, t('combine.drop')), el('small', {}, t('combine.dropHint')));
    const summary = el('span.ws-summary', { 'aria-live': 'polite' });
    const runBtn = el('button.btn.primary', { type: 'button', onclick: () => run() }, icon('files', 16), t('combine.run'));

    head.append(summary,
      el('button.btn', { type: 'button', onclick: () => addOpen() , hidden: !app.docs.length }, icon('file-stack', 16), t('combine.addOpen')),
      el('button.btn', { type: 'button', onclick: () => add() }, icon('plus', 16), t('addFiles')),
      runBtn);
    body.append(el('p.muted.ws-intro', {}, t('combine.intro')), list, empty);

    const render = (focusIndex) => {
      clear(list);
      items.forEach((it, i) => {
        const range = textInput(it.ranges, { placeholder: t('combine.allPages'), 'aria-label': t('combine.rangeFor', { name: it.name }) });
        range.addEventListener('input', () => { it.ranges = range.value; update(); });
        const card = el('div.file-card' + (it.error ? '.error' : ''), { role: 'listitem', draggable: 'true', tabindex: '0', dataset: { index: i }, 'aria-label': it.name },
          el('div.file-thumb', {}, it.thumb || icon('file-text', 32)),
          el('div.file-meta', {},
            el('strong', { title: it.name }, it.name),
            el('small', {}, it.error ? it.error : `${it.pages} ${t('pages')} · ${formatBytes(it.bytes.length)}`)),
          it.error ? null : range,
          el('div.card-actions', {},
            iconButton('chevron-left', t('moveLeft'), () => { moveItems(items, [i], Math.max(0, i - 1)); render(i - 1); }, { attrs: { disabled: i === 0 } }),
            iconButton('chevron-right', t('moveRight'), () => { moveItems(items, [i], Math.min(items.length, i + 2)); render(i + 1); }, { attrs: { disabled: i === items.length - 1 } }),
            iconButton('trash-2', t('remove'), () => { items.splice(i, 1); render(); })),
          el('span.card-badge', {}, String(i + 1)));
        list.append(card);
      });
      empty.classList.toggle('compact', items.length > 0);
      update();
      if (focusIndex != null) list.querySelector(`[data-index="${focusIndex}"]`)?.focus();
    };

    const update = () => {
      const ok = items.filter((i) => !i.error);
      const pages = ok.reduce((s, it) => { try { return s + parsePageRanges(it.ranges, it.pages, { keepOrder: true }).length; } catch { return s; } }, 0);
      summary.textContent = ok.length ? t('combine.summary', { files: ok.length, pages }) : '';
      runBtn.disabled = ok.length < 1;
    };

    makeSortable(list, { move: (idx, at, o) => { const pos = moveItems(items, idx, at); render(o?.focus ? pos[0] : undefined); } });

    const addFiles = async (files) => {
      for (const f of files) {
        if (!(f.type === 'application/pdf' || /\.pdf$/i.test(f.name))) { toast(t('err.notPdf', { name: f.name }), 'error'); continue; }
        await addBytes(f.name, await readFileBytes(f));
      }
    };
    const addBytes = async (name, bytes, doc = null) => {
      const it = { name, bytes, pages: 0, ranges: '', thumb: null, doc };
      items.push(it);
      render();
      try {
        const pdf = await openWithPdfjs(bytes, doc?.password ? { onPassword: async () => doc.password } : {});
        it.pages = pdf.numPages;
        const page = await pdf.getPage(1);
        const vp = page.getViewport({ scale: 1 });
        const { canvas } = await renderPageCanvas(page, 220 / Math.max(vp.width, vp.height));
        it.thumb = canvas;
        pdf.loadingTask.destroy();
      } catch (e) {
        it.error = e?.name === 'PasswordException' ? t('err.encryptedShort') : t('err.openShort');
      }
      render();
    };
    const add = async () => addFiles(await pickFiles({ multiple: true }));
    const addOpen = async () => {
      for (const d of app.docs) await addBytes(d.doc.name, await d.doc.bytesForSave(), d.doc);
    };

    // Dropping files in the workspace
    const onDrop = (e) => {
      if (![...(e.dataTransfer?.types || [])].includes('Files')) return;
      e.preventDefault();
      addFiles([...e.dataTransfer.files]);
    };
    const onOver = (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) e.preventDefault(); };
    body.addEventListener('drop', onDrop);
    body.addEventListener('dragover', onOver);

    const run = () => runSafe(app, t('busy.combining'), async (progress) => {
      const out = await PDFLib.PDFDocument.create();
      const ok = items.filter((i) => !i.error);
      for (let k = 0; k < ok.length; k++) {
        const it = ok[k];
        const idx = parsePageRanges(it.ranges, it.pages, { keepOrder: true });
        let src;
        try {
          if (it.doc?.encrypted) {
            if (it.doc.restricted) throw Object.assign(new Error('restricted'), { code: 'RESTRICTED' });
            src = await openWithPdfLib(it.bytes, { password: it.doc.password ?? '' });
          } else src = await openWithPdfLib(it.bytes);
        } catch (e) {
          if (e.code === 'RESTRICTED') throw new Error(t('err.restrictedFile', { name: it.name }));
          if (e.code === 'ENCRYPTED' || e.code === 'WRONG_PASSWORD') throw new Error(t('err.encryptedFile', { name: it.name }));
          throw e;
        }
        const pages = await out.copyPages(src, idx);
        pages.forEach((p) => out.addPage(p));
        progress((k + 1) / ok.length, t('busy.fileOf', { i: k + 1, n: ok.length }));
      }
      const bytes = await savePdfLib(out);
      app.closeTool();
      await app.openBytes(t('combine.resultName'), bytes, { dirty: true });
    });

    render();
    return () => {};
  },
};
