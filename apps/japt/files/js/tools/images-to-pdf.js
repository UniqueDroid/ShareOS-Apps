// Combine images (JPG, PNG, WebP, GIF, BMP …) into a PDF.
import { el, icon, iconButton, clear, pickFiles, formatBytes, toast } from '../util.js';
import { t } from '../i18n.js';
import { PDFLib, savePdfLib, imageForEmbedding, PAGE_SIZES } from '../engine.js';
import { runSafe, selectInput, field } from './common.js';
import { makeSortable, moveItems } from './sortable.js';

export default {
  id: 'images-to-pdf',
  label: 'tool.fromImages',
  desc: 'tool.fromImages.desc',
  icon: 'image',
  kind: 'workspace',
  needsDoc: false,
  keywords: 'jpg png foto scan bild konvertieren create erstellen',
  async open({ app, files: initial }, body, head) {
    const items = []; // { file, url }
    const list = el('div.card-grid', { role: 'list', 'aria-label': t('images.list') });
    const drop = el('div.ws-drop', { role: 'button', tabindex: '0', onclick: () => add(), onkeydown: (e) => { if (e.key === 'Enter') add(); } },
      icon('image', 32), el('p', {}, t('images.drop')), el('small', {}, t('images.dropHint')));
    const size = selectInput([['fit', t('images.sizeFit')], ['A4', 'A4'], ['Letter', 'US Letter'], ['A5', 'A5'], ['A3', 'A3']], 'A4');
    const orient = selectInput([['auto', t('images.orientAuto')], ['portrait', t('images.portrait')], ['landscape', t('images.landscape')]], 'auto');
    const margin = selectInput([['0', t('images.marginNone')], ['20', t('images.marginSmall')], ['50', t('images.marginLarge')]], '20');
    const summary = el('span.ws-summary', { 'aria-live': 'polite' });
    const runBtn = el('button.btn.primary', { type: 'button', onclick: () => run() }, icon('file-plus-2', 16), t('images.run'));
    const options = el('div.ws-options', {}, field(t('images.pageSize'), size), field(t('images.orientation'), orient), field(t('images.margin'), margin));
    const syncOpts = () => { orient.disabled = size.value === 'fit'; };
    size.addEventListener('change', syncOpts);
    syncOpts();

    head.append(summary, el('button.btn', { type: 'button', onclick: () => add() }, icon('plus', 16), t('addImages')), runBtn);
    body.append(options, list, drop);

    const render = (focus) => {
      clear(list);
      items.forEach((it, i) => {
        list.append(el('div.file-card.image-card', { role: 'listitem', draggable: 'true', tabindex: '0', dataset: { index: i }, 'aria-label': it.file.name },
          el('div.file-thumb', {}, el('img', { src: it.url, alt: '', draggable: 'false' })),
          el('div.file-meta', {}, el('strong', { title: it.file.name }, it.file.name), el('small', {}, formatBytes(it.file.size))),
          el('div.card-actions', {},
            iconButton('chevron-left', t('moveLeft'), () => { moveItems(items, [i], Math.max(0, i - 1)); render(i - 1); }, { attrs: { disabled: i === 0 } }),
            iconButton('chevron-right', t('moveRight'), () => { moveItems(items, [i], Math.min(items.length, i + 2)); render(i + 1); }, { attrs: { disabled: i === items.length - 1 } }),
            iconButton('trash-2', t('remove'), () => { URL.revokeObjectURL(it.url); items.splice(i, 1); render(); })),
          el('span.card-badge', {}, String(i + 1))));
      });
      drop.classList.toggle('compact', items.length > 0);
      summary.textContent = items.length ? t('images.summary', { n: items.length }) : '';
      runBtn.disabled = !items.length;
      if (focus != null) list.querySelector(`[data-index="${focus}"]`)?.focus();
    };
    makeSortable(list, { move: (idx, at, o) => { const pos = moveItems(items, idx, at); render(o?.focus ? pos[0] : undefined); } });

    const addFiles = (files) => {
      for (const f of files) {
        if (!f.type.startsWith('image/')) { toast(t('err.notImage', { name: f.name }), 'error'); continue; }
        items.push({ file: f, url: URL.createObjectURL(f) });
      }
      render();
    };
    const add = async () => addFiles(await pickFiles({ accept: 'image/*', multiple: true }));
    body.addEventListener('dragover', (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) e.preventDefault(); });
    body.addEventListener('drop', (e) => {
      if (![...(e.dataTransfer?.types || [])].includes('Files')) return;
      e.preventDefault();
      addFiles([...e.dataTransfer.files]);
    });

    const run = () => runSafe(app, t('busy.creating'), async (progress) => {
      const out = await PDFLib.PDFDocument.create();
      const m = +margin.value;
      for (let k = 0; k < items.length; k++) {
        const it = items[k];
        let img;
        try {
          const prepared = await imageForEmbedding(it.file);
          img = prepared.kind === 'png' ? await out.embedPng(prepared.bytes) : await out.embedJpg(prepared.bytes);
        } catch (e) {
          throw new Error(t('err.image', { name: it.file.name }));
        }
        let pw, ph;
        if (size.value === 'fit') {
          // Image size at 96 dpi as page size (plus margin)
          pw = img.width * 0.75 + 2 * m;
          ph = img.height * 0.75 + 2 * m;
        } else {
          [pw, ph] = PAGE_SIZES[size.value];
          const landscape = orient.value === 'landscape' || (orient.value === 'auto' && img.width > img.height);
          if (landscape) [pw, ph] = [ph, pw];
        }
        const page = out.addPage([pw, ph]);
        const availW = pw - 2 * m, availH = ph - 2 * m;
        const s = Math.min(availW / img.width, availH / img.height);
        const w = img.width * s, h = img.height * s;
        page.drawImage(img, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
        progress((k + 1) / items.length, t('busy.imageOf', { i: k + 1, n: items.length }));
      }
      const bytes = await savePdfLib(out);
      app.closeTool();
      await app.openBytes(t('images.resultName'), bytes, { dirty: true });
    });

    if (initial?.length) addFiles(initial);
    else render();
    return () => items.forEach((it) => URL.revokeObjectURL(it.url));
  },
};
