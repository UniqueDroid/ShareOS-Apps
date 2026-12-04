// Tool catalogue. One colour per category, as in PDFCraft.
import combine from './combine.js';
import organize from './organize.js';
import split from './split.js';
import rotate from './rotate.js';
import deletePages from './delete-pages.js';
import compress from './compress.js';
import watermark from './watermark.js';
import pageNumbers from './page-numbers.js';
import imagesToPdf from './images-to-pdf.js';
import pdfToImages from './pdf-to-images.js';
import pdfToText from './pdf-to-text.js';
import fillSign from './fill-sign.js';
import redact from './redact.js';
import metadata from './metadata.js';

export const HUE = {
  red: '#E03E3E', purple: '#8E4EE6', blue: '#3A6FE8', green: '#2D9D5B', orange: '#E88A1A', teal: '#149CA8', pink: '#D63B8F',
};

const planned = (id, label, desc, icon, hue, modes, plannedText) => ({ id, label, desc, icon, hue, modes, planned: true, plannedText, kind: 'panel' });

export const TOOLS = [
  { ...fillSign, hue: HUE.purple, modes: ['edit', 'sign'] },
  { ...combine, hue: HUE.blue, modes: ['edit', 'convert'] },
  { ...organize, hue: HUE.green, modes: ['edit'] },
  { ...split, hue: HUE.orange, modes: ['edit', 'convert'] },
  { ...compress, hue: HUE.red, modes: ['convert'] },
  { ...watermark, hue: HUE.pink, modes: ['edit'] },
  { ...pageNumbers, hue: HUE.teal, modes: ['edit'] },
  { ...rotate, hue: HUE.green, modes: ['edit'] },
  { ...deletePages, hue: HUE.red, modes: ['edit'] },
  { ...redact, hue: HUE.red, modes: ['edit', 'sign'] },
  { ...imagesToPdf, hue: HUE.blue, modes: ['convert'] },
  { ...pdfToImages, hue: HUE.purple, modes: ['convert'] },
  { ...pdfToText, hue: HUE.teal, modes: ['convert'] },
  { ...metadata, hue: HUE.orange, modes: ['edit'] },
  planned('protect', 'tool.protect', 'tool.protect.desc', 'lock', HUE.blue, ['sign'], 'planned.protect'),
  planned('unlock', 'tool.unlock', 'tool.unlock.desc', 'lock-open', HUE.teal, ['sign'], 'planned.protect'),
];

export const toolById = (id) => TOOLS.find((tl) => tl.id === id);
