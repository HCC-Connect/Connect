// Map pieces: imagery layers, GPS, boundary drawing/driving, offline tiles.
const L = window.L;
const E = 20037508.342789244;
export const TILE_CACHE = 'fs-tiles-v2';

/* ---------- imagery ---------- */
const BASE = 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/';
export const baseUrl = (z, x, y) => `${BASE}${z}/${y}/${x}`;
export const naipUrl = (z, x, y) => {
  const s = 2 * E / 2 ** z, minx = -E + x * s, maxy = E - y * s;
  return `https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage?bbox=${minx.toFixed(2)},${(maxy - s).toFixed(2)},${(minx + s).toFixed(2)},${maxy.toFixed(2)}&bboxSR=3857&imageSR=3857&size=256,256&format=jpg&f=image`;
};
const NaipLayer = L.TileLayer.extend({ getTileUrl(c) { return naipUrl(c.z, c.x, c.y); } });
// Roads and place names drawn on the fly by USGS, with a see-through background, laid over the imagery.
// (USGS retired its combined "Imagery Topo" map in November 2026.)
const CARTO = 'https://carto.nationalmap.gov/arcgis/rest/services/';
const BLM = 'https://gis.blm.gov/arcgis/rest/services/Cadastral/BLM_Natl_PLSS_CadNSDI/MapServer';
const svcBase = svc => svc.startsWith('https://') ? svc : `${CARTO}${svc}/MapServer`;
const overlayUrl = (svc, layers, z, x, y, px) => {
  const s = 2 * E / 2 ** z, minx = -E + x * s, maxy = E - y * s;
  return `${svcBase(svc)}/export?bbox=${minx.toFixed(2)},${(maxy - s).toFixed(2)},${(minx + s).toFixed(2)},${maxy.toFixed(2)}&bboxSR=3857&imageSR=3857&size=${px},${px}&dpi=96&format=png32&transparent=true${layers ? '&layers=' + layers : ''}&f=image`;
};
// These squares are 512 px, so Leaflet counts them one zoom level coarser (zoomOffset -1): the grid zoom is c.z + zoomOffset.
const Overlay = L.TileLayer.extend({ getTileUrl(c) { return overlayUrl(this.options.svc, this.options.layers, c.z + (this.options.zoomOffset || 0), c.x, c.y, 512); } });
const overlay = (svc, layers, minZoom, maxZoom = 21) => new Overlay('', { svc, layers, tileSize: 512, zoomOffset: -1, minZoom, maxZoom, maxNativeZoom: 19, errorTileUrl: 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==' });
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
const ATTR = 'Imagery: USDA NAIP via USGS The National Map';
export const LAYERS = { imagery: 'Imagery', naip: 'Imagery + sharper NAIP', topo: 'Imagery + roads & names' };
const pref = (k, d) => { try { return localStorage.getItem('fs:' + k) ?? d; } catch { return d; } };
export const setPref = (k, v) => { try { localStorage.setItem('fs:' + k, v); } catch {} };
export const plssOn = () => pref('plss', '0') === '1';
export const setPlss = on => setPref('plss', on ? '1' : '0');

// Keep maps over the US and Canada border region: USGS has no imagery elsewhere, so wandering off shows a dark map.
const BOUNDS = [[18, -135], [56, -60]];
export function makeMap(el, opts = {}) {
  if (el && el._leaflet_id) { try { delete el._leaflet_id; } catch { el._leaflet_id = undefined; } }
  const map = L.map(el, { maxZoom: 21, minZoom: 4, zoomControl: true, maxBounds: BOUNDS, maxBoundsViscosity: 1, worldCopyJump: false, ...opts });
  map._fsLayers = [];
  setLayer(map, pref('layer', 'imagery'));
  return map;
}
let DEMO = false;
export const setDemo = v => { DEMO = v; };
export function setLayer(map, kind) {
  map._fsLayers.forEach(l => l.remove());
  if (DEMO) { map._fsLayers = []; map._fsKind = kind; map.getContainer?.()?.classList.add('demomap'); return; }
  const base = L.tileLayer(BASE + '{z}/{y}/{x}', { maxNativeZoom: 16, maxZoom: 21, attribution: ATTR });
  map._fsLayers = [base.addTo(map)];
  if (kind === 'naip') map._fsLayers.push(new NaipLayer('', { minZoom: 15, maxNativeZoom: 18, maxZoom: 21, errorTileUrl: BLANK }).addTo(map));
  if (kind === 'topo') map._fsLayers.push(overlay('transportation', '', 6).addTo(map), overlay('geonames', 'show:1,2,3', 6).addTo(map));
  // State lines, always (USGS).
  map._fsLayers.push(overlay('govunits', 'show:21,22', 4).addTo(map));
  // Counties, townships and sections (any imagery), one level of detail at a time, each with one level label:
  //   zoom 8-10  counties: lines (USGS) and one name per county
  //   zoom 11-13 townships: survey township lines, one label each: civil township name over T-R
  //   zoom 14+   sections: section and township lines, one number per section
  if (plssOn()) map._fsLayers.push(overlay('govunits', 'show:23', 7).addTo(map), plssLayer(map));
  map._fsKind = kind;
}

/* ---------- survey lines and labels, drawn here so each has one clean, level label ---------- */
const upKeys = o => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k.toUpperCase(), v]));
const ringsOf = g => !g ? [] : g.type === 'Polygon' ? g.coordinates : g.type === 'MultiPolygon' ? g.coordinates.flat() : [];
const boxCenter = rings => { let w = 180, s = 90, e = -180, n = -90; rings.forEach(r => r.forEach(([x, y]) => { w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); })); return [(s + n) / 2, (w + e) / 2]; };
const inRings = (rings, x, y) => { let inside = false; rings.forEach(r => { for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside; } }); return inside; };
const lblEsc = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function plssLayer(map) {
  const group = L.layerGroup().addTo(map), cache = new Map();
  let seq = 0, timer = null;
  const get = url => { if (!cache.has(url)) cache.set(url, fetch(url).then(r => r.ok ? r.json() : null).then(j => j?.features ? j.features : null).catch(() => null).then(f => { if (!f) cache.delete(url); return f || []; })); return cache.get(url); };
  const q = (svc, layer, fields, env, off) => `${svc}/${layer}/query?where=1%3D1&geometry=${env}&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=${fields}&returnGeometry=true&maxAllowableOffset=${off}&geometryPrecision=5&outSR=4326&f=geojson`;
  const label = (ll, html, cls) => L.marker(ll, { icon: L.divIcon({ className: 'plss-lbl ' + cls, html: `<span>${html}</span>`, iconSize: [0, 0] }), interactive: false, keyboard: false });
  const line = (rings, style) => L.polyline(rings.map(r => r.map(([x, y]) => [y, x])), { interactive: false, ...style });
  async function draw() {
    const z = map.getZoom(), my = ++seq;
    if (z < 8) { group.clearLayers(); return; }
    // Snap the area to a grid so panning a little reuses what was already fetched.
    const step = z >= 14 ? 0.05 : z >= 11 ? 0.25 : 1, b = map.getBounds();
    const env = [Math.floor(b.getWest() / step) * step, Math.floor(b.getSouth() / step) * step, Math.ceil(b.getEast() / step) * step, Math.ceil(b.getNorth() / step) * step].map(v => +v.toFixed(4)).join(',');
    const out = [];
    if (z <= 10) {
      (await get(q(`${CARTO}govunits/MapServer`, 23, 'county_name', env, 0.01))).forEach(f => { const p = upKeys(f.properties); if (p.COUNTY_NAME) out.push(label(boxCenter(ringsOf(f.geometry)), lblEsc(p.COUNTY_NAME), 'county')); });
    } else {
      const [tw, mcd, sec] = await Promise.all([
        get(q(BLM, 1, 'TWNSHPNO,TWNSHPDIR,RANGENO,RANGEDIR', env, z >= 14 ? 0.0002 : 0.0008)),
        z <= 13 ? get(q(`${CARTO}govunits/MapServer`, 26, 'minorcivildivision_name,gnis_name,areasqkm', env, 0.002)) : [],
        z >= 14 ? get(q(BLM, 2, 'FRSTDIVNO', env, 0.0002)) : []]);
      if (my !== seq) return;
      sec.forEach(f => { const r = ringsOf(f.geometry), n = parseInt(upKeys(f.properties).FRSTDIVNO, 10); out.push(line(r, { color: '#ffffff', weight: 1, opacity: .75 })); if (n) out.push(label(boxCenter(r), n, 'sec')); });
      const towns = mcd.map(f => ({ p: upKeys(f.properties), r: ringsOf(f.geometry) })).sort((a, b) => (b.p.AREASQKM || 0) - (a.p.AREASQKM || 0));
      tw.forEach(f => {
        const r = ringsOf(f.geometry), p = upKeys(f.properties);
        out.push(line(r, { color: '#ffe680', weight: z >= 14 ? 2.5 : 1.5, opacity: .9 }));
        if (z >= 14) return;
        const c = boxCenter(r), tr = p.TWNSHPNO ? `T${parseInt(p.TWNSHPNO, 10)}${p.TWNSHPDIR || ''} R${parseInt(p.RANGENO, 10)}${p.RANGEDIR || ''}` : '';
        // The civil township whose area holds this survey township's center (townships before cities).
        const m = towns.find(t => /^township/i.test(t.p.GNIS_NAME || '') && inRings(t.r, c[1], c[0])) || towns.find(t => inRings(t.r, c[1], c[0]));
        const name = m?.p.MINORCIVILDIVISION_NAME || '';
        if (name || tr) out.push(label(c, `${name ? `<b>${lblEsc(name)}</b>` : ''}${tr ? `<small>${lblEsc(tr)}</small>` : ''}`, 'twp'));
      });
    }
    if (my !== seq) return;
    group.clearLayers(); out.forEach(l => l.addTo(group));
  }
  const later = () => { clearTimeout(timer); timer = setTimeout(draw, 250); };
  map.on('moveend', later); draw();
  return { remove() { clearTimeout(timer); seq++; map.off('moveend', later); group.remove(); } };
}

