// JAPT – Just Another PDF Tool. Main module: window layout, tabs, toolbar, side panels.
import { el, icon, iconButton, clear, toast, modal, readFileBytes, downloadBytes, pickFiles, formatBytes, baseName, nextFrame } from './util.js';
import { t, getLang, setLang, LANGS } from './i18n.js';
import { PdfDocument } from './document.js';
import { Viewer } from './viewer.js';
import { TOOLS, toolById } from './tools/index.js';
import { renderPageCanvas, pdfjs, deniedPermissions } from './engine.js';
import { VERSION } from './version.js';
import { listRecent, rememberRecent, getRecentBytes, removeRecent, clearRecent, recentEnabled, setRecentEnabled } from './recent.js';
import { installContextMenu } from './context-menu.js';
import { Updater, askVersion } from './updates.js';

const MODES = [
  { id: 'all', label: 'mode.all' },
  { id: 'read', label: 'mode.read' },
  { id: 'edit', label: 'mode.edit' },
  { id: 'convert', label: 'mode.convert' },
  { id: 'sign', label: 'mode.sign' },
];

const RIGHT_PANELS = [
  { id: 'thumbs', icon: 'file-stack', label: 'panel.pages' },
  { id: 'outline', icon: 'bookmark', label: 'panel.outline' },
  { id: 'attachments', icon: 'paperclip', label: 'panel.attachments' },
  { id: 'info', icon: 'info', label: 'panel.info' },
];

class App {
  constructor(root) {
    this.root = root;
    this.docs = []; // [{ doc, viewer }]
    this.active = null; // entry from docs
    this.view = 'home';
    this.mode = 'all';
    this.leftOpen = innerWidth >= 860;
    this.rightPanel = innerWidth < 860 ? null : 'thumbs';
    this.tool = null; // { def, cleanup }
    this.workspace = null;
    this.handTool = false;
    this.theme = localStorage.getItem('japt.theme') || 'system';
    this.applyTheme();
    this.build();
    this.bindGlobal();
    this.render();
  }

  /* ---------------- Layout ---------------- */

  build() {
    const r = this.root;
    clear(r);
    this.tabbar = el('header.tabbar', { role: 'banner' });
    this.modebar = el('div.modebar', { role: 'toolbar', 'aria-label': t('toolbar') });
    this.left = el('aside.left-panel', { 'aria-label': t('tools.all') });
    this.center = el('main.center', { id: 'main' });
    this.right = el('aside.right-panel');
    this.rail = el('nav.rail', { 'aria-label': t('panels') });
    this.mainEl = el('div.main', {}, this.left, this.center, this.right, this.rail);
    r.append(this.tabbar, this.modebar, this.mainEl,
      el('div.toasts', { id: 'toasts', 'aria-live': 'polite' }),
      this.busyEl = el('div.busy', { hidden: true, role: 'alert', 'aria-busy': 'true' }),
      this.dropEl = el('div.dropzone-overlay', { hidden: true }, el('div', {}, icon('upload', 40), el('p', {}, t('drop.here')))));
  }

  render() {
    this.renderTabbar();
    this.renderModebar();
    this.renderMain();
    document.title = this.active && this.view === 'doc' ? `${this.active.doc.name} – JAPT` : 'JAPT – Just Another PDF Tool';
  }

