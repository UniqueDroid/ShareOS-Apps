'use strict';

/**
 * PhotoDrop - Mobiler Foto-Upload und Galerie auf die Box via ShareOS.fs
 * - Ordner: wählbar (Standard photos/ im persönlichen Ordner, ein vorhandenes
 *   „Photos“ wird genommen), Unterordner YYYY-MM, YYYY/MM oder keine
 * - Galerie mit Auswahl des Monats
 * - Direkter Upload von Bildern (JPEG, PNG, WebP)
 * - Lightbox-Vorschau und Löschfunktion
 */

const SOS = window.ShareOS || null;
const IMG_RE = /\.(jpe?g|png|webp|gif)$/i;
const FS = SOS && SOS.fs ? SOS.fs : null;
const user = (SOS && SOS.user) || (new URLSearchParams(window.location.search).get('user')) || 'default';

document.getElementById('user-display').textContent = `Account: ${user}`;

let boxRootName = null;
let currentPhotos = [];
let activeLightboxPhoto = null;

// upload folder: { root, path, layout }, remembered per account (the SDK keeps
// the browser storage of the accounts apart)
const PREF_KEY = 'photodrop.folder';
const LAYOUTS = ['month', 'year', 'none'];
let folder = null;
let shownRel = null; // folder the gallery shows (relative to the root)

const galleryGrid = document.getElementById('gallery-grid');
const emptyGallery = document.getElementById('empty-gallery');
const photoCount = document.getElementById('photo-count');
const storageStatus = document.getElementById('storage-status');
const dropzone = document.getElementById('dropzone');
const filePicker = document.getElementById('file-picker');
const refreshBtn = document.getElementById('refresh-btn');
const monthBar = document.getElementById('month-bar');
const monthSelect = document.getElementById('month-select');
const dropSub = document.getElementById('drop-sub');
const settings = document.getElementById('settings');
const settingsBtn = document.getElementById('settings-btn');
const settingsPath = document.getElementById('settings-path');
const layoutSelect = document.getElementById('layout-select');

const lightbox = document.getElementById('lightbox');
const lightboxImg = document.getElementById('lightbox-img');
const lightboxFilename = document.getElementById('lightbox-filename');
const lightboxClose = document.getElementById('lightbox-close');
const lightboxDelBtn = document.getElementById('lightbox-del-btn');

function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.add('hidden'), 3000);
}

function showBanner(text) {
  const b = document.getElementById('banner');
  b.textContent = text;
  b.classList.remove('hidden');
}

function joinPath(a, b) {
  return a && b ? `${a}/${b}` : (a || b || '');
}

// subfolder of a date in the chosen layout
function subFolder(date) {
  const y = String(date.getFullYear());
  const m = String(date.getMonth() + 1).padStart(2, '0');
  if (folder.layout === 'year') return `${y}/${m}`;
  if (folder.layout === 'none') return '';
  return `${y}-${m}`;
}

// folder of the uploads of this month
function getMonthFolder() {
  return joinPath(folder.path, subFolder(new Date()));
}

function loadPref() {
  try {
    const p = JSON.parse(localStorage.getItem(PREF_KEY) || 'null');
    if (p && typeof p === 'object') return p;
  } catch (e) { /* no stored choice */ }
  return {};
}

function savePref(p) {
  try { localStorage.setItem(PREF_KEY, JSON.stringify(p)); } catch (e) { /* not kept */ }
}

async function subDirs(rel) {
  const res = await FS.list(boxRootName, rel);
  return (res.entries || []).filter(e => e.type === 'dir' || e.type === 'dirlink').map(e => e.name);
}

// the default: "photos" in the personal folder – an existing folder of that
// name in any case ("Photos") is used instead of making a second one
async function defaultPath() {
  try {
    const hit = (await subDirs('')).find(n => n.toLowerCase() === 'photos');
    if (hit) return hit;
  } catch (e) { /* the root cannot be listed: keep the default */ }
  return 'photos';
}

// make the folders of rel that are missing (on the first upload, not on start)
async function ensureFolder(rel) {
  const parts = rel.split('/').filter(Boolean);
  let parent = '';
  for (const name of parts) {
    let have = [];
    try { have = await subDirs(parent); } catch (e) { /* parent missing: made just before */ }
    if (!have.includes(name)) await FS.mkdir(boxRootName, parent, name);
    parent = joinPath(parent, name);
  }
}

