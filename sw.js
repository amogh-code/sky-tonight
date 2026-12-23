// Works without a signal: the page and the last good set of orbits are kept on the device.
const NAME = 'sky-tonight-1';
self.addEventListener('install', e => { e.waitUntil(caches.open(NAME).then(c => c.addAll(['./', 'style.css', 'data/sky.bin.gz'])).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('sky-tonight-') && k !== NAME).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || (u.origin !== location.origin && !u.pathname.endsWith('/signature.js'))) return;
  const keep = r => { if (r.ok) { const c = r.clone(); caches.open(NAME).then(k => k.put(e.request, c)); } return r; };
  // Pictures and fonts never change; everything else asks the network first, and falls back to the copy.
  if (/\.(jpg|png|woff2|bin)$/.test(u.pathname)) e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(keep)));
  else e.respondWith(fetch(e.request).then(keep).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./'))));
});
