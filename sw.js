const CACHE_NAME = 'nqas-impact-dash-v2';
const SHELL = ['./', './index.html', './manifest.webmanifest', './pwa-install.js', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE_NAME).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()).catch(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  let u; try { u = new URL(req.url); } catch (_) { return; }
  const same = u.origin === self.location.origin;
  const gas = /script\.google(usercontent)?\.com$/i.test(u.hostname);
  if (!same && !gas) return;

  e.respondWith(
    fetch(req).then(resp => {
      if (resp && resp.ok && (resp.type === 'basic' || resp.type === 'cors' || gas)) {
        const clone = resp.clone();
        caches.open(CACHE_NAME).then(c => c.put(gas ? './__cached_api__' : req, clone).catch(() => {})).catch(() => {});
      }
      return resp;
    }).catch(() => {
      if (gas) return caches.match('./__cached_api__').then(h => h || Response.error());
      return caches.match(req).then(h => h || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error()));
    })
  );
});