// the months that have a folder, newest first; the chosen folder itself too
// when there are pictures directly in it. The current month is always offered
// (uploads go there); list.found: the entries that exist on the box
async function findMonths() {
  const list = [];
  const base = folder.path;
  try {
    if (folder.layout === 'month') {
      (await subDirs(base)).filter(n => /^\d{4}-\d{2}$/.test(n)).forEach(n => list.push(joinPath(base, n)));
    } else if (folder.layout === 'year') {
      for (const y of (await subDirs(base)).filter(n => /^\d{4}$/.test(n))) {
        (await subDirs(joinPath(base, y))).filter(n => /^\d{2}$/.test(n)).forEach(m => list.push(joinPath(base, `${y}/${m}`)));
      }
    }
  } catch (e) { /* the folder does not exist yet */ }
  list.sort().reverse();
  const found = list.slice();
  const current = getMonthFolder();
  if (!list.includes(current)) list.unshift(current);
  if (folder.layout !== 'none') {
    try {
      const res = await FS.list(boxRootName, base);
      if ((res.entries || []).some(e => e.type === 'file' && IMG_RE.test(e.name))) { list.push(base); found.push(base); }
    } catch (e) { /* the folder does not exist yet */ }
  }
  list.found = found;
  return list;
}

function monthLabel(rel) {
  if (rel === folder.path) return `${folder.path || '/'} (Hauptordner)`;
  const sub = rel.slice(folder.path ? folder.path.length + 1 : 0);
  return sub || (folder.path || '/');
}

async function loadMonths() {
  const list = await findMonths();
  // first start or a new folder: this month if it has a folder, else the
  // newest one there is – the gallery does not look empty on the 1st
  if (!list.includes(shownRel)) shownRel = list.found.includes(list[0]) || !list.found.length ? list[0] : list.found[0];
  monthSelect.innerHTML = '';
  list.forEach(rel => {
    const o = document.createElement('option');
    o.value = rel;
    o.textContent = monthLabel(rel);
    if (rel === shownRel) o.selected = true;
    monthSelect.appendChild(o);
  });
  monthBar.classList.toggle('hidden', list.length < 2);
}

function showFolder() {
  storageStatus.textContent = `Box: 🏠 ${boxRootName}/${folder.path}`;
  settingsPath.textContent = `${boxRootName}/${folder.path}`;
  layoutSelect.value = folder.layout;
  dropSub.textContent = folder.layout === 'none'
    ? `Bilder werden in ${folder.path || '/'} auf deiner Box abgelegt`
    : `Bilder werden automatisch im Monatsordner in ${folder.path || '/'} auf deiner Box abgelegt`;
}

// 1. Storage & Box Initialisierung
async function initStorage() {
  if (!FS) {
    storageStatus.textContent = `Speicher: Browser-Cache (Fallback)`;
    if (SOS && SOS.user && SOS.user !== 'guest') {
      showBanner('Kein Zugriff auf die Ordner der Box. Administrator kann „Dateien“ unter Benutzer aktivieren.');
    }
    loadFallbackPhotos();
    return;
  }

  try {
    const roots = await FS.roots();
    if (roots && roots.length > 0) {
      const pref = loadPref();
      const layout = LAYOUTS.includes(pref.layout) ? pref.layout : 'month';
      if (typeof pref.root === 'string' && typeof pref.path === 'string' && roots.some(r => r.name === pref.root)) {
        boxRootName = pref.root;
        folder = { path: pref.path, layout };
      } else {
        boxRootName = (roots.find(r => r.home) || roots[0]).name;
        folder = { path: await defaultPath(), layout };
      }
      showFolder();
      settingsBtn.classList.remove('hidden');
      await loadMonths();
      await loadBoxPhotos();
    } else {
      showBanner('Kein persönlicher Ordner auf der Box gefunden.');
      loadFallbackPhotos();
    }
  } catch (err) {
    console.error('FS init error:', err);
    loadFallbackPhotos();
  }
}

// 2. Fotos von der Box laden
async function loadBoxPhotos() {
  if (!FS || !boxRootName) return;

  const monthFolder = shownRel || getMonthFolder();
  try {
    const res = await FS.list(boxRootName, monthFolder);
    const entries = res.entries || [];
    const imageFiles = entries.filter(e => e.type === 'file' && IMG_RE.test(e.name));

    currentPhotos = [];
    for (const img of imageFiles) {
      try {
        const fileHandle = await FS.open(boxRootName, monthFolder, img.name);
        const url = fileHandle.url || URL.createObjectURL(await fileHandle.blob());
        currentPhotos.push({
          name: img.name,
          url: url,
          rel: monthFolder
        });
      } catch (e) {
        console.warn(`Konnte Bild ${img.name} nicht öffnen:`, e);
      }
    }

    renderGallery();
  } catch (e) {
    // a month without a folder yet: nothing to show
    currentPhotos = [];
    renderGallery();
  }
}

