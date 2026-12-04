// Edit document properties (title, author, …).
import { el } from '../util.js';
import { t } from '../i18n.js';
import { PDFLib, savePdfLib } from '../engine.js';
import { field, textInput, primaryButton, loadLib, runSafe, checkbox, reportError } from './common.js';

export default {
  id: 'metadata',
  label: 'tool.metadata',
  desc: 'tool.metadata.desc',
  icon: 'file-cog',
  kind: 'panel',
  needsDoc: true,
  keywords: 'eigenschaften properties titel autor author info',
  async open({ app, entry }, body) {
    let doc;
    try { doc = await loadLib(entry); } catch (e) { reportError(e); body.append(el('p.error-text', {}, t('err.encrypted'))); return; }
    const inputs = {
      title: textInput(doc.getTitle() || ''),
      author: textInput(doc.getAuthor() || ''),
      subject: textInput(doc.getSubject() || ''),
      keywords: textInput(doc.getKeywords() || ''),
      creator: textInput(doc.getCreator() || ''),
      producer: textInput(doc.getProducer() || ''),
    };
    const clearAll = checkbox(t('meta.clear'));
    clearAll.input.addEventListener('change', () => {
      for (const i of Object.values(inputs)) { i.disabled = clearAll.input.checked; }
    });
    const run = () => runSafe(app, t('busy.working'), async () => {
      const d = await loadLib(entry);
      const v = (k) => (clearAll.input.checked ? '' : inputs[k].value.trim());
      d.setTitle(v('title'), { showInWindowTitleBar: !!v('title') });
      d.setAuthor(v('author'));
      d.setSubject(v('subject'));
      d.setKeywords(v('keywords') ? v('keywords').split(/[,;]\s*/) : []);
      d.setCreator(v('creator'));
      d.setProducer(v('producer') || (clearAll.input.checked ? '' : 'JAPT'));
      d.setModificationDate(new Date());
      if (clearAll.input.checked) {
        // Remove XMP metadata so no old values remain
        d.catalog.delete(PDFLib.PDFName.of('Metadata'));
      }
      await app.applyResult(entry, await savePdfLib(d), t('tool.metadata'));
    });
    body.append(el('p.muted', {}, t('tool.metadata.desc')),
      field(t('meta.title'), inputs.title),
      field(t('meta.author'), inputs.author),
      field(t('meta.subject'), inputs.subject),
      field(t('meta.keywords'), inputs.keywords, t('meta.keywordsHint')),
      field(t('meta.creator'), inputs.creator),
      field(t('meta.producer'), inputs.producer),
      clearAll,
      primaryButton(t('meta.run'), run, 'save'));
  },
};
