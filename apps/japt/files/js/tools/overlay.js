// Placeable objects on top of pages (text, signature, check mark, redaction box).
// Positions are stored as fractions of the displayed page, so they survive any zoom.
import { el, iconButton, clamp } from '../util.js';
import { t } from '../i18n.js';

let nextItemId = 1;

export class OverlayEditor {
  constructor(entry, { onChange, drawRects = false } = {}) {
    this.entry = entry;
    this.viewer = entry.viewer;
    this.items = [];
    this.placing = null; // { type, props } – the next click places it
    this.drawRects = drawRects; // Redact: drag out rectangles
    this.onChange = onChange;
    this.selected = null;
    this.handlers = [];
  }

  attach() {
    if (this.viewer.rotation) { this.viewer.rotation = 0; this.viewer.laidOut = false; this.viewer.relayout(); }
    const root = this.viewer.root;
    root.classList.add('overlay-editing');
    if (this.drawRects) root.classList.add('overlay-draw');
    const down = (e) => this.#onPointerDown(e);
    root.addEventListener('pointerdown', down);
    this.handlers.push(() => root.removeEventListener('pointerdown', down));
    const key = (e) => {
      if (!this.selected || /^(INPUT|TEXTAREA)$/.test(e.target.tagName) || e.target.isContentEditable) return;
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); this.remove(this.selected); }
    };
    window.addEventListener('keydown', key);
    this.handlers.push(() => window.removeEventListener('keydown', key));
  }

  detach() {
    for (const h of this.handlers) h();
    this.handlers = [];
    const root = this.viewer.root;
    root.classList.remove('overlay-editing', 'overlay-draw', 'overlay-placing');
    for (const it of this.items) it.node?.remove();
    this.items = [];
  }

  setPlacing(type, props) {
    this.placing = type ? { type, props } : null;
    this.viewer.root.classList.toggle('overlay-placing', !!type);
  }

  #pageAt(e) {
    const wrap = e.target.closest?.('.page');
    if (!wrap) return null;
    return this.viewer.pages[+wrap.dataset.index];
  }

  #onPointerDown(e) {
    if (e.button !== 0) return;
    if (e.target.closest('.ov-item')) return; // objects handle their own events
    const p = this.#pageAt(e);
    if (!p) { this.select(null); return; }
    const rect = p.wrap.getBoundingClientRect();
    const fx = (e.clientX - rect.left) / rect.width;
    const fy = (e.clientY - rect.top) / rect.height;
    if (this.placing) {
      e.preventDefault();
      const { type, props } = this.placing;
      const item = this.add({ page: p.index, type, x: fx, y: fy, ...props }, { center: true });
      if (!e.shiftKey) this.setPlacing(null);
      this.onChange?.('placed', item);
      if (type === 'text') { item.content?.focus(); requestAnimationFrame(() => item.content?.focus()); }
      return;
    }
    if (this.drawRects) {
      e.preventDefault();
      const item = this.add({ page: p.index, type: 'rect', x: fx, y: fy, w: 0, h: 0 });
      const move = (ev) => {
        const cx = clamp((ev.clientX - rect.left) / rect.width, 0, 1);
        const cy = clamp((ev.clientY - rect.top) / rect.height, 0, 1);
        item.x = Math.min(fx, cx); item.y = Math.min(fy, cy);
        item.w = Math.abs(cx - fx); item.h = Math.abs(cy - fy);
        this.#position(item);
      };
      const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        if (item.w * rect.width < 4 || item.h * rect.height < 4) this.remove(item);
        else this.onChange?.('placed', item);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      return;
    }
    this.select(null);
  }

  /** Adds an object. Default sizes in PDF points are converted to page fractions. */
  add(spec, { center = false } = {}) {
    const p = this.viewer.pages[spec.page];
    const ptW = p.wrap.offsetWidth / (parseFloat(p.wrap.style.getPropertyValue('--scale-factor')) || 1);
    const ptH = p.wrap.offsetHeight / (parseFloat(p.wrap.style.getPropertyValue('--scale-factor')) || 1);
    const item = { id: nextItemId++, w: 0, h: 0, ...spec };
    if (item.type === 'image' && !item.w) {
      const wPt = Math.min(180, ptW * 0.4);
      item.w = wPt / ptW;
      item.h = (wPt / item.aspect) / ptH;
    } else if (item.type === 'check' && !item.w) {
      item.w = 16 / ptW; item.h = 16 / ptH;
    }
    if (center && item.w) { item.x -= item.w / 2; item.y -= item.h / 2; }
    if (item.type === 'text' && center) item.y -= ((item.size || 12) * 0.6) / ptH;
    item.x = clamp(item.x, 0, 1 - (item.w || 0.02));
    item.y = clamp(item.y, 0, 1 - (item.h || 0.02));
    this.items.push(item);
    this.#build(item);
    this.select(item);
    return item;
  }

  remove(item) {
    item.node?.remove();
    this.items = this.items.filter((i) => i !== item);
    if (this.selected === item) this.selected = null;
    this.onChange?.('removed', item);
  }

  clear() { for (const it of [...this.items]) this.remove(it); }

  select(item) {
    if (this.selected?.node) this.selected.node.classList.remove('selected');
    this.selected = item;
    if (item?.node) item.node.classList.add('selected');
    this.onChange?.('selected', item);
  }

  #build(item) {
    const p = this.viewer.pages[item.page];
    const node = el(`div.ov-item.ov-${item.type}`, { tabindex: '0', role: 'group', 'aria-label': t(`ov.${item.type}`) });
    item.node = node;
    if (item.type === 'text') {
      const content = el('div.ov-text', { contenteditable: 'plaintext-only', spellcheck: 'false', role: 'textbox', 'aria-multiline': 'true', 'aria-label': t('ov.text') });
      content.textContent = item.text || '';
      content.style.color = item.color || '#000';
      content.style.fontSize = `calc(var(--scale-factor) * ${item.size || 12}px)`;
      content.style.fontFamily = item.fontCss || 'Helvetica, Arial, sans-serif';
      content.addEventListener('input', () => { item.text = content.innerText.replace(/\n$/, ''); });
      content.addEventListener('blur', () => { if (!content.innerText.trim()) this.remove(item); });
      item.content = content;
      node.append(content);
    } else if (item.type === 'image') {
      node.append(el('img', { src: item.url, alt: '', draggable: 'false' }));
    } else if (item.type === 'check') {
      node.innerHTML = '<svg viewBox="0 0 16 16" width="100%" height="100%" aria-hidden="true"><path d="M2.5 8.5l3.5 3.5 7.5-8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      node.style.color = item.color || '#000';
    }
    const del = iconButton('x', t('remove'), (e) => { e.stopPropagation(); this.remove(item); }, { className: 'ov-del', size: 12 });
    node.append(del);
    if (item.type !== 'text') node.append(el('div.ov-handle', { 'aria-hidden': 'true' }));
    this.#bindDrag(item, node, p);
    p.overlay.append(node);
    this.#position(item);
  }

  #position(item) {
    const s = item.node.style;
    s.left = `${item.x * 100}%`;
    s.top = `${item.y * 100}%`;
    if (item.type !== 'text') { s.width = `${item.w * 100}%`; s.height = `${item.h * 100}%`; }
  }

  #bindDrag(item, node, p) {
    node.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('.ov-del')) return;
      this.select(item);
      const isHandle = e.target.classList.contains('ov-handle');
      if (e.target === item.content && document.activeElement === item.content) return; // editing text
      e.preventDefault();
      e.stopPropagation();
      const rect = p.wrap.getBoundingClientRect();
      const start = { x: e.clientX, y: e.clientY, ix: item.x, iy: item.y, iw: item.w, ih: item.h };
      let moved = false;
      const move = (ev) => {
        const dx = (ev.clientX - start.x) / rect.width;
        const dy = (ev.clientY - start.y) / rect.height;
        if (Math.abs(ev.clientX - start.x) + Math.abs(ev.clientY - start.y) > 3) moved = true;
        if (isHandle) {
          let w = clamp(start.iw + dx, 0.01, 1 - item.x);
          let h = clamp(start.ih + dy, 0.005, 1 - item.y);
          if (item.aspect) h = (w * rect.width / item.aspect) / rect.height; // keep aspect ratio
          item.w = w; item.h = h;
        } else {
          const w = item.type === 'text' ? node.offsetWidth / rect.width : item.w;
          const h = item.type === 'text' ? node.offsetHeight / rect.height : item.h;
          item.x = clamp(start.ix + dx, 0, 1 - w);
          item.y = clamp(start.iy + dy, 0, 1 - h);
        }
        this.#position(item);
      };
      const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        if (!moved && item.content) item.content.focus();
        this.onChange?.('moved', item);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    });
    node.addEventListener('keydown', (e) => {
      if (e.target === item.content) { if (e.key === 'Escape') item.content.blur(); return; }
      const step = e.shiftKey ? 0.02 : 0.004;
      const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (d) { e.preventDefault(); item.x = clamp(item.x + d[0], 0, 1 - (item.w || 0)); item.y = clamp(item.y + d[1], 0, 1 - (item.h || 0)); this.#position(item); }
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); this.remove(item); }
    });
  }

  /** Measure the current text box size (as page fraction) before applying. */
  measure() {
    for (const it of this.items) {
      if (it.type !== 'text' || !it.node) continue;
      const wrap = this.viewer.pages[it.page].wrap;
      it.w = it.node.offsetWidth / wrap.offsetWidth;
      it.h = it.node.offsetHeight / wrap.offsetHeight;
    }
  }
}
