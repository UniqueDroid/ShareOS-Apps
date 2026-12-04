// Rotate pages permanently (sets /Rotate, lossless).
import { el } from '../util.js';
import { t } from '../i18n.js';
import { PDFLib, savePdfLib } from '../engine.js';
import { pagesField, radioGroup, primaryButton, loadLib, runSafe } from './common.js';

export default {
  id: 'rotate',
  label: 'tool.rotate',
  desc: 'tool.rotate.desc',
  icon: 'rotate-cw',
  kind: 'panel',
  needsDoc: true,
  keywords: 'drehen rotate quer hochformat',
  open({ app, entry }, body) {
    const pages = pagesField(entry);
    const angle = radioGroup('rot-angle', [
      ['90', t('rotate.right')],
      ['270', t('rotate.left')],
      ['180', t('rotate.180')],
    ], '90');
    const run = () => runSafe(app, t('busy.working'), async () => {
      const idx = pages.read();
      const doc = await loadLib(entry);
      const delta = parseInt(angle.value(), 10);
      for (const i of idx) {
        const p = doc.getPage(i);
        p.setRotation(PDFLib.degrees((p.getRotation().angle + delta) % 360));
      }
      await app.applyResult(entry, await savePdfLib(doc), t('tool.rotate'));
    });
    body.append(el('p.muted', {}, t('tool.rotate.desc')), angle, pages, primaryButton(t('rotate.run'), run, 'rotate-cw'));
  },
};
