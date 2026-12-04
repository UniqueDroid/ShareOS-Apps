// Split a PDF: single pages, every N pages, by ranges, or extract pages.
import { el, downloadBytes, makeZip, downloadBlob, baseName, parseRangeGroups, parsePageRanges } from '../util.js';
import { t } from '../i18n.js';
import { PDFLib, savePdfLib } from '../engine.js';
import { field, textInput, numberInput, radioGroup, primaryButton, loadLib, runSafe, checkbox, note } from './common.js';

export default {
  id: 'split',
  label: 'tool.split',
  desc: 'tool.split.desc',
  icon: 'scissors',
  kind: 'panel',
  needsDoc: true,
  keywords: 'extract trennen aufteilen extrahieren',
  open({ app, entry }, body) {
    const n = entry.doc.numPages;
    const mode = radioGroup('split-mode', [
      ['extract', t('split.extract'), t('split.extract.hint')],
      ['ranges', t('split.ranges'), t('split.ranges.hint')],
      ['every', t('split.every'), t('split.every.hint')],
      ['single', t('split.single'), t('split.single.hint', { n })],
    ], 'extract');
    const ranges = textInput('', { placeholder: n > 4 ? `1-2, 3-${n}` : '1, 2' });
    const rangesField = field(t('pages.which'), ranges, t('pages.hint'));
    const every = numberInput(2, { min: 1, max: n });
    const everyField = field(t('split.everyN'), every);
    const openTab = checkbox(t('split.openTab'), true);
    const sync = () => {
      const m = mode.value();
      rangesField.hidden = !(m === 'extract' || m === 'ranges');
      everyField.hidden = m !== 'every';
      openTab.hidden = m !== 'extract';
    };
    mode.addEventListener('change', sync);
    sync();

    const run = () => runSafe(app, t('busy.working'), async (progress) => {
      const m = mode.value();
      let groups;
      if (m === 'extract') groups = [parsePageRanges(ranges.value, n, { keepOrder: true })];
      else if (m === 'ranges') {
        if (!ranges.value.trim()) throw new Error(t('err.rangeEmpty'));
        groups = parseRangeGroups(ranges.value, n);
      } else if (m === 'every') {
        const k = Math.max(1, parseInt(every.value, 10) || 1);
        groups = [];
        for (let i = 0; i < n; i += k) groups.push(Array.from({ length: Math.min(k, n - i) }, (_, j) => i + j));
      } else groups = Array.from({ length: n }, (_, i) => [i]);

      const src = await loadLib(entry);
      const base = baseName(entry.doc.name);
      const files = [];
      for (let gi = 0; gi < groups.length; gi++) {
        const g = groups[gi];
        const out = await PDFLib.PDFDocument.create();
        const pages = await out.copyPages(src, g);
        pages.forEach((p) => out.addPage(p));
        const label = g.length === 1 ? `${g[0] + 1}` : `${g[0] + 1}-${g.at(-1) + 1}`;
        files.push({ name: `${base}_${t('page.short')}${label}.pdf`, bytes: await savePdfLib(out) });
        progress((gi + 1) / groups.length, t('busy.fileOf', { i: gi + 1, n: groups.length }));
      }
      if (files.length === 1) {
        if (m === 'extract' && openTab.input.checked) await app.openBytes(files[0].name, files[0].bytes, { dirty: true });
        else downloadBytes(files[0].bytes, files[0].name);
      } else {
        downloadBlob(makeZip(files), `${base}_${t('split.zipName')}.zip`);
      }
      return files.length;
    });

    body.append(
      el('p.muted', {}, t('tool.split.desc')),
      mode, rangesField, everyField, openTab,
      note(t('split.note')),
      primaryButton(t('split.run'), run, 'scissors'));
  },
};
