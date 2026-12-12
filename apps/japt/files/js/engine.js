// Bridge to pdf.js (display/rendering) and pdf-lib (editing). Everything runs locally in the browser.
import * as pdfjs from '../vendor/pdfjs/pdf.min.js';
import * as PDFLib from '../vendor/pdf-lib/pdf-lib.esm.min.js';
import { canvasToBytes } from './util.js';

export { pdfjs, PDFLib };

const VENDOR = new URL('../vendor/pdfjs/', import.meta.url).href;
pdfjs.GlobalWorkerOptions.workerSrc = VENDOR + 'pdf.worker.min.js';

/**
 * Opens a PDF with pdf.js. The bytes are copied because pdf.js transfers the buffer to the worker.
 * onPassword(reason) → Promise<string|null> is asked for protected files.
 */
export async function openWithPdfjs(bytes, { onPassword } = {}) {
  const task = pdfjs.getDocument({
    data: bytes.slice(),
    cMapUrl: VENDOR + 'cmaps/',
    cMapPacked: true,
    standardFontDataUrl: VENDOR + 'standard_fonts/',
    wasmUrl: VENDOR + 'wasm/',
    iccUrl: VENDOR + 'iccs/',
    enableXfa: false,
    isEvalSupported: false,
  });
  if (onPassword) {
    task.onPassword = async (update, reason) => {
      const pw = await onPassword(reason);
      if (pw == null) task.destroy();
      else update(pw);
    };
  }
  return task.promise;
}

/**
 * Loads a PDF with pdf-lib. Encrypted files need `password` (use '' for files without an open
 * password); without it they are rejected with code ENCRYPTED, a wrong one with WRONG_PASSWORD.
 */
export async function openWithPdfLib(bytes, { password } = {}) {
  try {
    const opts = { updateMetadata: false };
    if (password != null) opts.password = password;
    return await PDFLib.PDFDocument.load(bytes, opts);
  } catch (e) {
    const msg = String(e?.message);
    if (/password incorrect|needs password/i.test(msg)) {
      const err = new Error('wrong password');
      err.code = 'WRONG_PASSWORD';
      throw err;
    }
    if (/encrypt/i.test(msg)) {
      const err = new Error('encrypted');
      err.code = 'ENCRYPTED';
      throw err;
    }
    throw e;
  }
}

/** Human-readable list of what an encrypted PDF forbids (pdf.js permission flags → i18n keys). */
export function deniedPermissions(permissions) {
  if (!permissions) return [];
  const F = pdfjs.PermissionFlag;
  const has = (f) => permissions.includes(f);
  const denied = [];
  if (!has(F.PRINT)) denied.push('perm.print');
  else if (!has(F.PRINT_HIGH_QUALITY)) denied.push('perm.printHigh');
  if (!has(F.COPY)) denied.push('perm.copy');
  if (!has(F.MODIFY_CONTENTS)) denied.push('perm.modify');
  if (!has(F.MODIFY_ANNOTATIONS)) denied.push('perm.annotate');
  if (!has(F.FILL_INTERACTIVE_FORMS)) denied.push('perm.forms');
  if (!has(F.ASSEMBLE)) denied.push('perm.assemble');
  return denied;
}

/** Saves a pdf-lib document. */
export async function savePdfLib(doc, { objectStreams = true } = {}) {
  return doc.save({ useObjectStreams: objectStreams, addDefaultPage: false });
}

/** Renders a pdf.js page into a canvas. scale = pixels per PDF point. */
export async function renderPageCanvas(page, scale, { rotation = 0, background = '#ffffff', annotations = true } = {}) {
  const viewport = page.getViewport({ scale, rotation: (page.rotate + rotation) % 360 });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({
    canvasContext: ctx,
    canvas,
    viewport,
    background,
    annotationMode: annotations ? pdfjs.AnnotationMode.ENABLE : pdfjs.AnnotationMode.DISABLE,
  }).promise;
  return { canvas, viewport };
}

/**
 * Builds new PDF pages from rendered canvases (rasterization). Used for strong compression and
 * safe redaction: the page's original content is no longer contained afterwards.
 * pages: array of { canvas, widthPt, heightPt }
 */
export async function imagesToPdfPages(target, pages, { type = 'image/jpeg', quality = 0.8 } = {}) {
  for (const p of pages) {
    const bytes = await canvasToBytes(p.canvas, type, quality);
    const img = type === 'image/png' ? await target.embedPng(bytes) : await target.embedJpg(bytes);
    const page = target.addPage([p.widthPt, p.heightPt]);
    page.drawImage(img, { x: 0, y: 0, width: p.widthPt, height: p.heightPt });
  }
}

/** Loads an image file as a bitmap (the browser applies EXIF orientation). */
export async function loadImageBitmap(file) {
  return createImageBitmap(file, { imageOrientation: 'from-image' });
}

/**
 * Prepares an image for embedding: unrotated JPEG and PNG are used as is,
 * everything else (WebP, GIF, BMP, rotated photos) is re-encoded through a canvas.
 */
export async function imageForEmbedding(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
  const isPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  if (isPng) return { kind: 'png', bytes };
  if (isJpeg && jpegOrientation(bytes) <= 1 && !isCmykJpeg(bytes)) return { kind: 'jpg', bytes };
  const bmp = await loadImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  const ctx = canvas.getContext('2d');
  if (isJpeg) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  ctx.drawImage(bmp, 0, 0);
  bmp.close?.();
  return isJpeg
    ? { kind: 'jpg', bytes: await canvasToBytes(canvas, 'image/jpeg', 0.92) }
    : { kind: 'png', bytes: await canvasToBytes(canvas, 'image/png') };
}

/** Reads the EXIF orientation (1–8) of a JPEG, 0 if there is none. */
export function jpegOrientation(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let off = 2;
  while (off + 4 < view.byteLength) {
    const marker = view.getUint16(off);
    const size = view.getUint16(off + 2);
    if (marker === 0xffe1 && view.getUint32(off + 4) === 0x45786966) {
      const tiff = off + 10;
      const little = view.getUint16(tiff) === 0x4949;
      const ifd = tiff + view.getUint32(tiff + 4, little);
      const n = view.getUint16(ifd, little);
      for (let i = 0; i < n; i++) {
        const entry = ifd + 2 + i * 12;
        if (entry + 10 > view.byteLength) return 0;
        if (view.getUint16(entry, little) === 0x0112) return view.getUint16(entry + 8, little);
      }
      return 0;
    }
    if ((marker & 0xff00) !== 0xff00 || marker === 0xffda) break;
    off += 2 + size;
  }
  return 0;
}

function isCmykJpeg(bytes) {
  // Find the SOF segment and check the component count (4 = CMYK, poorly supported by pdf-lib)
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let off = 2;
  while (off + 9 < view.byteLength) {
    const marker = view.getUint16(off);
    if ((marker & 0xff00) !== 0xff00) return false;
    const size = view.getUint16(off + 2);
    if (marker >= 0xffc0 && marker <= 0xffcf && ![0xffc4, 0xffc8, 0xffcc].includes(marker)) {
      return view.getUint8(off + 9) === 4;
    }
    off += 2 + size;
  }
  return false;
}

/** Standard page sizes in PDF points. */
export const PAGE_SIZES = {
  A4: [595.28, 841.89],
  A3: [841.89, 1190.55],
  A5: [419.53, 595.28],
  Letter: [612, 792],
  Legal: [612, 1008],
};

/** Checks whether a text can be shown with a standard font (WinAnsi). */
export function winAnsiSafe(font, text) {
  try { font.encodeText(text); return true; } catch { return false; }
}