  renderTabbar() {
    const bar = clear(this.tabbar);
    // Brand logo (docs/brand, copied to icons/brand) – light and dark variant, mark only on narrow screens
    const brand = el('span.brand', { title: 'JAPT – Just Another PDF Tool' },
      el('img.brand-logo.brand-light', { src: 'icons/brand/japt-logo.svg', alt: 'JAPT', width: 57, height: 20 }),
      el('img.brand-logo.brand-dark', { src: 'icons/brand/japt-logo-dark.svg', alt: 'JAPT', width: 57, height: 20 }),
      el('img.brand-mark', { src: 'icons/brand/japt-mark.svg', alt: 'JAPT', width: 20, height: 20 }));
    const home = iconButton('house', t('home'), () => this.showHome(), { className: 'tab-home' + (this.view === 'home' ? ' active' : '') });
    const tabs = el('div.tabs', { role: 'tablist', 'aria-label': t('openDocs') });
    for (const entry of this.docs) {
      const isActive = entry === this.active && this.view !== 'home';
      const tab = el('div.tab' + (isActive ? '.active' : ''), {
        role: 'tab', tabindex: isActive ? '0' : '-1', 'aria-selected': String(isActive), title: entry.doc.name,
        onclick: () => this.activate(entry),
        onauxclick: (e) => { if (e.button === 1) this.closeDoc(entry); },
        onkeydown: (e) => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.activate(entry); }
          const i = this.docs.indexOf(entry);
          if (e.key === 'ArrowRight' && this.docs[i + 1]) { this.activate(this.docs[i + 1]); this.tabbar.querySelector('.tab.active')?.focus(); }
          if (e.key === 'ArrowLeft' && this.docs[i - 1]) { this.activate(this.docs[i - 1]); this.tabbar.querySelector('.tab.active')?.focus(); }
        },
      },
      icon('file-text', 16, 'tab-icon'),
      el('span.tab-name', {}, entry.doc.name),
      entry.doc.dirty ? el('span.dirty-dot', { title: t('unsaved'), 'aria-label': t('unsaved') }) : null,
      iconButton('x', t('closeDoc', { name: entry.doc.name }), (e) => { e.stopPropagation(); this.closeDoc(entry); }, { className: 'tab-close', size: 14 }));
      tabs.append(tab);
    }
    const open = el('button.tab-open', { type: 'button', onclick: () => this.openDialog() }, icon('plus', 16), el('span', {}, t('open')));
    tabs.append(open);
    const offline = el('span.offline-badge', { title: t('offline.tip') }, icon('shield-check', 16), el('span', {}, t('offline.badge')));
    const themeBtn = iconButton(this.isDark() ? 'sun' : 'moon', t('theme.toggle'), () => this.toggleTheme());
    const installBtn = this.isInstalled() ? null : iconButton('download', t('install'), () => this.install(), { className: 'install-btn' });
    const langBtn = el('button.lang-btn', { type: 'button', title: t('language'), 'aria-label': t('language'), onclick: () => this.cycleLang() }, icon('languages', 16), el('span', {}, getLang().toUpperCase()));
    const help = iconButton('info', t('about'), () => this.showAbout());
    const updateBtn = this.updater?.available
      ? el('button.update-btn', { type: 'button', title: t('update.title'), onclick: () => this.showUpdate() }, icon('refresh-cw', 15), el('span', {}, t('update.button')))
      : null;
    // Node.append() would print "null" for a missing button, so drop empty slots first
    bar.append(...[brand, home, tabs, el('div.spacer'), updateBtn, offline, langBtn, help, installBtn, themeBtn].filter(Boolean));
  }

  renderModebar() {
    const bar = clear(this.modebar);
    const docView = this.view === 'doc';
    const menuBtn = el('button.menu-btn', { type: 'button', 'aria-haspopup': 'menu', onclick: (e) => this.showMenu(e.currentTarget) },
      icon('panel-left', 18), el('span', {}, t('menu')));
    const modes = el('div.modes', { role: 'tablist', 'aria-label': t('modes') });
    for (const m of MODES) {
      const active = this.mode === m.id;
      modes.append(el('button.mode' + (active ? '.active' : ''), {
        type: 'button', role: 'tab', 'aria-selected': String(active),
        onclick: () => this.setMode(m.id),
      }, t(m.label)));
    }
    // Command search
    this.cmdInput = el('input.cmd-input', { type: 'search', placeholder: t('cmd.placeholder'), 'aria-label': t('cmd.placeholder'), autocomplete: 'off', role: 'combobox', 'aria-expanded': 'false', 'aria-controls': 'cmd-list' });
    this.cmdList = el('ul.cmd-list', { id: 'cmd-list', role: 'listbox', hidden: true });
    const cmd = el('div.cmd', {}, icon('search', 16), this.cmdInput, el('kbd', {}, navigator.platform.includes('Mac') ? '⌘K' : 'Strg K'), this.cmdList);
    this.bindCommandSearch();
    const actions = el('div.mode-actions', {},
      iconButton('info', t('panel.info'), () => this.openRightPanel('info'), { attrs: { disabled: !docView } }),
      iconButton('save', t('save'), () => this.saveActive(), { attrs: { disabled: !docView } }),
      iconButton('printer', t('print'), () => this.printActive(), { attrs: { disabled: !docView } }));
    bar.append(menuBtn, modes, el('div.spacer'), cmd, actions);
  }

  renderMain() {
    const docView = this.view === 'doc' && this.active;
    this.mainEl.dataset.view = this.view;
    this.left.hidden = !(docView && this.leftOpen && this.mode !== 'read');
    this.right.hidden = !(docView && this.rightPanel);
    this.rail.hidden = !docView;
    if (!this.left.hidden) this.renderLeft();
    if (docView) { this.renderRight(); this.renderRail(); }
    this.renderCenter();
  }

  renderCenter() {
    const c = this.center;
    if (this.view === 'workspace' && this.workspace) {
      if (!c.contains(this.workspace.el)) { clear(c); c.append(this.workspace.el); }
      return;
    }
    if (this.view === 'home' || !this.active) {
      clear(c);
      c.append(this.buildHome());
      return;
    }
    const entry = this.active;
    if (!c.contains(entry.viewer.root)) {
      clear(c);
      entry.banner = el('div.banner-host');
      entry.floatbar = this.buildFloatbar(entry);
      entry.searchbar = this.buildSearchbar(entry);
      c.append(entry.banner, el('div.viewer-host', {}, entry.floatbar, entry.searchbar, entry.viewer.root));
      if (!entry.viewer.laidOut) entry.viewer.relayout();
      this.updateBanner(entry);
    }
  }

  /* ---------------- Home ---------------- */

  buildHome() {
    const drop = el('div.hero-drop', {
      role: 'button', tabindex: '0', 'aria-label': t('home.drop'),
      onclick: () => this.openDialog(),
      onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.openDialog(); } },
    },
    el('img.hero-icon', { src: 'icons/brand/japt-mark.svg', width: 72, height: 72, alt: '' }),
    el('h1', {}, t('home.title')),
    el('p', {}, t('home.drop')),
    el('button.btn.primary.lg', { type: 'button', tabindex: '-1' }, icon('folder-open', 18), t('home.choose')),
    el('p.privacy', {}, icon('shield-check', 16), t('home.privacy')));

    const recent = this.docs.length ? el('section.home-section', {},
      el('h2', {}, t('home.open')),
      el('div.recent', {}, this.docs.map((d) => el('button.recent-item', { type: 'button', onclick: () => this.activate(d) },
        icon('file-text', 18), el('span', {}, d.doc.name), el('small', {}, `${d.doc.numPages} ${t('pages')}`))))) : null;

    const grid = el('div.tile-grid');
    for (const tool of TOOLS) grid.append(this.toolTile(tool));
    const recentHost = el('section.home-section.recent-host');
    requestAnimationFrame(() => this.fillRecent());
    return el('div.home', {}, el('div.home-inner', {},
      drop, recent, recentHost,
      el('section.home-section', {}, el('h2', {}, t('tools.all')), grid)));
  }

  toolTile(tool) {
    return el('button.tile' + (tool.planned ? '.planned' : ''), {
      type: 'button', style: { '--hue': tool.hue }, onclick: () => this.runTool(tool.id),
      'aria-disabled': tool.planned ? 'true' : null,
    },
    el('span.tile-icon', {}, icon(tool.icon, 22)),
    el('span.tile-text', {}, el('strong', {}, t(tool.label)), el('small', {}, tool.planned ? t('planned') : t(tool.desc))));
  }

  /* ---------------- Left panel ---------------- */

  renderLeft() {
    const l = clear(this.left);
    if (this.tool && this.tool.def.kind === 'panel') {
      l.append(this.tool.panelEl);
      return;
    }
    const head = el('div.panel-head', {}, el('h2', {}, t(this.mode === 'all' ? 'tools.all' : MODES.find((m) => m.id === this.mode).label)),
      iconButton('x', t('close'), () => { this.leftOpen = false; this.renderMain(); }));
    const list = el('ul.tool-list', { role: 'list' });
    const tools = TOOLS.filter((tl) => this.mode === 'all' || tl.modes.includes(this.mode));
    const showAll = this.showAllTools || this.mode !== 'all';
    const visible = showAll ? tools : tools.filter((tl) => !tl.planned).slice(0, 14);
    for (const tool of visible) {
      list.append(el('li', {}, el('button.tool-row' + (tool.planned ? '.planned' : ''), {
        type: 'button', style: { '--hue': tool.hue }, onclick: () => this.runTool(tool.id),
        title: t(tool.desc),
      }, icon(tool.icon, 20, 'tool-icon'), el('span', {}, t(tool.label)), tool.planned ? el('small.badge', {}, t('planned')) : null)));
    }
    l.append(head, list);
    if (!showAll && tools.length > visible.length) {
      l.append(el('button.link-btn', { type: 'button', onclick: () => { this.showAllTools = true; this.renderLeft(); } }, t('tools.more')));
    }
  }

  /* ---------------- Right panel & rail ---------------- */

  renderRail() {
    const r = clear(this.rail);
    const top = el('div.rail-top');
    for (const p of RIGHT_PANELS) {
      const b = iconButton(p.icon, t(p.label), () => this.openRightPanel(this.rightPanel === p.id ? null : p.id), { className: this.rightPanel === p.id ? 'active' : '' });
      b.setAttribute('aria-pressed', String(this.rightPanel === p.id));
      top.append(b);
    }
    const v = this.active.viewer;
    this.pageInput = el('input.page-input', {
      type: 'text', inputmode: 'numeric', value: String(v.currentPage), 'aria-label': t('page.current'),
      onkeydown: (e) => { if (e.key === 'Enter') { v.goToPage(parseInt(e.target.value, 10) || 1); e.target.blur(); } },
      onfocus: (e) => e.target.select(),
    });
    this.zoomLabel = el('button.zoom-label', { type: 'button', title: t('zoom.menu'), onclick: (e) => this.showZoomMenu(e.currentTarget) }, `${Math.round(v.scale * 100)}%`);
    const bottom = el('div.rail-bottom', {},
      this.pageInput,
      el('span.page-count', {}, String(this.active.doc.numPages)),
      iconButton('chevron-up', t('page.prev'), () => v.goToPage(v.currentPage - 1)),
      iconButton('chevron-down', t('page.next'), () => v.goToPage(v.currentPage + 1)),
      this.zoomLabel,
      iconButton('columns-2', t('zoom.width'), () => v.setScale('page-width')),
      iconButton('rotate-cw', t('view.rotate'), () => v.rotateView(90)),
      iconButton('zoom-in', t('zoom.in'), () => v.zoomBy(1)),
      iconButton('zoom-out', t('zoom.out'), () => v.zoomBy(-1)));
    r.append(top, bottom);
  }

  openRightPanel(id) {
    if (this.view !== 'doc') return;
    this.rightPanel = id;
    if (id && innerWidth < 860) { if (this.tool?.def.kind === 'panel') this.closeTool(); this.leftOpen = false; }
    this.renderMain();
  }

  renderRight() {
    const r = clear(this.right);
    const id = this.rightPanel;
    if (!id) return;
    const def = RIGHT_PANELS.find((p) => p.id === id);
    const body = el('div.panel-body');
    r.append(el('div.panel-head', {}, el('h2', {}, t(def.label)), iconButton('x', t('close'), () => this.openRightPanel(null))), body);
    const entry = this.active;
    if (id === 'thumbs') this.renderThumbs(entry, body);
    else if (id === 'outline') this.renderOutline(entry, body);
    else if (id === 'attachments') this.renderAttachments(entry, body);
    else if (id === 'info') this.renderInfo(entry, body);
  }

  renderThumbs(entry, body) {
    const grid = el('div.thumbs', { role: 'list' });
    body.append(grid);
    const { doc, viewer } = entry;
    const io = new IntersectionObserver(async (items) => {
      for (const it of items) {
        if (!it.isIntersecting || it.target.dataset.done) continue;
        it.target.dataset.done = '1';
        const i = +it.target.dataset.index;
        try {
          const page = await doc.pdf.getPage(i + 1);
          const vp = page.getViewport({ scale: 1 });
          const { canvas } = await renderPageCanvas(page, 150 / Math.max(vp.width, vp.height) * 1.5);
          it.target.querySelector('.thumb-img').replaceChildren(canvas);
        } catch (e) { console.warn(e); }
      }
    }, { root: body, rootMargin: '300px' });
    for (let i = 0; i < doc.numPages; i++) {
      const item = el('button.thumb' + (viewer.currentPage === i + 1 ? '.current' : ''), {
        type: 'button', role: 'listitem', dataset: { index: i }, 'aria-label': `${t('page')} ${i + 1}`,
        onclick: () => viewer.goToPage(i + 1),
      }, el('div.thumb-img'), el('span', {}, String(i + 1)));
      grid.append(item);
      io.observe(item);
    }
    entry.thumbIO?.disconnect();
    entry.thumbIO = io;
  }

  async renderOutline(entry, body) {
    const outline = await entry.doc.pdf.getOutline().catch(() => null);
    if (!outline?.length) { body.append(el('p.muted', {}, t('outline.none'))); return; }
    const build = (items) => el('ul.outline', {}, items.map((o) => el('li', {},
      el('button.outline-item', { type: 'button', onclick: () => {
        if (o.dest) entry.viewer.goToDestination(o.dest);
        else if (o.url) window.open(o.url, '_blank', 'noopener');
      } }, o.title),
      o.items?.length ? build(o.items) : null)));
    body.append(build(outline));
  }

  async renderAttachments(entry, body) {
    const att = await entry.doc.pdf.getAttachments().catch(() => null);
    const list = att ? Object.values(att) : [];
    if (!list.length) { body.append(el('p.muted', {}, t('attachments.none'))); return; }
    for (const a of list) {
      body.append(el('button.attachment', { type: 'button', onclick: () => downloadBytes(a.content, a.filename, 'application/octet-stream') },
        icon('paperclip', 16), el('span', {}, a.filename), el('small', {}, formatBytes(a.content.length))));
    }
  }

  async renderInfo(entry, body) {
    const { doc } = entry;
    const md = await doc.pdf.getMetadata().catch(() => ({ info: {} }));
    const info = md.info || {};
    const page = await doc.pdf.getPage(entry.viewer.currentPage);
    const vp = page.getViewport({ scale: 1 });
    const mm = (pt) => Math.round(pt / 72 * 25.4);
    const date = (s) => { const d = s && pdfjs.PDFDateString.toDateObject(s); return d ? d.toLocaleString() : '–'; };
    const rows = [
      [t('info.file'), doc.name],
      [t('info.size'), formatBytes(doc.bytes.length)],
      [t('info.pages'), String(doc.numPages)],
      [t('info.pageSize'), `${mm(vp.width)} × ${mm(vp.height)} mm`],
      [t('info.version'), info.PDFFormatVersion ? `PDF ${info.PDFFormatVersion}` : '–'],
      [t('meta.title'), info.Title || '–'],
      [t('meta.author'), info.Author || '–'],
      [t('meta.subject'), info.Subject || '–'],
      [t('meta.keywords'), info.Keywords || '–'],
      [t('meta.creator'), info.Creator || '–'],
      [t('meta.producer'), info.Producer || '–'],
      [t('info.created'), date(info.CreationDate)],
      [t('info.modified'), date(info.ModDate)],
      [t('info.encrypted'), doc.encrypted ? t('yes') : t('no')],
      ...(doc.encrypted ? [[t('info.restrictions'), deniedPermissions(doc.permissions).map((k) => t(k)).join(', ') || t('none')]] : []),
      [t('info.forms'), info.IsAcroFormPresent ? t('yes') : t('no')],
    ];
    body.append(el('dl.info-list', {}, rows.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)])),
      el('button.btn', { type: 'button', onclick: () => this.runTool('metadata') }, icon('file-cog', 16), t('tool.metadata')));
  }

  /* ---------------- Viewer extras ---------------- */

  buildFloatbar(entry) {
    const select = iconButton('mouse-pointer-2', t('tool.select'), () => setHand(false), { className: 'active' });
    const hand = iconButton('hand', t('tool.hand'), () => setHand(true));
    const search = iconButton('search', t('search'), () => this.toggleSearch(entry, true));
    const setHand = (on) => {
      this.handTool = on;
      entry.viewer.root.classList.toggle('hand-mode', on);
      select.classList.toggle('active', !on);
      hand.classList.toggle('active', on);
      select.setAttribute('aria-pressed', String(!on));
      hand.setAttribute('aria-pressed', String(on));
    };
    // Hand tool: drag to scroll
    const root = entry.viewer.root;
    if (entry.handBound) return el('div.floatbar', { role: 'toolbar', 'aria-label': t('viewTools'), 'aria-orientation': 'vertical' }, select, hand, search);
    entry.handBound = true;
    let drag = null;
    root.addEventListener('pointerdown', (e) => {
      if (!this.handTool || e.button !== 0) return;
      drag = { x: e.clientX, y: e.clientY, sl: root.scrollLeft, st: root.scrollTop };
      root.setPointerCapture(e.pointerId);
      root.classList.add('dragging');
    });
    root.addEventListener('pointermove', (e) => {
      if (!drag) return;
      root.scrollLeft = drag.sl - (e.clientX - drag.x);
      root.scrollTop = drag.st - (e.clientY - drag.y);
    });
    const end = () => { drag = null; root.classList.remove('dragging'); };
    root.addEventListener('pointerup', end);
    root.addEventListener('pointercancel', end);
    return el('div.floatbar', { role: 'toolbar', 'aria-label': t('viewTools'), 'aria-orientation': 'vertical' }, select, hand, search);
  }

  buildSearchbar(entry) {
    const input = el('input.input', { type: 'search', placeholder: t('search.placeholder'), 'aria-label': t('search') });
    const count = el('span.search-count', { 'aria-live': 'polite' });
    const caseBox = el('input', { type: 'checkbox', id: `case-${entry.doc.id}` });
    let timer;
    const run = async () => {
      const res = await entry.viewer.find(input.value.trim(), { caseSensitive: caseBox.checked });
      if (!res) return;
      count.textContent = input.value.trim() ? (res.total ? `0 / ${res.total}` : t('search.none')) : '';
      if (res.total) step(1);
    };
    const step = async (dir) => {
      const i = await entry.viewer.findStep(dir);
      const total = entry.viewer.search?.order.length || 0;
      if (total) count.textContent = `${i} / ${total}`;
    };
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 250); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); step(e.shiftKey ? -1 : 1); }
      if (e.key === 'Escape') { e.preventDefault(); this.toggleSearch(entry, false); }
    });
    caseBox.addEventListener('change', run);
    const bar = el('div.searchbar', { hidden: true, role: 'search' },
      icon('search', 16), input, count,
      el('label.check', { for: caseBox.id }, caseBox, el('span', {}, 'Aa')),
      iconButton('chevron-up', t('search.prev'), () => step(-1)),
      iconButton('chevron-down', t('search.next'), () => step(1)),
      iconButton('x', t('close'), () => this.toggleSearch(entry, false)));
    bar.input = input;
    return bar;
  }

  toggleSearch(entry, show) {
    const bar = entry.searchbar;
    if (!bar) return;
    bar.hidden = !show;
    if (show) { bar.input.focus(); bar.input.select(); }
    else { entry.viewer.clearSearch(); entry.viewer.root.focus(); }
  }

  async updateBanner(entry) {
    const host = entry.banner;
    if (!host) return;
    clear(host);
    let fields = 0;
    try {
      const objs = await entry.doc.pdf.getFieldObjects();
      fields = objs ? Object.values(objs).reduce((n, arr) => n + arr.filter((f) => f.type && f.type !== 'button' || f.type === 'checkbox').length, 0) : 0;
    } catch { /* no forms */ }
    if (!fields || entry.bannerClosed) return;
    const highlight = el('button.btn.sm', { type: 'button', onclick: () => {
      const on = entry.viewer.root.classList.toggle('highlight-fields');
      highlight.textContent = on ? t('forms.unhighlight') : t('forms.highlight');
    } }, t('forms.highlight'));
    host.append(el('div.banner', { role: 'status' }, icon('square-pen', 18), el('span', {}, t('forms.banner', { n: fields })), el('div.spacer'),
      highlight, iconButton('x', t('close'), () => { entry.bannerClosed = true; clear(host); })));
  }

  /* ---------------- Documents ---------------- */

  async openDialog() {
    const files = await pickFiles({ accept: 'application/pdf,.pdf,image/*', multiple: true });
    if (files.length) await this.openFiles(files);
  }

  /** Opens PDFs as tabs; images go to the "Images to PDF" tool. */
  async openFiles(files) {
    const pdfs = [], images = [], other = [];
    for (const f of files) {
      if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) pdfs.push(f);
      else if (f.type.startsWith('image/')) images.push(f);
      else other.push(f);
    }
    if (other.length) toast(t('err.unsupported', { name: other.map((f) => f.name).join(', ') }), 'error');
    let last = null;
    for (const f of pdfs) last = await this.openBytes(f.name, await readFileBytes(f), { activate: false });
    if (last) this.activate(last);
    if (images.length) this.runTool('images-to-pdf', { files: images });
  }

  async openBytes(name, bytes, { activate = true, dirty = false } = {}) {
    const doc = new PdfDocument(name, bytes);
    try {
      await this.busy(t('busy.opening', { name }), () => doc.load());
    } catch (e) {
      console.error(e);
      toast(e?.name === 'PasswordException' ? t('err.password') : t('err.open', { name }), 'error', 6000);
      return null;
    }
    doc.dirty = dirty;
    const entry = { doc, viewer: null };
    entry.viewer = new Viewer(doc, {
      onPageChange: (n) => this.onPageChange(entry, n),
      onScaleChange: (s) => { if (entry === this.active && this.zoomLabel) this.zoomLabel.textContent = `${Math.round(s * 100)}%`; },
    });
    await entry.viewer.init();
    installContextMenu(this, entry);
    doc.on((type, detail) => {
      if (type === 'replaced') {
        entry.viewer.reloadPromise = entry.viewer.reload().then(() => {
          if (entry === this.active) { this.renderTabbar(); this.renderRight(); this.renderRail(); this.updateBanner(entry); }
        });
        this.rememberSoon(entry);
      }
    });
    this.docs.push(entry);
    this.rememberSoon(entry, 0);
    if (activate) this.activate(entry);
    else this.renderTabbar();
    return entry;
  }

  activate(entry) {
    if (this.tool && this.tool.def.kind !== 'workspace' && this.active !== entry) this.closeTool();
    this.active = entry;
    this.view = 'doc';
    this.render();
    requestAnimationFrame(() => entry.viewer.relayout());
  }

  onPageChange(entry, n) {
    if (entry !== this.active) return;
    if (this.pageInput && document.activeElement !== this.pageInput) this.pageInput.value = String(n);
    const thumbs = this.right.querySelectorAll('.thumb');
    thumbs.forEach((tb) => tb.classList.toggle('current', +tb.dataset.index === n - 1));
    const cur = this.right.querySelector('.thumb.current');
    if (cur && this.rightPanel === 'thumbs') cur.scrollIntoView({ block: 'nearest' });
  }

  async closeDoc(entry) {
    if (entry.doc.dirty) {
      const ok = await modal({
        title: t('close.unsavedTitle'),
        body: el('p', {}, t('close.unsavedText', { name: entry.doc.name })),
        actions: [
          { label: t('cancel'), value: false },
          { label: t('close.discard'), danger: true, value: 'discard' },
          { label: t('save'), primary: true, value: 'save' },
        ],
      });
      if (!ok) return;
      if (ok === 'save') await this.saveDoc(entry);
    }
    const i = this.docs.indexOf(entry);
    this.docs.splice(i, 1);
    if (this.active === entry) {
      this.closeTool();
      this.active = this.docs[i] || this.docs[i - 1] || null;
      if (!this.active && this.view === 'doc') this.view = 'home';
    }
    entry.thumbIO?.disconnect();
    entry.viewer.destroy();
    entry.doc.destroy();
    this.render();
  }

  showHome() {
    if (this.tool?.def.kind === 'workspace') this.closeTool();
    this.view = 'home';
    this.render();
  }

  async saveActive(asNew = false) { if (this.active && this.view === 'doc') await this.saveDoc(this.active, asNew); }

  async saveDoc(entry, asNew = false) {
    const { doc } = entry;
    let name = doc.name.toLowerCase().endsWith('.pdf') ? doc.name : `${doc.name}.pdf`;
    try {
      const bytes = await doc.bytesForSave();
      if (asNew && window.showSaveFilePicker) {
        const handle = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: 'PDF', accept: { 'application/pdf': ['.pdf'] } }] });
        const w = await handle.createWritable();
        await w.write(bytes);
        await w.close();
        name = handle.name;
        doc.name = name;
      } else {
        downloadBytes(bytes, name);
      }
      doc.dirty = false;
      this.renderTabbar();
      this.rememberSoon(entry, 0);
      toast(t('saved', { name }), 'success');
    } catch (e) {
      if (e?.name === 'AbortError') return;
      console.error(e);
      toast(t('err.save'), 'error');
    }
  }

  async printActive() {
    if (!this.active) return;
    const bytes = await this.active.doc.bytesForSave();
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    const frame = el('iframe.print-frame', { src: url, title: 'print' });
    document.body.append(frame);
    frame.addEventListener('load', () => {
      try { frame.contentWindow.focus(); frame.contentWindow.print(); }
      catch { window.open(url, '_blank'); }
      setTimeout(() => { frame.remove(); URL.revokeObjectURL(url); }, 60_000);
    });
  }

  /** Apply a tool's result: replaces the document, undo stays possible. */
  async applyResult(entry, bytes, label) {
    const wasEncrypted = entry.doc.encrypted;
    await entry.doc.replace(bytes, label);
    toast(t('applied', { label }), 'success', 6000);
    // pdf-lib saves decrypted: tell the user once the protection is gone
    if (wasEncrypted && !entry.doc.encrypted && !entry.doc.unlockedOnPurpose) toast(t('protect.dropped'), 'info', 9000);
    entry.doc.unlockedOnPurpose = false;
  }

  async undo() {
    const entry = this.active;
    if (!entry?.doc.canUndo) { toast(t('undo.nothing')); return; }
    const label = await entry.doc.undo();
    this.renderTabbar();
    toast(t('undone', { label }));
  }

  /* ---------------- Updates ---------------- */

  updateAvailable() {
    this.renderTabbar();
    if (!this.updateToastShown) {
      this.updateToastShown = true;
      toast(t('update.ready', { version: this.updater.newVersion?.app || '' }), 'info', 8000);
    }
  }

  async checkForUpdate(button) {
    if (!this.updater?.reg) { toast(t('update.offline'), 'error'); return; }
    if (this.updater.available) { document.querySelector('dialog.modal[open]')?.close(); this.showUpdate(); return; }
    if (button) button.disabled = true;
    const result = await this.updater.check();
    if (button) button.disabled = false;
    if (result === 'available') { document.querySelector('dialog.modal[open]')?.close(); this.showUpdate(); }
    else toast(result === 'latest' ? t('update.latest') : t('update.offline'), result === 'latest' ? 'success' : 'error');
  }

  async showUpdate() {
    const up = this.updater;
    if (!up?.available) return;
    up.current ||= await askVersion(navigator.serviceWorker.controller);
    const open = this.docs.length;
    const keep = open && recentEnabled();
    const ok = await modal({
      title: t('update.title'),
      body: el('div.stack', {},
        el('p', {}, t('update.text')),
        el('dl.update-versions', {},
          el('dt', {}, t('update.installed')), el('dd', {}, Updater.label(up.current) || VERSION),
          el('dt', {}, t('update.new')), el('dd', {}, Updater.label(up.newVersion) || '–')),
        open ? el('p.muted', {}, keep ? t('update.reopen') : t('update.closeDocs')) : null,
        el('p.muted', {}, el('a', { href: 'https://github.com/UniqueDroid/JAPT/releases', target: '_blank', rel: 'noopener' }, t('update.notes')))),
      actions: [{ label: t('update.later'), value: false }, { label: t('update.now'), primary: true, value: true }],
    });
    if (!ok) return;
    if (keep) {
      // Keep open files: store them now and reopen them after the reload
      const ids = [];
      for (const entry of this.docs) { const item = await this.rememberNow(entry); if (item) ids.push(item.id); }
      try { sessionStorage.setItem('japt.reopen', JSON.stringify({ ids, active: this.docs.indexOf(this.active) })); } catch { /* ignore */ }
    }
    toast(t('update.applying'));
    up.apply();
  }

  /** After an update: reopens the files that were open before. */
  async reopenAfterUpdate() {
    let data = null;
    try { data = JSON.parse(sessionStorage.getItem('japt.reopen') || 'null'); sessionStorage.removeItem('japt.reopen'); } catch { return; }
    if (!data?.ids?.length) return;
    const items = await listRecent();
    for (const id of data.ids) {
      const item = items.find((r) => r.id === id);
      if (item) await this.openRecent(item);
    }
    const target = this.docs[data.active];
    if (target) this.activate(target);
    toast(t('update.done', { version: this.updater?.current?.app || VERSION }), 'success');
  }

  /* ---------------- Recently used ---------------- */

  /** Saves the document's current state in the recent list (debounced, in the background). */
  rememberSoon(entry, delay = 1500) {
    if (!recentEnabled()) return;
    clearTimeout(entry.rememberTimer);
    entry.rememberTimer = setTimeout(() => this.rememberNow(entry), delay);
  }

  /** Saves the document's current state in the recent list right away. Resolves to the list entry. */
  async rememberNow(entry) {
    clearTimeout(entry.rememberTimer);
    if (!recentEnabled() || !this.docs.includes(entry)) return null;
    try {
      const bytes = await entry.doc.bytesForSave();
      let thumb = entry.recentThumb;
      if (!thumb || entry.thumbFor !== entry.doc.bytes) {
        const page = await entry.doc.pdf.getPage(1);
        const vp = page.getViewport({ scale: 1 });
        const { canvas } = await renderPageCanvas(page, 96 / Math.max(vp.width, vp.height));
        thumb = canvas.toDataURL('image/jpeg', 0.7);
        entry.recentThumb = thumb;
        entry.thumbFor = entry.doc.bytes;
      }
      const item = await rememberRecent(bytes, { name: entry.doc.name, pages: entry.doc.numPages, thumb });
      if (this.view === 'home') this.fillRecent();
      return item;
    } catch (e) { console.warn('recent', e); return null; }
  }

  /** Fills the "Recently used" section on the home screen. */
  async fillRecent() {
    const host = this.center.querySelector('.recent-host');
    if (!host) return;
    const items = await listRecent();
    clear(host);
    if (!items.length) return;
    const fmtDate = (ms) => new Date(ms).toLocaleString(getLang() === 'de' ? 'de-DE' : 'en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    const list = el('div.recent-list', { role: 'list' });
    for (const it of items) {
      list.append(el('div.recent-card', { role: 'listitem' },
        el('button.recent-open', { type: 'button', title: it.name, onclick: () => this.openRecent(it) },
          it.thumb ? el('img.recent-thumb', { src: it.thumb, alt: '' }) : el('span.recent-thumb', {}, icon('file-text', 20)),
          el('span.recent-text', {},
            el('span.recent-name', {}, it.name),
            el('small', {}, `${it.pages} ${t('pages')} · ${formatBytes(it.size)} · ${fmtDate(it.updated)}`))),
        iconButton('x', t('recent.remove', { name: it.name }), async () => { await removeRecent(it.id); this.fillRecent(); }, { className: 'recent-remove', size: 15 })));
    }
    host.append(
      el('div.section-head', {},
        el('h2', {}, t('recent.title')),
        el('button.link-btn', { type: 'button', onclick: async () => { await clearRecent(); this.fillRecent(); } }, t('recent.clear'))),
      list,
      el('p.muted.small', {}, icon('shield-check', 14), ' ', t('recent.note')));
  }

  async openRecent(item) {
    const open = this.docs.find((d) => d.doc.name === item.name);
    if (open) { this.activate(open); return; }
    const bytes = await getRecentBytes(item.id);
    if (!bytes) { toast(t('recent.gone'), 'error'); await removeRecent(item.id); this.fillRecent(); return; }
    await this.openBytes(item.name, new Uint8Array(bytes));
  }

  /* ---------------- Tools ---------------- */

  async runTool(id, opts = {}) {
    const def = toolById(id);
    if (!def) return;
    if (def.planned) {
      modal({ title: t(def.label), body: el('p', {}, t(def.plannedText || 'planned.text')), actions: [{ label: t('ok'), primary: true, value: true }] });
      return;
    }
    if (def.needsDoc && !(this.active)) {
      const files = await pickFiles({ accept: 'application/pdf,.pdf' });
      if (!files.length) return;
      await this.openFiles(files);
      if (!this.active) return;
    }
    if (def.needsDoc && this.view !== 'doc') { this.view = 'doc'; this.render(); }
    this.closeTool();
    const ctx = { app: this, entry: def.needsDoc ? this.active : null, ...opts };
    if (def.kind === 'panel') {
      const body = el('div.panel-body');
      const panelEl = el('div.tool-panel', { style: { '--hue': def.hue } },
        el('div.panel-head', {},
          iconButton('arrow-left', t('back'), () => this.closeTool()),
          el('h2', {}, icon(def.icon, 18, 'tool-icon'), t(def.label))),
        body);
      this.tool = { def, panelEl, ctx };
      this.leftOpen = true;
      if (innerWidth < 860) this.rightPanel = null; // narrow screens: only one side panel
      if (this.mode === 'read') this.mode = 'all';
      this.renderModebar();
      this.renderMain();
      this.tool.cleanup = await def.open(ctx, body);
      body.querySelector('input,select,textarea,button')?.focus();
    } else if (def.kind === 'workspace') {
      const body = el('div.workspace-body');
      const head = el('div.workspace-head', {},
        iconButton('arrow-left', t('back'), () => this.closeTool()),
        el('h2', {}, icon(def.icon, 20, 'tool-icon'), t(def.label)),
        el('div.spacer'));
      const wsEl = el('section.workspace', { style: { '--hue': def.hue }, 'aria-label': t(def.label) }, head, body);
      this.workspace = { el: wsEl, head, body, prevView: this.view };
      this.tool = { def, ctx };
      this.view = 'workspace';
      this.render();
      this.tool.cleanup = await def.open(ctx, body, head);
    }
  }

  closeTool() {
    if (!this.tool) return;
    const { def, cleanup } = this.tool;
    this.tool = null;
    try { cleanup?.(); } catch (e) { console.warn(e); }
    if (def.kind === 'workspace') {
      const prev = this.workspace?.prevView;
      this.workspace = null;
      this.view = this.active ? (prev === 'home' ? 'home' : 'doc') : 'home';
      this.render();
    } else {
      this.renderMain();
    }
  }

  /** Runs a longer task with a progress indicator. */
  async busy(label, fn) {
    const bar = el('div.progress', {}, el('div.progress-fill'));
    const text = el('p', {}, label);
    clear(this.busyEl).append(el('div.busy-card', {}, el('div.spinner'), text, bar));
    const timer = setTimeout(() => { this.busyEl.hidden = false; }, 150);
    await nextFrame();
    try {
      return await fn((fraction, msg) => {
        this.busyEl.hidden = false;
        bar.firstChild.style.width = `${Math.round(Math.min(1, fraction) * 100)}%`;
        if (msg) text.textContent = msg;
      });
    } finally {
      clearTimeout(timer);
      this.busyEl.hidden = true;
    }
  }

  setMode(id) {
    this.mode = id;
    if (id !== 'read') this.leftOpen = true;
    if (this.tool?.def.kind === 'panel') this.closeTool();
    this.renderModebar();
    this.renderMain();
  }

  /* ---------------- Menu & commands ---------------- */

  commands() {
    const docOpen = !!this.active && this.view === 'doc';
    return [
      { id: 'open', label: t('cmd.open'), icon: 'folder-open', key: 'Strg O', run: () => this.openDialog() },
      { id: 'save', label: t('save'), icon: 'save', key: 'Strg S', when: docOpen, run: () => this.saveActive() },
      { id: 'saveAs', label: t('saveAs'), icon: 'download', key: 'Strg ⇧ S', when: docOpen, run: () => this.saveActive(true) },
      { id: 'print', label: t('print'), icon: 'printer', key: 'Strg P', when: docOpen, run: () => this.printActive() },
      { id: 'undo', label: t('undo'), icon: 'rotate-ccw', key: 'Strg Z', when: docOpen && this.active.doc.canUndo, run: () => this.undo() },
      { id: 'find', label: t('search'), icon: 'search', key: 'Strg F', when: docOpen, run: () => this.toggleSearch(this.active, true) },
      { id: 'close', label: t('closeDocShort'), icon: 'x', when: docOpen, run: () => this.closeDoc(this.active) },
      { id: 'theme', label: t('theme.toggle'), icon: this.isDark() ? 'sun' : 'moon', run: () => this.toggleTheme() },
      { id: 'lang', label: t('language'), icon: 'languages', run: () => this.cycleLang() },
      { id: 'install', label: t('install'), icon: 'download', when: !this.isInstalled(), run: () => this.install() },
      { id: 'recent', label: recentEnabled() ? t('recent.off') : t('recent.on'), icon: 'file-stack', run: async () => { await setRecentEnabled(!recentEnabled()); toast(recentEnabled() ? t('recent.turnedOn') : t('recent.turnedOff')); if (this.view === 'home') this.fillRecent(); } },
      { id: 'update', label: this.updater?.available ? t('update.button') : t('update.check'), icon: 'refresh-cw', run: () => this.checkForUpdate() },
      { id: 'about', label: t('about'), icon: 'info', run: () => this.showAbout() },
    ].filter((c) => c.when !== false);
  }

  showMenu(anchor) {
    const items = this.commands();
    const menu = el('div.popup-menu', { role: 'menu' });
    const close = () => { menu.remove(); document.removeEventListener('pointerdown', outside, true); anchor.focus(); };
    const outside = (e) => { if (!menu.contains(e.target)) close(); };
    for (const c of items) {
      menu.append(el('button.menu-item', { type: 'button', role: 'menuitem', onclick: () => { close(); c.run(); } },
        icon(c.icon, 16), el('span', {}, c.label), c.key ? el('kbd', {}, c.key) : null));
    }
    menu.addEventListener('keydown', (e) => {
      const btns = [...menu.querySelectorAll('.menu-item')];
      const i = btns.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); btns[(i + 1) % btns.length].focus(); }
      if (e.key === 'ArrowUp') { e.preventDefault(); btns[(i - 1 + btns.length) % btns.length].focus(); }
      if (e.key === 'Escape') { e.preventDefault(); close(); }
    });
    const r = anchor.getBoundingClientRect();
    menu.style.left = `${r.left}px`;
    menu.style.top = `${r.bottom + 4}px`;
    document.body.append(menu);
    menu.querySelector('.menu-item')?.focus();
    setTimeout(() => document.addEventListener('pointerdown', outside, true));
  }

  showZoomMenu(anchor) {
    const v = this.active.viewer;
    const opts = [
      [t('zoom.auto'), 'auto'], [t('zoom.width'), 'page-width'], [t('zoom.fit'), 'page-fit'],
      ['50 %', 0.5], ['75 %', 0.75], ['100 %', 1], ['125 %', 1.25], ['150 %', 1.5], ['200 %', 2], ['300 %', 3], ['400 %', 4],
    ];
    const menu = el('div.popup-menu', { role: 'menu' });
    const close = () => { menu.remove(); document.removeEventListener('pointerdown', outside, true); };
    const outside = (e) => { if (!menu.contains(e.target)) close(); };
    for (const [label, val] of opts) menu.append(el('button.menu-item', { type: 'button', role: 'menuitem', onclick: () => { close(); v.setScale(val); } }, el('span', {}, label)));
    menu.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    const r = anchor.getBoundingClientRect();
    document.body.append(menu);
    menu.style.left = `${r.left - menu.offsetWidth - 6}px`;
    menu.style.top = `${Math.max(8, r.bottom - menu.offsetHeight)}px`;
    menu.querySelector('.menu-item').focus();
    setTimeout(() => document.addEventListener('pointerdown', outside, true));
  }

  bindCommandSearch() {
    const input = this.cmdInput, list = this.cmdList;
    let results = [], sel = 0;
    const norm = (s) => s.toLocaleLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const refresh = () => {
      const q = norm(input.value.trim());
      const pool = [
        ...TOOLS.map((tl) => ({ label: t(tl.label), detail: t(tl.desc), icon: tl.icon, hue: tl.hue, planned: tl.planned, run: () => this.runTool(tl.id), keywords: tl.keywords || '' })),
        ...this.commands(),
      ];
      results = pool.filter((c) => !q || norm(`${c.label} ${c.detail || ''} ${c.keywords || ''}`).includes(q)).slice(0, 12);
      sel = 0;
      clear(list);
      results.forEach((c, i) => list.append(el('li.cmd-item' + (i === sel ? '.selected' : ''), {
        role: 'option', id: `cmd-opt-${i}`, 'aria-selected': String(i === sel), style: c.hue ? { '--hue': c.hue } : null,
        onpointerdown: (e) => { e.preventDefault(); choose(i); },
      }, icon(c.icon, 16, c.hue ? 'tool-icon' : ''), el('span', {}, c.label), c.planned ? el('small.badge', {}, t('planned')) : c.key ? el('kbd', {}, c.key) : null)));
      if (!results.length) list.append(el('li.cmd-empty', {}, t('cmd.none')));
      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      input.setAttribute('aria-activedescendant', results.length ? 'cmd-opt-0' : '');
    };
    const mark = () => {
      [...list.children].forEach((li, i) => { li.classList.toggle('selected', i === sel); li.setAttribute('aria-selected', String(i === sel)); });
      input.setAttribute('aria-activedescendant', `cmd-opt-${sel}`);
      list.children[sel]?.scrollIntoView({ block: 'nearest' });
    };
    const hide = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); };
    const choose = (i) => { const c = results[i]; hide(); input.value = ''; input.blur(); c?.run(); };
    input.addEventListener('focus', refresh);
    input.addEventListener('input', refresh);
    input.addEventListener('blur', () => setTimeout(hide, 100));
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(results.length - 1, sel + 1); mark(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); mark(); }
      else if (e.key === 'Enter') { e.preventDefault(); choose(sel); }
      else if (e.key === 'Escape') { input.value = ''; hide(); input.blur(); }
    });
  }

  /* ---------------- Theme, language, about ---------------- */

  isDark() {
    return this.theme === 'dark' || (this.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  }
  applyTheme() { document.documentElement.dataset.theme = this.isDark() ? 'dark' : 'light'; }
  toggleTheme() {
    this.theme = this.isDark() ? 'light' : 'dark';
    localStorage.setItem('japt.theme', this.theme);
    this.applyTheme();
    this.renderTabbar();
  }
  cycleLang() {
    const i = LANGS.indexOf(getLang());
    setLang(LANGS[(i + 1) % LANGS.length]);
    const active = this.active, view = this.view;
    // Rebuild the UI; viewers are kept
    if (this.tool) this.closeTool();
    for (const d of this.docs) { d.banner = null; }
    this.build();
    this.active = active;
    this.view = view;
    this.render();
  }

  showAbout() {
    modal({
      title: t('about'),
      body: el('div.stack.about', {},
        el('div.about-head', {}, el('img', { src: 'icons/brand/japt-mark.svg', width: 56, height: 56, alt: '' }),
          el('div', {}, el('strong', {}, 'JAPT – Just Another PDF Tool'), el('small', {}, `Version ${Updater.label(this.updater?.current) || VERSION}`))),
        this.updater?.reg ? el('div.row', {}, el('button.btn', { type: 'button', onclick: (e) => this.checkForUpdate(e.currentTarget) }, icon('refresh-cw', 16), this.updater.available ? t('update.button') : t('update.check'))) : null,
        el('p', {}, t('about.text')),
        el('ul.bullets', {}, el('li', {}, t('about.p1')), el('li', {}, t('about.p2')), el('li', {}, t('about.p3'))),
        el('p.muted', {}, t('about.licenses')),
        el('p.muted', {}, t('about.shortcuts'))),
      actions: [{ label: t('ok'), primary: true, value: true }],
    });
  }

  /** True when JAPT runs as an installed app (PWA window). */
  isInstalled() {
    return matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: window-controls-overlay)').matches || navigator.standalone === true;
  }

  /** Install as app: the browser's own prompt where available, otherwise instructions for this browser. */
  async install() {
    if (this.installPrompt) {
      const prompt = this.installPrompt;
      this.installPrompt = null;
      prompt.prompt();
      await prompt.userChoice.catch(() => null);
      return;
    }
    const ua = navigator.userAgent;
    const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const firefox = /Firefox\//.test(ua);
    const safari = /Safari\//.test(ua) && !/Chrome|Chromium|Edg\//.test(ua);
    let key = 'install.chromium';
    if (!window.isSecureContext) key = 'install.https';
    else if (ios) key = 'install.ios';
    else if (safari) key = 'install.safari';
    else if (firefox) key = 'install.firefox';
    modal({
      title: t('install'),
      body: el('div.stack', {}, el('p', {}, t(key)), el('p.muted', {}, t('install.why'))),
      actions: [{ label: t('ok'), primary: true, value: true }],
    });
  }

  /* ---------------- Global events ---------------- */

  bindGlobal() {
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (this.theme === 'system') { this.applyTheme(); this.renderTabbar(); } });
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); this.installPrompt = e; });
    window.addEventListener('appinstalled', () => { this.installPrompt = null; toast(t('install.done'), 'success'); this.renderTabbar(); });
    matchMedia('(display-mode: standalone)').addEventListener('change', () => this.renderTabbar());
    window.addEventListener('beforeunload', (e) => {
      if (this.docs.some((d) => d.doc.dirty)) { e.preventDefault(); e.returnValue = ''; }
    });
    // Drag & drop anywhere
    let depth = 0;
    const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
    window.addEventListener('dragenter', (e) => { if (!hasFiles(e) || this.view === 'workspace') return; depth++; this.dropEl.hidden = false; });
    window.addEventListener('dragleave', () => { depth = Math.max(0, depth - 1); if (!depth) this.dropEl.hidden = true; });
    window.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
    window.addEventListener('drop', (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      this.dropEl.hidden = true;
      if (this.view === 'workspace') return; // workspaces have their own drop zones
      this.openFiles([...e.dataTransfer.files]);
    });
    window.addEventListener('keydown', (e) => {
      const mod = e.ctrlKey || e.metaKey;
      const inField = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
      if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); this.cmdInput?.focus(); return; }
      if (mod && e.key.toLowerCase() === 'o') { e.preventDefault(); this.openDialog(); return; }
      if (document.querySelector('dialog[open]')) return;
      const docOpen = this.active && this.view === 'doc';
      if (mod && e.key.toLowerCase() === 's' && docOpen) { e.preventDefault(); this.saveActive(e.shiftKey); return; }
      if (mod && e.key.toLowerCase() === 'p' && docOpen) { e.preventDefault(); this.printActive(); return; }
      if (mod && e.key.toLowerCase() === 'f' && docOpen) { e.preventDefault(); this.toggleSearch(this.active, true); return; }
      if (mod && e.key.toLowerCase() === 'z' && docOpen && !inField) { e.preventDefault(); this.undo(); return; }
      if (e.key === 'Escape' && this.tool && !inField) { this.closeTool(); return; }
      if (!docOpen || inField) return;
      const v = this.active.viewer;
      if (mod && (e.key === '+' || e.key === '=')) { e.preventDefault(); v.zoomBy(1); }
      else if (mod && e.key === '-') { e.preventDefault(); v.zoomBy(-1); }
      else if (mod && e.key === '0') { e.preventDefault(); v.setScale('auto'); }
      else if (e.key === 'PageDown' || (e.key === 'ArrowRight' && !e.altKey && v.root.scrollWidth <= v.root.clientWidth)) { if (e.key === 'PageDown' || document.activeElement === v.root) { e.preventDefault(); v.goToPage(v.currentPage + 1); } }
      else if (e.key === 'PageUp' || (e.key === 'ArrowLeft' && !e.altKey && v.root.scrollWidth <= v.root.clientWidth)) { if (e.key === 'PageUp' || document.activeElement === v.root) { e.preventDefault(); v.goToPage(v.currentPage - 1); } }
      else if (e.key === 'Home' && document.activeElement === v.root) { e.preventDefault(); v.goToPage(1); }
      else if (e.key === 'End' && document.activeElement === v.root) { e.preventDefault(); v.goToPage(this.active.doc.numPages); }
    });
    // As an installed app: "Open with" (File Handling API)
    if ('launchQueue' in window) {
      window.launchQueue.setConsumer(async (params) => {
        const files = await Promise.all((params.files || []).map((h) => h.getFile()));
        if (files.length) this.openFiles(files);
      });
    }
  }
}

/* ---------------- Startup ---------------- */

const app = new App(document.getElementById('app'));
window.japt = app;

app.updater = new Updater(() => app.updateAvailable());
app.updater.start().then(() => app.reopenAfterUpdate());
