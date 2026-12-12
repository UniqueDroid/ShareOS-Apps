// Redact: mark areas (also via text search) and remove them permanently.
// Affected pages are rebuilt as images – the covered content is really gone afterwards.
import { el, icon } from '../util.js';
import { t } from '../i18n.js';
import { PDFLib, pdfjs, savePdfLib, renderPageCanvas, imagesToPdfPages } from '../engine.js';
import { field, textInput, selectInput, checkbox, note, primaryButton, runSafe } from './common.js';
import { OverlayEditor } from './overlay.js';
import { toast } from '../util.js';

const measureCtx = document.createElement('canvas').getContext('2d');
function measure(text, family) {
  measureCtx.font = `100px ${family}`;
  return measureCtx.measureText(text).width;
}

export default {
  id: 'redact',
  label: 'tool.redact',
  desc: 'tool.redact.desc',
  icon: 'square-dashed',
  kind: 'panel',
  needsDoc: true,
  keywords: 'schwärzen redact anonymisieren dsgvo zensieren',
  open({ app, entry, rects: presetRects }, body) {
    const status = el('p.small', { 'aria-live': 'polite' });
    const editor = new OverlayEditor(entry, {
      drawRects: true,
      onChange: () => {
        const pages = new Set(editor.items.map((i) => i.page)).size;
        status.textContent = editor.items.length ? t('redact.count', { n: editor.items.length, pages }) : t('redact.none');
        applyBtn.disabled = !editor.items.length;
      },
    });
    editor.attach();

    const term = textInput('', { placeholder: t('redact.searchPh') });
    const caseBox = checkbox(t('redact.case'));
    const findBtn = el('button.btn.block', { type: 'button', onclick: () => findAndMark() }, icon('search', 16), t('redact.find'));
    const dpi = selectInput([['150', '150 dpi'], ['200', '200 dpi'], ['300', '300 dpi']], '200');
    const color = selectInput([['#000000', t('redact.black')], ['#ffffff', t('redact.white')]], '#000000');

    async function findAndMark() {
      const q = term.value.trim();
      if (!q) return;
      const cs = caseBox.input.checked;
      const norm = (s) => (cs ? s : s.toLocaleLowerCase());
      const nq = norm(q);
      let found = 0;
      await runSafe(app, t('busy.searching'), async (progress) => {
        const pdf = entry.doc.pdf;
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const vp = page.getViewport({ scale: 1, rotation: page.rotate });
          const tc = await page.getTextContent();
          for (const item of tc.items) {
            const s = norm(item.str || '');
            let at = -1, from = 0;
            while ((at = s.indexOf(nq, from)) !== -1) {
              from = at + nq.length;
              // Text item rectangle in view coordinates, partial matches proportionally
              const tx = pdfjs.Util.transform(vp.transform, item.transform);
              const fontH = Math.hypot(tx[2], tx[3]);
              const angle = Math.atan2(tx[1], tx[0]);
              const totalW = item.width * vp.scale;
              // Width share from the font metrics (as the pdf.js text layer does)
              const family = tc.styles[item.fontName]?.fontFamily || 'sans-serif';
              const full = measure(item.str, family) || 1;
              const x0 = totalW * (measure(item.str.slice(0, at), family) / full);
              const x1 = totalW * (measure(item.str.slice(0, at + nq.length), family) / full);
              // Exact only for horizontal text; rotated text gets a bounding rectangle
              const cos = Math.cos(angle), sin = Math.sin(angle);
              const pts = [[x0, 0.25 * fontH], [x1, 0.25 * fontH], [x0, -fontH], [x1, -fontH]].map(([dx, dy]) => [tx[4] + dx * cos - dy * sin, tx[5] + dx * sin + dy * cos]);
              const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
              const pad = 2;
              editor.add({
                page: i - 1, type: 'rect',
                x: Math.max(0, (Math.min(...xs) - pad) / vp.width),
                y: Math.max(0, (Math.min(...ys) - pad) / vp.height),
                w: (Math.max(...xs) - Math.min(...xs) + 2 * pad) / vp.width,
                h: (Math.max(...ys) - Math.min(...ys) + 2 * pad) / vp.height,
              });
              found++;
            }
          }
          progress(i / pdf.numPages);
        }
      });
      editor.select(null);
      editor.onChange();
      toast(found ? t('redact.found', { n: found }) : t('search.none'), found ? 'success' : 'info');
    }

    const applyBtn = primaryButton(t('redact.apply'), () => runSafe(app, t('busy.redacting'), async (progress) => {
      if (!editor.items.length) return;
      const byPage = new Map();
      for (const it of editor.items) (byPage.get(it.page) || byPage.set(it.page, []).get(it.page)).push(it);
      const src = await entry.doc.openLib();
      const out = await PDFLib.PDFDocument.create();
      // Copy metadata
      out.setTitle(src.getTitle() || '');
      out.setAuthor(src.getAuthor() || '');
      const scale = +dpi.value / 72;
      const n = src.getPageCount();
      for (let i = 0; i < n; i++) {
        const rects = byPage.get(i);
        if (!rects) {
          const [p] = await out.copyPages(src, [i]);
          out.addPage(p);
          continue;
        }
        const page = await entry.doc.pdf.getPage(i + 1);
        const { canvas, viewport } = await renderPageCanvas(page, scale);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = color.value;
        for (const r of rects) ctx.fillRect(Math.floor(r.x * canvas.width), Math.floor(r.y * canvas.height), Math.ceil(r.w * canvas.width) + 1, Math.ceil(r.h * canvas.height) + 1);
        await imagesToPdfPages(out, [{ canvas, widthPt: viewport.width / scale, heightPt: viewport.height / scale }], { type: 'image/png' });
        canvas.width = canvas.height = 0;
        progress((i + 1) / n);
      }
      const bytes = await savePdfLib(out);
      editor.clear();
      await app.applyResult(entry, bytes, t('tool.redact'));
    }), 'square-dashed');
    applyBtn.disabled = true;

    body.append(
      el('p.muted', {}, t('tool.redact.desc')),
      note(t('redact.howto')),
      el('h3', {}, t('redact.byText')),
      field(t('redact.term'), term), caseBox, findBtn,
      el('h3', {}, t('redact.options')),
      el('div.row', {}, field(t('color'), color), field(t('resolution'), dpi)),
      note(t('redact.warn'), 'warn'),
      el('button.btn.block', { type: 'button', onclick: () => editor.clear() }, icon('eraser', 16), t('redact.clear')),
      status,
      applyBtn);
    for (const r of presetRects || []) editor.add({ page: r.page, type: 'rect', x: r.x, y: r.y, w: r.w, h: r.h });
    editor.select(null);
    editor.onChange();
    term.addEventListener('keydown', (e) => { if (e.key === 'Enter') findAndMark(); });
    return () => editor.detach();
  },
};
