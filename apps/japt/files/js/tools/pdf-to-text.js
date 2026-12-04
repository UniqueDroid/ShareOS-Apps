// Export the PDF's text as .txt (embedded text only, no OCR).
import { el, downloadBytes, baseName } from '../util.js';
import { t } from '../i18n.js';
import { pagesField, primaryButton, runSafe, checkbox, note } from './common.js';

/** Joins a page's text items into lines (by their y position). */
export function pageText(textContent) {
  const lines = [];
  let line = '', lastY = null, lastEnd = null;
  for (const item of textContent.items) {
    if (!('str' in item)) continue;
    const y = item.transform[5], x = item.transform[4];
    if (lastY !== null && Math.abs(y - lastY) > Math.max(2, (item.height || 10) * 0.5)) {
      lines.push(line.trimEnd());
      line = '';
      lastEnd = null;
    } else if (lastEnd !== null && x - lastEnd > (item.height || 10) * 0.25 && !line.endsWith(' ') && !item.str.startsWith(' ')) {
      line += ' ';
    }
    line += item.str;
    if (item.hasEOL) { lines.push(line.trimEnd()); line = ''; lastY = null; lastEnd = null; continue; }
    lastY = y;
    lastEnd = x + (item.width || 0);
  }
  if (line) lines.push(line.trimEnd());
  return lines.join('\n');
}

export default {
  id: 'pdf-to-text',
  label: 'tool.toText',
  desc: 'tool.toText.desc',
  icon: 'type',
  kind: 'panel',
  needsDoc: true,
  keywords: 'txt text extrahieren extract',
  open({ app, entry }, body) {
    const pages = pagesField(entry);
    const markers = checkbox(t('toText.markers'), true);
    const preview = el('textarea.input.preview', { readonly: true, rows: 10, 'aria-label': t('preview') });
    let lastText = '';
    const build = async (progress) => {
      const idx = pages.read();
      const parts = [];
      for (let k = 0; k < idx.length; k++) {
        const page = await entry.doc.pdf.getPage(idx[k] + 1);
        const tc = await page.getTextContent();
        const txt = pageText(tc);
        parts.push(markers.input.checked ? `--- ${t('page')} ${idx[k] + 1} ---\n${txt}` : txt);
        progress?.((k + 1) / idx.length);
      }
      return parts.join('\n\n');
    };
    const show = () => runSafe(app, t('busy.working'), async (p) => {
      lastText = await build(p);
      preview.value = lastText.trim() ? lastText : t('toText.empty');
    });
    const save = () => runSafe(app, t('busy.working'), async (p) => {
      lastText = await build(p);
      downloadBytes(new TextEncoder().encode(lastText), `${baseName(entry.doc.name)}.txt`, 'text/plain;charset=utf-8');
    });
    body.append(el('p.muted', {}, t('tool.toText.desc')), pages, markers,
      el('button.btn.block', { type: 'button', onclick: show }, t('toText.preview')),
      preview,
      note(t('toText.ocr')),
      primaryButton(t('toText.run'), save, 'download'));
  },
};
