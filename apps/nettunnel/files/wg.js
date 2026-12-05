'use strict';
// NetTunnel – WireGuard (system app "wireguard", ShareOS 0.3.0-beta.20+)
// through ShareOS.vpn.wg: the box as an endpoint devices connect to (own
// keys, a ready-made configuration and QR code per device) and the box
// connecting to an endpoint with an imported configuration. The box cleans
// imports (no PostUp/PostDown scripts, no DNS) and runs the tunnels itself.
// Uses the helpers of app.js ($, el, toast, banner, fmtBytes, dialog, de, mode).

(function () {
  const WG = SOS && SOS.vpn && SOS.vpn.wg;
  if (!WG) return;
  $('mode-wg').classList.remove('hidden');

  const WG_ERRORS = [
    [/WireGuard is not installed/, 'WireGuard ist nicht installiert – System-App „wireguard“ im Store installieren.'],
    [/no WireGuard in the kernel/, 'Diese Firmware hat WireGuard noch nicht im Kernel – ShareOS aktualisieren.'],
    [/^no access/, 'Kein Zugriff – NetTunnel ist nur für Administratoren (ein VPN betrifft das Netzwerk der ganzen Box).'],
    [/^remove the devices before/, 'Erst alle Geräte entfernen, dann das VPN-Netz ändern.'],
    [/^no address left/, 'Im VPN-Netz ist keine Adresse mehr frei.'],
    [/^no valid PrivateKey/, 'Die Konfiguration hat keinen gültigen privaten Schlüssel ([Interface] PrivateKey).'],
    [/^no Address/, 'In der Konfiguration fehlt die Adresse ([Interface] Address).'],
    [/^no \[Peer\]/, 'In der Konfiguration fehlt die Gegenstelle ([Peer]).'],
    [/^no Endpoint/, 'In der Konfiguration fehlt die Adresse der Gegenstelle (Endpoint) – die Box braucht sie zum Verbinden.'],
    [/^a \[Peer\] without/, 'Eine Gegenstelle ([Peer]) ist unvollständig (PublicKey oder AllowedIPs fehlen).'],
    [/^unknown section/, 'Das ist keine WireGuard-Konfiguration (unbekannter Abschnitt).'],
    [/^cannot read the line/, 'Das ist keine WireGuard-Konfiguration (Zeile nicht lesbar).'],
    [/^invalid (Address|AllowedIPs|Endpoint|ListenPort|MTU|PresharedKey|PersistentKeepalive)/, (m) => 'Ungültiger Wert in der Konfiguration: ' + m[1]],
    [/^empty configuration/, 'Die Datei ist leer.'],
    [/^configuration too big/, 'Die Datei ist zu groß.'],
    [/did not (start|connect)/, (m) => 'WireGuard ist nicht gestartet: ' + m.input],
    [/^unknown profile/, 'Dieses Profil gibt es nicht (mehr).']
  ];
  function wde(msg) {
    msg = String(msg || '');
    for (const [re, t] of WG_ERRORS) { const m = msg.match(re); if (m) return typeof t === 'function' ? t(m) : t; }
    return de(msg);
  }

  let st = null, timer = 0, dirty = false;
  const ago = (t) => {
    const s = Math.floor(Date.now() / 1000) - t;
    if (!t) return 'noch nie';
    if (s < 60) return 'vor ' + s + ' s';
    if (s < 3600) return 'vor ' + Math.floor(s / 60) + ' min';
    return new Date(t * 1000).toLocaleString(window.sosLang);
  };

  // --- the box as an endpoint ------------------------------------------------------------
  function fillForm() {
    const s = st && st.server;
    if (dirty || !s) return;
    const f = $('wg-srv-form');
    f.enabled.checked = !!s.enabled; f.host.value = s.host || ''; f.port.value = s.port || 51820;
    f.net.value = s.net || '10.9.0.0'; f.lan.checked = !!s.lan;
  }

  function hint() {
    const h = $('wg-srv-hint'), s = st && st.server; h.textContent = '';
    if (!s) return;
    const line = (parts) => { const p = el('span'); for (const x of parts) p.appendChild(typeof x === 'string' ? document.createTextNode(x) : x); h.appendChild(p); h.appendChild(el('br')); };
    const ip = s.box_ip || 'IP der Box';
    line(['Im Router eine ', el('b', null, 'Portfreigabe'), ' einrichten: UDP ' + s.port + ' → ' + ip + ' (Port ' + s.port + ').']);
    if (!s.host) line(['Ohne Adresse im Internet nutzen die Konfigurationen die Heimnetz-Adresse ' + ip + ' – das klappt nur zu Hause. Ein DynDNS-Name (z. B. vom Router) ist besser.']);
    if (s.lan) line(['Heimnetz: im Router eine ', el('b', null, 'statische Route'), ' ' + s.net + '/24 → ' + ip + ' eintragen, damit Antworten zurückfinden.']);
    line(['Hinweis: Mit DS-Lite (nur IPv6 von außen, z. B. bei manchen Kabelanschlüssen) ist die Box über IPv4 nicht erreichbar.']);
  }

  function renderServer() {
    const b = $('wg-srv-state'), s = st && st.server;
    if (!s) { b.className = 'badge'; b.textContent = '–'; return; }
    b.className = 'badge' + (s.running ? ' ok' : s.enabled ? ' warn' : '');
    b.textContent = s.running ? 'läuft' + (s.online ? ' · ' + s.online + (s.online === 1 ? ' Gerät' : ' Geräte') + ' verbunden' : '') : s.enabled ? 'nicht gestartet' : 'aus';
    fillForm(); hint();
    const box = $('wg-devices'); box.textContent = '';
    if (!s.devices.length) {
      box.appendChild(el('div', 'empty muted', 'Noch kein Gerät. Für jedes Handy, Notebook oder jeden Server einen Namen eintragen und „Gerät hinzufügen“ – es gibt dann eine fertige Konfiguration für die WireGuard-App, auf dem Handy als QR-Code.'));
      return;
    }
    for (const d of s.devices) {
      const c = el('div', 'prof' + (d.online ? ' on' : ''));
      const top = el('div', 'top');
      top.appendChild(el('span', 'name', d.name));
      top.appendChild(el('span', 'badge' + (d.online ? ' ok' : ''), d.online ? 'verbunden' : 'offline'));
      c.appendChild(top);
      c.appendChild(el('div', 'sub', 'VPN-Adresse ' + d.ip + (d.endpoint ? ' · von ' + d.endpoint.replace(/:\d+$/, '') : '')));
      if (d.handshake) c.appendChild(el('div', 'sub', 'Letzter Kontakt ' + ago(d.handshake) + ' · ↓ ' + fmtBytes(d.rx) + ' · ↑ ' + fmtBytes(d.tx)));
      else if (d.created) c.appendChild(el('div', 'sub', 'angelegt ' + new Date(d.created * 1000).toLocaleDateString(window.sosLang)));
      const acts = el('div', 'acts');
      const btn = (label, fn, cls) => { const x = el('button', 'sos-btn small' + (cls ? ' ' + cls : ''), label); x.addEventListener('click', fn); acts.appendChild(x); };
      const conf = async () => (await WG.config(d.name)).config;
      btn('QR-Code', async () => { try { showQr(d.name, await conf()); } catch (e) { toast(wde(e.message)); } });
      btn('Konfiguration herunterladen', async () => { try { download(await conf(), d.name); } catch (e) { toast(wde(e.message)); } });
      btn('Auf der Box speichern', async () => { try { await saveOnBoxWg(await conf(), d.name); } catch (e) { toast(wde(e.message)); } });
      btn('Entfernen', async () => {
        if (!confirm('Gerät „' + d.name + '“ entfernen? Seine Konfiguration funktioniert danach nicht mehr.' + (d.online ? ' Die Verbindung wird getrennt.' : ''))) return;
        try { await WG.removeDevice(d.name); toast('Gerät entfernt.'); } catch (e) { toast(wde(e.message)); }
        load();
      }, 'danger');
      c.appendChild(acts);
      box.appendChild(c);
    }
  }

  const confName = (name) => 'ShareOS-' + name + '.conf';
  function download(text, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    a.download = confName(name);
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast('Konfiguration „' + confName(name) + '“ heruntergeladen – in der WireGuard-App des Geräts importieren.');
  }
  async function saveOnBoxWg(text, name) {
    const r = await SOS.fs.pick({ title: 'Konfiguration auf der Box speichern', save: true, name: confName(name), ext: ['.conf'] });
    if (!r || !r[0]) return;
    const f = await SOS.fs.open(r[0].root, r[0].path || '', r[0].name, { write: true, create: true });
    await f.save(text);
    toast('Gespeichert: ' + r[0].name + ' – die Datei enthält den Schlüssel des Geräts, nicht freigeben.');
  }
  function showQr(name, text) {
    $('qr-title').textContent = 'QR-Code: ' + name;
    const cv = $('qr-canvas'), ctx = cv.getContext('2d');
    const qr = qrcode(0, 'M'); qr.addData(text); qr.make();
    const n = qr.getModuleCount(), quiet = 4, cell = Math.max(1, Math.floor(cv.width / (n + quiet * 2)));
    const off = Math.floor((cv.width - cell * n) / 2);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = '#000000';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) ctx.fillRect(off + c * cell, off + r * cell, cell, cell);
    $('qr-dlg').showModal();
  }

  $('wg-srv-form').addEventListener('input', () => { dirty = true; });
  $('wg-srv-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target, btn = f.querySelector('button[type=submit]');
    if (f.enabled.checked && !f.host.value.trim() && !confirm('Ohne Adresse im Internet funktionieren die Konfigurationen nur im Heimnetz. Trotzdem speichern?')) return;
    btn.disabled = true;
    try {
      const s = await WG.setServer({ enabled: f.enabled.checked, host: f.host.value.trim(), port: +f.port.value, net: f.net.value.trim(), lan: f.lan.checked });
      dirty = false;
      if (st) st.server = s;
      toast(s.running ? 'Gespeichert – WireGuard läuft.' : 'Gespeichert.');
    } catch (err) { toast(wde(err.message)); }
    btn.disabled = false;
    load();
  });
  $('wg-dev-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target, name = f.name.value.trim(), btn = f.querySelector('button');
    btn.disabled = true;
    try {
      const r = await WG.addDevice(name);
      f.name.value = '';
      showQr(r.name, r.config);
      toast('Gerät „' + r.name + '“ angelegt (' + r.ip + ').');
    } catch (err) { toast(wde(err.message)); }
    btn.disabled = false;
    load();
  });

  // --- the box connects to an endpoint -------------------------------------------------------
  function renderProfiles() {
    const box = $('wg-profiles'), c = (st && st.connection) || {};
    box.textContent = '';
    const list = (st && st.profiles) || [];
    if (!list.length) {
      box.appendChild(el('div', 'empty muted', 'Noch keine Konfiguration. Eine WireGuard-Konfiguration (.conf) von der Box oder vom Computer einspielen – sie kommt vom VPN-Anbieter, vom Router oder von einem eigenen Server.'));
      return;
    }
    for (const p of list) {
      const active = c.running && c.profile === p.name;
      const d = el('div', 'prof' + (active && c.connected ? ' on' : ''));
      const top = el('div', 'top');
      top.appendChild(el('span', 'name', p.name));
      if (active) top.appendChild(el('span', 'badge' + (c.connected ? ' ok' : ' warn'), c.connected ? 'verbunden' : 'wartet auf die Gegenstelle …'));
      d.appendChild(top);
      d.appendChild(el('div', 'sub', 'Gegenstelle ' + (p.endpoint || '?')));
      const b = el('div', 'badges');
      b.appendChild(el('span', 'badge', p.full && p.full_possible ? 'Gesamter Verkehr' : 'Nur VPN-Netze'));
      if (p.autostart) b.appendChild(el('span', 'badge', 'Beim Start'));
      if (p.removed && p.removed.length) { const r = el('span', 'badge', 'bereinigt'); r.title = 'Beim Einspielen entfernt: ' + p.removed.join(', '); b.appendChild(r); }
      d.appendChild(b);
      const acts = el('div', 'acts');
      const btn = (label, fn, cls) => { const x = el('button', 'sos-btn small' + (cls ? ' ' + cls : ''), label); x.addEventListener('click', fn); acts.appendChild(x); };
      if (active) btn('Trennen', () => act(WG.disconnect(), 'Getrennt.'));
      else btn('Verbinden', () => act(WG.connect(p.name), 'Verbindet „' + p.name + '“ …'), 'primary');
      btn('Bearbeiten', () => edit(p));
      btn('Löschen', () => {
        if (!confirm('Konfiguration „' + p.name + '“ löschen?' + (active ? ' Die Verbindung wird getrennt.' : ''))) return;
        act(WG.remove(p.name), 'Konfiguration gelöscht.');
      }, 'danger');
      d.appendChild(acts);
      box.appendChild(d);
    }
  }

  function renderConnection() {
    const c = (st && st.connection) || {}, box = $('wg-status');
    box.textContent = '';
    if (!c.running) { box.appendChild(el('p', 'muted', 'Keine Verbindung.')); return; }
    const dl = el('dl', 'kv');
    const row = (k, v) => { dl.appendChild(el('dt', null, k)); dl.appendChild(el('dd', null, v)); };
    row('Konfiguration', c.profile || '–');
    row('Zustand', c.connected ? 'verbunden' : 'wartet auf die Gegenstelle …');
    row('Gegenstelle', c.endpoint || '–');
    row('Letzter Kontakt', ago(c.handshake));
    row('Empfangen', fmtBytes(c.rx));
    row('Gesendet', fmtBytes(c.tx));
    box.appendChild(dl);
  }

  async function act(promise, okText) {
    try { await promise; if (okText) toast(okText); }
    catch (e) { toast(wde(e.message)); }
    load();
  }

  async function importConf(fileName, text) {
    if (text.length > 60000) { toast('Die Datei ist zu groß.'); return; }
    const base = String(fileName || 'WireGuard').replace(/\.conf$/i, '').replace(/[^A-Za-z0-9 _.-]/g, '').slice(0, 40) || 'WireGuard';
    const r = await dialog({ title: 'WireGuard-Konfiguration einspielen', ok: 'Einspielen', name: base, auth: false, full: true, showAuto: false });
    if (!r) return;
    try {
      const res = await WG.importProfile(r.name, text, { full: r.full });
      toast(res.removed && res.removed.length ? 'Eingespielt. Entfernt: ' + res.removed.join(', ') : 'Konfiguration „' + r.name + '“ eingespielt.');
    } catch (e) { toast(wde(e.message)); }
    load();
  }
  async function edit(p) {
    const r = await dialog({ title: 'Konfiguration ' + p.name, ok: 'Speichern', name: p.name, lockName: true, auth: false, full: p.full, autostart: p.autostart, showAuto: true });
    if (!r) return;
    act(WG.set(p.name, { full: r.full, autostart: r.autostart }), 'Gespeichert. Gilt beim nächsten Verbinden.');
  }

  $('wg-add-box').addEventListener('click', async () => {
    const r = await SOS.fs.pick({ title: 'WireGuard-Konfiguration wählen', ext: ['.conf'] }).catch((e) => { toast(wde(e.message)); return null; });
    if (!r || !r[0]) return;
    try { const f = await SOS.fs.open(r[0].root, r[0].path || '', r[0].name); importConf(r[0].name, await f.text()); }
    catch (e) { toast(wde(e.message)); }
  });
  $('wg-add-file').addEventListener('change', async (e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (file) importConf(file.name, await file.text());
  });

  // --- state ----------------------------------------------------------------------------------
  function chip() {
    const s = $('state'), c = (st && st.connection) || {}, srv = (st && st.server) || {};
    const on = c.connected || srv.running;
    s.className = 'state' + (c.connected ? ' ok' : c.running ? ' busy' : srv.running ? ' ok' : '');
    s.textContent = c.connected ? 'WireGuard verbunden' : c.running ? 'WireGuard verbindet …' : srv.running ? 'WireGuard läuft' : 'WireGuard aus';
    return on;
  }

  async function load() {
    clearTimeout(timer);
    if (mode !== 'wg') return;
    try {
      st = await WG.status();
      if (!st.installed) banner('WireGuard fehlt: im ShareOS-Store die System-App „wireguard“ installieren. Danach NetTunnel neu öffnen.');
      else if (!st.kernel) banner('Diese Firmware hat WireGuard noch nicht im Kernel – ShareOS aktualisieren.');
      else banner('');
    } catch (e) { st = null; banner(wde(e.message)); }
    renderServer(); renderProfiles(); renderConnection(); chip();
    const c = (st && st.connection) || {};
    timer = setTimeout(load, c.running && !c.connected ? 3000 : 10000);
  }

  // NetTunnel's mode switch (app.js): the WireGuard page shown or left
  window.wgShow = (on) => {
    clearTimeout(timer);
    if (on) load(); else { banner(''); window.load(); }
  };
  if (mode === 'wg') load();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && mode === 'wg') load(); });
})();
