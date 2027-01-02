'use strict';

/**
 * Cameras – live view of the IP cameras that the box relays with MediaMTX or
 * go2rtc (ShareOS.camera, permission "camera", ShareOS 0.3.0-beta.21+).
 */

const SOS = window.ShareOS || null;
const API = (SOS && SOS.camera) || null;
const T = (s) => (window.sosT ? window.sosT(s) : s);
const $ = (id) => document.getElementById(id);
const PROGRAMS = { mediamtx: 'MediaMTX', go2rtc: 'go2rtc' };
const RETRY = [3, 5, 10, 30, 60];   // seconds until the next try, the last one stays
const PIP_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v14H3z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 12h7v5h-7z" fill="currentColor"/></svg>';

let box = null;                 // answer of status()
let access = null;              // answer of access(): addresses and viewer account
let view = 'grid', selected = null, editing = null, asking = false;
let screens = [];               // the pictures on the page
const stills = {};              // camera id -> last picture, for the strip

function el(tag, attrs, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v != null && v !== false) e.setAttribute(k, v);
  }
  e.append(...children.filter((c) => c != null && c !== false));
  return e;
}
const button = (text, onclick, cls) => el('button', { type: 'button', class: 'sos-btn' + (cls ? ' ' + cls : ''), onclick }, text);

function note(text) { $('note').textContent = text || ''; $('note').hidden = !text; }

async function copy(text, b) {
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch (_) {
    // no clipboard API without HTTPS
    const t = el('textarea', { class: 'offscreen', readonly: true });
    t.value = text; document.body.append(t); t.select();
    try { ok = document.execCommand('copy'); } catch (e) { /* refused */ }
    t.remove();
  }
  const before = b.dataset.label || b.textContent;
  b.dataset.label = before;
  b.textContent = ok ? T('Kopiert') : T('Kopieren nicht möglich');
  setTimeout(() => { b.textContent = before; }, 1500);
}

/* ---------- the box ---------- */

const isXiaomi = (cam) => cam.url.startsWith('xiaomi:');

// the name of the box need not be known to this device, the address of this page is
function here(url) {
  const m = /^([a-z]+:\/\/)[^/:]+(.*)$/.exec(url);
  return m ? m[1] + location.hostname + m[2] : url;
}
function source(cam, small) {
  const a = access && access.cameras[cam.id];
  if (!a) return null;
  const url = here(access.backend === 'mediamtx' ? a.whep : a.mse);
  // the small picture is a stream of its own: <id>_sub
  const pick = access.backend === 'mediamtx' ? url.replace(/\/[^/]+\/whep$/, '/' + a.sub + '/whep') : url.replace(/src=.*$/, 'src=' + a.sub);
  return { backend: access.backend, user: access.user, password: access.password, url: small && a.sub ? pick : url };
}
function portLink() {
  const a = access && Object.values(access.cameras)[0];
  if (!a) return null;
  const u = new URL(here(access.backend === 'mediamtx' ? a.whep : a.hls));
  return u.origin + (access.backend === 'mediamtx' ? '/' : '/api');
}

async function load(status) {
  try {
    box = status || await API.status();
    access = box.backend && box.running ? await API.access() : null;
    note('');
  } catch (e) {
    box = box || null; access = null;
    note(/no access/.test(e.message) ? T('Kein Zugriff auf die Kameras. Öffne die App als Administrator noch einmal aus ShareOS.') : T('Die Box antwortet nicht: ') + e.message);
  }
  render();
}

// a change of the service: takes a few seconds, the old pictures end anyway
async function change(b, call) {
  b.disabled = true;
  try { await load(await call()); } catch (e) { note(e.message); b.disabled = false; }
}

/* ---------- one picture ---------- */

const REASONS = {
  camera: ['Kein Bild von der Kamera', 'Ist sie eingeschaltet, und stimmen Adresse, Benutzer und Passwort?'],
  lost: ['Verbindung unterbrochen', 'Die App versucht es gleich noch einmal.']
};

