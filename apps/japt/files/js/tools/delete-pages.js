// Delete pages.
import { el } from '../util.js';
import { t } from '../i18n.js';
import { savePdfLib } from '../engine.js';
import { field, textInput, primaryButton, loadLib, runSafe } from './common.js';
import { parsePageRanges } from '../util.js';

export default {
  id: 'delete-pages',
  label: 'tool.delete',
  desc: 'tool.delete.desc',
  icon: 'trash-2',
  kind: 'panel',
  needsDoc: true,
  keywords: 'entfernen remove löschen',
  open({ app, entry }, body) {
    const input = textInput(String(entry.viewer.currentPage), { inputmode: 'numeric' });
    const run = () => runSafe(app, t('busy.working'), async () => {
      if (!input.value.trim()) throw new Error(t('err.rangeEmpty'));
      const idx = parsePageRanges(input.value, entry.doc.numPages);
      if (idx.length >= entry.doc.numPages) throw new Error(t('delete.all'));
      const doc = await loadLib(entry);
      for (const i of [...idx].sort((a, b) => b - a)) doc.removePage(i);
      await app.applyResult(entry, await savePdfLib(doc), t('tool.delete'));
    });
    body.append(el('p.muted', {}, t('tool.delete.desc')),
      field(t('delete.which'), input, t('pages.hint')),
      primaryButton(t('delete.run'), run, 'trash-2'));
  },
};
