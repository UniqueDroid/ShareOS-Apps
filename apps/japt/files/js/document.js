// An open document: its bytes, the undo history and the pdf.js object used for display.
import { openWithPdfjs, openWithPdfLib, pdfjs } from './engine.js';
import { modal, el } from './util.js';
import { t } from './i18n.js';

let nextId = 1;
const MAX_HISTORY = 20;

export class PdfDocument {
  constructor(name, bytes) {
    this.id = nextId++;
    this.name = name || 'document.pdf';
    this.bytes = bytes;
    this.history = [];
    this.dirty = false;
    this.pdf = null;
    this.password = null;
    this.listeners = new Set();
  }

  /**
   * Opens the current bytes with pdf.js. A known password (from an earlier prompt or set by
   * "Protect PDF") is tried first; otherwise the user is asked.
   */
  async load() {
    const old = this.pdf;
    let triedKnown = false;
    let entered = null;
    this.pdf = await openWithPdfjs(this.bytes, {
      onPassword: async (reason) => {
        if (!triedKnown && this.password) { triedKnown = true; return this.password; }
        entered = await askPassword(this.name, reason === 2 || triedKnown);
        return entered;
      },
    });
    if (entered != null) this.password = entered;
    const perms = await this.pdf.getPermissions().catch(() => null);
    this.permissions = perms ? Array.from(perms) : null; // pdf.js may return a Set or an array
    this.encrypted = !!this.permissions || await isEncrypted(this.pdf);
    old?.loadingTask.destroy();
    this.numPages = this.pdf.numPages;
    return this;
  }

  /**
   * True when the PDF is encrypted and its permissions forbid changing content or pages.
   * Such files are only edited after "Remove protection" with the owner password.
   */
  get restricted() {
    if (!this.encrypted || !this.permissions) return false;
    const F = pdfjs.PermissionFlag;
    return !(this.permissions.includes(F.MODIFY_CONTENTS) && this.permissions.includes(F.ASSEMBLE));
  }

  /** Opens the current bytes with pdf-lib for editing (decrypted, respecting restrictions). */
  async openLib() {
    await this.commitForms();
    if (this.restricted) {
      const err = new Error('restricted');
      err.code = 'RESTRICTED';
      throw err;
    }
    return openWithPdfLib(this.bytes, this.encrypted ? { password: this.password ?? '' } : {});
  }

  /** Replaces the content with new bytes (e.g. after a tool ran) and keeps the previous state. */
  async replace(bytes, label) {
    await this.commitForms();
    this.history.push({ bytes: this.bytes, label });
    if (this.history.length > MAX_HISTORY) this.history.shift();
    this.bytes = bytes;
    this.dirty = true;
    await this.load();
    this.emit('replaced', { label });
  }

  get canUndo() { return this.history.length > 0; }

  async undo() {
    const prev = this.history.pop();
    if (!prev) return null;
    this.bytes = prev.bytes;
    this.dirty = this.history.length > 0;
    await this.load();
    this.emit('replaced', { label: prev.label, undo: true });
    return prev.label;
  }

  /** Number of form values the user has entered in the viewer. */
  get pendingFormValues() { return this.pdf?.annotationStorage?.size || 0; }

  /** Writes entered form values into the bytes so tools work with them. */
  async commitForms() {
    if (!this.pdf || !this.pendingFormValues) return;
    const data = await this.pdf.saveDocument();
    this.bytes = new Uint8Array(data);
    this.dirty = true;
  }

  /** Bytes to save – including filled-in form fields. */
  async bytesForSave() {
    if (this.pdf && this.pendingFormValues) return new Uint8Array(await this.pdf.saveDocument());
    return this.bytes;
  }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(type, detail) { for (const fn of this.listeners) fn(type, detail); }

  destroy() { this.pdf?.loadingTask.destroy(); this.listeners.clear(); }
}

async function isEncrypted(pdf) {
  try {
    const md = await pdf.getMetadata();
    return !!md?.info?.EncryptFilterName;
  } catch { return false; }
}

function askPassword(name, wrong) {
  const input = el('input.input', { type: 'password', autocomplete: 'off', 'aria-label': t('password') });
  return modal({
    title: t('pw.title'),
    body: el('div.stack', {},
      el('p', {}, t('pw.text', { name })),
      wrong ? el('p.error-text', {}, t('pw.wrong')) : null,
      input),
    actions: [
      { label: t('cancel'), value: null },
      { label: t('open'), primary: true, onClick: () => input.value },
    ],
    onOpen: (dlg) => {
      input.focus();
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') dlg.querySelector('.btn.primary').click(); });
    },
  });
}
