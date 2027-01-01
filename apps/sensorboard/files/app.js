'use strict';

/**
 * SensorBoard – the values of the sensors at the MQTT broker of the box
 * (ShareOS.sensors, permission "sensors", ShareOS 0.4.0-beta.5+).
 *
 * The current values and the last 24 hours come from the memory of the box and
 * are asked for every minute. Everything older lies on a drive, which may be
 * asleep: it is read when the user opens a period, never by a timer.
 */

const SOS = window.ShareOS || null;
const FS = (SOS && SOS.fs) || null;
const API = (SOS && SOS.sensors) || null;
const T = (s) => (window.sosT ? window.sosT(s) : s);
const LANG = (SOS && SOS.lang) || 'de';
const LOCALE = LANG === 'en' ? 'en-GB' : LANG;   // like ShareOS: 24 hours, day before month
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>'"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]));

const DAY = 86400;
const RANGES = { day: DAY, week: 7 * DAY, month: 30 * DAY, year: 365 * DAY };
const PER_CALL = 16;     // series per request, a limit of the box
const PER_CALL_DAY = 8;  // the same for a day: up to 2880 values each. More of them in one answer
                         // ended the box's rpcd before ShareOS 0.4.0-beta.8, and with it all sign-ins
const FINE = 300;        // a day with very many values comes as means of 5 minutes
const PER_CHART = 8;     // lines per graph: as many colours as can be told apart
const OLD = 2 * 3600;    // no new value for so long: said on the card

// kinds of values: name, unit. "AM2301_Temperature" is a temperature too
const KINDS = [
  [/temp(erature)?$/i, 'temperature', 'Temperatur', '°C'], [/hum(idity)?$/i, 'humidity', 'Luftfeuchte', '%'],
  [/dew_?point$/i, 'dewpoint', 'Taupunkt', '°C'], [/pressure$/i, 'pressure', 'Luftdruck', 'hPa'],
  [/co2$/i, 'co2', 'CO₂', 'ppm'], [/pm_?2_?5$/i, 'pm25', 'Feinstaub PM2,5', 'µg/m³'], [/pm_?10$/i, 'pm10', 'Feinstaub PM10', 'µg/m³'],
  [/(illuminance|lux)$/i, 'illuminance', 'Helligkeit', 'lx'], [/moisture$/i, 'moisture', 'Bodenfeuchte', '%'],
  [/battery$/i, 'battery', 'Batterie', '%'], [/voltage$/i, 'voltage', 'Spannung', 'V'], [/current$/i, 'current', 'Strom', 'A'],
  [/power$/i, 'power', 'Leistung', 'W'], [/energy$/i, 'energy', 'Energie', 'kWh'], [/(rssi|wifi_signal)$/i, 'rssi', 'WLAN-Signal', 'dBm']
];
const kindOf = (name) => {
  const k = KINDS.find((x) => x[0].test(name));
  return k ? { key: k[1], label: k[2], unit: k[3] } : { key: 'x-' + name.toLowerCase(), label: name.replace(/_/g, ' '), unit: '' };
};

let box = null;                              // answer of list()
let series = [];                             // the same, with kind, names, limits
let data = {};                               // id -> points of the period shown
let step = 0;
let range = 'day', offset = 0, shown = { from: 0, to: 0 };
let settings = { devices: {}, series: {} };  // names; unit and limits per "device/name"
let hidden = new Set();                      // "device" that is hidden in the graphs
let home = null, request = 0, loading = false, editing = null;

const store = { get(k) { try { return localStorage.getItem('sensorboard_' + k); } catch (_) { return null; } }, set(k, v) { try { localStorage.setItem('sensorboard_' + k, v); } catch (_) { /* not kept */ } } };

/* ---------- numbers and times ---------- */

