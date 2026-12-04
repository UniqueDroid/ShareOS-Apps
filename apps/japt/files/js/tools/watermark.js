// Stamp a text watermark onto pages.
import { el, hexToRgb01 } from '../util.js';
import { t } from '../i18n.js';
import { PDFLib, savePdfLib, winAnsiSafe } from '../engine.js';
import { field, textInput, numberInput, selectInput, rangeInput, colorInput, pagesField, primaryButton, loadLib, runSafe, pageFrame, rotateVec, FONT_CHOICES } from './common.js';

export default {
  id: 'watermark',
  label: 'tool.watermark',
  desc: 'tool.watermark.desc',
  icon: 'stamp',
  kind: 'panel',
  needsDoc: true,
  keywords: 'stempel stamp vertraulich entwurf draft',
  open({ app, entry }, body) {
    const text = textInput(t('watermark.default'));
    const font = selectInput(FONT_CHOICES, 'HelveticaBold');
    const size = numberInput(64, { min: 6, max: 300 });
    const color = colorInput('#e03e3e');
    const opacity = rangeInput(25, 5, 100, 5, (v) => `${v} %`);
    const angle = selectInput([['45', t('watermark.diagonal')], ['0', t('watermark.horizontal')], ['-45', t('watermark.diagonalDown')], ['90', t('watermark.vertical')]], '45');
    const pos = selectInput([['center', t('pos.center')], ['top', t('pos.top')], ['bottom', t('pos.bottom')]], 'center');
    const pages = pagesField(entry);

    const run = () => runSafe(app, t('busy.working'), async () => {
      const txt = text.value.trim();
      if (!txt) throw new Error(t('watermark.empty'));
      const doc = await loadLib(entry);
      const f = await doc.embedFont(PDFLib.StandardFonts[font.value]);
      if (!winAnsiSafe(f, txt)) throw new Error(t('err.charset'));
      const fs = Math.max(1, +size.value || 48);
      const rgb = hexToRgb01(color.value);
      const theta = +angle.value;
      for (const i of pages.read()) {
        const page = doc.getPage(i);
        const fr = pageFrame(page);
        // Shrink the text if needed so it fits the page
        let s = fs;
        const fitW = (th) => Math.abs(Math.cos(th * Math.PI / 180)) * f.widthOfTextAtSize(txt, s) + Math.abs(Math.sin(th * Math.PI / 180)) * s;
        const limit = (Math.abs(Math.sin(theta * Math.PI / 180)) > 0.5 ? Math.hypot(fr.W, fr.H) : fr.W) * 0.9;
        while (s > 6 && fitW(theta) > limit) s -= 2;
        const tw = f.widthOfTextAtSize(txt, s);
        const th = f.heightAtSize(s, { descender: false });
        const cy = pos.value === 'top' ? fr.H * 0.85 : pos.value === 'bottom' ? fr.H * 0.15 : fr.H / 2;
        const off = rotateVec(-tw / 2, -th / 2, theta);
        const start = fr.at(fr.W / 2 + off.x, cy + off.y);
        page.drawText(txt, {
          x: start.x, y: start.y, size: s, font: f,
          color: PDFLib.rgb(rgb.r, rgb.g, rgb.b),
          opacity: +opacity.input.value / 100,
          rotate: PDFLib.degrees(fr.angle(theta)),
        });
      }
      await app.applyResult(entry, await savePdfLib(doc), t('tool.watermark'));
    });

    body.append(el('p.muted', {}, t('tool.watermark.desc')),
      field(t('watermark.text'), text),
      el('div.row', {}, field(t('font'), font), field(t('size'), size)),
      el('div.row', {}, field(t('color'), color), field(t('watermark.angle'), angle)),
      field(t('opacity'), opacity),
      field(t('position'), pos),
      pages,
      primaryButton(t('watermark.run'), run, 'stamp'));
  },
};
