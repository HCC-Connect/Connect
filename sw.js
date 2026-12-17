// Keeps Field Scout working without signal: the app itself, its libraries, and map imagery.
const SHELL = 'fs-shell-v30', LIB = 'fs-lib-v1', TILES = 'fs-tiles-v2';
const FILES = ['./', 'index.html', 'app.js', 'store.js', 'mapview.js', 'geo.js', 'config.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/logo.png'];
const TILE_HOSTS = ['basemap.nationalmap.gov', 'imagery.nationalmap.gov', 'carto.nationalmap.gov', 'gis.blm.gov'];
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
// Map tiles: use a saved copy if there is one; otherwise fetch it, and save it only if it arrived whole.
// (The old version also saved failed tiles, which left dark patches that never recovered.)
async function tile(req) {
  const c = await caches.open(TILES), hit = await c.match(req.url);
  if (hit) return hit;
  try {
    const r = await fetch(req.url, { mode: 'cors' });
    if (r.ok) c.put(req.url, r.clone()).catch(() => {});
    return r;
  } catch {
    try { return await fetch(req); } catch { return new Response('', { status: 504 }); }
  }
}
async function networkFirst(req) {
  const c = await caches.open(SHELL);
  try {
    // 'no-cache' makes the browser check with the server every time, so a new upload shows up right away.
    const r = await fetch(req, { cache: 'no-cache' });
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
    e.respondWith(tile(req));
  } else if (LIB_HOSTS.includes(u.hostname) && (u.hostname !== 'www.gstatic.com' || u.pathname.startsWith('/firebasejs/'))) {
    e.respondWith(cacheFirst(req, LIB));
  } else if (u.origin === location.origin) {
    e.respondWith(networkFirst(req));
  }
  // Everything else (Firebase sync and sign-in) goes straight to the network.
});
