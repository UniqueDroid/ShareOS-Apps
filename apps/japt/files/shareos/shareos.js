/*
 * JAPT in ShareOS: open and save PDFs on the box.
 *
 * - A PDF opened from the ShareOS file browser ("Open in JAPT") opens as a
 *   tab; Save writes it back to the same file.
 * - Open (Ctrl+O): from the box (file dialog of the box) or from this
 *   computer.
 * - Save (Ctrl+S): a PDF from the box goes back to its file; any other, and
 *   Save as (Ctrl+Shift+S), asks: on the box (file dialog) or download.
 *
 * - Install as app and update checks are left to the ShareOS app store.
 *
 * JAPT itself is unchanged: this hooks into the running app (window.japt).
 * Without the permission "files" (no ShareOS.fs) JAPT works as on its own.
 */
import { el, toast, modal } from '../js/util.js';

const S = window.ShareOS;
const app = window.japt;

const de = /^de/i.test((S && S.lang) || '');
const T = de ? {
	open: 'PDF öffnen', openText: 'Woher soll das PDF kommen?',
	fromBox: 'Von der Box', fromPc: 'Von diesem Computer',
	save: 'PDF speichern', saveText: 'Wohin soll „{name}“?',
	toBox: 'Auf die Box', toPc: 'Auf diesen Computer',
	cancel: 'Abbrechen',
	saved: 'Auf der Box gespeichert: {name}',
	errSave: 'Konnte nicht auf der Box speichern: {msg}',
	errOpen: '{name} ließ sich nicht öffnen: {msg}',
	tooBig: 'Zu groß, um die Datei zu überschreiben (höchstens 64 MB) – bitte mit „Speichern unter“ ablegen.',
	updates: 'Neue Versionen von JAPT kommen über den App Store von ShareOS.',
} : {
	open: 'Open PDF', openText: 'Where should the PDF come from?',
	fromBox: 'From the box', fromPc: 'From this computer',
	save: 'Save PDF', saveText: 'Where should “{name}” go?',
	toBox: 'On the box', toPc: 'On this computer',
	cancel: 'Cancel',
	saved: 'Saved on the box: {name}',
	errSave: 'Could not save on the box: {msg}',
	errOpen: '{name} could not be opened: {msg}',
	tooBig: 'Too large to overwrite the file (at most 64 MB) – please use Save as.',
	updates: 'New versions of JAPT come through the ShareOS app store.',
};
const fmt = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
const pdfName = (n) => (/\.pdf$/i.test(n) ? n : `${n}.pdf`);
const msg = (e) => (e && e.message) || String(e);

async function bytesOf(file) {
	return new Uint8Array(await (await file.blob()).arrayBuffer());
}

/* where a document lives on the box: { file } (opened from the file
   browser with permission to save) or { root, path, name } */
async function saveTo(entry, box) {
	try {
		const bytes = await entry.doc.bytesForSave();
		const blob = new Blob([bytes], { type: 'application/pdf' });
		if (box.file) {
			if (blob.size > 64 * 1048576) { toast(T.tooBig, 'error', 8000); return; }
			await box.file.save(blob);
		} else {
			await S.fs.upload(box.root, box.path, box.name, blob);
		}
		entry.box = box;
		entry.doc.name = box.name || entry.doc.name;
		entry.doc.dirty = false;
		app.renderTabbar();
		toast(fmt(T.saved, { name: entry.doc.name }), 'success');
	} catch (e) {
		console.error(e);
		toast(fmt(T.errSave, { msg: msg(e) }), 'error', 8000);
	}
}

async function openFromBox() {
	const sel = await S.fs.pick({ title: T.open, ext: ['.pdf'], multiple: true });
	if (!sel || !sel.length) return;
	let last = null;
	for (const s of sel) {
		try {
			const f = await S.fs.open(s.root, s.path, s.name);
			const entry = await app.openBytes(s.name, await bytesOf(f), { activate: false });
			if (entry) { entry.box = { root: s.root, path: s.path, name: s.name }; last = entry; }
		} catch (e) {
			toast(fmt(T.errOpen, { name: s.name, msg: msg(e) }), 'error', 8000);
		}
	}
	if (last) app.activate(last);
}

function init() {
	const own = { openDialog: app.openDialog.bind(app), saveDoc: app.saveDoc.bind(app) };

	// installing and updating are the app store's job in ShareOS: no
	// "Install as app" (the box has no web app manifest for JAPT), and
	// "Check for updates" points to the store
	app.isInstalled = () => true;
	app.checkForUpdate = () => toast(T.updates, 'info', 6000);
	app.renderTabbar();

	if (S.fs) {
		app.openDialog = async () => {
			const where = await modal({
				title: T.open,
				body: el('p', {}, T.openText),
				actions: [
					{ label: T.cancel, value: null },
					{ label: T.fromPc, value: 'pc' },
					{ label: T.fromBox, primary: true, value: 'box' },
				],
			});
			if (where === 'box') await openFromBox();
			else if (where === 'pc') await own.openDialog();
		};
	}

	app.saveDoc = async (entry, asNew = false) => {
		if (entry.box && !asNew) return saveTo(entry, entry.box);
		if (!S.fs) return own.saveDoc(entry, asNew);
		const name = pdfName(entry.doc.name);
		const where = await modal({
			title: T.save,
			body: el('p', {}, fmt(T.saveText, { name })),
			actions: [
				{ label: T.cancel, value: null },
				{ label: T.toPc, value: 'pc' },
				{ label: T.toBox, primary: true, value: 'box' },
			],
		});
		if (where === 'pc') return own.saveDoc(entry, asNew);
		if (where !== 'box') return;
		const sel = await S.fs.pick({ title: T.save, ext: ['.pdf'], save: true, name });
		if (!sel || !sel.length) return;
		const s = sel[0];
		await saveTo(entry, { root: s.root, path: s.path, name: pdfName(s.name) });
	};

	// opened from the ShareOS file browser
	if (S.file) {
		(async () => {
			try {
				const info = await S.file.info();
				const entry = await app.openBytes(S.file.name, await bytesOf(S.file));
				// "edit": Save writes back into this file; "view": Save asks where
				if (entry && info.mode === 'edit') entry.box = { file: S.file, name: S.file.name };
			} catch (e) {
				toast(fmt(T.errOpen, { name: S.file.name || 'PDF', msg: msg(e) }), 'error', 8000);
			}
		})();
	}
}

if (S && app) init();