class Screen {
  constructor(cam, small) {
    this.cam = cam; this.tries = 0;
    this.video = el('video', { playsinline: true, autoplay: true });
    this.video.muted = true;
    this.msg = el('div', { class: 'msg' });
    this.pip = el('button', { type: 'button', class: 'pip', title: 'Bild im Bild', 'aria-label': 'Bild im Bild', hidden: true, onclick: (e) => { e.stopPropagation(); this.togglePip(); } });
    this.pip.innerHTML = PIP_ICON;
    this.node = el('div', { class: 'screen' }, this.video, this.msg, this.pip);
    for (const t of ['leavepictureinpicture', 'webkitpresentationmodechanged'])
      this.video.addEventListener(t, () => { if (document.hidden && !this.inPip()) this.stop(); });
    const src = source(cam, small);
    if (src) this.player = new CameraPlayer(this.video, src, (s) => this.show(s));
    else this.explain();
  }

  explain() {
    const xiaomi = { program: ['Braucht go2rtc', 'MediaMTX ist das gewählte Programm und kann Xiaomi-Kameras nicht lesen.'], account: ['Nicht bei Xiaomi angemeldet', 'Diese Kamera braucht das Xiaomi-Konto auf der Box.'] };
    this.say(...(xiaomi[this.cam.missing] || REASONS.camera));
  }

  say(title, text, ...more) { this.msg.replaceChildren(el('b', {}, title), el('p', {}, text), ...more); this.msg.hidden = false; }

  show(state) {
    const playing = state === 'playing', v = this.video;
    this.pip.hidden = !playing || !(document.pictureInPictureEnabled || (v.webkitSupportsPresentationMode && v.webkitSupportsPresentationMode('picture-in-picture')));
    this.node.classList.toggle('on', playing);
    if (playing) { this.tries = 0; this.msg.hidden = true; return; }
    if (state === 'loading') { if (!this.tries) { this.msg.replaceChildren(el('p', {}, 'Bild wird geladen …')); this.msg.hidden = false; } return; }
    if (state === 'codec') {
      const url = here(access.cameras[this.cam.id].rtsp);
      this.say('Dieser Browser kann das Bild nicht abspielen', 'Die Kamera sendet vermutlich H.265. Öffne diese Adresse in einer anderen App, die Netzwerk-Streams abspielt:',
        el('code', {}, url), el('p', { class: 'muted' }, 'Benutzer: ', el('code', {}, access.user)),
        el('div', { class: 'row' }, button('Adresse kopieren', (e) => copy(url, e.currentTarget)), button('Passwort kopieren', (e) => copy(access.password, e.currentTarget))));
      return;
    }
    if (state === 'blocked' && access.tls) {
      this.say('Der Browser lässt das Bild nicht zu', 'Die Bilder kommen von einem anderen Port der Box. Öffne ihn einmal und bestätige das Zertifikat. Ein Passwort brauchst du dort nicht, schließ die Seite danach.',
        el('div', { class: 'row' }, el('a', { class: 'sos-btn', href: portLink(), target: '_blank', rel: 'noopener' }, 'Port der Kameras öffnen'), button('Noch einmal versuchen', () => this.start())));
      return;
    }
    if (state === 'blocked') this.say('Der Kameradienst antwortet nicht', 'Die App versucht es gleich noch einmal.');
    else this.say(...REASONS[state]);
    this.later = setTimeout(() => this.start(), RETRY[Math.min(this.tries++, RETRY.length - 1)] * 1000);
  }

  start() { clearTimeout(this.later); if (this.player) this.player.start(); }
  stop() {
    clearTimeout(this.later);
    if (!this.player) return;
    this.keep();
    this.player.stop();
    this.node.classList.remove('on');
    this.pip.hidden = true;
  }

  // the last picture stays for the strip of the large view
  keep() {
    const v = this.video;
    if (!v.videoWidth || !this.player.pc) return;
    const c = el('canvas', { width: 320, height: 180 });
    try { c.getContext('2d').drawImage(v, 0, 0, 320, 180); stills[this.cam.id] = c; } catch (_) { /* no picture */ }
  }

  inPip() { return document.pictureInPictureElement === this.video || this.video.webkitPresentationMode === 'picture-in-picture'; }
  async togglePip() {
    const v = this.video;
    try {
      if (v.requestPictureInPicture) await (this.inPip() ? document.exitPictureInPicture() : v.requestPictureInPicture());
      else v.webkitSetPresentationMode(this.inPip() ? 'inline' : 'picture-in-picture');
    } catch (_) { /* refused by the browser */ }
  }
  full() {
    const v = this.video;
    if (this.node.requestFullscreen) this.node.requestFullscreen().catch(() => {});
    else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen();   // iPhone: only the video itself
  }
}

