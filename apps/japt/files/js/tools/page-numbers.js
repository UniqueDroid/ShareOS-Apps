// Add page numbers.
import { el, hexToRgb01 } from '../util.js';
import { t } from '../i18n.js';
import { PDFLib, savePdfLib, winAnsiSafe } from '../engine.js';
import { field, textInput, numberInput, selectInput, colorInput, pagesField, primaryButton, loadLib, runSafe, pageFrame, FONT_CHOICES } from './common.js';

export default {
  id: 'page-numbers',
  label: 'tool.pageNumbers',
  desc: 'tool.pageNumbers.desc',
  icon: 'hash',
  kind: 'panel',
  needsDoc: true,
  keywords: 'nummerierung paginierung bates numbers',
  open({ app, entry }, body) {
    const format = selectInput([
      ['{n}', '1, 2, 3 …'],
      [t('pn.fmtPage'), t('pn.fmtPage').replace('{n}', '1')],
      [t('pn.fmtPageOf'), t('pn.fmtPageOf').replace('{n}', '1').replace('{total}', String(entry.doc.numPages))],
      ['{n} / {total}', `1 / ${entry.doc.numPages}`],
      ['- {n} -', '- 1 -'],
      ['custom', t('pn.custom')],
    ], '{n}');
    const custom = textInput(t('pn.fmtPageOf'), { 'aria-describedby': 'pn-custom-hint' });
    const customField = field(t('pn.pattern'), custom, t('pn.patternHint'));
    const pos = selectInput([
      ['bc', t('pos.bottomCenter')], ['br', t('pos.bottomRight')], ['bl', t('pos.bottomLeft')],
      ['tc', t('pos.topCenter')], ['tr', t('pos.topRight')], ['tl', t('pos.topLeft')],
    ], 'bc');
    const font = selectInput(FONT_CHOICES, 'Helvetica');
    const size = numberInput(11, { min: 5, max: 72 });
    const color = colorInput('#333333');
    const margin = numberInput(10, { min: 0, max: 100 });
    const start = numberInput(1, { min: 0, max: 99999 });
    const pages = pagesField(entry);
    const sync = () => { customField.hidden = format.value !== 'custom'; };
    format.addEventListener('change', sync);
    sync();

    const run = () => runSafe(app, t('busy.working'), async () => {
      const pattern = format.value === 'custom' ? custom.value : format.value;
      const doc = await loadLib(entry);
      const f = await doc.embedFont(PDFLib.StandardFonts[font.value]);
      const fs = Math.max(1, +size.value || 11);
      const rgb = hexToRgb01(color.value);
      const mm = (+margin.value || 0) * 72 / 25.4;
      const idx = pages.read();
      const first = +start.value || 0;
      const total = idx.length + first - 1;
      idx.forEach((pi, k) => {
        const label = pattern.replaceAll('{n}', String(first + k)).replaceAll('{total}', String(total));
        if (!winAnsiSafe(f, label)) throw new Error(t('err.charset'));
        const page = doc.getPage(pi);
        const fr = pageFrame(page);
        const tw = f.widthOfTextAtSize(label, fs);
        const th = f.heightAtSize(fs, { descender: false });
        const p = pos.value;
        const vx = p[1] === 'l' ? mm : p[1] === 'r' ? fr.W - mm - tw : (fr.W - tw) / 2;
        const vy = p[0] === 'b' ? mm : fr.H - mm - th;
        const at = fr.at(vx, vy);
        page.drawText(label, { x: at.x, y: at.y, size: fs, font: f, color: PDFLib.rgb(rgb.r, rgb.g, rgb.b), rotate: PDFLib.degrees(fr.angle(0)) });
      });
      await app.applyResult(entry, await savePdfLib(doc), t('tool.pageNumbers'));
    });

    body.append(el('p.muted', {}, t('tool.pageNumbers.desc')),
      field(t('pn.format'), format), customField,
      field(t('position'), pos),
      el('div.row', {}, field(t('font'), font), field(t('size'), size)),
      el('div.row', {}, field(t('color'), color), field(t('pn.margin'), margin)),
      el('div.row', {}, field(t('pn.start'), start)),
      pages,
      primaryButton(t('pn.run'), run, 'hash'));
  },
};
