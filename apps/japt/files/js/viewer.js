// Continuous page view with lazy rendering, a text layer (selection/search) and a form layer.
import { pdfjs } from './engine.js';
import { el, clamp } from './util.js';

const CSS_UNITS = 96 / 72; // 100 % = real size on screen
const ZOOM_STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5];

/** Minimal link service for internal jumps and external links in the annotation layer. */
class LinkService {
  constructor(viewer) { this.viewer = viewer; this.externalLinkTarget = 2; this.externalLinkRel = 'noopener noreferrer nofollow'; }
  get pagesCount() { return this.viewer.doc.numPages; }
  get page() { return this.viewer.currentPage; }
  set page(n) { this.viewer.goToPage(n); }
  get rotation() { return this.viewer.rotation; }
  set rotation(_) {}
  addLinkAttributes(link, url, newWindow) {
    link.href = link.title = url;
    link.target = '_blank';
    link.rel = this.externalLinkRel;
  }
  getDestinationHash() { return '#'; }
  getAnchorUrl() { return '#'; }
  async goToDestination(dest) { await this.viewer.goToDestination(dest); }
  executeNamedAction(action) {
    const v = this.viewer;
    if (action === 'NextPage') v.goToPage(v.currentPage + 1);
    else if (action === 'PrevPage') v.goToPage(v.currentPage - 1);
    else if (action === 'FirstPage') v.goToPage(1);
    else if (action === 'LastPage') v.goToPage(v.doc.numPages);
  }
  executeSetOCGState() {}
  getAttachmentContent() { return null; }
  isPageVisible() { return true; }
  isPageCached() { return true; }
}

export class Viewer {
  constructor(doc, { onPageChange, onScaleChange, onPageRendered } = {}) {
    this.doc = doc;
    this.onPageChange = onPageChange;
    this.onScaleChange = onScaleChange;
    this.onPageRendered = onPageRendered;
    this.scaleMode = 'auto'; // 'auto' | 'page-width' | 'page-fit' | number
    this.scale = 1;
    this.rotation = 0;
    this.currentPage = 1;
    this.pages = [];
    this.search = null; // { query, matches: Map<pageIndex, [{item,start,len,id}]> }
    this.linkService = new LinkService(this);

    this.root = el('div.viewer-scroll', { tabindex: '0', 'aria-label': doc.name, role: 'region' });
    this.column = el('div.pdfViewer.page-column');
    this.root.append(this.column);
    this.root.addEventListener('scroll', () => this.#onScroll(), { passive: true });
    this.root.addEventListener('wheel', (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      this.zoomBy(e.deltaY < 0 ? 1 : -1);
    }, { passive: false });
    this.resizeObs = new ResizeObserver(() => { if (typeof this.scaleMode === 'string') this.relayout(); });
    this.resizeObs.observe(this.root);
  }

  async init() {
    this.baseSizes = [];
    // Get page sizes up front so the scroll height is right (only the first one exactly for large files).
    const first = await this.doc.pdf.getPage(1);
    const [x0, y0, x1, y1] = first.view;
    for (let i = 0; i < this.doc.numPages; i++) this.baseSizes.push({ w: x1 - x0, h: y1 - y0, rotate: first.rotate, exact: i === 0 });
    this.#buildPages();
    this.relayout();
    // Load the remaining page sizes in the background.
    this.#loadSizes();
  }

  async #loadSizes() {
    const n = this.doc.numPages;
    for (let i = 1; i < n; i++) {
      if (this.destroyed) return;
      const page = await this.doc.pdf.getPage(i + 1);
      const s = this.baseSizes[i];
      const [x0, y0, x1, y1] = page.view;
      const w = x1 - x0, h = y1 - y0;
      if (s.w !== w || s.h !== h || s.rotate !== page.rotate) {
        Object.assign(s, { w, h, rotate: page.rotate });
        this.#sizePage(i);
      }
      s.exact = true;
    }
    if (this.scaleMode === 'auto' && !this.destroyed) this.relayout();
  }

