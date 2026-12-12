// Recently used PDFs, kept in this browser's IndexedDB so they can be reopened from the home screen.
// Nothing leaves the device. The list can be turned off and cleared at any time.

const DB_NAME = 'japt';
const DB_VERSION = 1;
const MAX_ITEMS = 12;
const MAX_FILE_BYTES = 100 * 1024 * 1024;
const PREF_KEY = 'japt.recent';

let dbPromise = null;

function db() {
  if (!('indexedDB' in window)) return Promise.reject(new Error('no indexedDB'));
  dbPromise ||= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains('recent')) d.createObjectStore('recent', { keyPath: 'id' }); // metadata
      if (!d.objectStoreNames.contains('files')) d.createObjectStore('files'); // id → bytes
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function tx(stores, mode, fn) {
  return db().then((d) => new Promise((resolve, reject) => {
    const t = d.transaction(stores, mode);
    const result = fn(t);
    t.oncomplete = () => resolve(result?.result ?? result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  }));
}

export function recentEnabled() {
  try { return localStorage.getItem(PREF_KEY) !== 'off'; } catch { return true; }
}

export async function setRecentEnabled(on) {
  try { localStorage.setItem(PREF_KEY, on ? 'on' : 'off'); } catch { /* private mode */ }
  if (!on) await clearRecent();
}

/** Metadata of all remembered files, newest first. */
export async function listRecent() {
  if (!recentEnabled()) return [];
  try {
    const items = await tx(['recent'], 'readonly', (t) => t.objectStore('recent').getAll());
    return items.sort((a, b) => b.updated - a.updated);
  } catch { return []; }
}

export async function getRecentBytes(id) {
  return tx(['files'], 'readonly', (t) => t.objectStore('files').get(id));
}

export async function removeRecent(id) {
  await tx(['recent', 'files'], 'readwrite', (t) => { t.objectStore('recent').delete(id); t.objectStore('files').delete(id); });
}

export async function clearRecent() {
  try { await tx(['recent', 'files'], 'readwrite', (t) => { t.objectStore('recent').clear(); t.objectStore('files').clear(); }); } catch { /* none */ }
}

/**
 * Remembers a document (bytes as they are now). The same file name replaces its older entry.
 * meta: { name, pages, thumb (data URL) }
 */
export async function rememberRecent(bytes, meta) {
  if (!recentEnabled() || !bytes || bytes.length > MAX_FILE_BYTES) return null;
  try {
    const all = await listRecent();
    const existing = all.find((r) => r.name === meta.name);
    const id = existing?.id || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const entry = { id, name: meta.name, pages: meta.pages, size: bytes.length, thumb: meta.thumb || existing?.thumb || null, updated: Date.now() };
    await tx(['recent', 'files'], 'readwrite', (t) => {
      t.objectStore('recent').put(entry);
      t.objectStore('files').put(bytes, id);
    });
    // Keep the list short
    const rest = [entry, ...all.filter((r) => r.id !== id)];
    for (const old of rest.slice(MAX_ITEMS)) await removeRecent(old.id);
    return entry;
  } catch (e) {
    console.warn('recent', e);
    return null;
  }
}
