// Protect a PDF: encrypt it with an open password and/or restrict what readers may do.
import { el, icon } from '../util.js';
import { t } from '../i18n.js';
import { savePdfLib } from '../engine.js';
import { field, selectInput, checkbox, note, primaryButton, loadLib, runSafe } from './common.js';

/** Rough password strength 0–4 (length and character variety). */
export function passwordStrength(pw) {
  if (!pw) return 0;
  let classes = 0;
  if (/[a-z]/.test(pw)) classes++;
  if (/[A-Z]/.test(pw)) classes++;
  if (/[0-9]/.test(pw)) classes++;
  if (/[^A-Za-z0-9]/.test(pw)) classes++;
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (pw.length >= 16) score++;
  if (classes >= 3) score++;
  if (pw.length < 6) score = Math.min(score, 1);
  return Math.min(4, Math.max(1, score));
}

/** Password field with show/hide toggle. */
export function passwordInput(attrs = {}) {
  const input = el('input.input', { type: 'password', autocomplete: 'new-password', spellcheck: 'false', ...attrs });
  const toggle = el('button.icon-btn.pw-toggle', { type: 'button', title: t('pw.show'), 'aria-label': t('pw.show'), 'aria-pressed': 'false',
    onclick: () => {
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      toggle.setAttribute('aria-pressed', String(show));
      toggle.replaceChildren(icon(show ? 'eye-off' : 'eye', 16));
    } }, icon('eye', 16));
  const wrap = el('div.pw-wrap', {}, input, toggle);
  wrap.input = input;
  return wrap;
}

function strengthMeter(input) {
  const bar = el('div.strength-bar');
  const label = el('small.strength-label', { 'aria-live': 'polite' });
  const meter = el('div.strength', {}, bar, label);
  const update = () => {
    const s = passwordStrength(input.value);
    meter.dataset.level = String(s);
    label.textContent = input.value ? t(`pw.strength${s}`) : '';
  };
  input.addEventListener('input', update);
  update();
  return meter;
}

export default {
  id: 'protect',
  label: 'tool.protect',
  desc: 'tool.protect.desc',
  icon: 'lock',
  kind: 'panel',
  needsDoc: true,
  keywords: 'passwort password verschlüsseln encrypt schützen protect aes rechte permissions',
  open({ app, entry }, body) {
    const doc = entry.doc;
    const userPw = passwordInput();
    const userPw2 = passwordInput({ autocomplete: 'off' });
    const restrict = checkbox(t('protect.restrict'));
    const ownerPw = passwordInput();
    const ownerPw2 = passwordInput({ autocomplete: 'off' });
    const printing = selectInput([['highResolution', t('protect.printHigh')], ['lowResolution', t('protect.printLow')], ['none', t('protect.printNone')]], 'highResolution');
    const perms = {
      copying: checkbox(t('protect.allowCopy'), false),
      modifying: checkbox(t('protect.allowModify'), false),
      annotating: checkbox(t('protect.allowAnnotate'), false),
      fillingForms: checkbox(t('protect.allowForms'), true),
      documentAssembly: checkbox(t('protect.allowAssemble'), false),
      contentAccessibility: checkbox(t('protect.allowAccessibility'), true),
    };
    const algorithm = selectInput([['AES-256', t('protect.aes256')], ['AES-128', t('protect.aes128')]], 'AES-256');
    const restrictBox = el('div.stack.sub-box', {},
      field(t('protect.ownerPw'), ownerPw, t('protect.ownerPwHint')),
      field(t('protect.repeat'), ownerPw2),
      field(t('protect.printing'), printing),
      ...Object.values(perms),
      note(t('protect.restrictNote'), 'warn'));
    const sync = () => { restrictBox.hidden = !restrict.input.checked; };
    restrict.input.addEventListener('change', sync);
    sync();
    const error = el('p.error-text', { role: 'alert' });

    const run = () => {
      error.textContent = '';
      const u = userPw.input.value, u2 = userPw2.input.value;
      const o = ownerPw.input.value, o2 = ownerPw2.input.value;
      const limited = restrict.input.checked;
      if (!u && !limited) { error.textContent = t('protect.needSomething'); return; }
      if (u !== u2) { error.textContent = t('protect.mismatch'); return; }
      if (limited) {
        if (!o) { error.textContent = t('protect.needOwner'); return; }
        if (o !== o2) { error.textContent = t('protect.mismatchOwner'); return; }
        if (o === u) { error.textContent = t('protect.ownerSame'); return; }
      }
      return runSafe(app, t('busy.encrypting'), async () => {
        const lib = await loadLib(entry);
        const permissions = limited
          ? {
            printing: printing.value === 'none' ? false : printing.value,
            ...Object.fromEntries(Object.entries(perms).map(([k, c]) => [k, c.input.checked])),
          }
          : { printing: 'highResolution', copying: true, modifying: true, annotating: true, fillingForms: true, contentAccessibility: true, documentAssembly: true };
        lib.encrypt({ userPassword: u, ownerPassword: limited ? o : u, permissions, algorithm: algorithm.value });
        const bytes = await savePdfLib(lib);
        doc.password = u;
        await app.applyResult(entry, bytes, t('tool.protect'));
        for (const w of [userPw, userPw2, ownerPw, ownerPw2]) w.input.value = '';
        userPw.input.dispatchEvent(new Event('input'));
      });
    };

    body.append(el('p.muted', {}, t('tool.protect.desc')));
    if (doc.encrypted) body.append(note(t('protect.already')));
    body.append(
      field(t('protect.userPw'), userPw, t('protect.userPwHint')),
      strengthMeter(userPw.input),
      field(t('protect.repeat'), userPw2),
      restrict,
      restrictBox,
      field(t('protect.algorithm'), algorithm),
      note(t('protect.forgetNote'), 'warn'),
      error,
      primaryButton(t('protect.run'), run, 'lock'));
  },
};