// 3. Datei-Upload auf die Box
async function uploadFiles(files) {
  if (!files || !files.length) return;
  const monthFolder = folder ? getMonthFolder() : '';

  showToast(`${files.length} Foto(s) werden hochgeladen...`);

  let count = 0;
  for (const file of files) {
    if (!IMG_RE.test(file.name)) continue;

    if (FS && boxRootName) {
      try {
        if (!count) await ensureFolder(monthFolder);
        const handle = await FS.open(boxRootName, monthFolder, file.name, { write: true, create: true });
        await handle.save(file);
        count++;
      } catch (err) {
        showToast(`Fehler bei ${file.name}: ${err.message}`);
      }
    } else {
      // Fallback in Memory
      const reader = new FileReader();
      reader.onload = () => {
        currentPhotos.unshift({ name: file.name, url: reader.result, rel: 'local' });
        renderGallery();
      };
      reader.readAsDataURL(file);
      count++;
    }
  }

  if (FS && boxRootName) {
    shownRel = monthFolder;
    await loadMonths();
    await loadBoxPhotos();
    if (SOS && SOS.emit) {
      SOS.emit('file-saved', { to: 'all', path: `box:${boxRootName}/${monthFolder}/` });
    }
  }

  showToast(`${count} Foto(s) erfolgreich gespeichert!`);
}

// 4. Galerie Rendern
function renderGallery() {
  galleryGrid.innerHTML = '';
  photoCount.textContent = `${currentPhotos.length} Foto(s)`;

  if (!currentPhotos.length) {
    emptyGallery.classList.remove('hidden');
    return;
  }
  emptyGallery.classList.add('hidden');

  currentPhotos.forEach(p => {
    const card = document.createElement('div');
    card.className = 'photo-card';
    card.innerHTML = `
      <img src="${p.url}" alt="${escapeHTML(p.name)}" loading="lazy">
      <div class="photo-meta-overlay">
        <span class="photo-name">${escapeHTML(p.name)}</span>
      </div>
    `;

    card.addEventListener('click', () => openLightbox(p));
    galleryGrid.appendChild(card);
  });
}

// 5. Lightbox
function openLightbox(photo) {
  activeLightboxPhoto = photo;
  lightboxImg.src = photo.url;
  lightboxFilename.textContent = photo.name;
  lightbox.classList.remove('hidden');
}

lightboxClose.addEventListener('click', () => {
  lightbox.classList.add('hidden');
  activeLightboxPhoto = null;
});

lightbox.addEventListener('click', (e) => {
  if (e.target === lightbox) {
    lightbox.classList.add('hidden');
    activeLightboxPhoto = null;
  }
});

lightboxDelBtn.addEventListener('click', async () => {
  if (!activeLightboxPhoto) return;
  if (!confirm(`Soll '${activeLightboxPhoto.name}' wirklich gelöscht werden?`)) return;

  const target = activeLightboxPhoto;
  lightbox.classList.add('hidden');

  if (FS && boxRootName && target.rel !== 'local') {
    try {
      await FS.remove(boxRootName, target.rel, [target.name]);
      showToast('Foto auf der Box gelöscht.');
      await loadBoxPhotos();
    } catch (e) {
      showToast(`Löschen fehlgeschlagen: ${e.message}`);
    }
  } else {
    currentPhotos = currentPhotos.filter(p => p !== target);
    renderGallery();
    showToast('Foto entfernt.');
  }
});

// Fallback Demo
function loadFallbackPhotos() {
  currentPhotos = [];
  renderGallery();
}

// Settings: upload folder and subfolders
async function applyFolder(root, path, layout) {
  boxRootName = root;
  folder = { path, layout };
  shownRel = null;
  savePref({ root, path, layout });
  showFolder();
  await loadMonths();
  await loadBoxPhotos();
}

settingsBtn.addEventListener('click', () => settings.showModal());

document.getElementById('folder-pick').addEventListener('click', async () => {
  let picked = null;
  try {
    picked = await SOS.fs.pick({ title: 'Upload-Ordner wählen', folder: true });
  } catch (e) {
    showToast(e.message);
  }
  if (picked && picked[0]) await applyFolder(picked[0].root, picked[0].path || '', folder.layout);
});

document.getElementById('folder-default').addEventListener('click', async () => {
  const roots = await FS.roots();
  const root = (roots.find(r => r.home) || roots[0]).name;
  const prevRoot = boxRootName;
  boxRootName = root;
  const path = await defaultPath();
  boxRootName = prevRoot;
  await applyFolder(root, path, folder.layout);
});

layoutSelect.addEventListener('change', () => {
  if (LAYOUTS.includes(layoutSelect.value)) applyFolder(boxRootName, folder.path, layoutSelect.value);
});

monthSelect.addEventListener('change', () => {
  shownRel = monthSelect.value;
  loadBoxPhotos();
});

// Events
dropzone.addEventListener('click', () => filePicker.click());
filePicker.addEventListener('change', (e) => {
  uploadFiles(Array.from(e.target.files));
  e.target.value = '';
});

dropzone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropzone.classList.add('dragover');
});
dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
dropzone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropzone.classList.remove('dragover');
  if (e.dataTransfer.files) {
    uploadFiles(Array.from(e.dataTransfer.files));
  }
});

refreshBtn.addEventListener('click', () => {
  if (folder) loadMonths().then(loadBoxPhotos);
  else initStorage();
  showToast('Aktualisiert.');
});

function escapeHTML(str) {
  return String(str).replace(/[&<>'"]/g, tag => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
  }[tag]));
}

initStorage();
