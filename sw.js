// Keeps Field Scout working without signal: the app itself, its libraries, and map imagery.
const SHELL = 'fs-shell-v6', LIB = 'fs-lib-v1', TILES = 'fs-tiles-v1';
const FILES = ['./', 'index.html', 'app.js', 'store.js', 'mapview.js', 'geo.js', 'config.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/logo.png'];
const TILE_HOSTS = ['basemap.nationalmap.gov', 'imagery.nationalmap.gov'];
const LIB_HOSTS = ['unpkg.com', 'www.gstatic.com', 'fonts.googleapis.com', 'fonts.gstatic.com', 'cdnjs.cloudflare.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => ![SHELL, LIB, TILES].includes(k)).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

async function cacheFirst(req, name) {
  const c = await caches.open(name), hit = await c.match(req.url);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok || r.type === 'opaque') c.put(req.url, r.clone()).catch(() => {});
  return r;
}
async function networkFirst(req) {
  const c = await caches.open(SHELL);
  try {
    const r = await fetch(req);
    if (r.ok) c.put(req, r.clone()).catch(() => {});
    return r;
  } catch {
    return (await c.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? c.match('index.html') : Response.error());
  }
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (TILE_HOSTS.includes(u.hostname)) {
    e.respondWith(cacheFirst(req, TILES).catch(() => new Response('', { status: 504 })));
  } else if (LIB_HOSTS.includes(u.hostname) && (u.hostname !== 'www.gstatic.com' || u.pathname.startsWith('/firebasejs/'))) {
    e.respondWith(cacheFirst(req, LIB));
  } else if (u.origin === location.origin) {
    e.respondWith(networkFirst(req));
  }
  // Everything else (Firebase sync and sign-in) goes straight to the network.
});