/* ---------- the page ---------- */

function hint(title, text, ...more) { return el('section', { class: 'hint' }, el('h2', {}, title), el('p', {}, text), ...more); }

function setup() {
  if (!box.installed.mediamtx && !box.installed.go2rtc)
    return hint('Kein Kameraprogramm installiert', 'Installiere MediaMTX oder go2rtc unter APPS → Store. Beide zeigen das Live-Bild. Nur MediaMTX kann auch aufnehmen.', button('Noch einmal prüfen', (e) => change(e.currentTarget, API.status), 'primary'));
  if (!box.backend)
    return hint('Das gewählte Kameraprogramm fehlt', 'Installiere es wieder unter APPS → Store.', button('Noch einmal prüfen', (e) => change(e.currentTarget, API.status), 'primary'));
  if (!box.enabled)
    return hint('Der Kameradienst ist aus', 'Schalte ihn ein, um die Kameras zu sehen.', button('Kameradienst einschalten', (e) => change(e.currentTarget, () => API.set({ enabled: true })), 'primary'));
  if (!box.running)
    return hint('Der Kameradienst läuft nicht', 'Er ist eingeschaltet, aber beendet.', button('Neu starten', (e) => change(e.currentTarget, () => API.restart().then(API.status)), 'primary'));
  if (!box.cameras.length)
    return hint('Noch keine Kamera', 'Trage die erste Kamera mit ihrer RTSP-Adresse ein. Sie steht in der Anleitung oder in der App der Kamera.', button('+ Kamera hinzufügen', () => edit(null), 'primary'));
  if (!access)
    return hint('Die Adressen der Kameras fehlen', 'Die Box hat sie nicht herausgegeben.', button('Noch einmal versuchen', (e) => change(e.currentTarget, API.status), 'primary'));
  return null;
}

const name = (cam) => el('b', { 'data-i18n-skip': true }, cam.name);
const tag = (cam) => el('span', { class: 'tag' }, isXiaomi(cam) ? 'Xiaomi' : 'RTSP');
const open = (cam) => { selected = cam.id; view = 'large'; render(); };

function grid() {
  return el('section', { class: 'grid' }, ...box.cameras.map((cam) => {
    const s = new Screen(cam, true);
    screens.push(s);
    s.node.addEventListener('click', (e) => { if (!e.target.closest('button, a, code')) open(cam); });
    return el('article', { class: 'tile' }, s.node, el('footer', {}, name(cam), tag(cam), el('button', { type: 'button', class: 'icon', title: 'Groß anzeigen', 'aria-label': 'Groß anzeigen', onclick: () => open(cam) }, '⤢')));
  }));
}

function large() {
  const cam = box.cameras.find((c) => c.id === selected) || box.cameras[0];
  selected = cam.id;
  const s = new Screen(cam, false), a = access.cameras[cam.id];
  screens.push(s);
  return el('section', { class: 'large' }, s.node,
    el('div', { class: 'controls' }, name(cam), tag(cam), a && button('Vollbild', () => s.full()),
      a && button('Stream-Adresse kopieren', (e) => copy(here(a.rtsp), e.currentTarget)), button('Bearbeiten', () => edit(cam))),
    box.cameras.length > 1 && el('div', { class: 'strip' }, ...box.cameras.map((c) => el('button', { type: 'button', class: c.id === cam.id ? 'on' : null, 'aria-pressed': String(c.id === cam.id), onclick: () => open(c) },
      el('div', { class: 'still' }, stills[c.id] || null), el('span', { 'data-i18n-skip': true }, c.name)))));
}

function render() {
  screens.forEach((s) => s.stop());
  screens = [];
  const wait = !box ? [] : setup();
  const ready = box && !wait;
  $('views').hidden = !ready;
  $('add').hidden = !ready || box.cameras.length >= box.max;
  $('program').textContent = box && box.backend ? T('Programm: ') + PROGRAMS[box.backend] : '';
  document.querySelectorAll('[data-view]').forEach((b) => { b.classList.toggle('on', b.dataset.view === view); b.setAttribute('aria-pressed', String(b.dataset.view === view)); });
  $('main').replaceChildren(...(ready ? [view === 'grid' ? grid() : large()] : [].concat(wait)));
  if (!document.hidden) screens.forEach((s) => s.start());
}

