// Offline support for Naira. Bump VERSION whenever the app files change.
const VERSION = 'naira-v5';
const SHELL = ['./', 'index.html', '../base.css', 'styles.css', 'app.js', '../look.js', '../stage.js', 'naira3d.js', '../config.js', '../vendor/supabase.js', '../chart3d.js',
  '../vendor/three/three.module.min.js', '../vendor/three/three.core.min.js', '../vendor/three/RoomEnvironment.js', '../vendor/three/RoundedBoxGeometry.js',
  '../vendor/fonts/anybody.woff2', '../vendor/fonts/anybody-ext.woff2', '../vendor/fonts/reddit-sans.woff2', '../vendor/fonts/reddit-sans-ext.woff2', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('naira-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Network first so updates show straight away; the saved copy when offline.
  e.respondWith(
    fetch(e.request).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html')))
  );
});