  #buildPages() {
    this.column.replaceChildren();
    this.pages = [];
    this.io?.disconnect();
    this.io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        const p = this.pages[+e.target.dataset.index];
        p.visible = e.isIntersecting;
        if (e.isIntersecting) this.#renderPage(p);
      }
    }, { root: this.root, rootMargin: '800px 0px' });
    for (let i = 0; i < this.doc.numPages; i++) {
      const wrap = el('div.page', { dataset: { index: i, pageNumber: i + 1 }, role: 'group', 'aria-label': `${i + 1}` });
      const overlay = el('div.overlay-layer');
      const p = { index: i, wrap, overlay, rendered: null, visible: false, task: null };
      wrap.append(el('div.page-loading'), overlay);
      this.pages.push(p);
      this.column.append(wrap);
      this.io.observe(wrap);
    }
  }

  #viewportScaleFor(i) { return this.scale * CSS_UNITS; }

  #sizePage(i) {
    const p = this.pages[i];
    const s = this.baseSizes[i];
    const rot = (s.rotate + this.rotation) % 180 !== 0;
    const k = this.#viewportScaleFor(i);
    const w = Math.floor((rot ? s.h : s.w) * k);
    const h = Math.floor((rot ? s.w : s.h) * k);
    p.wrap.style.width = `${w}px`;
    p.wrap.style.height = `${h}px`;
    p.wrap.style.setProperty('--scale-factor', k);
  }

  #computeAutoScale() {
    const s = this.baseSizes[this.currentPage - 1] || this.baseSizes[0];
    const rot = (s.rotate + this.rotation) % 180 !== 0;
    const pw = (rot ? s.h : s.w) * CSS_UNITS;
    const ph = (rot ? s.w : s.h) * CSS_UNITS;
    const availW = Math.max(100, this.root.clientWidth - 116); // room for the floating toolbar on the left
    const availH = Math.max(100, this.root.clientHeight - 32);
    const widthScale = availW / pw;
    const fitScale = Math.min(widthScale, availH / ph);
    if (this.scaleMode === 'page-width') return widthScale;
    if (this.scaleMode === 'page-fit') return fitScale;
    // auto: the most common page width fits, at most 125 % (like common viewers).
    // Single wider pages (e.g. landscape) may scroll sideways.
    const counts = new Map();
    for (const b of this.baseSizes) {
      const w = Math.round((b.rotate + this.rotation) % 180 ? b.h : b.w);
      counts.set(w, (counts.get(w) || 0) + 1);
    }
    const common = [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0] * CSS_UNITS;
    return Math.min(1.25, availW / common);
  }

  /** Re-layout after zoom/size changes; keeps the current position. */
  relayout() {
    if (!this.pages.length) return;
    const anchor = this.currentPage;
    const wrap = this.pages[anchor - 1]?.wrap;
    const rel = wrap ? (this.root.scrollTop - wrap.offsetTop) / Math.max(1, wrap.offsetHeight) : 0;
    const newScale = typeof this.scaleMode === 'number' ? this.scaleMode : this.#computeAutoScale();
    const changed = Math.abs(newScale - this.scale) > 1e-4 || !this.laidOut;
    this.scale = newScale;
    this.laidOut = true;
    for (let i = 0; i < this.pages.length; i++) this.#sizePage(i);
    if (changed) {
      for (const p of this.pages) this.#invalidate(p);
      if (wrap) this.root.scrollTop = wrap.offsetTop + rel * wrap.offsetHeight;
      for (const p of this.pages) if (p.visible) this.#renderPage(p);
      this.onScaleChange?.(this.scale);
    }
  }

  #invalidate(p) {
    p.task?.cancel();
    p.task = null;
    p.rendered = null;
  }

  async #renderPage(p) {
    const key = `${this.scale}|${this.rotation}`;
    if (p.rendered === key || p.pending === key) return;
    p.pending = key;
    try {
      const page = await this.doc.pdf.getPage(p.index + 1);
      if (this.destroyed || p.pending !== key) return;
      const viewport = page.getViewport({ scale: this.#viewportScaleFor(p.index), rotation: (page.rotate + this.rotation) % 360 });
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      canvas.setAttribute('role', 'presentation');
      const ctx = canvas.getContext('2d', { alpha: false });
      p.task?.cancel();
      p.task = page.render({
        canvasContext: ctx,
        canvas,
        viewport,
        transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null,
        annotationMode: pdfjs.AnnotationMode.ENABLE_FORMS,
        annotationCanvasMap: null,
      });
      await p.task.promise;
      if (p.pending !== key) return;
      const canvasWrap = el('div.canvasWrapper', {}, canvas);
      const textDiv = el('div.textLayer');
      const annDiv = el('div.annotationLayer');
      p.wrap.style.setProperty('--scale-factor', viewport.scale);
      // remove old layers, keep the overlay
      for (const c of [...p.wrap.children]) if (c !== p.overlay) c.remove();
      p.wrap.prepend(canvasWrap, textDiv, annDiv);
      p.viewport = viewport;
      p.rendered = key;
      p.pending = null;

      // Text layer (selection, copying, search hits)
      const textContent = await page.getTextContent({ includeMarkedContent: false });
      const textLayer = new pdfjs.TextLayer({ textContentSource: textContent, container: textDiv, viewport });
      await textLayer.render();
      p.textDivs = textLayer.textDivs;
      p.textStrs = textLayer.textContentItemsStr;
      this.#applyHighlights(p);

      // Form and link layer
      const annotations = await page.getAnnotations({ intent: 'display' });
      if (annotations.length) {
        const layer = new pdfjs.AnnotationLayer({
          div: annDiv, page, viewport, linkService: this.linkService,
          annotationStorage: this.doc.pdf.annotationStorage,
        });
        await layer.render({
          annotations, viewport, div: annDiv, page, linkService: this.linkService,
          renderForms: true, annotationStorage: this.doc.pdf.annotationStorage,
          imageResourcesPath: new URL('../vendor/pdfjs/images/', import.meta.url).href,
          enableScripting: false, hasJSActions: false,
        });
      }
      this.onPageRendered?.(p);
    } catch (e) {
      if (e?.name !== 'RenderingCancelledException') console.warn('Render', e);
      if (p.pending === key) p.pending = null;
    }
  }

  #onScroll() {
    // Find the page that crosses the middle of the visible area
    const mid = this.root.scrollTop + this.root.clientHeight * 0.35;
    let lo = 0, hi = this.pages.length - 1, found = 0;
    while (lo <= hi) {
      const m = (lo + hi) >> 1;
      const w = this.pages[m].wrap;
      if (w.offsetTop <= mid) { found = m; lo = m + 1; } else hi = m - 1;
    }
    const n = found + 1;
    if (n !== this.currentPage) {
      this.currentPage = n;
      this.onPageChange?.(n);
    }
  }

  goToPage(n, { offsetY = 0, smooth = false } = {}) {
    n = clamp(Math.round(n), 1, this.doc.numPages);
    const wrap = this.pages[n - 1].wrap;
    this.root.scrollTo({ top: wrap.offsetTop - 12 + offsetY, behavior: smooth ? 'smooth' : 'auto' });
    this.currentPage = n;
    this.onPageChange?.(n);
  }

  async goToDestination(dest) {
    try {
      const explicit = typeof dest === 'string' ? await this.doc.pdf.getDestination(dest) : dest;
      if (!Array.isArray(explicit)) return;
      const ref = explicit[0];
      const idx = typeof ref === 'object' ? await this.doc.pdf.getPageIndex(ref) : ref;
      let offsetY = 0;
      // /XYZ top left: convert the y coordinate to view space
      if (explicit[1]?.name === 'XYZ' && explicit[3] != null) {
        const page = await this.doc.pdf.getPage(idx + 1);
        const vp = page.getViewport({ scale: this.#viewportScaleFor(idx), rotation: (page.rotate + this.rotation) % 360 });
        const [, y] = vp.convertToViewportPoint(explicit[2] || 0, explicit[3]);
        offsetY = Math.max(0, y);
      }
      this.goToPage(idx + 1, { offsetY });
    } catch (e) { console.warn('Destination not found', e); }
  }

  setScale(mode) {
    this.scaleMode = typeof mode === 'number' ? clamp(mode, 0.1, 8) : mode;
    this.relayout();
  }

  zoomBy(dir) {
    const cur = this.scale;
    let next;
    if (dir > 0) next = ZOOM_STEPS.find((z) => z > cur + 0.001) ?? ZOOM_STEPS.at(-1);
    else next = [...ZOOM_STEPS].reverse().find((z) => z < cur - 0.001) ?? ZOOM_STEPS[0];
    this.setScale(next);
  }

  rotateView(delta) {
    this.rotation = (this.rotation + delta + 360) % 360;
    this.laidOut = false;
    this.relayout();
  }

  /** After a tool ran: rebuild the document, keep the position where possible. */
  async reload() {
    const page = this.currentPage;
    this.laidOut = false;
    await this.init();
    this.goToPage(Math.min(page, this.doc.numPages));
  }

  /* ---------- Search ---------- */

  async find(query, { caseSensitive = false } = {}) {
    const token = (this.searchToken = (this.searchToken || 0) + 1);
    this.clearSearch(false);
    if (!query) return { total: 0 };
    const norm = (s) => (caseSensitive ? s : s.toLocaleLowerCase());
    const q = norm(query);
    const matches = new Map();
    const order = [];
    for (let i = 0; i < this.doc.numPages; i++) {
      const page = await this.doc.pdf.getPage(i + 1);
      const tc = await page.getTextContent();
      if (token !== this.searchToken) return null;
      const list = [];
      tc.items.forEach((item, idx) => {
        const s = norm(item.str || '');
        let from = 0, at;
        while (q && (at = s.indexOf(q, from)) !== -1) {
          const m = { page: i, item: idx, start: at, len: q.length, id: order.length };
          list.push(m);
          order.push(m);
          from = at + q.length;
        }
      });
      if (list.length) matches.set(i, list);
    }
    this.search = { query, matches, order, current: -1 };
    for (const p of this.pages) if (p.rendered) this.#applyHighlights(p);
    return { total: order.length };
  }

  clearSearch(repaint = true) {
    const had = this.search;
    this.search = null;
    if (repaint && had) for (const p of this.pages) if (p.rendered) this.#applyHighlights(p);
  }

  /** Jumps to the next/previous match. Returns the 1-based index. */
  async findStep(dir) {
    const s = this.search;
    if (!s || !s.order.length) return 0;
    s.current = (s.current + dir + s.order.length) % s.order.length;
    const m = s.order[s.current];
    const p = this.pages[m.page];
    if (!p.rendered) {
      this.goToPage(m.page + 1);
      await new Promise((resolve) => {
        const check = () => (p.rendered && p.textDivs ? resolve() : setTimeout(check, 50));
        check();
      });
    }
    this.#applyHighlights(p);
    const mark = p.wrap.querySelector(`mark[data-match="${m.id}"]`);
    if (mark) {
      const top = p.wrap.offsetTop + mark.offsetTop + (mark.offsetParent !== p.wrap ? mark.offsetParent.offsetTop : 0);
      const rect = mark.getBoundingClientRect();
      const rootRect = this.root.getBoundingClientRect();
      this.root.scrollBy({ top: rect.top - rootRect.top - this.root.clientHeight / 3 });
      void top;
    }
    return s.current + 1;
  }

  #applyHighlights(p) {
    if (!p.textDivs) return;
    // restore the original text
    p.textDivs.forEach((div, i) => {
      if (div.dataset.hl) { div.textContent = p.textStrs[i]; delete div.dataset.hl; }
    });
    const list = this.search?.matches.get(p.index);
    if (!list) return;
    const byItem = new Map();
    for (const m of list) (byItem.get(m.item) || byItem.set(m.item, []).get(m.item)).push(m);
    for (const [item, ms] of byItem) {
      const div = p.textDivs[item];
      const str = p.textStrs[item];
      if (!div || str == null) continue;
      div.textContent = '';
      let pos = 0;
      for (const m of ms) {
        if (m.start > pos) div.append(str.slice(pos, m.start));
        const mark = el('mark.hl', { dataset: { match: m.id } }, str.slice(m.start, m.start + m.len));
        if (this.search.current >= 0 && this.search.order[this.search.current] === m) mark.classList.add('selected');
        div.append(mark);
        pos = m.start + m.len;
      }
      if (pos < str.length) div.append(str.slice(pos));
      div.dataset.hl = '1';
    }
  }

  /** Screen point (relative to the page) → the page's PDF coordinates. */
  toPdfPoint(pageIndex, x, y) {
    const p = this.pages[pageIndex];
    return p.viewport.convertToPdfPoint(x, y);
  }

  destroy() {
    this.destroyed = true;
    this.io?.disconnect();
    this.resizeObs.disconnect();
    for (const p of this.pages) p.task?.cancel();
    this.root.remove();
  }
}