/* ---------- shapes ---------- */
export const toLL = polys => polys.map(p => p.map(r => r.map(c => [c[1], c[0]])));
export function bboxOf(polys, pad = 0) {
  let w = 180, s = 90, e = -180, n = -90;
  polys.flat(2).forEach(([x, y]) => { w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); });
  const px = pad / (111320 * Math.cos((s + n) / 2 * Math.PI / 180)), py = pad / 110540;
  return [w - px, s - py, e + px, n + py];
}
export const dist = (a, b) => { const k = 111320 * Math.cos(a[1] * Math.PI / 180); return Math.hypot((a[0] - b[0]) * k, (a[1] - b[1]) * 110540); };
export function spotIcon(n, color = '#e6bf45', text = '#1b1a0c') {
  return L.divIcon({ className: '', html: `<div class="spot" style="background:${color};color:${text}">${String(n).replace(/[^\w]/g, '')}</div>`, iconSize: [30, 30], iconAnchor: [15, 15] });
}

/* ---------- GPS ---------- */
export const gps = {
  pos: null, err: null, id: null, subs: new Set(),
  start() {
    if (this.id != null) return true;
    if (!navigator.geolocation) return false;
    this.id = navigator.geolocation.watchPosition(
      p => { this.err = null; this.pos = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, t: p.timestamp }; this.subs.forEach(f => f(this.pos)); },
      e => { this.err = e; this.subs.forEach(f => f(null, e)); },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 30000 });
    return true;
  },
  stop() { if (this.id != null) navigator.geolocation.clearWatch(this.id); this.id = null; this.pos = null; this.subs.forEach(f => f(null)); },
  on(f) { this.subs.add(f); return () => this.subs.delete(f); },
  once() {
    return new Promise((ok, no) => {
      if (this.pos && Date.now() - this.pos.t < 10000) return ok(this.pos);
      if (!navigator.geolocation) return no(new Error('This device has no GPS access'));
      navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, t: p.timestamp }), no, { enableHighAccuracy: true, timeout: 30000, maximumAge: 0 });
    });
  }
};
export const gpsError = e => e?.code === 1 ? 'Location is blocked. On the iPad: Settings → Privacy & Security → Location Services → Safari Websites → While Using.' : e?.code === 3 ? 'Still waiting for a GPS fix — try again in the open.' : 'Could not get your location.';
export function gpsLayer(map) {
  const dot = L.marker([0, 0], { icon: L.divIcon({ className: '', html: '<div class="gps-dot"></div>', iconSize: [18, 18] }), interactive: false, zIndexOffset: 1000 });
  const circ = L.circle([0, 0], { radius: 1, color: '#1f6fd6', weight: 1, fillOpacity: .12, interactive: false });
  let shown = false;
  const upd = p => {
    if (!p) { if (shown && gps.id == null) { dot.remove(); circ.remove(); shown = false; } return; }
    dot.setLatLng([p.lat, p.lng]); circ.setLatLng([p.lat, p.lng]).setRadius(Math.min(p.acc, 500));
    if (!shown) { dot.addTo(map); circ.addTo(map); shown = true; }
  };
  const off = gps.on(upd); if (gps.pos) upd(gps.pos);
  return () => { off(); dot.remove(); circ.remove(); };
}
let lock = null;
export async function keepAwake(on) {
  try { if (on && !lock) { lock = await navigator.wakeLock?.request('screen'); } else if (!on && lock) { await lock.release(); lock = null; } } catch {}
}

