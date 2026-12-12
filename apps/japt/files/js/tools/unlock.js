// Remove protection: save the PDF without encryption and without restrictions.
// Restrictions are only lifted with the owner password – the open password is not enough.
import { el } from '../util.js';
import { t } from '../i18n.js';
import { savePdfLib, openWithPdfLib, deniedPermissions } from '../engine.js';
import { field, note, primaryButton, runSafe } from './common.js';
import { passwordInput } from './protect.js';

export default {
  id: 'unlock',
  label: 'tool.unlock',
  desc: 'tool.unlock.desc',
  icon: 'lock-open',
  kind: 'panel',
  needsDoc: true,
  keywords: 'entsperren unlock decrypt entschlüsseln passwort entfernen remove password',
  open({ app, entry }, body) {
    const doc = entry.doc;
    body.append(el('p.muted', {}, t('tool.unlock.desc')));
    if (!doc.encrypted) {
      body.append(note(t('unlock.notEncrypted')));
      return;
    }
    const denied = deniedPermissions(doc.permissions);
    body.append(el('dl.info-list', {},
      el('dt', {}, t('unlock.openPw')), el('dd', {}, doc.password ? t('yes') : t('no')),
      el('dt', {}, t('info.restrictions')), el('dd', {}, denied.map((k) => t(k)).join(', ') || t('none'))));

    const save = (password) => runSafe(app, t('busy.working'), async () => {
      await doc.commitForms();
      const lib = await openWithPdfLib(doc.bytes, { password });
      const bytes = await savePdfLib(lib);
      doc.password = null;
      doc.unlockedOnPurpose = true;
      await app.applyResult(entry, bytes, t('tool.unlock'));
    });

    if (!doc.restricted) {
      // The user already opened the file (with its password, if it has one): plain decryption.
      body.append(note(t('unlock.simple')), primaryButton(t('unlock.run'), () => save(doc.password ?? ''), 'lock-open'));
      return;
    }

    const owner = passwordInput({ autocomplete: 'current-password' });
    const error = el('p.error-text', { role: 'alert' });
    const run = () => {
      error.textContent = '';
      const pw = owner.input.value;
      if (!pw) { error.textContent = t('unlock.needOwner'); return; }
      // Only two passwords open the file. One that differs from the open password must be the owner password.
      if (pw === (doc.password ?? '')) { error.textContent = t('unlock.isOpenPw'); return; }
      return save(pw);
    };
    owner.input.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });
    body.append(
      note(t('unlock.restricted')),
      field(t('protect.ownerPw'), owner),
      error,
      primaryButton(t('unlock.run'), run, 'lock-open'));
  },
};
