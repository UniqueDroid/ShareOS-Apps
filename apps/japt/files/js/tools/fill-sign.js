// Fill & Sign: fill form fields; place text, dates, check marks and signatures.
import { el, icon, iconButton, clear, modal, pickFiles, hexToRgb01, canvasToBytes, toast } from '../util.js';
import { t, getLang } from '../i18n.js';
import { PDFLib, savePdfLib, winAnsiSafe } from '../engine.js';
import { field, selectInput, numberInput, colorInput, checkbox, note, primaryButton, loadLib, runSafe, pageFrame } from './common.js';
import { OverlayEditor } from './overlay.js';

const SIG_KEY = 'japt.signature';
const BASELINE = { Helvetica: 0.947, TimesRoman: 0.938, Courier: 0.867 };

export default {
  id: 'fill-sign',
  label: 'tool.fillSign',
  desc: 'tool.fillSign.desc',
  icon: 'signature',
  kind: 'panel',
  needsDoc: true,
  keywords: 'unterschrift signatur sign signature formular ausfüllen fill form text datum',
  open({ app, entry, placeText }, body) {
    const status = el('p.muted.small', { 'aria-live': 'polite' });
    const editor = new OverlayEditor(entry, {
      onChange: (type) => {
        if (type === 'placed') updatePlaceButtons(null);
        status.textContent = editor.items.length ? t('fs.count', { n: editor.items.length }) : '';
      },
    });
    editor.attach();

    const size = numberInput(12, { min: 6, max: 72 });
    const color = colorInput('#1a1a1a');
    const font = selectInput([['Helvetica', 'Helvetica'], ['TimesRoman', 'Times'], ['Courier', 'Courier']], 'Helvetica');
    const fontCss = { Helvetica: 'Helvetica, Arial, sans-serif', TimesRoman: '"Times New Roman", Times, serif', Courier: '"Courier New", Courier, monospace' };
    const placeButtons = [];
    const placeBtn = (type, iconName, label, props) => {
      const b = el('button.place-btn', { type: 'button', 'aria-pressed': 'false', onclick: async () => {
        if (editor.placing?.type === type && editor.placing.key === label) { editor.setPlacing(null); updatePlaceButtons(null); return; }
        const p = typeof props === 'function' ? await props() : props;
        if (!p) return;
        editor.setPlacing(type, p);
        editor.placing.key = label;
        updatePlaceButtons(b);
      } }, icon(iconName, 18), el('span', {}, label));
      placeButtons.push(b);
      return b;
    };
    const updatePlaceButtons = (active) => {
      for (const b of placeButtons) { b.classList.toggle('active', b === active); b.setAttribute('aria-pressed', String(b === active)); }
      hint.hidden = !active;
    };
    const textProps = () => ({ text: '', size: +size.value || 12, color: color.value, font: font.value, fontCss: fontCss[font.value] });
    const today = () => new Date().toLocaleDateString(getLang() === 'de' ? 'de-DE' : 'en-US', { day: '2-digit', month: '2-digit', year: 'numeric' });

    const sigSlot = el('div.sig-slot');
    const renderSig = () => {
      clear(sigSlot);
      const sig = loadSignature();
      if (sig) {
        sigSlot.append(
          placeBtn('image', 'signature', t('fs.placeSig'), () => ({ url: sig.url, bytes: sig.bytes, aspect: sig.aspect })),
          el('div.sig-preview', {}, el('img', { src: sig.url, alt: t('fs.mySig') }),
            iconButton('trash-2', t('fs.forgetSig'), () => { forgetSignature(); renderSig(); })));
      }
      sigSlot.append(el('button.btn.block', { type: 'button', onclick: async () => {
        const created = await createSignature();
        if (created) { renderSig(); sigSlot.querySelector('.place-btn')?.click(); }
      } }, icon('pen-line', 16), sig ? t('fs.newSig') : t('fs.createSig')));
    };
    const hint = el('div.note.info.place-hint', { hidden: true }, icon('mouse-pointer-2', 16), el('span', {}, t('fs.placeHint')));

    const flatten = checkbox(t('fs.flatten'));
    const apply = () => runSafe(app, t('busy.working'), async () => {
      editor.measure();
      const doc = await loadLib(entry);
      const fonts = {};
      const getFont = async (name) => (fonts[name] ||= await doc.embedFont(PDFLib.StandardFonts[name]));
      for (const it of editor.items) {
        const page = doc.getPage(it.page);
        const fr = pageFrame(page);
        const X = it.x * fr.W, Ytop = fr.H - it.y * fr.H;
        const W = it.w * fr.W, H = it.h * fr.H;
        const rot = PDFLib.degrees(fr.angle(0));
        if (it.type === 'text') {
          const txt = (it.text || '').replace(/\r/g, '');
          if (!txt.trim()) continue;
          const f = await getFont(it.font || 'Helvetica');
          if (!winAnsiSafe(f, txt.replace(/\n/g, ''))) throw new Error(t('err.charset'));
          const rgb = hexToRgb01(it.color || '#000000');
          const s = it.size || 12;
          const lineH = s * 1.2;
          txt.split('\n').forEach((line, k) => {
            // Baseline as in the browser (line height 1.2, metrics of the fallback fonts Arial/Times/Courier New)
            const baseline = Ytop - (k * lineH) - s * (BASELINE[it.font] || 0.947);
            const at = fr.at(X, baseline);
            page.drawText(line, { x: at.x, y: at.y, size: s, font: f, color: PDFLib.rgb(rgb.r, rgb.g, rgb.b), rotate: rot });
          });
        } else if (it.type === 'image') {
          const img = await doc.embedPng(it.bytes);
          const at = fr.at(X, Ytop - H);
          page.drawImage(img, { x: at.x, y: at.y, width: W, height: H, rotate: rot });
        } else if (it.type === 'check') {
          const rgb = hexToRgb01(it.color || '#000000');
          const P = (u, v) => fr.at(X + u * W / 16, Ytop - v * H / 16);
          const c = PDFLib.rgb(rgb.r, rgb.g, rgb.b);
          const th = Math.max(1, W / 8);
          page.drawLine({ start: P(2.5, 8.5), end: P(6, 12), thickness: th, color: c, lineCap: PDFLib.LineCapStyle.Round });
          page.drawLine({ start: P(6, 12), end: P(13.5, 4), thickness: th, color: c, lineCap: PDFLib.LineCapStyle.Round });
        }
      }
      if (flatten.input.checked) {
        try { doc.getForm().flatten(); } catch (e) { console.warn(e); toast(t('fs.flattenFailed'), 'error'); }
      }
      if (!editor.items.length && !flatten.input.checked && !entry.doc.dirty) { toast(t('fs.nothing')); return; }
      const bytes = await savePdfLib(doc);
      editor.clear();
      await app.applyResult(entry, bytes, t('tool.fillSign'));
    });

    renderSig();
    body.append(
      el('p.muted', {}, t('tool.fillSign.desc')),
      note(t('fs.formsHint')),
      el('h3', {}, t('fs.add')),
      el('div.place-grid', {},
        placeBtn('text', 'type', t('fs.text'), textProps),
        placeBtn('text', 'list-ordered', t('fs.date'), () => ({ ...textProps(), text: today() })),
        placeBtn('check', 'check', t('fs.check'), () => ({ color: color.value }))),
      hint,
      field(t('font'), font),
      el('div.row', {}, field(t('size'), size), field(t('color'), color)),
      el('h3', {}, t('fs.signature')),
      sigSlot,
      el('hr'),
      flatten,
      status,
      primaryButton(t('fs.apply'), apply, 'check'));

    if (placeText) {
      const item = editor.add({ page: placeText.page, type: 'text', x: placeText.x, y: placeText.y, ...textProps() }, { center: true });
      requestAnimationFrame(() => item.content?.focus());
    }

    return () => editor.detach();
  },
};