/* ---------- boundary drawing / driving ---------- */
// Boundary drawing. A boundary is one or more parts (separate pieces of the field) and cut-outs
// (areas inside a part that aren't farmed). One ring is edited at a time; taps add corners to it.
const inRing = (pt, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) c = !c; } return c; };
const ringMid = r => [r.reduce((t, p) => t + p[0], 0) / r.length, r.reduce((t, p) => t + p[1], 0) / r.length];
export function drawTool(map, { rings: init = [], onChange } = {}) {
  let rings = init.filter(r => r.pts?.length).map(r => ({ kind: r.kind === 'hole' ? 'hole' : 'part', pts: r.pts.slice() }));
  if (!rings.length) rings = [{ kind: 'part', pts: [] }];
  let cur = 0, rec = false, offGps = null, shapes = [], markers = [];
  const grp = L.layerGroup().addTo(map);
  const icon = L.divIcon({ className: '', html: '<div class="vtx"></div>', iconSize: [22, 22] });
  const ll = pts => pts.map(p => [p[1], p[0]]);
  const style = (r, i) => r.kind === 'hole'
    ? { color: '#ff7b6e', weight: i === cur ? 4 : 2, dashArray: '8 6', fillColor: '#ff7b6e', fillOpacity: .3, interactive: false }
    : { color: '#e6bf45', weight: i === cur ? 4 : 2, fillOpacity: i === cur ? .18 : .1, interactive: false };
  function redraw() {
    shapes.forEach(x => x.remove()); markers.forEach(m => m.remove());
    shapes = rings.map((r, i) => L.polygon(ll(r.pts), style(r, i)).addTo(grp));
    const r = rings[cur];
    markers = !rec && r.pts.length <= 300 ? r.pts.map((p, i) => {
      const m = L.marker([p[1], p[0]], { icon, draggable: true }).addTo(grp);
      m.on('drag', e => { const q = e.target.getLatLng(); r.pts[i] = [q.lng, q.lat]; shapes[cur].setLatLngs(ll(r.pts)); });
      m.on('dragend', () => onChange?.());
      return m;
    }) : [];
    onChange?.();
  }
  const click = e => { if (!rec) { rings[cur].pts.push([e.latlng.lng, e.latlng.lat]); redraw(); } };
  map.on('click', click);
  const closed = pts => pts.length >= 3 ? window.Geo.clean([[[...pts, pts[0]]]]) : [];
  // Each finished part, with the cut-outs whose middle lies inside it.
  function build() {
    const parts = rings.filter(r => r.kind === 'part' && r.pts.length >= 3), holes = rings.filter(r => r.kind === 'hole' && r.pts.length >= 3);
    const polys = parts.map(r => [[...r.pts, r.pts[0]]]); let orphans = 0;
    holes.forEach(h => { const k = parts.findIndex(p => inRing(ringMid(h.pts), p.pts)); if (k < 0) orphans++; else polys[k].push([...h.pts, h.pts[0]]); });
    return { polys: polys.length ? window.Geo.clean(polys) : [], orphans };
  }
  redraw();
  return {
    get pts() { return rings[cur].pts; }, get recording() { return rec; },
    get rings() { return rings; }, get cur() { return cur; },
    acresOf: i => { const a = closed(rings[i].pts); return a.length ? window.Geo.acres(a) : 0; },
    undo() { const r = rings[cur]; if (r.pts.length) r.pts.pop(); else if (rings.length > 1) { rings.splice(cur, 1); cur = rings.length - 1; } redraw(); },
    clear() { rings[cur].pts = []; redraw(); },
    addPoint(q) { rings[cur].pts.push(q); redraw(); },
    newRing(kind) { const r = rings[cur]; if (!r.pts.length) r.kind = kind; else { rings.push({ kind, pts: [] }); cur = rings.length - 1; } redraw(); },
    select(i) { if (rings[i]) { if (!rings[cur].pts.length && i !== cur && rings.length > 1) { rings.splice(cur, 1); if (i > cur) i--; } cur = i; redraw(); } },
    remove(i) { rings.splice(i, 1); if (!rings.length) rings = [{ kind: 'part', pts: [] }]; cur = Math.min(cur, rings.length - 1); redraw(); },
    startRec() {
      rec = true; redraw(); keepAwake(true);
      offGps = gps.on(p => {
        if (!p || p.acc > 25) return;
        const q = [p.lng, p.lat], pts = rings[cur].pts, last = pts.at(-1);
        if (!last || dist(last, q) >= 3) { pts.push(q); shapes[cur]?.setLatLngs(ll(pts)); onChange?.(); }
      });
    },
    stopRec() {
      rec = false; offGps?.(); offGps = null; keepAwake(false);
      const r = rings[cur]; if (r.pts.length > 3) { const c = closed(r.pts); if (c[0]?.[0]) r.pts = c[0][0].slice(0, -1); }
      redraw();
    },
    build, polys() { return build().polys; },
    destroy() { map.off('click', click); offGps?.(); keepAwake(false); grp.remove(); }
  };
}

