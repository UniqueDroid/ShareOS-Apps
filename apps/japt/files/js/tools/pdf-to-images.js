// Export pages as PNG or JPEG.
import { el, downloadBytes, downloadBlob, makeZip, baseName, canvasToBytes } from '../util.js';
import { t } from '../i18n.js';
import { renderPageCanvas } from '../engine.js';
import { field, selectInput, rangeInput, pagesField, primaryButton, runSafe } from './common.js';

export default {
  id: 'pdf-to-images',
  label: 'tool.toImages',
  desc: 'tool.toImages.desc',
  icon: 'images',
  kind: 'panel',
  needsDoc: true,
  keywords: 'png jpg jpeg bild export konvertieren',
  open({ app, entry }, body) {
    const format = selectInput([['image/png', 'PNG'], ['image/jpeg', 'JPEG']], 'image/png');
    const dpi = selectInput([['72', '72 dpi'], ['96', '96 dpi'], ['150', '150 dpi'], ['200', '200 dpi'], ['300', '300 dpi']], '150');
    const quality = rangeInput(88, 40, 100, 2, (v) => `${v} %`);
    const qField = field(t('compress.quality'), quality);
    const pages = pagesField(entry);
    const sync = () => { qField.hidden = format.value !== 'image/jpeg'; };
    format.addEventListener('change', sync);
    sync();

    const run = () => runSafe(app, t('busy.rendering'), async (progress) => {
      const idx = pages.read();
      const ext = format.value === 'image/png' ? 'png' : 'jpg';
      const scale = +dpi.value / 72;
      const base = baseName(entry.doc.name);
      const files = [];
      for (let k = 0; k < idx.length; k++) {
        const page = await entry.doc.pdf.getPage(idx[k] + 1);
        const { canvas } = await renderPageCanvas(page, scale);
        files.push({ name: `${base}_${String(idx[k] + 1).padStart(String(entry.doc.numPages).length, '0')}.${ext}`, bytes: await canvasToBytes(canvas, format.value, +quality.input.value / 100) });
        canvas.width = canvas.height = 0;
        progress((k + 1) / idx.length, t('busy.pageOf', { i: k + 1, n: idx.length }));
      }
      if (files.length === 1) downloadBytes(files[0].bytes, files[0].name, format.value);
      else downloadBlob(makeZip(files), `${base}_${ext}.zip`);
    });

    body.append(el('p.muted', {}, t('tool.toImages.desc')),
      el('div.row', {}, field(t('format'), format), field(t('resolution'), dpi)),
      qField, pages,
      primaryButton(t('toImages.run'), run, 'download'));
  },
};
