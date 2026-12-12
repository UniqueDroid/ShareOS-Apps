/*
 * JAPT in ShareOS – runs before JAPT itself: JAPT reads its theme and
 * language from the browser storage when it starts, so they are set here
 * from the look and language of the ShareOS interface. The storage is the
 * signed-in account's (the ShareOS SDK keeps the accounts apart).
 */
(function () {
	'use strict';
	var S = window.ShareOS;
	if (!S) return;
	var ls = null;
	try { ls = window.localStorage; } catch (e) { /* no storage: JAPT uses its defaults */ }
	function put(k, v) { try { if (ls && v) ls.setItem(k, v); } catch (e) { /* not critical */ } }

	if (S.theme) put('japt.theme', S.theme.theme);
	// JAPT knows German and English
	put('japt.lang', /^de/i.test(S.lang || '') ? 'de' : 'en');

	// the user changes the look in ShareOS while JAPT is open
	if (S.onTheme) S.onTheme(function (t) {
		put('japt.theme', t.theme);
		var app = window.japt;
		if (app && app.applyTheme) { app.theme = t.theme; app.applyTheme(); }
	});

	// the box serves all apps from one origin: no service worker of JAPT there.
	// Refused, JAPT's updater stays off (no update checks, no update button);
	// the app store of ShareOS brings new versions.
	try {
		if (navigator.serviceWorker) {
			navigator.serviceWorker.register = function () {
				return Promise.reject(new Error('ShareOS: apps have no service worker'));
			};
		}
	} catch (e) { /* read-only in this browser: JAPT then only logs a warning */ }
})();