/* ---------- offline imagery ---------- */
export function tilesIn(b, z) {
  const n = 2 ** z, tx = lng => Math.floor((lng + 180) / 360 * n),
    ty = lat => { const r = lat * Math.PI / 180; return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n); };
  const out = [];
  for (let x = tx(b[0]); x <= tx(b[2]); x++) for (let y = ty(b[3]); y <= ty(b[1]); y++) out.push([z, x, y]);
  return out;
}
export function planTiles(bboxes, naip = true) {
  const set = new Set();
  for (const b of bboxes) {
    for (let z = 11; z <= 16; z++) tilesIn(b, z).forEach(t => set.add(baseUrl(...t)));
    if (naip) for (const z of [17]) tilesIn(b, z).forEach(t => set.add(naipUrl(...t)));
  }
  return [...set];
}
export async function prefetch(urls, onProg, signal) {
  if (!('caches' in window)) throw new Error('Offline storage is not available in this browser');
  try { await navigator.storage?.persist?.(); } catch {}
  const c = await caches.open(TILE_CACHE), q = urls.slice();
  let done = 0, fail = 0;
  async function worker() {
    while (q.length && !signal?.aborted) {
      const u = q.shift();
      try {
        if (!(await c.match(u))) {
          // Save only tiles that arrived whole; a failed tile is never kept.
          const r = await fetch(u, { mode: 'cors' });
          if (r.ok) await c.put(u, r); else fail++;
        }
      } catch { fail++; }
      onProg(++done, fail);
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  return { done, fail };
}
export async function cacheInfo() {
  let tiles = 0, used = 0, quota = 0;
  try { tiles = (await (await caches.open(TILE_CACHE)).keys()).length; } catch {}
  try { const e = await navigator.storage.estimate(); used = e.usage || 0; quota = e.quota || 0; } catch {}
  return { tiles, used, quota };
}
export const clearTiles = () => caches.delete(TILE_CACHE);

/* ---------- legal description of a point (section, township-range, civil township, county) ---------- */
// Field names come back in capitals from some services and lowercase from others, so keys are made uppercase.
async function q(url) {
  const r = await fetch(url, { mode: 'cors' }); if (!r.ok) throw new Error('lookup failed');
  const j = await r.json(); if (j.error) throw new Error(j.error.message || 'lookup failed');
  const a = j.features?.[0]?.attributes; if (!a) return null;
  return Object.fromEntries(Object.entries(a).map(([k, v]) => [k.toUpperCase(), v]));
}
const pt = (lat, lng) => `geometry=${lng},${lat}&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&returnGeometry=false&f=json`;
export async function legalAt(lat, lng) {
  const [twp, sec, mcd, cty] = await Promise.all([
    q(`${BLM}/1/query?${pt(lat, lng)}&outFields=TWNSHPNO,TWNSHPDIR,RANGENO,RANGEDIR,PRINMER,STATEABBR,TWNSHPLAB`).catch(() => null),
    q(`${BLM}/2/query?${pt(lat, lng)}&outFields=FRSTDIVNO,FRSTDIVLAB`).catch(() => null),
    q(`${CARTO}govunits/MapServer/26/query?${pt(lat, lng)}&outFields=MINORCIVILDIVISION_NAME,GNIS_NAME`).catch(() => null),
    q(`${CARTO}govunits/MapServer/23/query?${pt(lat, lng)}&outFields=COUNTY_NAME,GNIS_NAME`).catch(() => null)
  ]);
  if (!twp && !sec && !mcd) return null;
  const n = v => { const x = parseInt(v, 10); return isNaN(x) ? '' : String(x); };
  const t = twp ? n(twp.TWNSHPNO) : '', r = twp ? n(twp.RANGENO) : '', s = sec ? (n(sec.FRSTDIVNO) || String(sec.FRSTDIVLAB || '').trim()) : '';
  return {
    sec: s, twp: t && `${t}${twp.TWNSHPDIR || ''}`, rng: r && `${r}${twp.RANGEDIR || ''}`, pm: twp?.PRINMER || '', state: twp?.STATEABBR || '',
    township: (mcd?.MINORCIVILDIVISION_NAME || mcd?.GNIS_NAME || '').trim(), county: String(cty?.COUNTY_NAME || cty?.GNIS_NAME || '').trim(),
    at: new Date().toISOString().slice(0, 10)
  };
}
