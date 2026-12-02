/// <reference lib="webworker" />
// Caches only public static files and an offline page. Pages and data are never cached.
import { self } from '$app/service-worker';
import { assets, immutable } from '$app/manifest';
import { version } from '$app/env';

const CACHE = `static-${version}`;
const FILES = [...immutable, ...assets].map((f) => f.path);

self.addEventListener('install', (e) => {
	e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
	e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
	const url = new URL(e.request.url);
	if (e.request.method !== 'GET' || url.origin !== location.origin) return;
	if (e.request.mode === 'navigate') {
		e.respondWith(fetch(e.request).catch(async () => (await caches.match('/offline.html', { ignoreSearch: true })) ?? Response.error()));
		return;
	}
	const match = FILES.find((f) => new URL(f, location.href).pathname === url.pathname);
	if (match) e.respondWith(caches.match(e.request).then((hit) => hit ?? fetch(e.request)));
});
