const CACHE = 'smartval-pro-v540-shell';
const SHELL = ['./', './index.html', './manifest.json', './css/tailwind.css', './css/app.css', './js/core.js', './js/app.js', './js/map.js', './js/data.js', './js/report.js', './js/firebase-config.js',
  './vendor/leaflet/leaflet.js', './vendor/leaflet/leaflet.css', './vendor/xlsx.full.min.js', './vendor/firebase-app-compat.js', './vendor/firebase-auth-compat.js', './vendor/firebase-database-compat.js',
  './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
const BYPASS = ['firebaseio.com', 'firebasedatabase.app', 'googleapis.com', 'firebaseapp.com', 'gstatic.com', 'overpass-api.de', 'kumi.systems', 'cartocdn.com', 'arcgisonline.com', 'openstreetmap.org'];
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || BYPASS.some(h => url.hostname.endsWith(h)) || url.origin !== location.origin) return;
  const staticAsset = /\/(vendor|icons)\//.test(url.pathname);
  if (staticAsset) { e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => { const cp = res.clone(); caches.open(CACHE).then(c => c.put(req, cp)); return res; }))); return; }
  e.respondWith(fetch(req).then(res => { if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(req, cp)); } return res; }).catch(() => caches.match(req).then(r => r || caches.match('./index.html'))));
});
