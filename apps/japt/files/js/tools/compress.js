// Shrink a PDF: lossless (rewrite the structure) or strong (rebuild pages as JPEG).
import { el, formatBytes } from '../util.js';
import { t } from '../i18n.js';
import { PDFLib, savePdfLib, renderPageCanvas, imagesToPdfPages } from '../engine.js';
import { field, radioGroup, rangeInput, primaryButton, loadLib, runSafe, note } from './common.js';
import { toast } from '../util.js';

export default {
  id: 'compress',
  label: 'tool.compress',
  desc: 'tool.compress.desc',
  icon: 'file-down',
  kind: 'panel',
  needsDoc: true,
  keywords: 'komprimieren verkleinern optimieren compress optimize size',
  open({ app, entry }, body) {
    const before = entry.doc.bytes.length;
    const mode = radioGroup('cmp-mode', [
      ['lossless', t('compress.lossless'), t('compress.lossless.hint')],
      ['raster', t('compress.raster'), t('compress.raster.hint')],
    ], 'lossless');
    const dpi = rangeInput(120, 72, 200, 4, (v) => `${v} dpi`);
    const quality = rangeInput(70, 30, 95, 5, (v) => `${v} %`);
    const rasterOpts = el('div.stack', {}, field(t('compress.dpi'), dpi), field(t('compress.quality'), quality),
      note(t('compress.raster.warn'), 'warn'));
    const sync = () => { rasterOpts.hidden = mode.value() !== 'raster'; };
    mode.addEventListener('change', sync);
    sync();
    const result = el('div.result', { 'aria-live': 'polite' });

    const run = () => runSafe(app, t('busy.compressing'), async (progress) => {
      let out;
      if (mode.value() === 'lossless') {
        const doc = await loadLib(entry);
        out = await savePdfLib(doc, { objectStreams: true });
      } else {
        const target = await PDFLib.PDFDocument.create();
        const pdf = entry.doc.pdf;
        const q = +quality.input.value / 100;
        const scale = +dpi.input.value / 72;
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const { canvas, viewport } = await renderPageCanvas(page, scale);
          await imagesToPdfPages(target, [{ canvas, widthPt: viewport.width / scale, heightPt: viewport.height / scale }], { quality: q });
          canvas.width = canvas.height = 0;
          progress(i / pdf.numPages, t('busy.pageOf', { i, n: pdf.numPages }));
        }
        out = await savePdfLib(target);
      }
      const after = out.length;
      const pct = Math.round((1 - after / before) * 100);
      result.replaceChildren();
      if (after >= before) {
        result.append(note(t('compress.noGain', { before: formatBytes(before), after: formatBytes(after) }), 'warn'));
        toast(t('compress.kept'));
        return;
      }
      result.append(note(t('compress.result', { before: formatBytes(before), after: formatBytes(after), pct })));
      await app.applyResult(entry, out, t('tool.compress'));
    });

    body.append(el('p.muted', {}, t('tool.compress.desc')),
      el('p', {}, t('compress.current', { size: formatBytes(before) })),
      mode, rasterOpts, primaryButton(t('compress.run'), run, 'file-down'), result);
  },
};
