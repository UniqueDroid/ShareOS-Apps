// App updates: registers the service worker, looks for new versions and lets the user update.
// A new version is downloaded in the background; it only takes over when the user clicks "Update".

const CHECK_EVERY = 60 * 60 * 1000; // hourly while the app is open
const CHECK_ON_FOCUS_AFTER = 10 * 60 * 1000;

/** Asks a service worker for its versions: { app, build } or null. */
export function askVersion(worker, timeout = 2000) {
  if (!worker) return Promise.resolve(null);
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve(null), timeout);
    channel.port1.onmessage = (e) => { clearTimeout(timer); resolve(e.data || null); };
    try { worker.postMessage({ type: 'version' }, [channel.port2]); } catch { clearTimeout(timer); resolve(null); }
  });
}

export class Updater {
  /** onChange() is called whenever an update becomes available. */
  constructor(onChange) {
    this.onChange = onChange;
    this.reg = null;
    this.waiting = null; // the new service worker, ready to take over
    this.newVersion = null; // { app, build } of the waiting version
    this.current = null; // { app, build } of the running version
    this.lastCheck = 0;
    this.reloading = false;
  }

  get available() { return !!this.waiting; }

  async start() {
    if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
    try {
      this.reg = await navigator.serviceWorker.register('sw.js');
    } catch (e) { console.warn('Service Worker', e); return; }
    this.lastCheck = Date.now();
    this.current = await askVersion(navigator.serviceWorker.controller);

    if (this.reg.waiting && navigator.serviceWorker.controller) this.found(this.reg.waiting);
    this.reg.addEventListener('updatefound', () => {
      const nw = this.reg.installing;
      nw?.addEventListener('statechange', () => {
        if (nw.state === 'installed' && navigator.serviceWorker.controller) this.found(nw);
      });
    });
    // The new version has taken over: load it
    navigator.serviceWorker.addEventListener('controllerchange', async () => {
      if (this.reloading) { location.reload(); return; }
      // First visit: the worker just took control
      this.current ||= await askVersion(navigator.serviceWorker.controller);
    });

    setInterval(() => this.check(), CHECK_EVERY);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && Date.now() - this.lastCheck > CHECK_ON_FOCUS_AFTER) this.check();
    });
    window.addEventListener('online', () => this.check());
  }

  async found(worker) {
    this.waiting = worker;
    this.newVersion = await askVersion(worker);
    this.onChange?.();
  }

  /** Looks for a new version now. Resolves to 'available', 'latest' or 'offline'. */
  async check() {
    if (!this.reg) return 'offline';
    this.lastCheck = Date.now();
    try { await this.reg.update(); } catch { return this.available ? 'available' : 'offline'; }
    // A found version still needs to finish downloading
    const nw = this.reg.installing;
    if (nw) {
      await new Promise((resolve) => {
        const done = () => { if (nw.state === 'installed' || nw.state === 'redundant' || nw.state === 'activated') resolve(); };
        nw.addEventListener('statechange', done);
        setTimeout(resolve, 60000);
      });
      if (this.reg.waiting && !this.waiting) await this.found(this.reg.waiting);
    }
    return this.available ? 'available' : 'latest';
  }

  /** Activates the waiting version and reloads the app. */
  apply() {
    if (!this.waiting) return;
    this.reloading = true;
    this.waiting.postMessage({ type: 'skip-waiting' });
    // Fallback in case controllerchange does not fire
    setTimeout(() => location.reload(), 4000);
  }

  /** "1.2.0" or "1.2.0 (build abc123)" for display. */
  static label(v) {
    if (!v) return '';
    return v.build ? `${v.app} (Build ${v.build.slice(0, 7)})` : v.app;
  }
}
