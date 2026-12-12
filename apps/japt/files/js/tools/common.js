// Shared building blocks for tool panels.
import { el, icon, toast, parsePageRanges } from '../util.js';
import { t } from '../i18n.js';

let uid = 0;
const nextId = (p) => `${p}-${++uid}`;

export function field(label, control, hint) {
  const target = control.input || control;
  const id = target.id || (target.id = nextId('f'));
  return el('div.field', {},
    el('label', { for: id }, label),
    control,
    hint ? el('small.hint', {}, hint) : null);
}

export function textInput(value = '', attrs = {}) {
  return el('input.input', { type: 'text', value, ...attrs });
}

export function numberInput(value, { min, max, step = 1, ...attrs } = {}) {
  return el('input.input', { type: 'number', value: String(value), min, max, step, ...attrs });
}

export function selectInput(options, value) {
  const s = el('select.input');
  for (const [v, label] of options) s.append(el('option', { value: v, selected: v === value }, label));
  return s;
}

export function checkbox(label, checked = false) {
  const input = el('input', { type: 'checkbox', checked, id: nextId('c') });
  const wrap = el('label.check', { for: input.id }, input, el('span', {}, label));
  wrap.input = input;
  return wrap;
}

export function radioGroup(name, options, value) {
  const group = el('div.radio-group', { role: 'radiogroup' });
  for (const [v, label, hint] of options) {
    const input = el('input', { type: 'radio', name, value: v, checked: v === value, id: nextId('r') });
    group.append(el('label.radio', { for: input.id }, input, el('span', {}, el('strong', {}, label), hint ? el('small', {}, hint) : null)));
  }
  group.value = () => group.querySelector('input:checked')?.value;
  return group;
}

export function rangeInput(value, min, max, step = 1, format = (v) => v) {
  const out = el('output', {}, format(value));
  const input = el('input.slider', { type: 'range', min, max, step, value: String(value) });
  input.addEventListener('input', () => { out.textContent = format(+input.value); });
  const wrap = el('div.slider-row', {}, input, out);
  wrap.input = input;
  return wrap;
}

export function pagesField(entry, { label = t('pages.which'), placeholder } = {}) {
  const input = textInput('', { placeholder: placeholder || t('pages.placeholder', { n: entry.doc.numPages }), inputmode: 'numeric' });
  const f = field(label, input, t('pages.hint'));
  f.input = input;
  f.read = () => parsePageRanges(input.value, entry.doc.numPages);
  return f;
}

export function primaryButton(label, onclick, iconName = 'check') {
  return el('button.btn.primary.block', { type: 'button', onclick }, icon(iconName, 16), label);
}

export function note(text, kind = 'info') {
  return el(`div.note.${kind}`, {}, icon(kind === 'warn' ? 'circle-alert' : 'info', 16), el('span', {}, text));
}

/** Load the entry's pdf-lib document (entered form values are applied first). */
export async function loadLib(entry) {
  return entry.doc.openLib();
}

/** Consistent error reporting for tools. */
export function reportError(e) {
  if (!e?.code) console.error(e); // coded errors are expected and shown as a toast
  if (e?.code === 'RESTRICTED') toast(t('err.restricted'), 'error', 9000);
  else if (e?.code === 'ENCRYPTED') toast(t('err.encrypted'), 'error', 8000);
  else if (e?.code === 'WRONG_PASSWORD') toast(t('pw.wrong'), 'error', 6000);
  else toast(e?.message && !/^[A-Z][a-z]+Error$/.test(e.name || '') ? e.message : t('err.generic', { msg: e?.message || e }), 'error', 7000);
}

/** Runs a tool with progress and error handling. */
export async function runSafe(app, label, fn) {
  try { return await app.busy(label, fn); }
  catch (e) { reportError(e); return undefined; }
}

/**
 * Visible frame of a pdf-lib page (honours /Rotate and the CropBox).
 * "Visual" coordinates: origin at the bottom left of the page as displayed.
 * at(vx, vy) → content coordinates; angle(θ) → content angle for the visible angle θ.
 */
export function pageFrame(page) {
  const box = page.getCropBox();
  const r = ((page.getRotation().angle % 360) + 360) % 360;
  const w = box.width, h = box.height;
  const W = r % 180 ? h : w;
  const H = r % 180 ? w : h;
  const at = (vx, vy) => {
    let cx, cy;
    if (r === 90) { cx = w - vy; cy = vx; }
    else if (r === 180) { cx = w - vx; cy = h - vy; }
    else if (r === 270) { cx = vy; cy = h - vx; }
    else { cx = vx; cy = vy; }
    return { x: box.x + cx, y: box.y + cy };
  };
  return { W, H, at, angle: (deg) => deg + r, rotation: r };
}

/** Rotate the point (dx,dy) by an angle (degrees, counter-clockwise). */
export function rotateVec(dx, dy, deg) {
  const a = (deg * Math.PI) / 180;
  return { x: dx * Math.cos(a) - dy * Math.sin(a), y: dx * Math.sin(a) + dy * Math.cos(a) };
}

export const FONT_CHOICES = [
  ['Helvetica', 'Helvetica'],
  ['HelveticaBold', 'Helvetica Bold'],
  ['TimesRoman', 'Times'],
  ['TimesRomanBold', 'Times Bold'],
  ['Courier', 'Courier'],
];

export function colorInput(value = '#000000') {
  return el('input.input.color', { type: 'color', value });
}