/* ---------- Create a signature ---------- */

function loadSignature() {
  if (window.__japtSig) return window.__japtSig;
  try {
    const raw = localStorage.getItem(SIG_KEY);
    if (!raw) return null;
    const { data, aspect } = JSON.parse(raw);
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    const sig = { bytes, aspect, url: URL.createObjectURL(new Blob([bytes], { type: 'image/png' })) };
    window.__japtSig = sig;
    return sig;
  } catch { return null; }
}

function forgetSignature() {
  localStorage.removeItem(SIG_KEY);
  window.__japtSig = null;
}

/** Trims transparent borders and returns PNG bytes. */
async function trimCanvas(canvas) {
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  const data = ctx.getImageData(0, 0, width, height).data;
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (data[(y * width + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) return null;
  const pad = 6;
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(width - 1, x1 + pad); y1 = Math.min(height - 1, y1 + pad);
  const out = document.createElement('canvas');
  out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
  out.getContext('2d').drawImage(canvas, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  return { bytes: await canvasToBytes(out, 'image/png'), aspect: out.width / out.height };
}

async function createSignature() {
  const W = 600, H = 200;
  let mode = 'draw';
  let inkColor = '#1a1a1a';
  const canvas = el('canvas.sig-canvas', { width: W * 2, height: H * 2, 'aria-label': t('fs.drawArea'), role: 'img' });
  const ctx = canvas.getContext('2d');
  ctx.scale(2, 2);
  ctx.lineCap = ctx.lineJoin = 'round';
  let drawing = false, last = null, hasInk = false;
  const pos = (e) => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height }; };
  canvas.addEventListener('pointerdown', (e) => { drawing = true; last = pos(e); canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    const p = pos(e);
    const pressure = e.pressure && e.pointerType === 'pen' ? e.pressure : 0.5;
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 1.5 + pressure * 2.5;
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.quadraticCurveTo(last.x, last.y, (last.x + p.x) / 2, (last.y + p.y) / 2);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    last = p;
    hasInk = true;
  });
  const stop = () => { drawing = false; };
  canvas.addEventListener('pointerup', stop);
  canvas.addEventListener('pointercancel', stop);
  const clearBtn = el('button.btn.sm', { type: 'button', onclick: () => { ctx.clearRect(0, 0, W, H); hasInk = false; } }, t('fs.clear'));

  const typed = el('input.input.sig-type-input', { type: 'text', placeholder: t('fs.typeName'), 'aria-label': t('fs.typeName') });
  const typeFont = selectInput([
    ['"Segoe Script", "Brush Script MT", "Lucida Handwriting", "Apple Chancery", cursive', t('fs.fontScript')],
    ['"Bradley Hand", "Segoe Print", "Comic Sans MS", cursive', t('fs.fontHand')],
    ['Georgia, "Times New Roman", serif', t('fs.fontSerif')],
  ], '"Segoe Script", "Brush Script MT", "Lucida Handwriting", "Apple Chancery", cursive');
  const typedPreview = el('div.sig-typed-preview');
  const syncTyped = () => { typedPreview.textContent = typed.value || t('fs.typeName'); typedPreview.style.fontFamily = typeFont.value; typedPreview.style.color = inkColor; typedPreview.classList.toggle('placeholder', !typed.value); };
  typed.addEventListener('input', syncTyped);
  typeFont.addEventListener('change', syncTyped);

  let uploaded = null;
  const uploadPreview = el('div.sig-upload-preview', {}, el('p.muted', {}, t('fs.uploadHint')));
  const uploadBtn = el('button.btn', { type: 'button', onclick: async () => {
    const [f] = await pickFiles({ accept: 'image/png,image/jpeg,image/webp' });
    if (!f) return;
    uploaded = await createImageBitmap(f);
    const url = URL.createObjectURL(f);
    uploadPreview.replaceChildren(el('img', { src: url, alt: '' }));
  } }, icon('upload', 16), t('fs.uploadBtn'));

  const panes = {
    draw: el('div.sig-pane', {}, canvas, el('div.row.between', {}, el('small.muted', {}, t('fs.drawHint')), clearBtn)),
    type: el('div.sig-pane', { hidden: true }, typed, field(t('font'), typeFont), typedPreview),
    upload: el('div.sig-pane', { hidden: true }, uploadBtn, uploadPreview),
  };
  const tabs = el('div.seg', { role: 'tablist' });
  for (const [id, label] of [['draw', t('fs.draw')], ['type', t('fs.type')], ['upload', t('fs.upload')]]) {
    tabs.append(el('button.seg-btn' + (id === mode ? '.active' : ''), { type: 'button', role: 'tab', 'aria-selected': String(id === mode), onclick: (e) => {
      mode = id;
      tabs.querySelectorAll('.seg-btn').forEach((b) => { b.classList.toggle('active', b === e.currentTarget); b.setAttribute('aria-selected', String(b === e.currentTarget)); });
      for (const [k, p] of Object.entries(panes)) p.hidden = k !== id;
      if (id === 'type') { syncTyped(); typed.focus(); }
    } }, label));
  }
  const colors = el('div.color-dots', { role: 'radiogroup', 'aria-label': t('color') });
  for (const [c, name] of [['#1a1a1a', t('fs.black')], ['#1f3fbf', t('fs.blue')], ['#b3261e', t('fs.red')]]) {
    colors.append(el('button.dot' + (c === inkColor ? '.active' : ''), { type: 'button', role: 'radio', 'aria-checked': String(c === inkColor), title: name, 'aria-label': name, style: { '--c': c }, onclick: (e) => {
      inkColor = c;
      colors.querySelectorAll('.dot').forEach((d) => { d.classList.toggle('active', d === e.currentTarget); d.setAttribute('aria-checked', String(d === e.currentTarget)); });
      syncTyped();
    } }));
  }
  const remember = checkbox(t('fs.remember'));

  const result = await modal({
    title: t('fs.createSig'),
    wide: true,
    body: el('div.stack', {}, tabs, panes.draw, panes.type, panes.upload, el('div.row.between', {}, colors, remember)),
    actions: [
      { label: t('cancel'), value: null },
      { label: t('fs.useSig'), primary: true, onClick: async () => {
        let src;
        if (mode === 'draw') {
          if (!hasInk) { toast(t('fs.emptySig'), 'error'); return false; }
          src = canvas;
        } else if (mode === 'type') {
          if (!typed.value.trim()) { toast(t('fs.emptySig'), 'error'); return false; }
          src = document.createElement('canvas');
          src.width = 1400; src.height = 300;
          const c = src.getContext('2d');
          c.fillStyle = inkColor;
          c.font = `120px ${typeFont.value}`;
          c.textBaseline = 'middle';
          c.fillText(typed.value.trim(), 20, 150, 1360);
        } else {
          if (!uploaded) { toast(t('fs.emptySig'), 'error'); return false; }
          src = document.createElement('canvas');
          src.width = uploaded.width; src.height = uploaded.height;
          const c = src.getContext('2d');
          c.drawImage(uploaded, 0, 0);
          // make a white background transparent
          const img = c.getImageData(0, 0, src.width, src.height);
          for (let i = 0; i < img.data.length; i += 4) {
            const v = Math.min(img.data[i], img.data[i + 1], img.data[i + 2]);
            if (v > 235) img.data[i + 3] = 0;
          }
          c.putImageData(img, 0, 0);
        }
        const trimmed = await trimCanvas(src);
        if (!trimmed) { toast(t('fs.emptySig'), 'error'); return false; }
        return trimmed;
      } },
    ],
  });
  if (!result) return null;
  const sig = { ...result, url: URL.createObjectURL(new Blob([result.bytes], { type: 'image/png' })) };
  window.__japtSig = sig;
  if (remember.input.checked) {
    let bin = '';
    result.bytes.forEach((b) => { bin += String.fromCharCode(b); });
    try { localStorage.setItem(SIG_KEY, JSON.stringify({ data: btoa(bin), aspect: result.aspect })); } catch { toast(t('fs.rememberFailed'), 'error'); }
  }
  return sig;
}