/* ---------- add, change, remove ---------- */

function fail(text) { $('f-error').textContent = text || ''; $('f-error').hidden = !text; }

function ask(on) {
  asking = on;
  $('fields').hidden = on; $('f-ask').hidden = !on;
  $('f-remove').hidden = on || !editing;
  $('dlg-title').textContent = on ? T('Kamera entfernen?') : editing ? T('Kamera bearbeiten') : T('RTSP-Kamera');
  $('f-ok').textContent = on ? T('Entfernen') : editing ? T('Speichern') : T('Hinzufügen');
  $('f-ok').classList.toggle('danger', on);
  $('f-name').required = !on;
  fail('');
}

function edit(cam) {
  editing = cam;
  $('form').reset();
  $('f-rtsp').hidden = !!cam && isXiaomi(cam);
  if (cam) {
    $('f-name').value = cam.name; $('f-url').value = cam.url; $('f-sub').value = cam.sub_url; $('f-user').value = cam.user;
    $('f-ask').textContent = T('Die Box vergisst Adresse und Passwort dieser Kamera: ') + cam.name;
  }
  $('f-pass').placeholder = cam && cam.password ? T('unverändert') : '';
  ask(false);
  $('dlg').showModal();
}

// cameras often give the address with the account in it, the box wants them apart
function splitAccount() {
  for (const id of ['f-url', 'f-sub']) {
    const m = /^(rtsps?:\/\/)([^/]*)@(.*)$/i.exec($(id).value.trim());
    if (!m) continue;
    const [u, ...p] = m[2].split(':'), plain = (s) => { try { return decodeURIComponent(s); } catch (_) { return s; } };
    $(id).value = m[1] + m[3];
    const user = $('f-user'), pass = $('f-pass'), main = id === 'f-url';
    // user and password belong together; a second address never replaces another account
    if (!main && user.value && user.value !== plain(u)) continue;
    user.value = plain(u);
    if (p.length && (main || !pass.value)) pass.value = plain(p.join(':'));
  }
}

function values() {
  const o = { name: $('f-name').value.trim() };
  if (editing) o.id = editing.id;
  if (editing && isXiaomi(editing)) return o;
  splitAccount();
  o.url = $('f-url').value.trim(); o.sub_url = $('f-sub').value.trim(); o.user = $('f-user').value.trim();
  for (const u of [o.url, o.sub_url]) if (u !== '' || u === o.url) {
    if (!/^rtsps?:\/\/[^/]+/.test(u)) throw new Error(T('Die Adresse beginnt mit rtsp:// und der Adresse der Kamera.'));
  }
  // empty: the box keeps the password, unless the account is gone too
  if ($('f-pass').value || !o.user) o.password = $('f-pass').value;
  return o;
}

$('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  fail('');
  $('f-ok').disabled = true;
  try {
    const st = asking ? await API.removeCamera(editing.id) : await API.saveCamera(values());
    if (asking) delete stills[editing.id];
    $('dlg').close();
    await load(st);
  } catch (x) { fail(x.message); }
  $('f-ok').disabled = false;
});
for (const id of ['f-url', 'f-sub']) $(id).addEventListener('change', splitAccount);
$('f-remove').addEventListener('click', () => ask(true));
$('f-cancel').addEventListener('click', () => { if (asking) ask(false); else $('dlg').close(); });
$('dlg').addEventListener('close', () => { $('f-pass').value = ''; });
$('add').addEventListener('click', () => edit(null));
$('views').addEventListener('click', (e) => { const v = e.target.dataset.view; if (v && v !== view) { view = v; render(); } });

// small boxes: no stream that nobody sees. Picture in picture is seen
document.addEventListener('visibilitychange', () => {
  for (const s of screens) {
    if (document.hidden) { if (!s.inPip()) s.stop(); } else if (!s.player || !s.player.pc) s.start();
  }
});

if (API) load();
else note(T('Diese App braucht ShareOS ab 0.3.0-beta.21 und ein Administrator-Konto. Öffne sie aus ShareOS.'));