const num = (v, digits) => v.toLocaleString(LOCALE, digits == null ? { maximumFractionDigits: Math.abs(v) >= 100 ? 1 : 2 } : { minimumFractionDigits: digits, maximumFractionDigits: digits });
const withUnit = (v, s) => num(v) + (s.unit ? ' ' + s.unit : '');
const fmt = (t, o) => new Date(t * 1000).toLocaleString(LOCALE, o);
const clock = (t) => fmt(t, { hour: '2-digit', minute: '2-digit' });
const date = (t, year) => fmt(t, year ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' });
function age(sec) {
  if (sec < 90) return T('gerade eben');
  if (sec < 5400) return T(`vor ${Math.round(sec / 60)} min`);
  if (sec < 2 * DAY) return T(`vor ${Math.round(sec / 3600)} h`);
  return T(`vor ${Math.round(sec / DAY)} Tagen`);
}

/* ---------- settings: personal folder on the box, else the browser ---------- */

async function loadSettings() {
  const take = (t) => { const j = JSON.parse(t); if (j && typeof j === 'object') settings = { devices: j.devices || {}, series: j.series || {} }; };
  try { take(store.get('settings')); } catch (_) { /* none yet */ }
  if (!FS) return;
  try {
    const roots = await FS.roots();
    home = (roots.find((r) => r.home) || roots[0] || {}).name || null;
    if (home) take(await (await FS.open(home, 'sensorboard', 'settings.json')).text());
  } catch (_) { /* none yet */ }
}
async function saveSettings() {
  const text = JSON.stringify(settings, null, 2);
  store.set('settings', text);
  if (!FS || !home) return;
  try {
    await FS.mkdir(home, '', 'sensorboard').catch(() => {});
    const f = await FS.open(home, 'sensorboard', 'settings.json', { write: true, create: true });
    await f.save(new Blob([text], { type: 'application/json' }));
  } catch (e) { note(T('Speichern auf der Box fehlgeschlagen: ') + e.message); }
}

/* ---------- the box ---------- */

function note(text) { $('note').textContent = text || ''; $('note').hidden = !text; }

function prepare() {
  const devices = [...new Set(box.series.slice().sort((a, b) => a.id - b.id).map((s) => s.device))];
  series = box.series.map((s) => {
    const key = s.device + '/' + s.name, o = settings.series[key] || {}, k = kindOf(s.name);
    return { ...s, key, kind: k.key, kindLabel: k.label, label: o.label || k.label, unit: o.unit != null ? o.unit : k.unit, min: o.min, max: o.max,
      deviceLabel: settings.devices[s.device] || s.device, color: devices.indexOf(s.device) % PER_CHART + 1 };
  });
}
const wrong = (s) => (s.value == null ? null : s.max != null && s.value > s.max ? T(`über ${withUnit(s.max, s)}`) : s.min != null && s.value < s.min ? T(`unter ${withUnit(s.min, s)}`) : null);

async function refresh() {
  try {
    box = await API.list();
    prepare();
    note(!box.enabled ? T('Der Verlauf wird nicht aufgezeichnet. Ein Administrator schaltet ihn unter Dienste → MQTT ein.')
      : !box.series.length ? T('Noch keine Werte. Ein Sensor sendet an den MQTT-Broker der Box, zum Beispiel an sensors/wohnzimmer/temperature.')
      : !box.drive ? T('Ohne App-Laufwerk gibt es nur die Werte der letzten 26 Stunden.') : '');
    showCards();
  } catch (e) {
    note(/no access/.test(e.message) ? T('Kein Zugriff auf die Sensoren. Öffne die App noch einmal aus ShareOS.') : T('Die Box antwortet nicht: ') + e.message);
  }
}

// all values from "from" to "to": { step, series }
async function fetchAll(ids, from, to, my) {
  const n = to - from <= 2 * DAY ? PER_CALL_DAY : PER_CALL, parts = [];
  for (let i = 0; i < ids.length; i += n) parts.push(ids.slice(i, i + n));
  const got = {}, single = [];
  let st = 0;
  for (const p of parts) {
    const r = await API.data(p, from, to, st === FINE ? FINE : 0);
    if (my !== request) return null;         // another period was chosen meanwhile
    Object.assign(got, r.series);
    if (r.step === FINE && !st && single.length) {
      // the ones before came value by value: one graph, one step
      for (const q of single) {
        const again = await API.data(q, from, to, FINE);
        if (my !== request) return null;
        Object.assign(got, again.series);
      }
    }
    single.push(p);
    st = r.step;
  }
  return { step: st, series: got };
}
// what came since the last time, added to what is shown; false: not possible
async function fetchNew(ids, from, to, my) {
  if (!shown.to || to - from > 2 * DAY || to - shown.to > DAY / 2 || ids.some((id) => !data[id])) return false;
  // a little more than needed: the last values may have come in late, the last step was not full
  const since = step ? Math.floor((shown.to - 120) / step) * step : shown.to - 120;
  const got = {};
  for (let i = 0; i < ids.length; i += PER_CALL_DAY) {
    const r = await API.data(ids.slice(i, i + PER_CALL_DAY), since, to, step);
    if (my !== request) return true;
    if (r.step !== step) return false;
    Object.assign(got, r.series);
  }
  ids.forEach((id) => { data[id] = data[id].filter((p) => p[0] < since && p[0] >= from - step).concat(got[id] || []); });
  return true;
}
let loaded = '';                             // the period that data holds
function busy(on) {
  loading = on;
  $('charts').setAttribute('aria-busy', on);
  $('loading').hidden = !on; $('period').hidden = on;
  if (on && !loaded) $('charts').innerHTML = `<article class="panel"><div class="plot"><div class="empty">${esc(T('wird geladen …'))}</div></div></article>`;
}
async function load(only_new) {
  if (!box) return;
  const span = RANGES[range], to = box.now + 1 - offset * span, from = to - span, my = ++request, ids = series.map((s) => s.id);
  const what = range + offset;
  pressed();
  try {
    if (!(only_new && loaded === what && await fetchNew(ids, from, to, my))) {
      if (my !== request) return;
      busy(!only_new);
      loading = true;
      const r = await fetchAll(ids, from, to, my);
      if (!r) return;
      data = r.series; step = r.step;
    }
    if (my !== request) return;
    shown = { from, to }; loaded = what;
    busy(false);
  } catch (e) {
    if (my === request) { busy(false); note(T('Der Verlauf lässt sich nicht lesen: ') + e.message); }
    return;
  }
  show();
}

/* ---------- view ---------- */

function pressed() {
  document.querySelectorAll('#ranges button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.range === range));
  $('fwd').disabled = $('today').disabled = offset === 0;
}
function show() {
  const { from, to } = shown;
  $('period').textContent = !to ? '' : range === 'day' ? `${date(from)} ${clock(from)} – ${clock(to)}` : `${date(from, range === 'year')} – ${date(to, range === 'year')}`;
  showCharts();
  showStats();
}

function showCards() {
  const by = new Map();
  series.forEach((s) => by.set(s.device, [...(by.get(s.device) || []), s]));
  const alarms = [], focus = document.activeElement && document.activeElement.dataset.edit;
  $('cards').innerHTML = [...by].map(([dev, list]) => {
    const last = Math.max(...list.map((s) => s.time || 0)), old = box.now - last;
    let bad = false;
    const rows = list.map((s) => {
      const w = wrong(s);
      if (w) { bad = true; alarms.push(`${s.deviceLabel}: ${T(s.label)} ${withUnit(s.value, s)} (${w})`); }
      return `<dt>${esc(s.label)}</dt><dd>${s.value == null ? '–' : num(s.value)} <small>${esc(s.unit)}</small></dd>${w ? `<div class="why">${esc(w)}</div>` : ''}`;
    }).join('');
    return `<article class="card${bad ? ' bad' : ''}"><header><span class="dot" style="--c:var(--s${list[0].color})"></span><h2 data-i18n-skip>${esc(list[0].deviceLabel)}</h2>
      <button data-edit="${esc(dev)}" title="Gerät einrichten" aria-label="Gerät einrichten">⚙</button></header><dl>${rows}</dl>
      <div class="age${old > OLD ? ' old' : ''}">${esc((old > OLD ? T('Kein neuer Wert: ') : '') + age(old))}</div></article>`;
  }).join('');
  if (focus) { const b = document.querySelector(`[data-edit="${CSS.escape(focus)}"]`); if (b) b.focus(); }
  $('alarms').hidden = !alarms.length;
  $('alarms').innerHTML = alarms.map((a) => `<div>${esc(a)}</div>`).join('');
}

function groups() {
  const m = new Map();
  // the same kind in another unit gets a graph of its own: one axis per graph
  series.forEach((s) => { const k = s.kind + '|' + s.unit; m.set(k, [...(m.get(k) || []), s]); });
  const out = [];
  for (const l of m.values()) for (let i = 0; i < l.length; i += PER_CHART) out.push({ list: l.slice(i, i + PER_CHART), part: l.length > PER_CHART ? i / PER_CHART + 1 : 0 });
  return out;
}

let plots = [];
function showCharts() {
  plots = groups();
  hideTip();
  $('charts').innerHTML = plots.map((g, i) => {
    const s = g.list[0], same = new Set(g.list.map((x) => x.device)).size < g.list.length;
    g.names = g.list.map((x) => x.deviceLabel + (same ? ' · ' + x.name.replace(/_/g, ' ') : ''));
    // a device with two values of one kind: the second one needs its own colour
    const used = new Set();
    g.colors = g.list.map((x) => { let c = x.color; while (used.has(c)) c = c % PER_CHART + 1; used.add(c); return c; });
    return `<article class="panel"><h2>${esc(s.kindLabel)}${g.part > 1 ? ' ' + g.part : ''}${s.unit ? ` <span class="age">${esc(s.unit)}</span>` : ''}</h2>
      <div class="legend">${g.list.map((x, n) => `<button data-hide="${esc(x.key)}" aria-pressed="${!hidden.has(x.key)}"><span class="dot" style="--c:var(--s${g.colors[n]})"></span><span data-i18n-skip>${esc(g.names[n])}</span></button>`).join('')}</div>
      <div class="plot" data-plot="${i}"></div></article>`;
  }).join('');
  document.querySelectorAll('.plot').forEach((el) => draw(el, plots[+el.dataset.plot]));
}

function niceStep(raw) {
  const p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}
function timeTicks(from, to, width) {
  const out = [], d = new Date(from * 1000), room = Math.max(2, Math.floor(width / 70));
  d.setMinutes(0, 0, 0);
  if (range === 'day') {
    const every = [2, 3, 4, 6, 12].find((h) => 24 / h <= room) || 12;
    for (; d / 1000 <= to; d.setHours(d.getHours() + 1)) if (d.getHours() % every === 0) out.push([d / 1000, clock(d / 1000)]);
  } else if (range === 'year') {
    const every = [1, 2, 3, 6].find((m) => 12 / m <= room) || 6;
    d.setHours(0); d.setDate(1);
    for (; d / 1000 <= to; d.setMonth(d.getMonth() + 1)) if (d.getMonth() % every === 0) out.push([d / 1000, fmt(d / 1000, { month: 'short' })]);
  } else {
    const days = (to - from) / DAY, every = [1, 2, 5, 10].find((n) => days / n <= room) || 15;
    d.setHours(0);
    for (let i = 0; d / 1000 <= to; i++, d.setDate(d.getDate() + 1)) if (i % every === 0) out.push([d / 1000, range === 'week' ? fmt(d / 1000, { weekday: 'short', day: 'numeric' }) : date(d / 1000)]);
  }
  return out.filter((t) => t[0] >= from && t[0] <= to);
}
// a sensor that was silent for a while leaves a gap, no straight line
function pieces(pts) {
  const gaps = pts.slice(1).map((p, i) => p[0] - pts[i][0]).sort((a, b) => a - b);
  const max = step > FINE ? step * 3 : Math.max(900, 4 * (gaps[gaps.length >> 1] || 0));
  const out = [];
  pts.forEach((p, i) => { if (!i || p[0] - pts[i - 1][0] > max) out.push([]); out[out.length - 1].push(p); });
  return out;
}

function draw(el, g) {
  const W = el.clientWidth || 480, H = el.clientHeight || 230, { from, to } = shown;
  const vis = g.list.map((s, i) => ({ s, name: g.names[i], color: g.colors[i], pts: data[s.id] || [] })).filter((v) => !hidden.has(v.s.key));
  const full = vis.filter((v) => v.pts.length), band = step && full.length === 1;
  g.vis = full;
  if (!full.length) { el.innerHTML = `<div class="empty">${esc(vis.length ? T('Keine Werte in diesem Zeitraum') : T('Alles ausgeblendet'))}</div>`; return; }
  let lo = Infinity, hi = -Infinity;
  full.forEach((v) => v.pts.forEach((p) => { lo = Math.min(lo, band ? p[2] : p[1]); hi = Math.max(hi, band ? p[3] : p[1]); }));
  // limits are drawn where they are near the values; far away they would flatten the graph
  const near = Math.max(hi - lo, Math.abs(hi) * 0.05, 1);
  const limits = [...new Set(full.flatMap((v) => [v.s.min, v.s.max]).filter((x) => x != null && x > lo - near && x < hi + near))];
  limits.forEach((x) => { lo = Math.min(lo, x); hi = Math.max(hi, x); });
  if (hi - lo < 0.5) { const m = (hi + lo) / 2; lo = m - 0.5; hi = m + 0.5; }
  const st = niceStep((hi - lo) / 4), digits = Math.max(0, -Math.floor(Math.log10(st) + 1e-9));
  lo = Math.floor(lo / st + 1e-9) * st; hi = Math.ceil(hi / st - 1e-9) * st;
  const ys = []; for (let i = 0; lo + i * st <= hi + st / 2; i++) ys.push(lo + i * st);
  const L = 12 + 7 * Math.max(...ys.map((y) => num(y, digits).length)), R = 10, B = 22, TOP = 8;
  const x = (t) => L + (t - from) / (to - from) * (W - L - R), y = (v) => TOP + (hi - v) / (hi - lo) * (H - TOP - B);
  const f = (n) => n.toFixed(1);
  let o = ys.map((v) => `<line class="grid" x1="${L}" x2="${W - R}" y1="${f(y(v))}" y2="${f(y(v))}"/><text x="${L - 6}" y="${f(y(v) + 4)}" text-anchor="end">${num(v, digits)}</text>`).join('');
  o += timeTicks(from, to, W - L - R).map((t) => (x(t[0]) > W - R - 14 || x(t[0]) < L + 8 ? '' : `<text x="${f(x(t[0]))}" y="${H - 6}" text-anchor="middle">${esc(t[1])}</text>`)).join('');
  o += limits.map((v) => `<line class="limit" x1="${L}" x2="${W - R}" y1="${f(y(v))}" y2="${f(y(v))}"/>`).join('');
  full.forEach((v) => {
    const c = `style="--c:var(--s${v.color})"`;
    pieces(v.pts).forEach((p) => {
      if (p.length === 1) { o += `<circle class="pt" ${c} cx="${f(x(p[0][0]))}" cy="${f(y(p[0][1]))}" r="4"/>`; return; }
      if (band) o += `<path class="band" ${c} d="M${p.map((q) => f(x(q[0])) + ' ' + f(y(q[3]))).join('L')}L${p.slice().reverse().map((q) => f(x(q[0])) + ' ' + f(y(q[2]))).join('L')}Z"/>`;
      o += `<path class="line" ${c} d="M${p.map((q) => f(x(q[0])) + ' ' + f(y(q[1]))).join('L')}"/>`;
    });
  });
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" tabindex="0" role="img" aria-label="${esc(T(g.list[0].kindLabel))}, ${esc(full.map((v) => v.name).join(', '))}">${o}<g class="hover"></g></svg>`;
  g.at = { x, y, L, R, W, H, TOP, B };
  g.times = [...new Set(full.flatMap((v) => v.pts.map((p) => p[0])))].sort((a, b) => a - b);
}

/* ---------- reading a graph: pointer or arrow keys ---------- */

function nearest(list, t, get) {
  let a = 0, b = list.length - 1;
  while (b - a > 1) { const m = (a + b) >> 1; if (get(list[m]) < t) a = m; else b = m; }
  return Math.abs(get(list[a]) - t) <= Math.abs(get(list[b]) - t) ? a : b;
}
function hideTip() { $('tip').hidden = true; document.querySelectorAll('.hover').forEach((h) => { h.innerHTML = ''; }); }
function readAt(svg, g, i) {
  hideTip();
  const { x, y, W, H, TOP, B } = g.at, t = g.times[i], reach = step > FINE ? step / 2 : Math.max(600, (shown.to - shown.from) / 150);
  g.pos = i;
  let marks = `<line class="cross" x1="${x(t)}" x2="${x(t)}" y1="${TOP}" y2="${H - B}"/>`, rows = '';
  g.vis.forEach((v) => {
    const p = v.pts[nearest(v.pts, t, (q) => q[0])];
    if (Math.abs(p[0] - t) > reach) return;
    marks += `<circle class="pt" style="--c:var(--s${v.color})" cx="${x(p[0])}" cy="${y(p[1])}" r="5"/>`;
    rows += `<div><span class="dot" style="--c:var(--s${v.color})"></span><span data-i18n-skip>${esc(v.name)}</span><strong>${esc(withUnit(p[1], v.s))}</strong></div>`;
    if (step) rows += `<div class="age">${esc(num(p[2]) + ' – ' + withUnit(p[3], v.s))}</div>`;
  });
  svg.querySelector('.hover').innerHTML = marks;
  const tip = $('tip');
  tip.innerHTML = `<b>${esc(step === DAY ? date(t, true) : date(t) + ', ' + clock(t))}</b>${rows}`;
  tip.hidden = false;
  const r = svg.getBoundingClientRect(), left = r.left + x(t) * r.width / W, w = tip.offsetWidth, h = tip.offsetHeight;
  tip.style.left = Math.max(6, left + 14 + w > innerWidth - 6 ? left - 14 - w : left + 14) + 'px';
  tip.style.top = Math.min(Math.max(6, r.top + 10), innerHeight - h - 6) + 'px';
}
$('charts').addEventListener('pointermove', (e) => {
  const svg = e.target.closest('.plot svg');
  if (!svg) { hideTip(); return; }
  const g = plots[+svg.parentNode.dataset.plot], r = svg.getBoundingClientRect(), a = g.at;
  const t = shown.from + ((e.clientX - r.left) * a.W / r.width - a.L) / (a.W - a.L - a.R) * (shown.to - shown.from);
  readAt(svg, g, nearest(g.times, t, (q) => q));
});
$('charts').addEventListener('pointerleave', hideTip);
$('charts').addEventListener('focusout', hideTip);
$('charts').addEventListener('keydown', (e) => {
  const svg = e.target.closest('.plot svg'), d = { ArrowLeft: -1, ArrowRight: 1, PageUp: -10, PageDown: 10 }[e.key];
  if (!svg || !d) return;
  e.preventDefault();
  const g = plots[+svg.parentNode.dataset.plot], last = g.times.length - 1;
  readAt(svg, g, Math.min(last, Math.max(0, (g.pos == null ? last + 1 : g.pos) + d)));
});
addEventListener('scroll', hideTip, { passive: true });

/* ---------- numbers of the period, export ---------- */

function showStats() {
  const rows = series.filter((s) => (data[s.id] || []).length).map((s) => {
    const p = data[s.id], lo = Math.min(...p.map((q) => (step ? q[2] : q[1]))), hi = Math.max(...p.map((q) => (step ? q[3] : q[1])));
    const avg = p.reduce((a, q) => a + q[1], 0) / p.length;
    return `<tr><td data-i18n-skip>${esc(s.deviceLabel)}</td><td>${esc(s.label)}</td><td class="n">${esc(withUnit(lo, s))}</td><td class="n">${esc(withUnit(Math.round(avg * 10) / 10, s))}</td><td class="n">${esc(withUnit(hi, s))}</td></tr>`;
  });
  $('rows').innerHTML = rows.join('');
  $('stats').hidden = !rows.length;
  $('csv').disabled = !rows.length;
}
function csv() {
  // a name that begins like a formula would be run by a spreadsheet
  const cell = (v) => { const t = typeof v === 'number' ? String(v) : String(v).replace(/^[=+\-@]/, "'$&"); return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  const when = (t) => { const d = new Date(t * 1000), z = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`; };
  const lines = [step ? 'time,device,name,unit,mean,min,max' : 'time,device,name,unit,value'];
  series.forEach((s) => (data[s.id] || []).forEach((p) => lines.push([when(p[0]), s.deviceLabel, s.name, s.unit, ...p.slice(1)].map(cell).join(','))));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.join('\r\n') + '\r\n'], { type: 'text/csv' }));
  a.download = `sensors-${when(shown.from).slice(0, 10)}-${range}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

/* ---------- names, units, limits ---------- */

function edit(dev) {
  editing = dev;
  const list = series.filter((s) => s.device === dev);
  $('f-name').value = settings.devices[dev] || '';
  $('f-name').placeholder = dev;
  const v = (x) => (x == null ? '' : esc(x));
  $('f-series').innerHTML = list.map((s) => `<fieldset data-key="${esc(s.key)}">
    <label>Wert<input data-f="label" maxlength="40" placeholder="${esc(s.kindLabel)}" value="${v((settings.series[s.key] || {}).label)}"></label>
    <label>Einheit<input data-f="unit" maxlength="10" value="${v(s.unit)}"></label>
    <label>Mindestens<input data-f="min" type="number" step="any" value="${v(s.min)}"></label>
    <label>Höchstens<input data-f="max" type="number" step="any" value="${v(s.max)}"></label></fieldset>`).join('');
  $('dlg').showModal();
}
$('form').addEventListener('submit', () => {
  const name = $('f-name').value.trim();
  if (name) settings.devices[editing] = name; else delete settings.devices[editing];
  document.querySelectorAll('#f-series fieldset').forEach((fs) => {
    const get = (k) => fs.querySelector(`[data-f="${k}"]`).value.trim(), o = {}, s = series.find((x) => x.key === fs.dataset.key);
    if (get('label')) o.label = get('label');
    if (s && get('unit') !== kindOf(s.name).unit) o.unit = get('unit');
    for (const k of ['min', 'max']) if (get(k) !== '') o[k] = +get(k);
    if (o.min != null && o.max != null && o.min > o.max) [o.min, o.max] = [o.max, o.min];
    if (Object.keys(o).length) settings.series[fs.dataset.key] = o; else delete settings.series[fs.dataset.key];
  });
  prepare(); showCards(); show(); saveSettings();
});
$('dlg-cancel').addEventListener('click', () => $('dlg').close());
$('cards').addEventListener('click', (e) => { const b = e.target.closest('[data-edit]'); if (b) edit(b.dataset.edit); });
$('charts').addEventListener('click', (e) => {
  const b = e.target.closest('[data-hide]');
  if (!b) return;
  const k = b.dataset.hide;
  if (!hidden.delete(k)) hidden.add(k);
  store.set('hidden', JSON.stringify([...hidden]));
  showCharts();
  const again = document.querySelector(`[data-hide="${CSS.escape(k)}"]`);
  if (again) again.focus();
});

/* ---------- start ---------- */

$('ranges').addEventListener('click', (e) => { const r = e.target.dataset.range; if (r) { range = r; offset = 0; store.set('range', r); load(); } });
$('back').addEventListener('click', () => { offset++; load(); });
$('fwd').addEventListener('click', () => { if (offset) offset--; load(); });
$('today').addEventListener('click', () => { offset = 0; load(); });
$('csv').addEventListener('click', csv);
let resizing = null;
addEventListener('resize', () => { clearTimeout(resizing); resizing = setTimeout(showCharts, 120); });

async function tick() {
  if (document.hidden || loading) return;  // a box that needs long is not asked again meanwhile
  await refresh();
  if (range === 'day' && offset === 0 && $('tip').hidden && !$('charts').contains(document.activeElement)) load(true);
}

(async () => {
  if (!API) { $('csv').disabled = true; note(T('SensorBoard braucht ShareOS 0.4.0-beta.5 oder neuer und wird aus ShareOS geöffnet.')); return; }
  if (RANGES[store.get('range')]) range = store.get('range');
  try { hidden = new Set(JSON.parse(store.get('hidden')) || []); } catch (_) { /* nothing hidden */ }
  // the translation is loaded by sos-i18n.js on its own; texts made of parts need it
  for (let i = 0; i < 30 && LANG !== 'de' && T('Speichern') === 'Speichern'; i++) await new Promise((ok) => setTimeout(ok, 50));
  await loadSettings();
  await refresh();
  await load();
  setInterval(tick, 60000);
  document.addEventListener('visibilitychange', tick);
})();
