import CFG from './config.js';
import { createStore } from './store.js';
import * as M from './mapview.js';
const DEMO = new URLSearchParams(location.search).has('demo');
if (DEMO) {
  window.HCC_DEMO = true; M.setDemo(true); document.documentElement.classList.add('demo');
  // Keep the demo's settings (season, map view, colors) apart from the real app's on this device.
  const P = Storage.prototype, g = P.getItem, st = P.setItem, rm = P.removeItem, k = x => x === 'fs:demoview' ? x : 'demo:' + x;
  P.getItem = function (x) { return g.call(this, k(x)); }; P.setItem = function (x, v) { return st.call(this, k(x), v); }; P.removeItem = function (x) { return rm.call(this, k(x)); };
}

const L = window.L, Geo = window.Geo;
const VERSION = '2026-12-30i'; // shown in Settings, so you can tell which version is running
console.info('HCC Connect / HoverView version', VERSION);
const app = document.getElementById('app');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => ymd(new Date());
const addDays = (s, n) => { const d = new Date(s + 'T00:00'); d.setDate(d.getDate() + n); return ymd(d); };
const fmt = s => s ? new Date(s + 'T00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const range = (p, a, b, st = 1) => Array.from({ length: Math.floor((b - a) / st) + 1 }, (_, i) => p + (a + i * st));
const gmap = (lat, lng) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent((+lat).toFixed(6) + ',' + (+lng).toFixed(6))}`;
const gdir = (lat, lng) => DEMO ? '#' : gdirReal(lat, lng);
const gdirReal = (lat, lng) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent((+lat).toFixed(6) + ',' + (+lng).toFixed(6))}`;

/* ---------- crop data (SE ND, WC MN, NE SD) ---------- */
const WEEDS = ['Waterhemp', 'Kochia', 'Common ragweed', 'Giant ragweed', 'Wild oat', 'Wild buckwheat', 'Green foxtail', 'Yellow foxtail', 'Common lambsquarters', 'Redroot pigweed', 'Canada thistle', 'Biennial wormwood', 'Marestail (horseweed)', 'Common cocklebur', 'Volunteer corn', 'Volunteer canola', 'Velvetleaf', 'Palmer amaranth'];
const NUTR = ['Iron deficiency chlorosis', 'Nitrogen deficiency', 'Phosphorus deficiency', 'Potassium deficiency', 'Sulfur deficiency', 'Zinc deficiency', 'Manganese deficiency', 'Salinity'];
const OTHER = ['Stand count', 'Hail damage', 'Wind / lodging', 'Frost damage', 'Drought stress', 'Ponding / flooding', 'Herbicide injury', 'Herbicide drift', 'Compaction', 'Emergence issues', 'Bird damage', 'Deer damage'];
const CROPS = {
  corn: { label: 'Corn', stages: ['VE', ...range('V', 1, 18), 'VT', ...range('R', 1, 6)], Insect: ['Corn rootworm', 'European corn borer', 'Western bean cutworm', 'Black cutworm', 'True armyworm', 'Corn leaf aphid', 'Grasshoppers', 'Spider mites', 'Japanese beetle'], Disease: ['Tar spot', 'Northern corn leaf blight', 'Gray leaf spot', 'Common rust', "Goss's wilt", 'Eyespot', 'Anthracnose', 'Stalk rot', 'Ear rot'] },
  soybean: { label: 'Soybean', stages: ['VE', 'VC', ...range('V', 1, 8), ...range('R', 1, 8)], Insect: ['Soybean aphid', 'Spider mites', 'Bean leaf beetle', 'Soybean gall midge', 'Grasshoppers', 'Green cloverworm', 'Painted lady (thistle caterpillar)', 'Seedcorn maggot', 'Japanese beetle'], Disease: ['White mold', 'Soybean cyst nematode', 'Phytophthora root rot', 'Sudden death syndrome', 'Brown stem rot', 'Septoria brown spot', 'Frogeye leaf spot', 'Bacterial blight', 'Rhizoctonia root rot'] },
  wheat: { label: 'Wheat', stages: [...range('Feekes ', 1, 10), 'Feekes 10.1', 'Feekes 10.5', 'Feekes 10.5.1', 'Feekes 10.5.4', 'Feekes 11.1', 'Feekes 11.2', 'Feekes 11.3', 'Feekes 11.4'], Insect: ['Wheat midge', 'Grasshoppers', 'Aphids', 'Armyworm', 'Cereal leaf beetle', 'Wheat stem sawfly', 'Wheat curl mite', 'Thrips'], Disease: ['Fusarium head blight (scab)', 'Bacterial leaf streak', 'Tan spot', 'Septoria leaf blotch', 'Leaf rust', 'Stripe rust', 'Stem rust', 'Powdery mildew', 'Barley yellow dwarf', 'Wheat streak mosaic'] },
  sugarbeet: { label: 'Sugar beet', stages: ['Cotyledon', '2-leaf', '4-leaf', '6-leaf', '8-leaf', '10-leaf', '12-leaf', '14+ leaf', 'Row closure', 'Full canopy', 'Pre-harvest'], Insect: ['Sugarbeet root maggot', 'Springtails', 'Cutworms', 'Flea beetles', 'Beet webworm', 'Lygus bugs', 'Grasshoppers', 'Sugarbeet root aphid', 'Wireworms'], Disease: ['Cercospora leaf spot', 'Rhizoctonia root and crown rot', 'Aphanomyces root rot', 'Fusarium yellows', 'Powdery mildew', 'Rhizomania', 'Bacterial leaf spot', 'Alternaria leaf spot', 'Damping-off'] },
  sunflower: { label: 'Sunflower', stages: ['VE', ...range('V', 2, 24, 2), 'R1', 'R2', 'R3', 'R4', 'R5.1', 'R5.5', 'R5.9', 'R6', 'R7', 'R8', 'R9'], Insect: ['Banded sunflower moth', 'Red sunflower seed weevil', 'Sunflower midge', 'Sunflower stem weevil', 'Sunflower beetle', 'Sunflower head moth', 'Lygus bugs', 'Cutworms', 'Grasshoppers', 'Painted lady (thistle caterpillar)'], Disease: ['Sclerotinia head rot', 'Sclerotinia wilt (basal stalk rot)', 'Rust', 'Phomopsis stem canker', 'Downy mildew', 'Verticillium wilt', 'Alternaria leaf spot', 'Rhizopus head rot', 'Charcoal rot'] },
  drybean: { label: 'Dry bean', stages: ['VE', 'VC', ...range('V', 1, 6), ...range('R', 1, 9)], Insect: ['Seedcorn maggot', 'Potato leafhopper', 'Bean leaf beetle', 'Western bean cutworm', 'Lygus bugs', 'Spider mites', 'Grasshoppers', 'Cutworms'], Disease: ['White mold', 'Bacterial brown spot', 'Common bacterial blight', 'Halo blight', 'Rust', 'Anthracnose', 'Root rots (Fusarium, Rhizoctonia)', 'Bean common mosaic'] },
  canola: { label: 'Canola', stages: ['Cotyledon', '2-leaf', '4-leaf', '6+ leaf', 'Bolting', 'Early flower (10%)', 'Full flower (50%)', 'End of flower', 'Pod fill', 'Swathing / ripening'], Insect: ['Flea beetles', 'Diamondback moth', 'Bertha armyworm', 'Lygus bugs', 'Cabbage seedpod weevil', 'Swede midge', 'Aphids', 'Grasshoppers', 'Cutworms'], Disease: ['Sclerotinia stem rot', 'Blackleg', 'Alternaria black spot', 'Clubroot', 'Aster yellows', 'Downy mildew', 'Root rots'] },
  fallow: { label: 'Fallow', stages: [], Insect: [], Disease: [] },
  other: { label: 'Other', stages: [], Insect: [], Disease: [] }
};
const CATS = ['Insect', 'Disease', 'Weed', 'Nutrient', 'Other'];
// Crops and land around a field, by direction, for spray planning with the wind.
// Eight sides for neighboring fields: key, name, and which way it lies (east, north).
const DIR8 = [['N', 'North', 0, 1], ['NE', 'Northeast', 1, 1], ['E', 'East', 1, 0], ['SE', 'Southeast', 1, -1], ['S', 'South', 0, -1], ['SW', 'Southwest', -1, -1], ['W', 'West', -1, 0], ['NW', 'Northwest', -1, 1]];
const dirName = k => DIR8.find(d => d[0] === k)?.[1] || k;
const AROUND = ['Sugar beet', 'Sunflower', 'Soybean', 'Corn', 'Wheat', 'Barley', 'Canola', 'Dry beans', 'Potatoes', 'Alfalfa / hay', 'Pasture / grass', 'CRP', 'Fallow', 'Shelterbelt / trees', 'Farmstead / houses', 'Garden / orchard', 'Water / wetland', 'Road / ditch', 'Organic field'];
const SEV = ['None', 'Low', 'Moderate', 'High'];
const ACT = { none: 'No action', monitor: 'Monitor', treat: 'Action needed' };
const ACOL = { none: '#2d6a3a', monitor: '#c98a00', treat: '#b3261e', new: '#d9d4c3' };
/* ---------- field colors on the map: by status, crop, farm or grower ---------- */
// Chosen to tell apart at a glance over imagery: bright yellow corn, deep brown wheat, red-orange sunflower.
const CROPCOL = { corn: '#ffe600', soybean: '#2ecc40', wheat: '#7a4a1e', sugarbeet: '#b04fd6', sunflower: '#ff5a1f', drybean: '#e85d9b', canola: '#13b8a6', fallow: '#c9a97a', other: '#3fa9f5' };
const PALETTE = ['#e6194b', '#3cb44b', '#ffe119', '#4363d8', '#f58231', '#911eb4', '#42d4f4', '#f032e6', '#bfef45', '#fabed4', '#469990', '#9a6324', '#800000', '#aaffc3', '#000075', '#ffd8b1'];
const NOCOL = '#d9d4c3';
const hashCol = t => { let h = 0; for (const ch of String(t)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return PALETTE[h % PALETTE.length]; };
const colorBy = () => localStorage.getItem('fs:colorby') || 'status';
const farmKey = f => `${f.growerId || f.grower || ''}|${f.farm || ''}`;
// What a field is colored by, its color and its legend entry. Farm and grower colors can be changed by the owner (tap the legend).
function fieldColor(f, by = colorBy()) {
  if (by === 'crop') { const c = cropOf(f); return c ? { col: CROPCOL[c] || CROPCOL.other, key: 'c:' + c, label: cropLabel(c) } : { col: NOCOL, key: 'c:', label: `No crop set for ${season}` }; }
  if (by === 'farm') { const g = growerRecs.get(f.growerId), k = farmKey(f); return { col: g?.farmColors?.[f.farm || ''] || hashCol(k), key: 'f:' + k, label: `${f.grower || 'No grower'} · ${f.farm || 'no farm name'}`, gid: f.growerId, farm: f.farm || '' }; }
  if (by === 'grower') { const g = growerRecs.get(f.growerId); return { col: g?.color || hashCol(f.growerId || f.grower || ''), key: 'g:' + (f.growerId || f.grower || ''), label: f.grower || 'No grower', gid: f.growerId }; }
  if (by === 'drift') { const di = driftItems(), c = cropOf(f); if (!di) return { col: NOCOL, key: 'd:', label: 'Pick a product or tank mix' };
    const d = c ? driftForSite(di.items, c, traitsOf(f)) : null; return d ? { col: DCOL[d.lvl], key: 'd:' + d.lvl, label: DWORD[d.lvl], ord: LVL[d.lvl] } : { col: NOCOL, key: 'd:', label: c ? 'Not rated for this crop' : `No crop set for ${season}`, ord: 0 }; }
  const s = statusOf(f.id); return { col: ACOL[s], key: 's:' + s, label: s === 'new' ? 'Not scouted' : ACT[s] };
}
const cropLabel = c => CROPS[c]?.label || (c ? c[0].toUpperCase() + c.slice(1) : '');
const sugg = (crop, cat) => cat === 'Weed' ? WEEDS : cat === 'Nutrient' ? NUTR : cat === 'Other' ? OTHER : (CROPS[crop] || CROPS.other)[cat] || [];
const geomOf = f => { try { return f?.geom ? JSON.parse(f.geom) : []; } catch { return []; } };

/* ---------- crop years ---------- */
const THIS_YEAR = String(new Date().getFullYear());
// The season you picked is remembered only within a calendar year; in January the app moves to the new year on its own.
let season = (() => { try { const [y, set] = (localStorage.getItem('fs:season') || '').split('|'); return y && set === THIS_YEAR ? y : THIS_YEAR; } catch { return THIS_YEAR; } })();
const yearOf = d => (d || '').slice(0, 4) || THIS_YEAR;
const legacyYear = f => (f.created || '').slice(0, 4) || THIS_YEAR;
// A field's crop, variety and planting date for one season. Older fields kept one crop; it counts for the year they were made.
const cy = (f, y = season) => { if (!f) return {}; if (f.years) return f.years[y] || {}; return y === legacyYear(f) ? { crop: f.crop, variety: f.variety, planted: f.planted } : {}; };
const cropOf = (f, y = season) => cy(f, y).crop || '';
const seasons = () => { const s = new Set([THIS_YEAR, String(+THIS_YEAR + 1), season]); fields.forEach(f => { Object.keys(f.years || {}).forEach(y => s.add(y)); if (!f.years && f.crop) s.add(legacyYear(f)); }); visits.forEach(v => v.date && s.add(yearOf(v.date))); return [...s].sort().reverse(); };
const seasonSel = id => `<select id="${id}" class="season" aria-label="Season">${seasons().map(y => `<option value="${y}" ${y === season ? 'selected' : ''}>${y} season</option>`).join('')}</select>`;

/* ---------- logo (kept as data so shared reports carry it) ---------- */
let LOGO = 'icons/logo.png';
fetch('icons/logo.png').then(r => r.ok ? r.blob() : null).then(b => b && new Promise(ok => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.readAsDataURL(b); })).then(u => { if (u) LOGO = u; }).catch(() => {});

/* ---------- state ---------- */
let store = null, user = null, denied = false;
const fields = new Map(), visits = new Map(), members = new Map(), growerRecs = new Map(), notes = new Map(), photoCache = new Map(), products = new Map(), varieties = new Map(), layers = new Map(), plans = new Map(), prices = new Map(), gprices = new Map(), retailers = new Map(), mixes = new Map(), recs = new Map(), cnotes = new Map(), activities = new Map();
const requests = new Map();
const MAPS = { fields, visits, members, growers: growerRecs, notes, requests, products, varieties, layers, plans, prices, gprices, retailers, mixes, recs, cropnotes: cnotes, activities };
const loaded = { fields: false, visits: false, growers: false }, fromServer = {}, pendingCols = new Set();
/* ---------- who is signed in: owner, scout or grower ---------- */
let me = { role: 'owner' };
const staff = () => me.role !== 'grower';
const brand = () => staff() ? 'HoverView' : 'HCC Connect';
let view = { name: 'map' }, filter = { q: '', grower: '', status: '', past: false };
let draft = null, armed = null, pending = null, busy = '';
let maps = [], cleanups = [], tool = null;
const mapState = { draw: null, spots: true, panel: null, saving: null, locate: false };

const toast = t => { const e = document.getElementById('toast'); e.textContent = t; e.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => e.style.display = 'none', 3400); };
const isBoss = () => me.role === 'owner';   // only the owner writes the journal and sends reports to growers
// Adding, changing and deleting fields and growers is the owner's job; scouts don't get these buttons.
const BOSS_ONLY = new Set(['pfAdd', 'pfDel', 'splitField', 'unsplit', 'combine', 'endCombine', 'vtClear', 'fuAdd', 'fuDel', 'fuDone', 'scanDel', 'locAdd', 'locDel', 'eqAdd', 'eqDel', 'buyAdd', 'buyDel', 'newRetailer', 'editRetailer', 'repAdd', 'repDel', 'delRetailer', 'addWeedRate', 'newPlan', 'editPlan', 'plansTab', 'delPlan', 'plAddPass', 'plDelPass', 'plDelItem', 'plPickCrop', 'plPickNone', 'plWeedsSeen', 'printPlan', 'plToRec', 'editLayer', 'delLayer', 'alStart', 'alFit', 'alCancel', 'alSave', 'editFieldDetails', 'editFarm', 'newVariety', 'editVariety', 'delVariety', 'bdDone', 'bulk', 'sample', 'mNewField', 'newField', 'drawField', 'editField', 'delField', 'rmBoundary', 'pickBoundary', 'newGrower', 'editGrower', 'delGrower', 'newProduct', 'editProduct', 'delProduct', 'dupProduct', 'epaFill', 'epaSearch', 'epaPick', 'newMix', 'editMix', 'delMix', 'xAdd', 'newHist', 'editHist', 'delHist', 'newRec', 'editRec', 'delRec', 'sendCnote', 'unshareCnote', 'delCnote', 'billing', 'newAct', 'editAct', 'delAct', 'billMark', 'billCsv', 'recForVisit', 'sendRec', 'unshareRec']);
// Firebase can't store a list inside a list, so a picture's corners are kept as one flat list.
const bOf = l => Array.isArray(l?.b) && Array.isArray(l.b[0]) ? l.b : Array.isArray(l?.bb) && l.bb.length === 4 ? [[l.bb[0], l.bb[1]], [l.bb[2], l.bb[3]]] : null;
const packLayer = o => { const b = bOf(o); if (!b) return o; const x = { ...o, bb: b.flat().map(Number) }; delete x.b; return x; };
const put = (c, o) => { if (c === 'layers') o = packLayer(o); const prev = MAPS[c].get(o.id); MAPS[c].set(o.id, o); try { return store.put(c, o); } catch (e) { if (prev) MAPS[c].set(o.id, prev); else MAPS[c].delete(o.id); store.onError?.(e, c); return Promise.resolve(); } };
const del = (c, id) => { MAPS[c].delete(id); return store.del(c, id); };

const fieldVisits = (id, y) => [...visits.values()].filter(v => v.fieldId === id && (!y || yearOf(v.date) === y)).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
const lastVisit = id => fieldVisits(id, season)[0];
const statusOf = id => { const v = lastVisit(id); return v ? (v.action || 'none') : 'new'; };
const pill = s => `<span class="pill p-${s}">${s === 'new' ? 'Not scouted' : esc(ACT[s])}</span>`;
const growers = () => [...new Set([...[...growerRecs.values()].map(g => g.name), ...[...fields.values()].map(f => f.grower)].filter(Boolean))].sort((a, b) => a.localeCompare(b));
const growerList = () => [...growerRecs.values()].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
// Find a grower record by name, making one if it's new.
function growerByName(name, create = true) {
  const n = (name || '').trim(); if (!n) return null;
  const hit = [...growerRecs.values()].find(g => (g.name || '').toLowerCase() === n.toLowerCase());
  if (hit || !create) return hit || null;
  const g = { id: uid(), name: n, farms: [], created: today() }; put('growers', g); return g;
}
// Past growers and fields stay in the database but drop off the map and lists. Growers always see their own.
// Is this field record in use in a season? (split parts and combined fields are seasonal; a split or combined field steps aside)
function activeIn(f, y = season) {
  if (!f) return false; if (f.onlyYear && f.onlyYear !== y) return false; if (f.fromYear && y < f.fromYear) return false; if (f.untilYear && y > f.untilYear) return false;
  if ((f.years?.[y]?.split || []).some(id => fields.has(id))) return false;
  const m = f.mergedInto; if (m && fields.has(m.id) && y >= m.from && (!m.until || y <= m.until)) return false;
  return true;
}
const isCurrent = f => activeIn(f) && (!staff() || (!f.inactive && !growerRecs.get(f.growerId)?.inactive));
/* ---------- Split a field for a season, or combine fields farmed as one ---------- */
const partsOf = (f, y = season) => (f?.years?.[y]?.split || []).map(id => fields.get(id)).filter(Boolean);
const combosOf = f => [...fields.values()].filter(c => (c.memberIds || []).includes(f.id));
// Every record that's on the same ground: the field, its split parts, the combined fields it's in, and the field it was split from.
function landIds(f) {
  if (!f) return [];
  const ids = new Set([f.id]);
  [...fields.values()].forEach(x => { if (x.parentId === f.id) ids.add(x.id); });
  combosOf(f).forEach(c => ids.add(c.id));
  if (f.parentId) ids.add(f.parentId);
  (f.memberIds || []).forEach(id => { ids.add(id); [...fields.values()].forEach(x => { if (x.parentId === id) ids.add(x.id); }); });
  return [...ids];
}
// For label checks on a combined field: each original tract, with the combined field's crop.
const tracts = fl => fl.flatMap(f => f.memberIds?.length ? f.memberIds.map(id => fields.get(id)).filter(Boolean).map(m => ({ land: m, as: f })) : [{ land: f, as: f }]);
function splitBox(f) {
  if (!staff()) return '';
  const parts = partsOf(f), boss = isBoss(), out = [];
  if (f.parentId && fields.get(f.parentId)) out.push(`<div class="banner" style="margin:0 0 10px">${season === f.onlyYear ? '' : `<b>Only used in ${esc(f.onlyYear)}.</b> `}Part of <a href="#" data-act="field" data-id="${esc(f.parentId)}">${esc(fields.get(f.parentId).name)}</a>, split for ${esc(f.onlyYear)}. The whole field returns in other seasons.</div>`);
  if (f.memberIds?.length) out.push(`<div class="banner" style="margin:0 0 10px">Combines ${f.memberIds.map(id => fields.get(id)).filter(Boolean).map(m => `<a href="#" data-act="field" data-id="${esc(m.id)}">${esc(m.name)}</a>`).join(', ')} ${f.onlyYear ? `for ${esc(f.onlyYear)} only` : `from ${esc(f.fromYear)}${f.untilYear ? ` through ${esc(f.untilYear)}` : ' on'}`}. Each tract keeps its own boundary and legal description; label limits and rotation are checked on each tract.
    ${boss && !f.onlyYear && !f.untilYear ? `<button class="btn sm" data-act="endCombine" data-id="${esc(f.id)}" style="margin-left:6px">${armed === 'ec' + f.id ? `Tap again: stop after ${season}` : `Stop combining after ${season}`}</button>` : ''}</div>`);
  const mi = f.mergedInto && fields.get(f.mergedInto.id);
  if (mi) out.push(`<div class="banner" style="margin:0 0 10px">Farmed as part of <a href="#" data-act="field" data-id="${esc(mi.id)}">${esc(mi.name)}</a> ${f.mergedInto.until === f.mergedInto.from ? `in ${esc(f.mergedInto.from)}` : `from ${esc(f.mergedInto.from)}${f.mergedInto.until ? ` through ${esc(f.mergedInto.until)}` : ' on'}`}. Scout and write recommendations there.</div>`);
  if (parts.length) out.push(`<div class="sec"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Split for ${season}</h2>${boss ? `<div class="row"><button class="btn sm" data-act="splitField" data-id="${esc(f.id)}">+ Trace another part</button><button class="btn sm warn" data-act="unsplit" data-id="${esc(f.id)}">${armed === 'us' + f.id ? 'Tap again to remove the split' : 'Remove split'}</button></div>` : ''}</div>
    <p class="small muted" style="margin:4px 0 8px">This season the field is farmed as these parts. Scout and write recommendations on each part. The whole field comes back in other seasons.</p>
    <div class="list">${parts.map(p => `<button class="item" data-act="field" data-id="${esc(p.id)}"><div><h3>${esc(p.name)}</h3><div class="small muted">${esc([cropLabel(cropOf(p, season)) || 'No crop set', p.acres ? p.acres + ' ac' : ''].filter(Boolean).join(' · '))}</div></div></button>`).join('')}</div></div>`);
  else if (boss && !f.parentId && !f.memberIds && !(f.mergedInto && season >= f.mergedInto.from)) out.push(`<div class="row" style="margin:0 0 10px"><button class="btn sm" data-act="splitField" data-id="${esc(f.id)}">Split for ${season}…</button><span class="small muted">When part of this field is farmed differently this season (e.g. beets on part).</span></div>`);
  return out.join('');
}
function combineForm() {
  const g = growerRecs.get(view.gid); if (!g) return growersView();
  const fl = growerFields(g.id).filter(f => isCurrent(f) && !f.memberIds && !f.parentId);
  return `<div class="title"><h2>Combine fields</h2><p class="muted" style="margin:0">${esc(g.name)}: fields that are separate on paper but farmed as one.</p></div><form id="cbform" class="sec">
    <label>Fields to combine</label><div class="fpick">${fl.map(f => `<label class="chk" style="display:flex;gap:8px;align-items:center;margin:4px 0;color:inherit;font-weight:500"><input type="checkbox" class="cb-f" value="${esc(f.id)}"> ${esc(f.name)} <span class="small muted">${esc([f.farm, f.acres ? f.acres + ' ac' : '', cropLabel(cropOf(f))].filter(Boolean).join(' · '))}</span></label>`).join('') || '<p class="small muted">No fields to combine.</p>'}</div>
    <div class="grid" style="margin-top:10px"><div><label for="cb_name">Name of the combined field</label><input id="cb_name" placeholder="e.g. Home quarter (combined)"></div>
      <div><label>How long</label><label class="chk" style="display:flex;gap:6px;align-items:center;color:inherit;font-weight:500"><input type="radio" name="cb_how" value="only" checked> ${season} only</label><label class="chk" style="display:flex;gap:6px;align-items:center;color:inherit;font-weight:500"><input type="radio" name="cb_how" value="on"> From ${season} on</label></div></div>
    <p class="small muted">The tracts keep their own boundaries and legal descriptions. Label limits, season max and rotation are still checked on each tract.</p>
    <div class="row" style="margin-top:12px"><button class="btn go" type="submit">Combine</button><button class="btn" type="button" data-act="grower" data-id="${esc(g.id)}">Cancel</button></div></form>`;
}
function saveCombine() {
  const g = growerRecs.get(view.gid), ids = [...document.querySelectorAll('.cb-f:checked')].map(c => c.value), ms = ids.map(id => fields.get(id)).filter(Boolean);
  if (ms.length < 2) { toast('Pick at least two fields'); return; }
  const only = document.querySelector('[name=cb_how]:checked')?.value !== 'on', polys = ms.flatMap(geomOf), y = season;
  const c = { id: uid(), created: today(), name: document.getElementById('cb_name').value.trim() || ms.map(m => m.name).join(' + '), grower: g.name, growerId: g.id, farm: ms[0].farm || '', memberIds: ids, fromYear: y, ...(only ? { onlyYear: y } : {}),
    acres: String(Math.round(ms.reduce((t, m) => t + (num(m.acres) || 0), 0) * 10) / 10), years: { [y]: { ...(cy(ms[0], y) || {}) } } };
  if (polys.length) { const ce = Geo.centroid(polys); c.geom = JSON.stringify(polys); c.lat = ce[1].toFixed(6); c.lng = ce[0].toFixed(6); } else { const l = locOf(ms[0]); if (l) { c.lat = String(l.lat); c.lng = String(l.lng); } }
  put('fields', c); ms.forEach(m => put('fields', { ...m, mergedInto: { id: c.id, from: y, until: only ? y : '' } }));
  toast(`Combined ${ms.length} fields`); go({ name: 'field', id: c.id });
}
/* ---------- legal descriptions ---------- */
// Looked up once from the field's center (BLM survey + USGS boundaries) and kept with the field, so it works offline.
const strip = (v, w) => String(v || '').replace(new RegExp('\\s+' + w + '$', 'i'), '').trim();
const legalLines = f => {
  const l = f?.legal || {};
  const trs = [l.sec && `Sec ${l.sec}`, l.twp && l.rng && `T${l.twp} R${l.rng}`].filter(Boolean).join(', ');
  const dash = l.sec && l.twp && l.rng ? `${l.sec}-${parseInt(l.twp, 10)}-${parseInt(l.rng, 10)}` : '';
  const civil = [l.township && strip(l.township, 'township') + ' Township', l.county && strip(l.county, 'county') + ' County'].filter(Boolean).join(', ');
  return { trs, dash, civil, custom: (f?.legalText || '').trim() };
};
const legalShort = f => { if (f?.memberIds) return f.memberIds.map(id => fields.get(id)).filter(Boolean).map(legalShort).filter(Boolean).join('; '); const x = legalLines(f?.parentId && !f.legal ? fields.get(f.parentId) : f); return x.custom || x.trs; };
const legalFull = f => { if (f?.memberIds) return f.memberIds.map(id => fields.get(id)).filter(Boolean).map(m => `${m.name}: ${legalFull(m)}`).join('; '); const x = legalLines(f?.parentId && !f.legal ? fields.get(f.parentId) : f); return x.custom || [x.trs, x.dash, x.civil].filter(Boolean).join(' · '); };
const legalBusy = new Set();
async function ensureLegal(f) {
  if (DEMO || !f || !isBoss() || !navigator.onLine || legalBusy.has(f.id)) return;
  const c = locOf(f); if (!c) return;
  const ll = `${c.lat.toFixed(4)},${c.lng.toFixed(4)}`;
  if (f.legal && f.legal.ll === ll) return;
  legalBusy.add(f.id);
  try { const l = await M.legalAt(c.lat, c.lng); if (l) { const cur = fields.get(f.id); if (cur) put('fields', { ...cur, legal: { ...l, ll } }); } }
  catch {} finally { legalBusy.delete(f.id); }
}
// Fill in legal descriptions for fields that don't have one yet, a few at a time in the background.
async function fillLegal() {
  for (const f of [...fields.values()].filter(f => !f.legal).slice(0, 25)) { await ensureLegal(f); await new Promise(r => setTimeout(r, 400)); }
}
const growerFields = gid => [...fields.values()].filter(f => f.growerId === gid).sort((a, b) => a.name.localeCompare(b.name));
const fname = id => fields.get(id)?.name || '(deleted field)';
const locOf = f => { const p = geomOf(f); const c = p.length ? Geo.centroid(p) : null; return c ? { lat: c[1], lng: c[0] } : f.lat && f.lng ? { lat: +f.lat, lng: +f.lng } : null; };

// Clear away the previous screen's maps. Each step is guarded so one failure can't stop every later screen change.
function teardown() {
  const cs = cleanups, ms = maps; cleanups = []; maps = [];
  cs.forEach(f => { try { f(); } catch {} });
  try { tool?.destroy(); } catch {} tool = null;
  ms.forEach(m => { try { m.off(); m.remove(); } catch {} });
}
function go(v) { if (v.name !== 'map') { mapState.draw = null; mapState.panel = null; } view = v; draft = null; armed = null; pending = null; busy = ''; render(); scrollTo(0, 0); }
let after = () => {}, rendering = false, again = false;
function render() {
  if (rendering) { again = true; return; }   // a render asked for during a render runs right after it
  rendering = true;
  try { draw(); } catch (e) { console.error(e); toast('Something went wrong on this screen — try again'); }
  finally { rendering = false; }
  if (again) { again = false; render(); }
}
function draw() {
  teardown();
  ['map', 'home', 'reports', 'growers', 'journal', 'products', 'follow', 'settings'].forEach(n => document.getElementById('n-' + n)?.classList.toggle('on', view.name === n || (n === 'reports' && ['rec', 'recForm', 'totals', 'report', 'cnote', 'cnoteForm'].includes(view.name)) || (n === 'growers' && ['billing', 'actForm', 'retailers', 'retailerForm'].includes(view.name)) || (n === 'growers' && view.name === 'farmForm' && !view.fid) || (n === 'products' && ['productForm', 'mixForm', 'varietyForm', 'planForm'].includes(view.name)) || (n === 'home' && ['cropPlan', 'field', 'histForm'].includes(view.name)) || (n === 'growers' && ['grower', 'growerForm'].includes(view.name)) || (n === 'journal' && view.name === 'noteForm') || (n === 'products' && ['productForm', 'mixForm'].includes(view.name))));
  const st = staff(); document.querySelectorAll('[data-staff]').forEach(el => el.hidden = !st); badge();
  const nj = document.getElementById('n-journal'); if (nj) nj.hidden = !isBoss();
  const hb = document.querySelector('.logo h1'); if (hb) hb.textContent = brand(); document.title = brand();
  const nh = document.getElementById('n-home'); if (nh) nh.textContent = st ? 'Fields' : 'My fields';
  after = () => {};
  const gate = gateView();
  const V = gate ? () => gate : ((staff() ? { reports: reportsView, map: mapView, home, field, fieldForm, visitForm, report, follow, bulk, settings, growers: growersView, grower: growerView, growerForm, journal: journalView, noteForm, products: productsView, productForm, varietyForm, farmForm, layerForm, planForm, combineForm, gpForm, retailers: retailersView, retailerForm, mixForm, rec: recView, recForm, totals: totalsView, histForm, cropPlan: cropPlanView, cnote: cnoteView, cnoteForm, billing: billingView, actForm } : { reports: reportsView, map: mapView, home, field, report, rec: recView, cnote: cnoteView, settings, gpForm })[view.name] || home);
  app.className = !gate && view.name === 'map' ? 'full' : '';
  app.innerHTML = demoBar() + V();
  if (!isBoss()) app.querySelectorAll('[data-act]').forEach(b => { if (BOSS_ONLY.has(b.dataset.act)) b.hidden = true; });
  after();
  hydratePhotos();
}
const fileBtn = (id, label, cls = 'btn', extra = 'multiple') => `<label class="${cls}" for="${id}" style="margin:0" role="button" tabindex="0">${label}</label><input id="${id}" type="file" ${extra} hidden>`;
const FORMATS = 'Shapefile (.zip, or .shp + .dbf + .prj together), KML/KMZ, GPX track or GeoJSON';

/* ---------- sign-in gates ---------- */
function gateView() {
  if (!store) return '<p class="muted">Loading HoverView…</p>';
  if (store.mode === 'local') return '';
  if (user === undefined) return '<p class="muted">Signing in…</p>';
  if (!user) return authView();
  if (!user.verified) return `<div class="auth sec"><h2>Check your email</h2><p>We sent a verification link to <b>${esc(user.email)}</b>. Open it, then come back here.</p>
    <div class="row"><button class="btn go" data-act="verified">I've verified my email</button><button class="btn" data-act="resend">Send it again</button><button class="btn" data-act="signOut">Sign out</button></div></div>`;
  if (denied) return accessView();
  return '';
}
// Someone signed in who hasn't been given access: they can ask for it, and the owner approves it in Settings.
let myReq;   // undefined = not checked yet, null = none sent
function accessView() {
  if (myReq === undefined && store.mode === 'cloud') { myReq = 'loading'; store.get('requests', (user.email || '').toLowerCase()).then(r => { myReq = r || null; render(); }).catch(() => { myReq = null; render(); }); }
  const head = `<p>You're signed in as <b>${esc(user.email)}</b>, but this account doesn't have access yet.</p>`;
  const btns = `<div class="row" style="margin-top:12px"><button class="btn go" data-act="retry">Check again</button><button class="btn" data-act="signOut">Sign out</button></div>`;
  if (myReq === 'loading') return `<div class="auth sec"><h2>Almost there</h2>${head}<p class="muted">Checking…</p></div>`;
  if (myReq && myReq.status === 'declined') return `<div class="auth sec"><h2>Access not approved</h2>${head}<p>Hoversten Crop Consulting didn't approve this request. If you think that's a mistake, contact them directly.</p>${btns}</div>`;
  if (myReq) return `<div class="auth sec"><h2>Request sent</h2>${head}<p>Your request went to Hoversten Crop Consulting on ${fmt((myReq.at || '').slice(0, 10))}. Once it's approved, tap <b>Check again</b>.</p>${btns}</div>`;
  return `<form id="rform" class="auth sec"><h2>Request access</h2>${head}
    <p class="small muted">Tell Hoversten Crop Consulting who you are, and they'll set up your account.</p>
    <label for="r_name">Your name</label><input id="r_name" required autocomplete="name">
    <label for="r_farm" style="margin-top:10px">Farm or business</label><input id="r_farm" placeholder="e.g. Olson Farms">
    <label for="r_kind" style="margin-top:10px">I am a…</label><select id="r_kind"><option value="grower">Grower</option><option value="scout">Scout / employee</option></select>
    <div class="row" style="margin-top:14px"><button class="btn go" type="submit">Send request</button><button class="btn" type="button" data-act="signOut">Sign out</button></div></form>`;
}
function sendRequest() {
  const v = id => document.getElementById(id).value.trim();
  if (!v('r_name')) { toast('Add your name'); return; }
  const r = { id: (user.email || '').toLowerCase(), email: user.email, name: v('r_name'), farm: v('r_farm'), kind: v('r_kind'), status: 'pending', at: new Date().toISOString() };
  put('requests', r); myReq = r; render(); toast('Request sent');
}
function authView() {
  const mode = view.auth || 'in';
  return `<form id="authform" class="auth sec"><h2>${mode === 'up' ? 'Create your account' : mode === 'reset' ? 'Reset password' : 'Sign in'}</h2>
    <p class="small muted">HCC Connect for growers · HoverView for Hoversten Crop Consulting. Use the email your account was set up with.</p>
    <label for="a_email">Email</label><input id="a_email" type="email" autocomplete="email" required>
    ${mode !== 'reset' ? `<label for="a_pass" style="margin-top:10px">Password${mode === 'up' ? ' (8+ characters)' : ''}</label><input id="a_pass" type="password" autocomplete="${mode === 'up' ? 'new-password' : 'current-password'}" required minlength="${mode === 'up' ? 8 : 1}">` : ''}
    <div class="row" style="margin-top:14px"><button class="btn go" type="submit">${mode === 'up' ? 'Create account' : mode === 'reset' ? 'Send reset email' : 'Sign in'}</button></div>
    <p class="small" style="margin-bottom:0">${mode === 'in' ? `<a href="#" data-act="authMode" data-id="up">Create an account</a> · <a href="#" data-act="authMode" data-id="reset">Forgot password</a>` : `<a href="#" data-act="authMode" data-id="in">Back to sign in</a>`}</p></form>`;
}
async function submitAuth() {
  const e = document.getElementById('a_email').value, p = document.getElementById('a_pass')?.value, mode = view.auth || 'in';
  const msg = { 'auth/invalid-credential': 'Email or password is wrong.', 'auth/email-already-in-use': 'That email already has an account — sign in instead.', 'auth/weak-password': 'Use a longer password (8+ characters).', 'auth/too-many-requests': 'Too many tries — wait a few minutes.', 'auth/network-request-failed': 'No connection — signing in needs signal the first time.' };
  try {
    if (mode === 'up') await store.signUp(e, p);
    else if (mode === 'reset') { await store.reset(e); toast('Reset email sent'); view.auth = 'in'; render(); }
    else await store.signIn(e, p);
  } catch (err) { toast(msg[err.code] || err.message || 'Could not sign in'); }
}

/* ---------- Map tab ---------- */
function mapView() {
  const d = mapState.draw, gs = [...new Set([...fields.values()].filter(isCurrent).map(f => f.grower).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  after = mapAfter;
  return `<div class="mapwrap"><div id="bigmap"></div>
  <div class="mtools">
    ${d || !staff() ? '' : `<select id="m_grower" aria-label="Grower"><option value="">All growers</option>${gs.map(g => `<option ${g === filter.grower ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select>`}
    ${d ? '' : seasonSel('m_season')}
    ${d ? '' : `<select id="m_color" aria-label="Color fields by">${[['status', 'Color: status'], ['crop', 'Color: crop'], ['farm', 'Color: farm'], ['grower', 'Color: grower'], ['drift', 'Color: drift sensitivity']].filter(([k]) => staff() || k !== 'grower').map(([k, l]) => `<option value="${k}" ${k === colorBy() ? 'selected' : ''}>${l}</option>`).join('')}</select>${colorBy() === 'drift' ? driftPicker() : ''}`}
    <select id="m_layer" aria-label="Imagery">${Object.entries(M.LAYERS).map(([k, l]) => `<option value="${k}" ${k === (localStorage.getItem('fs:layer') || 'imagery') ? 'selected' : ''}>${l}</option>`).join('')}</select>
    ${d ? '' : `<button class="btn sm ${mapState.spots ? 'on' : ''}" data-act="mSpots">Spots</button><button class="btn sm ${M.plssOn() ? 'on' : ''}" data-act="mPlss">Sections</button>${isBoss() ? `<details class="nfmenu"><summary class="btn sm gold">+ New field ▾</summary><div class="nfpop"><button class="btn sm" data-act="mNewField">Draw on the map</button><button class="btn sm" data-act="bulk" title="Shapefile, KML/KMZ, GeoJSON or GPS track">From a file…</button></div></details>` : staff() ? '<button class="btn sm gold" data-act="mNewField">+ New field</button>' : ''}<button class="btn sm" data-act="mOffline">Save offline</button>`}
  </div>
  <div class="mside"><button class="btn ${M.gps.id != null ? 'on' : ''}" data-act="mLocate" id="m_loc" aria-label="Show my location">◎</button>${d ? '' : '<button class="btn" data-act="mFit" aria-label="Show all fields">⤢</button>'}</div>
  <div id="mlegend" class="mlegend" hidden></div>
  <div id="mpanel"></div></div>`;
}
let big = null, fieldLayer = null, spotLayer = null;
function mapAfter() {
  const el = document.getElementById('bigmap');
  big = M.makeMap(el); maps.push(big);
  cleanups.push(M.gpsLayer(big), () => { big = null; });
  let sv = null; try { sv = JSON.parse(localStorage.getItem('fs:view')); } catch {}
  if (sv && !(sv.lat > 24 && sv.lat < 50 && sv.lng > -125 && sv.lng < -66)) sv = null; // a saved spot outside US imagery is dropped
  const fb = fitBounds();
  if (mapState.draw && mapState.draw !== 'new' && fields.get(mapState.draw)) {
    const f = fields.get(mapState.draw), p = geomOf(f), c = locOf(f);
    if (p.length) big.fitBounds(L.latLngBounds(M.toLL(p).flat(2)), { padding: [40, 40] }); else if (c) big.setView([c.lat, c.lng], 16); else big.setView([CFG.startView.lat, CFG.startView.lng], 15);
  } else if (sv) big.setView([sv.lat, sv.lng], sv.z);
  else if (fb) big.fitBounds(fb, { padding: [30, 30] });
  else big.setView([CFG.startView.lat, CFG.startView.lng], CFG.startView.zoom);
  const lbl = () => el.classList.toggle('hide-labels', big.getZoom() < 14);
  big.on('zoomend', lbl); lbl();
  big.on('moveend', () => { const c = big.getCenter(); M.setPref('view', JSON.stringify({ lat: c.lat, lng: c.lng, z: big.getZoom() })); });
  big.on('click', () => { if (!mapState.draw && mapState.panel) { mapState.panel = null; drawPanel(); } });
  drawFieldLayer();
  if (mapState.draw) startDraw(); else drawPanel();
}
function fitBounds() {
  const pts = [...fields.values()].filter(f => isCurrent(f) && (!filter.grower || f.grower === filter.grower)).flatMap(f => { const p = geomOf(f); if (p.length) return M.toLL(p).flat(2); const c = locOf(f); return c ? [[c.lat, c.lng]] : []; });
  return pts.length ? L.latLngBounds(pts) : null;
}
// The first time farms or growers are colored, each gets its own color from the palette, saved on the grower record so it never shifts.
function assignColors(by) {
  if (!isBoss() || (by !== 'farm' && by !== 'grower')) return;
  const gs = [...growerRecs.values()].sort((a, b) => (a.name || '').localeCompare(b.name || '')), used = new Set();
  gs.forEach(g => { if (by === 'grower') { if (g.color) used.add(g.color); } else Object.values(g.farmColors || {}).forEach(c => used.add(c)); });
  const next = () => { const c = PALETTE.find(x => !used.has(x)) || PALETTE[used.size % PALETTE.length]; used.add(c); return c; };
  gs.forEach(g => {
    const fs = [...fields.values()].filter(f => f.growerId === g.id && isCurrent(f)); if (!fs.length) return;
    if (by === 'grower') { if (!g.color) put('growers', { ...g, color: next() }); return; }
    const miss = [...new Set(fs.map(f => f.farm || ''))].filter(fm => !g.farmColors?.[fm]).sort();
    if (miss.length) put('growers', { ...g, farmColors: { ...(g.farmColors || {}), ...Object.fromEntries(miss.map(fm => [fm, next()])) } });
  });
}
function drawLegend(items) {
  const el = document.getElementById('mlegend'); if (!el) return;
  const by = colorBy(), edit = isBoss() && (by === 'farm' || by === 'grower');
  items.sort((a, b) => by === 'drift' ? (b.ord ?? 0) - (a.ord ?? 0) : a.label.localeCompare(b.label));
  el.hidden = !items.length;
  el.innerHTML = `<div class="small muted" style="margin-bottom:4px">${{ status: 'Status', crop: `Crop · ${season}`, farm: 'Farm', grower: 'Grower', drift: `Drift sensitivity to ${driftItems()?.name || '…'} · ${season} crops and traits` }[by]}${edit ? ' · tap a color to change it' : ''}</div>${items.map(x => edit && x.gid
    ? `<button class="lg" data-act="mRecolor" data-id="${esc(x.key)}"><i style="background:${x.col}"></i>${esc(x.label)}</button>`
    : `<div class="lg"><i style="background:${x.col}"></i>${esc(x.label)}</div>`).join('')}`;
}
function drawFieldLayer() {
  if (!big) return;
  fieldLayer?.remove(); spotLayer?.remove();
  fieldLayer = L.layerGroup().addTo(big); spotLayer = L.layerGroup().addTo(big);
  const drawing = !!mapState.draw, legend = new Map();
  if (!drawing) assignColors(colorBy());
  for (const f of fields.values()) {
    if (!isCurrent(f) || (filter.grower && f.grower !== filter.grower)) continue;
    if (drawing && f.id === mapState.draw) continue;
    const fc = fieldColor(f), p = geomOf(f), col = fc.col, by = colorBy();
    if (!drawing && !legend.has(fc.key)) legend.set(fc.key, fc);
    let shape;
    if (p.length) shape = L.polygon(M.toLL(p), { color: col === NOCOL ? '#fff' : col, weight: 3, fillColor: col, fillOpacity: drawing ? .05 : by === 'status' ? .18 : by === 'drift' ? .55 : .45, interactive: !drawing });
    else { const c = locOf(f); if (!c) continue; shape = L.circleMarker([c.lat, c.lng], { radius: 9, color: '#fff', weight: 3, fillColor: col, fillOpacity: 1, interactive: !drawing }); }
    shape.bindTooltip(esc(f.name), { permanent: true, direction: 'center', className: 'flabel', interactive: false });
    if (!drawing) shape.on('click', e => { L.DomEvent.stopPropagation(e); mapState.panel = { field: f.id }; drawPanel(); });
    shape.addTo(fieldLayer);
  }
  drawLegend(drawing ? [] : [...legend.values()]);
  if (mapState.spots && !drawing) {
    const cut = addDays(today(), -45);
    for (const v of visits.values()) {
      if (!(v.pins || []).length || !fields.has(v.fieldId) || !isCurrent(fields.get(v.fieldId))) continue;
      if (filter.grower && fields.get(v.fieldId).grower !== filter.grower) continue;
      if (v.date < cut && !(v.followUp && !v.followDone)) continue;
      const col = ACOL[v.action || 'none'];
      v.pins.forEach(p => L.marker([p.lat, p.lng], { icon: M.spotIcon(p.n, col, '#fff') }).bindTooltip(esc(`${fname(v.fieldId)} · ${fmt(v.date)}${p.label ? ' · ' + p.label : ''}`)).on('click', () => go({ name: 'report', id: v.id })).addTo(spotLayer));
    }
  }
}
function drawPanel() {
  const el = document.getElementById('mpanel'); if (!el) return;
  const P = mapState.panel;
  if (mapState.draw) {
    const f = fields.get(mapState.draw), rings = tool?.rings || [], cur = tool?.cur || 0, r = rings[cur] || { kind: 'part', pts: [] }, rec = tool?.recording;
    const { polys, orphans } = tool ? tool.build() : { polys: [], orphans: 0 }, total = polys.length ? Geo.acres(polys) : 0;
    const nth = i => rings.slice(0, i + 1).filter(x => x.kind === rings[i].kind).length, name = i => `${rings[i].kind === 'hole' ? 'Cut-out' : 'Part'} ${nth(i)}`;
    const hint = rec ? '<b style="color:var(--red)">● Recording</b> — drive or walk the edge. ' : r.kind === 'hole' ? 'Tap around the area that isn\'t farmed (slough, building site, trees). ' : 'Tap the corners on the map; drag a corner to adjust. ';
    el.innerHTML = `<div class="panel"><h3>${mapState.draw === 'new' ? (mapState.split ? `Trace a part of ${esc(fields.get(mapState.split.parent)?.name || '')}` : 'New field boundary') : 'Boundary — ' + esc(f?.name || '')}</h3>
      <p class="small" style="margin:4px 0 8px" id="dstat">${rings.length > 1 ? `<b>${name(cur)}:</b> ` : ''}${hint}${r.pts.length} points${total ? ` · <b>${total.toFixed(1)} ac</b> farmed` : ''}${orphans ? ` · <span style="color:var(--red)">${orphans} cut-out${orphans > 1 ? 's are' : ' is'} outside every part and won't count</span>` : ''}</p>
      ${rings.length > 1 ? `<div class="row" style="margin-bottom:8px">${rings.map((x, i) => `<span class="ringchip ${x.kind} ${i === cur ? 'on' : ''}"><button class="btn sm" data-act="dRing" data-id="${i}">${name(i)}${x.pts.length >= 3 ? ` · ${tool.acresOf(i).toFixed(1)} ac` : ''}</button><button class="btn sm warn" data-act="dRingDel" data-id="${i}" aria-label="Remove ${name(i)}">×</button></span>`).join('')}</div>` : ''}
      <div class="row">${rec ? '<button class="btn sm warn" data-act="dRecStop">■ Stop recording</button>' : `<button class="btn sm" data-act="dUndo" ${r.pts.length || rings.length > 1 ? '' : 'disabled'}>Undo</button><button class="btn sm" data-act="dGps">+ My position</button><button class="btn sm" data-act="dRec">● Record drive</button>${r.pts.length ? '<button class="btn sm" data-act="dClear">Clear</button>' : ''}
        <button class="btn sm" data-act="dPart">+ Add a part</button><button class="btn sm" data-act="dHole">✂ Cut out an area</button>`}
      <span style="flex:1"></span><button class="btn sm" data-act="dCancel">Cancel</button><button class="btn sm go" data-act="dSave" ${polys.length && !rec ? '' : 'disabled'}>Save boundary</button></div></div>`;
    return;
  }
  if (mapState.saving) {
    const s = mapState.saving;
    el.innerHTML = `<div class="panel"><h3>Save imagery for offline</h3>${s.running || s.done ? `<p class="small">${s.running ? 'Downloading' : 'Finished'} — ${s.n} of ${s.total} tiles${s.fail ? ` (${s.fail} unavailable)` : ''}</p><div class="bar"><i style="width:${(100 * s.n / s.total).toFixed(1)}%"></i></div><div class="row" style="margin-top:10px">${s.running ? '<button class="btn sm" data-act="offStop">Stop</button>' : '<button class="btn sm go" data-act="offClose">Done</button>'}</div>` :
      `<p class="small" style="margin:4px 0 8px">Download the imagery now, while you have signal, so the map works in the field without it.</p>
      <div class="list">${s.opts.map((o, i) => `<button class="item" data-act="offGo" data-id="${i}"><div><b>${esc(o.label)}</b><div class="small muted">about ${o.urls.length.toLocaleString()} tiles · ~${Math.max(1, Math.round(o.urls.length * 0.025))} MB</div></div><span>Save</span></button>`).join('')}</div>
      <div class="row" style="margin-top:10px"><button class="btn sm" data-act="offClose">Cancel</button></div>`}</div>`;
    return;
  }
  if (P?.field && fields.get(P.field)) {
    const f = fields.get(P.field), l = lastVisit(f.id), c = locOf(f);
    el.innerHTML = `<div class="panel"><div class="row" style="justify-content:space-between"><div><h3>${esc(f.name)}</h3><div class="small muted">${esc([f.grower, f.farm].filter(Boolean).join(' · '))} · ${esc(cropLabel(cropOf(f)) || 'No crop set for ' + season)}${f.acres ? ` · ${esc(f.acres)} ac` : ''}</div></div>${staff() ? pill(statusOf(f.id)) : ''}</div>
      ${legalShort(f) ? `<p class="small muted" style="margin:4px 0 0">${esc(legalShort(f))}</p>` : ''}
      ${staff() && watchOuts(f.id).length ? `<p class="small" style="margin:6px 0 0;color:var(--red)"><b>⚠ Watch-out:</b> ${esc(watchOuts(f.id)[0].text.slice(0, 120))}${watchOuts(f.id).length > 1 ? ` (+${watchOuts(f.id).length - 1} more)` : ''}</p>` : ''}
      <p class="small" style="margin:6px 0 10px">${l ? `Last scouted ${fmt(l.date)}${l.stage ? ' at ' + esc(l.stage) : ''}${(l.obs || []).filter(o => o.issue && o.sev !== 'None').length ? ' — ' + esc(l.obs.filter(o => o.issue && o.sev !== 'None').map(o => o.issue).slice(0, 3).join(', ')) : ''}` : 'Not scouted yet'}</p>
      <div class="row">${staff() ? `<button class="btn sm go" data-act="newVisit" data-id="${esc(f.id)}">+ Visit</button>` : ''}<button class="btn sm" data-act="field" data-id="${esc(f.id)}">Open field</button>${c ? `<a class="btn sm" href="${gdir(c.lat, c.lng)}" target="_blank" rel="noopener">Directions ↗</a>` : ''}</div></div>`;
    return;
  }
  el.innerHTML = '';
}
function startDraw() {
  const f = mapState.draw === 'new' ? null : fields.get(mapState.draw);
  // Each part of the saved boundary, and each cut-out inside it, comes back as its own ring to edit.
  const rings = (f ? geomOf(f) : []).flatMap(p => p.map((r, i) => ({ kind: i ? 'hole' : 'part', pts: r.slice(0, -1) })));
  tool = null;
  tool = M.drawTool(big, { rings, onChange: () => { if (tool) drawPanel(); } });
  drawPanel();
}
function offlineOptions() {
  const opts = [], vis = big.getBounds(), b = [vis.getWest(), vis.getSouth(), vis.getEast(), vis.getNorth()];
  const fs = [...fields.values()].filter(f => isCurrent(f) && (!filter.grower || f.grower === filter.grower));
  const boxes = fs.map(f => { const p = geomOf(f); if (p.length) return M.bboxOf(p, 150); const c = locOf(f); return c ? M.bboxOf([[[[c.lng, c.lat]]]], 900) : null; }).filter(Boolean);
  if (boxes.length) opts.push({ label: `${filter.grower ? filter.grower + "'s" : 'All'} fields (${boxes.length})`, urls: M.planTiles(boxes) });
  if (big.getZoom() >= 12) opts.push({ label: 'The area on screen now', urls: M.planTiles([b]) });
  else opts.push({ label: 'The area on screen now (zoom in closer first)', urls: [] });
  return opts;
}

/* ---------- Fields list ---------- */
function home() {
  if (!loaded.fields) return '<p class="muted">Loading your fields…</p>';
  const everything = [...fields.values()].filter(f => activeIn(f)), nPast = everything.filter(f => !isCurrent(f)).length;
  const all = everything.filter(f => filter.past || isCurrent(f));
  if (!everything.length && !staff()) return `<div class="empty"><h2>Welcome to HCC Connect</h2><p class="muted">Your fields will appear here once Hoversten Crop Consulting has set them up for you.</p></div>`;
  if (!everything.length && !isBoss()) return `<div class="empty"><h2>No fields yet</h2><p class="muted">Fields show up here once Hoversten Crop Consulting adds them.</p></div>`;
  if (!everything.length) return `<div class="empty"><h2>Start with your fields</h2><p class="muted">Draw boundaries on the aerial map, drive them with the iPad's GPS, or bring in a grower's boundaries from a shapefile or KML.</p><div class="row" style="justify-content:center"><button class="btn go" data-act="mNewField">Draw a field on the map</button><button class="btn" data-act="bulk">Import boundaries</button><button class="btn" data-act="openDemo">See the demo</button></div></div>`;
  const t = today(), wk = addDays(t, -7), vs = [...visits.values()];
  const need = all.filter(f => statusOf(f.id) === 'treat').length, due = vs.filter(v => v.followUp && !v.followDone && v.followUp <= t).length;
  const stale = all.filter(f => { const l = lastVisit(f.id); return !l || l.date < addDays(t, -10); }).length;
  const list = all.filter(f => (!filter.grower || f.grower === filter.grower) && (!filter.status || statusOf(f.id) === filter.status) && (!filter.q || [f.name, f.grower, f.farm, cropLabel(cropOf(f))].join(' ').toLowerCase().includes(filter.q.toLowerCase())));
  const rank = { treat: 0, monitor: 1, new: 2, none: 3 };
  list.sort((a, b) => rank[statusOf(a.id)] - rank[statusOf(b.id)] || a.name.localeCompare(b.name));
  const acres = Math.round(all.reduce((s, f) => s + (+f.acres || 0), 0)).toLocaleString();
  if (!staff()) return `<div class="title"><h2>Your fields</h2>${seasonSel('fy')}</div><div class="stats"><div><b>${all.length}</b>fields</div><div><b>${acres}</b>acres</div></div><div class="list" id="flist">${list.map(fieldRow).join('') || '<p class="muted">No fields match.</p>'}</div>`;
  return `<div class="stats"><div><b>${all.length}</b>fields · ${Math.round(all.reduce((s, f) => s + (+f.acres || 0), 0)).toLocaleString()} ac</div><div class="${need ? 'hot' : ''}"><b>${need}</b>need action</div><div class="${due ? 'hot' : ''}"><b>${due}</b>follow-ups due</div><div><b>${vs.filter(v => v.date >= wk).length}</b>visits this week</div><div><b>${stale}</b>not scouted in 10+ days</div></div>
  <div class="tools"><input id="q" type="search" placeholder="Search fields, growers, farms, crops" value="${esc(filter.q)}" aria-label="Search">${seasonSel('fy')}<button class="btn" data-act="cropPlan">Crop plan</button>
    <select id="fg" aria-label="Grower"><option value="">All growers</option>${growers().map(g => `<option ${g === filter.grower ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select>
    <select id="fs" aria-label="Status"><option value="">Any status</option>${['treat', 'monitor', 'none', 'new'].map(s => `<option value="${s}" ${s === filter.status ? 'selected' : ''}>${s === 'new' ? 'Not scouted' : ACT[s]}</option>`).join('')}</select></div>
  ${nPast ? `<label class="small" style="display:flex;gap:8px;align-items:center;margin:0 0 10px;color:inherit;font-weight:500"><input type="checkbox" id="fpast" ${filter.past ? 'checked' : ''}> Show ${nPast} past field${nPast === 1 ? '' : 's'} (growers or fields you no longer scout)</label>` : ''}
  <div class="list" id="flist">${list.map(fieldRow).join('') || '<p class="muted">No fields match.</p>'}</div>
  <div class="row" style="margin-top:16px"><button class="btn go" data-act="mNewField">+ Draw a field</button><button class="btn" data-act="newField">+ Add without boundary</button><button class="btn" data-act="bulk">Import boundaries</button></div>`;
}
function fieldRow(f) {
  const l = lastVisit(f.id), top = l ? (l.obs || []).filter(o => o.issue && o.sev !== 'None').slice(0, 3).map(o => o.issue).join(', ') : '';
  return `<button class="item" data-act="field" data-id="${esc(f.id)}"><div><h3>${esc(f.name)}</h3><div class="muted small">${esc([f.grower, f.farm].filter(Boolean).join(' · '))}${f.grower || f.farm ? ' · ' : ''}${esc(cropLabel(cropOf(f)) || 'no ' + season + ' crop')}${f.acres ? ` · ${esc(f.acres)} ac` : ''}${f.geom ? '' : ' · no boundary'}${!isCurrent(f) ? ' · <b>past</b>' : ''}</div>
    <div class="small">${l ? `Last scouted ${fmt(l.date)}${l.stage ? ` at ${esc(l.stage)}` : ''}${top ? ` — ${esc(top)}` : ''}` : (staff() ? '<span class="muted">No visits yet</span>' : '')}</div></div>${staff() ? pill(statusOf(f.id)) : ''}</button>`;
}

/* ---------- Grower and farm pick lists (type-ahead lists don't work well on an iPad) ---------- */
function growerFarmPick(px, gname, farm, labels = {}) {
  const gl = growerList().sort((a, b) => (a.name || '').localeCompare(b.name || '')), hit = gl.find(g => (g.name || '').toLowerCase() === (gname || '').toLowerCase()), newG = !!gname && !hit;
  return `<div><label for="${px}_gsel">${labels.g || 'Grower'}</label><select id="${px}_gsel" class="gf-g" data-px="${px}"><option value="">— Pick a grower —</option>${gl.map(g => `<option value="${esc(g.name)}" ${hit?.id === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}<option value="__new" ${newG ? 'selected' : ''}>+ New grower…</option></select>
    <input id="${px}_grower" value="${esc(gname || '')}" placeholder="New grower's name" style="margin-top:6px;${newG ? '' : 'display:none'}" aria-label="New grower's name"></div>
  <div id="${px}_farmbox">${farmPick(px, hit, farm, labels.f)}</div>`;
}
function farmPick(px, g, farm, label) {
  const fl = [...new Set(g?.farms || [])], newF = !!farm && !fl.includes(farm);
  return `<label for="${px}_fsel">${label || 'Farm / operation'}</label><select id="${px}_fsel" class="gf-f" data-px="${px}"><option value="">${fl.length ? '— Pick a farm —' : '— None —'}</option>${fl.map(x => `<option ${x === farm ? 'selected' : ''}>${esc(x)}</option>`).join('')}<option value="__new" ${newF ? 'selected' : ''}>+ New farm…</option></select>
    <input id="${px}_farm" value="${esc(farm || '')}" placeholder="New farm's name" style="margin-top:6px;${newF ? '' : 'display:none'}" aria-label="New farm's name">`;
}
function gfChange(t) {
  const px = t.dataset.px, txt = document.getElementById(`${px}_${t.classList.contains('gf-g') ? 'grower' : 'farm'}`);
  if (t.value === '__new') { txt.value = ''; txt.style.display = ''; txt.focus(); } else { txt.value = t.value; txt.style.display = 'none'; }
  if (t.classList.contains('gf-g')) { const g = growerByNameOnly(t.value === '__new' ? '' : t.value); document.getElementById(`${px}_farmbox`).innerHTML = farmPick(px, g, ''); if (px === 'f') document.getElementById('f_grower').dispatchEvent(new Event('input', { bubbles: true })); }
}

/* ---------- Bulk boundary import ---------- */
function bulk() {
  if (!pending) return `<div class="title"><h2>Import boundaries</h2></div><div class="sec"><p style="margin-top:0">Bring in one field or a whole operation at once. Each boundary in the file becomes a field; names, growers and farms are read from the file when it has them.</p>
    <div class="how"><div><b>Shapefile</b>Export from Operations Center, FieldView, SMS or county GIS. Pick the .zip, or the .shp, .dbf and .prj together.</div><div><b>KML / KMZ</b>From Google Earth or any mapping app.</div><div><b>GPX track</b>From a GPS tracking app — closed into a boundary. (Or use Record drive on the Map tab.)</div></div>
    <div class="row ${busy ? 'busy' : ''}">${fileBtn('bulkfile', busy || 'Choose boundary file(s)', 'btn go')}<button class="btn" data-act="home">Cancel</button></div><p class="small muted">${FORMATS}.</p></div>`;
  const areas = pending.filter(f => f.area), gs = areas.map(a => Geo.guess(a.props)), same = k => gs.every(x => (x[k] || '') === (gs[0]?.[k] || '')) ? gs[0]?.[k] || '' : '', g0 = { grower: same('grower'), farm: same('farm') };
  return `<div class="title"><h2>Import ${areas.length} boundar${areas.length === 1 ? 'y' : 'ies'}</h2></div>
  <form id="bform"><div class="sec"><h2>Apply to all</h2><div class="grid">
    ${growerFarmPick('bk', g0.grower, g0.farm, { g: 'Grower', f: 'Farm' })}
    <div><label for="b_crop">Crop for ${season} (optional)</label><select id="b_crop"><option value="">Not set — add crops later</option>${Object.entries(CROPS).map(([k, c]) => `<option value="${k}">${c.label}</option>`).join('')}</select></div></div></div>
  <div class="sec"><h2>Fields</h2><div class="list">${areas.map((f, i) => { const g = Geo.guess(f.props); return `<div class="item" style="grid-template-columns:auto minmax(0,1fr) auto"><input type="checkbox" class="b-on" data-i="${i}" checked aria-label="Import">
    <div><input class="b-name" data-i="${i}" value="${esc(f.name)}" aria-label="Field name"><div class="small muted" style="margin-top:4px">${esc([g.grower, g.farm].filter(Boolean).join(' · '))} ${f.line ? '· from GPS track' : ''}</div></div><b>${Geo.acres(f.area).toFixed(1)} ac</b></div>`; }).join('')}</div>
    ${pending.length > areas.length ? `<p class="small muted">${pending.length - areas.length} point(s) skipped — points become trouble spots on a visit.</p>` : ''}</div>
  <div class="row"><button class="btn go" type="submit">Create fields</button><button class="btn" type="button" data-act="bulk">Choose a different file</button></div></form>`;
}
async function readFiles(files) {
  busy = 'Reading file…'; render();
  try { const feats = await Geo.read(files); feats.forEach(f => f.area = f.pt ? null : Geo.areaOf(f)); busy = ''; return feats; }
  catch (e) { busy = ''; render(); toast(e.message || 'Could not read that file'); return null; }
}
function saveBulk() {
  const areas = pending.filter(f => f.area), g = k => document.getElementById(k).value.trim();
  const on = [...document.querySelectorAll('.b-on')].filter(c => c.checked).map(c => +c.dataset.i);
  if (!on.length) { toast('Tick at least one field'); return; }
  const made = [];
  for (const i of on) {
    const f = areas[i], p = Geo.guess(f.props), c = Geo.centroid(f.area);
    const gr = growerByName(g('bk_grower') || p.grower), farm = g('bk_farm') || p.farm;
    if (gr && farm && !(gr.farms || []).includes(farm)) put('growers', { ...gr, farms: [...(gr.farms || []), farm] });
    const nf = { id: uid(), created: today(), name: document.querySelector(`.b-name[data-i="${i}"]`).value.trim() || f.name, grower: gr?.name || '', growerId: gr?.id || '', farm, years: g('b_crop') ? { [season]: { crop: g('b_crop') } } : {}, acres: Geo.acres(f.area).toFixed(1), geom: JSON.stringify(f.area), lat: c ? c[1].toFixed(6) : '', lng: c ? c[0].toFixed(6) : '' }; put('fields', nf); made.push(nf.id);
  }
  toast(`${on.length} field${on.length === 1 ? '' : 's'} created`); go({ name: 'map' });
  (async () => { for (const id of made) { await new Promise(r => setTimeout(r, 1500)); await ensureSoils(fields.get(id)); } })();
}

/* ---------- Field page ---------- */
function field() {
  const f = fields.get(view.id); if (!f) return home();
  const vs = fieldVisits(f.id, season), polys = geomOf(f), c = locOf(f), k = cy(f), S = staff();
  const hist = f.years ? Object.entries(f.years).filter(([, v]) => v && v.crop).sort((a, b) => b[0].localeCompare(a[0])) : (f.crop ? [[legacyYear(f), { crop: f.crop, variety: f.variety, planted: f.planted }]] : []);
  after = () => { fieldMap(f, vs); ensureLegal(f); };
  const lg = f.memberIds ? { custom: legalFull(f) } : legalLines(f.parentId && !f.legal ? fields.get(f.parentId) : f);
  return `<div class="title"><div><p class="muted small" style="margin:0 0 4px">${S && f.growerId && growerRecs.has(f.growerId) ? `<a href="#" data-act="grower" data-id="${esc(f.growerId)}">${esc(f.grower || growerRecs.get(f.growerId).name)}</a>${f.farm ? ' · ' + esc(f.farm) : ''}` : esc([f.grower, f.farm].filter(Boolean).join(' · '))}</p><h2>${esc(f.name)}</h2>${S && !isCurrent(f) ? `<p class="small" style="margin:6px 0 0"><span class="pill p-new">Past field</span> Kept on file; not shown on the map. ${f.inactive ? 'Edit the field to bring it back.' : 'Its grower is marked as a past client.'}</p>` : ''}</div>
    <div class="row">${seasonSel('fy')}${S ? `<button class="btn go" data-act="newVisit" data-id="${esc(f.id)}">+ Scouting visit</button><button class="btn" data-act="editField" data-id="${esc(f.id)}">Edit field</button>` : ''}</div></div>
  ${splitBox(f)}
  <div class="sec"><dl class="facts">
    <div><dt>${season} crop</dt><dd>${esc(cropLabel(k.crop) || '—')}${k.variety ? ` · ${esc(k.variety)}` : ''}${traitTag(f)}</dd></div>
    <div><dt>Acres</dt><dd>${esc(f.acres || '—')}${polys.length ? ` <span class="small muted">(boundary ${Geo.acres(polys).toFixed(1)})</span>` : ''}</dd></div>
    <div><dt>Planted</dt><dd>${k.planted ? fmt(k.planted) : '—'}</dd></div>
    ${S ? `<div><dt>Status</dt><dd>${pill(statusOf(f.id))}</dd></div>` : ''}
    <div style="grid-column:1/-1"><dt>Legal description</dt><dd>${lg.custom ? esc(lg.custom) : lg.trs ? `${esc(lg.trs)}${lg.dash ? ` <span class="muted">· ${esc(lg.dash)}</span>` : ''}${lg.civil ? `<div class="small" style="font-weight:500">${esc(lg.civil)}</div>` : ''}<div class="small muted" style="font-weight:400">From the field's center${S ? ' · change it under Edit field if the field spans sections' : ''}</div>` : `<span class="muted" style="font-weight:400">${locOf(f) ? (navigator.onLine ? 'Looking it up…' : 'Looked up next time you have signal') : 'Add a boundary or location to look it up'}</span>`}</dd></div>
  </dl>${f.notes && S ? `<p style="margin:12px 0 0">${esc(f.notes)}</p>` : ''}
  ${hist.length ? `<p class="small" style="margin:12px 0 0"><b>Crop history:</b> ${hist.map(([y, v]) => `${esc(y)} ${esc(cropLabel(v.crop))}${v.variety ? ' (' + esc(v.variety) + ')' : ''}`).join(' · ')}</p>` : ''}</div>
  <div class="sec"><div class="row" style="justify-content:space-between;margin-bottom:10px"><h2 style="margin:0">Field map</h2>
    <div class="row ${busy ? 'busy' : ''}">${S ? `<button class="btn sm ${polys.length ? '' : 'go'}" data-act="drawField" data-id="${esc(f.id)}">${polys.length ? 'Edit boundary' : 'Draw boundary'}</button>${fileBtn('bfile', busy || 'Import file', 'btn sm')}` : ''}
    ${c ? `<a class="btn sm" href="${gdir(c.lat, c.lng)}" target="_blank" rel="noopener">Directions ↗</a>` : ''}
    ${polys.length ? `<button class="btn sm" data-act="dlBoundary" data-id="${esc(f.id)}">Export</button>${S ? `<button class="btn sm warn" data-act="rmBoundary" data-id="${esc(f.id)}">${armed === 'b' + f.id ? 'Tap again to remove' : 'Remove'}</button>` : ''}` : ''}</div></div>
    ${pending ? chooser() : ''}
    ${polys.length || c ? alignBar(f) + '<div id="fmap" class="lmap"></div>' + layersSec(f) : !S ? '<p class="small muted" style="margin:0">No boundary on file yet.</p>' : `<p class="small muted" style="margin:0">No boundary yet. Draw it on the aerial map, drive it with Record drive, or import a file (${FORMATS}).</p>`}
  </div>
  ${S ? fieldJournal(f) : ''}
  ${fieldUseSec(f)}
  ${S ? fieldRotation(f) : ''}
  ${fieldDetailsSec(f)}
  ${S ? bdBox(f) : ''}
  ${S ? fieldHistory(f) : ''}
  <h2 style="font-size:26px;margin:20px 0 10px">${S ? `${season} season · ${vs.length} visit${vs.length === 1 ? '' : 's'}` : `${season} reports`}</h2>
  <div class="list">${vs.map(v => `<button class="item" data-act="report" data-id="${esc(v.id)}"><div><h3>${fmt(v.date)}${v.stage ? ` · ${esc(v.stage)}` : ''}</h3>
    <div class="small">${(v.obs || []).filter(o => o.issue).map(o => `${esc(o.issue)} (${esc(o.sev)}${o.thr ? ', at threshold' : ''})`).join(' · ') || '<span class="muted">No issues recorded</span>'}${(v.pins || []).length ? ` · ${v.pins.length} spot${v.pins.length === 1 ? '' : 's'}` : ''}</div>
    ${v.rec ? `<div class="small muted">${esc(v.rec.slice(0, 140))}${v.rec.length > 140 ? '…' : ''}</div>` : ''}</div>${pill(v.action || 'none')}</button>`).join('') || (S ? `<p class="muted">No visits in ${season}.</p>` : '<p class="muted">Scouting reports and recommendations will appear here as Hoversten Crop Consulting shares them.</p>')}</div>
  ${fieldRecs(f)}`;
}
// Field history: past crops, yields and events, including years before the app.
const HTYPES = ['Crop & yield', 'Planting', 'Tillage', 'Fertilizer', 'Spray', 'Harvest', 'Soil test', 'Drainage / tile', 'Weather / damage', 'Other'];
function historyRows(f) {
  const rows = (f.history || []).map(h => ({ ...h, src: 'h' }));
  Object.entries(f.years || {}).forEach(([y, c]) => { if (c?.crop && !rows.some(h => h.type === 'Crop & yield' && h.year === y)) rows.push({ year: y, type: 'Crop & yield', crop: c.crop, variety: c.variety, date: c.planted, src: 'y' }); });
  return rows.sort((a, b) => (b.year || '').localeCompare(a.year || '') || (b.date || '').localeCompare(a.date || ''));
}
function fieldHistory(f) {
  const rows = historyRows(f), boss = isBoss(), years = [...new Set(rows.map(r => r.year))];
  const line = h => h.type === 'Spray' && h.productId ? `<b>Spray</b> — ${esc(products.get(h.productId)?.name || 'product')}${h.amount ? ' · ' + esc(h.amount) : ''}${h.details ? ' — ' + esc(h.details) : ''}` : h.type === 'Crop & yield' ? `<b>${esc(cropLabel(h.crop) || h.crop || 'Crop')}</b>${h.variety ? ' · ' + esc(h.variety) : ''}${h.yield ? ` · <b>${esc(h.yield)}</b>` : ''}${h.details ? ' — ' + esc(h.details) : ''}` : `<b>${esc(h.type)}</b>${h.details ? ' — ' + esc(h.details) : ''}${h.amount ? ` · ${esc(h.amount)}` : ''}`;
  return `<div class="sec"><div class="row" style="justify-content:space-between;margin-bottom:8px"><h2 style="margin:0">Field history</h2>${boss ? `<button class="btn sm go" data-act="newHist" data-id="${esc(f.id)}">+ Add history</button>` : ''}</div>
  <p class="small muted" style="margin:0 0 8px">Past crops, yields, tillage, fertilizer, sprays and other events, back as far as you have records.</p>
  ${years.map(y => `<h3 style="font-size:20px;margin:10px 0 4px">${esc(y)}</h3><div class="list">${rows.filter(r => r.year === y).map(h => `<div class="item" style="grid-template-columns:minmax(0,1fr) auto"><div>${line(h)}${h.date ? `<div class="small muted">${fmt(h.date)}</div>` : ''}</div>${boss && h.src === 'h' ? `<button class="btn sm" data-act="editHist" data-id="${esc(f.id)}|${esc(h.id)}">Edit</button>` : ''}</div>`).join('')}</div>`).join('') || '<p class="small muted" style="margin:0">No history yet.</p>'}</div>`;
}
function histForm() {
  const f = fields.get(view.fid); if (!f) return home();
  const h = { ...(view.hid ? (f.history || []).find(x => x.id === view.hid) || {} : { year: String(+THIS_YEAR - 1), type: 'Crop & yield' }) };
  if (view.htype) h.type = view.htype;
  const crop = h.type === 'Crop & yield';
  return `<div class="title"><h2>${view.hid ? 'Edit history' : 'Add history'} — ${esc(f.name)}</h2></div>
  <form id="hform" class="sec"><div class="grid">
    <div><label for="h_year">Year</label><input id="h_year" inputmode="numeric" required value="${esc(h.year || '')}"></div>
    <div><label for="h_type">What</label><select id="h_type">${HTYPES.map(t => `<option ${t === h.type ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div><label for="h_date">Date (optional)</label><input id="h_date" type="date" value="${esc(h.date || '')}"></div>
    ${crop ? `<div><label for="h_crop">Crop</label><select id="h_crop">${Object.keys(CROPS).map(k => `<option value="${k}" ${k === h.crop ? 'selected' : ''}>${cropLabel(k)}</option>`).join('')}</select></div>
    <div><label for="h_variety">Variety / hybrid</label><input id="h_variety" value="${esc(h.variety || '')}"></div>
    <div><label for="h_yield">Yield</label><input id="h_yield" value="${esc(h.yield || '')}" placeholder="e.g. 52 bu/ac or 31 ton/ac"></div>` :
    `${h.type === 'Spray' ? `<div><label for="h_product">Product from your library</label><select id="h_product"><option value="">—</option>${productList().map(p => `<option value="${esc(p.id)}" ${p.id === h.productId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>` : ''}<div><label for="h_amount">${h.type === 'Spray' ? 'Rate / amount' : 'Product / amount (optional)'}</label><input id="h_amount" value="${esc(h.amount || '')}" placeholder="${h.type === 'Spray' ? 'e.g. 32 fl oz/ac' : 'e.g. 150 lb N, chisel plow 8 in'}"></div>`}
  </div>
  <div style="margin-top:12px"><label for="h_details">Details</label><textarea id="h_details" style="min-height:70px" placeholder="${crop ? 'Anything notable about the year' : 'What was done or what happened'}">${esc(h.details || '')}</textarea></div>
  ${crop ? '<p class="small muted">The crop also goes into the field\'s crop history for that year, unless one is already set there.</p>' : ''}
  <div class="row" style="margin-top:14px"><button class="btn go" type="submit">Save</button><button class="btn" type="submit" data-again="1">Save and add another</button><button class="btn" type="button" data-act="field" data-id="${esc(f.id)}">Cancel</button>${view.hid ? `<button class="btn warn" type="button" data-act="delHist" data-id="${esc(f.id)}|${esc(view.hid)}" style="margin-left:auto">${armed === 'H' + view.hid ? 'Tap again to delete' : 'Delete'}</button>` : ''}</div></form>`;
}
function saveHist(again) {
  const f = fields.get(view.fid); if (!f) return; const v = k => document.getElementById('h_' + k)?.value.trim() || '';
  const year = v('year'); if (!/^\d{4}$/.test(year)) { toast('Enter a 4-digit year'); return; }
  const h = { id: view.hid || uid(), year, type: v('type'), date: v('date'), details: v('details') };
  if (h.type === 'Crop & yield') Object.assign(h, { crop: v('crop'), variety: v('variety'), yield: v('yield') }); else { h.amount = v('amount'); if (h.type === 'Spray') { h.productId = v('product'); h.pname = products.get(h.productId)?.name || ''; } }
  const o = { ...f, history: [...(f.history || []).filter(x => x.id !== h.id), h] };
  if (h.type === 'Crop & yield' && !(o.years || {})[year]?.crop) o.years = { ...(o.years || {}), [year]: { ...((o.years || {})[year] || {}), crop: h.crop, variety: h.variety } };
  put('fields', o); toast('History saved');
  if (again) { go({ name: 'histForm', fid: f.id }); } else go({ name: 'field', id: f.id });
}

/* ---------- Rotation restrictions and the crop plan ---------- */
const addMonths = (d, m) => { const x = new Date(d + 'T12:00:00'), whole = Math.floor(m), days = Math.round((m - whole) * 30.4); x.setMonth(x.getMonth() + whole); x.setDate(x.getDate() + days); return x.toISOString().slice(0, 10); };
// Everything applied to a field that carries rotation restrictions: from recommendations marked applied, and from field history.
function fieldApps(f) {
  const ids = new Set(landIds(f));
  const out = [], add = (date, items, src) => items.forEach(i => { const p = products.get(i.productId); if (p?.rotation && Object.keys(p.rotation).length && date) out.push({ date, p, src }); });
  visits.forEach(v => { if (ids.has(v.fieldId) && v.mix?.items && ['applied', 'partly'].includes(v.applied?.status)) add(v.applied.date || v.date, v.mix.items, 'Recommendation ' + fmt(v.date)); });
  recs.forEach(r => (r.fieldIds || []).filter(id => ids.has(id)).forEach(id => { const a = r.applied?.[id]; if (r.mix?.items && ['applied', 'partly'].includes(a?.status)) add(a.date || r.date, r.mix.items, recTitle(r)); }));
  [...ids].map(id => fields.get(id)).filter(Boolean).flatMap(x => x.history || []).forEach(h => { if (h.type === 'Spray' && h.productId) add(h.date || `${h.year}-06-15`, [{ productId: h.productId }], 'Field history ' + h.year); });
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
// Per crop: the latest "not before" date, and why. Only restrictions still running on or after 'since'.
function restrictions(f, since = today()) {
  const by = {}, other = [];
  fieldApps(f).forEach(a => {
    Object.entries(a.p.rotation).forEach(([crop, r]) => {
      if (crop === 'other') { other.push({ text: r, p: a.p, date: a.date }); return; }
      const m = num(r.months), until = m != null ? (r.unit === 'days' ? addDays(a.date, Math.round(m)) : addMonths(a.date, m)) : null;
      if (until && until < since && !r.note) return;
      const cur = by[crop]; if (!cur || (until || '9999') > (cur.until || '')) by[crop] = { until, note: r.note, p: a.p, date: a.date, months: r.months };
    });
  });
  return { by, other: other.filter(o => addMonths(o.date, 24) >= since) };
}
const restrText = (crop, r) => `${cropLabel(crop)}: ${r.until ? 'not before ' + fmt(r.until) : ''}${r.note ? (r.until ? ' · ' : '') + r.note : ''} (${r.p.name}, applied ${fmt(r.date)})`;
function fieldRotation(f) {
  const { by, other } = restrictions(f), ks = Object.keys(by);
  if (!ks.length && !other.length) return fieldApps(f).length || isBoss() ? `<div class="sec"><h2>Rotation restrictions</h2><p class="small muted" style="margin:0">None running. Restrictions come from products marked applied on recommendations, or Spray entries in the field history, whose product has rotation restrictions filled in.</p></div>` : '';
  return `<div class="sec"><div class="row" style="justify-content:space-between;margin-bottom:6px"><h2 style="margin:0">Rotation restrictions</h2><button class="btn sm" data-act="cropPlan">Crop plan</button></div>
  <ul style="margin:0;padding-left:20px">${ks.map(k => `<li>${esc(restrText(k, by[k]))}</li>`).join('')}${other.map(o => `<li>Other crops: ${esc(o.text)} (${esc(o.p.name)}, applied ${fmt(o.date)})</li>`).join('')}</ul>
  <p class="small muted" style="margin:6px 0 0">From your product library and what was applied. Always confirm with the current label.</p></div>`;
}
// The crop plan: every field, this year's crop, next season's plan, and any restriction that clashes.
const cp = { year: '', grower: '', plant: '' };
const cpYear = () => cp.year || String(+THIS_YEAR + 1);
function cropPlanView() {
  const y = cpYear(), prev = String(+y - 1), plant = cp.plant || `${y}-05-01`, boss = isBoss();
  const fl = [...fields.values()].filter(f => isCurrent(f) && (!cp.grower || f.grower === cp.grower)).sort((a, b) => ((a.grower || '') + (a.farm || '') + a.name).localeCompare((b.grower || '') + (b.farm || '') + b.name));
  let clashes = 0;
  const rows = fl.map(f => {
    const { by, other } = restrictions(f, `${prev}-01-01`), plan = cy(f, y).crop || '', live = Object.entries(by).filter(([, r]) => !r.until || r.until > `${prev}-09-01`);
    const clash = plan && by[plan] && ((by[plan].until && by[plan].until > plant) || (!by[plan].until && by[plan].note));
    if (clash) clashes++;
    return `<tr class="${clash ? 'clash' : ''}"><td><b><a href="#" data-act="field" data-id="${esc(f.id)}">${esc(f.name)}</a></b><div class="small muted">${esc([f.grower, f.farm].filter(Boolean).join(' · '))}${f.acres ? ' · ' + esc(f.acres) + ' ac' : ''}</div></td>
      <td>${esc(cropLabel(cy(f, prev).crop) || '—')}</td>
      <td>${boss ? `<select class="cp-crop" data-id="${esc(f.id)}" aria-label="${esc(f.name)} ${y} crop"><option value="">—</option>${Object.keys(CROPS).map(k => `<option value="${k}" ${k === plan ? 'selected' : ''}>${cropLabel(k)}</option>`).join('')}</select>` : esc(cropLabel(plan) || '—')}${clash ? `<div class="small" style="color:var(--red);font-weight:700">⚠ Restricted until ${by[plan].until ? fmt(by[plan].until) : 'see note'}</div>` : ''}</td>
      <td class="small">${live.map(([k, r]) => `<div${k === plan && clash ? ' style="color:var(--red);font-weight:700"' : ''}>${esc(restrText(k, r))}</div>`).join('')}${other.map(o => `<div>Other: ${esc(o.text)} (${esc(o.p.name)})</div>`).join('') || (live.length ? '' : '<span class="muted">—</span>')}</td></tr>`;
  }).join('');
  const gs = [...new Set([...fields.values()].filter(isCurrent).map(f => f.grower).filter(Boolean))].sort();
  return `<div class="row no-print" style="margin-bottom:12px"><button class="btn" data-act="home">← Fields</button><span style="flex:1"></span><button class="btn" data-act="printRep">Print</button></div>
  <div class="row no-print" style="margin-bottom:12px">
    <select id="cp_year" style="width:auto" aria-label="Season to plan">${[THIS_YEAR, String(+THIS_YEAR + 1), String(+THIS_YEAR + 2)].map(x => `<option value="${x}" ${x === y ? 'selected' : ''}>Plan ${x}</option>`).join('')}</select>
    <select id="cp_grower" style="width:auto" aria-label="Grower"><option value="">All growers</option>${gs.map(g => `<option ${g === cp.grower ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select>
    <label class="small" style="display:flex;gap:6px;align-items:center;margin:0;color:inherit">Planting around <input id="cp_plant" type="date" value="${esc(plant)}" style="width:auto"></label></div>
  <div class="rep">${LOGO ? `<img class="replogo" src="${LOGO}" alt="Hoversten Crop Consulting">` : ''}<h2 style="font-size:34px;margin-bottom:4px">Crop plan ${y}</h2>
  <p class="muted" style="margin:0 0 12px">${esc(cp.grower || 'All growers')} · ${fl.length} fields · planting around ${fmt(plant)}${clashes ? ` · <b style="color:var(--red)">${clashes} rotation conflict${clashes === 1 ? '' : 's'}</b>` : ''}</p>
  <div class="scroll"><table class="cptab"><thead><tr><th>Field</th><th>${prev}</th><th>${y} plan</th><th>Rotation restrictions</th></tr></thead><tbody>${rows || '<tr><td colspan="4" class="muted">No fields.</td></tr>'}</tbody></table></div>
  <p class="small muted">The plan is saved as each field's ${y} crop. Restrictions come from products marked applied (on recommendations or in field history) and the rotation months in your product library. Always confirm with the current label.</p></div>`;
}

// Recommendations that include this field, for the season shown.
function fieldRecs(f) {
  const l = [...recs.values()].filter(r => (r.fieldIds || []).includes(f.id) && yearOf(r.date) === season).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  if (!l.length && !isBoss()) return '';
  return `<h2 style="font-size:26px;margin:20px 0 10px">${season} recommendations${isBoss() ? ` <button class="btn sm go" data-act="newRec" data-id="${esc(f.id)}" style="vertical-align:middle">+ Recommendation</button>` : ''}</h2>
  <div class="list">${l.map(r => `<button class="item" data-act="rec" data-id="${esc(r.id)}"><div><h3>${esc(recTitle(r))} <span class="small muted" style="font-weight:500">· ${fmt(r.date)}</span></h3><div class="small">${esc((r.mix?.name ? r.mix.name + ' — ' : '') + (r.rec || '').slice(0, 140))}</div></div></button>`).join('') || `<p class="muted">No recommendations in ${season} that aren't part of a scouting report.</p>`}</div>`;
}
function fieldMap(f, vs) {
  const el = document.getElementById('fmap'); if (!el) return;
  const m = M.makeMap(el); maps.push(m); cleanups.push(M.gpsLayer(m));
  const polys = geomOf(f), c = locOf(f), b = [];
  drawLayers(m, f);
  if (polys.length) { const pg = L.polygon(M.toLL(polys), { color: '#e6bf45', weight: 3, fillOpacity: .08, interactive: false }).addTo(m); b.push(...M.toLL(polys).flat(2)); }
  else if (c) { L.circleMarker([c.lat, c.lng], { radius: 9, color: '#fff', weight: 3, fillColor: ACOL[statusOf(f.id)], fillOpacity: 1 }).addTo(m); b.push([c.lat, c.lng]); }
  vs.forEach(v => (v.pins || []).forEach(p => { L.marker([p.lat, p.lng], { icon: M.spotIcon(p.n, ACOL[v.action || 'none'], '#fff') }).bindTooltip(esc(`${fmt(v.date)}${p.label ? ' · ' + p.label : ''}`)).on('click', () => go({ name: 'report', id: v.id })).addTo(m); b.push([p.lat, p.lng]); }));
  b.length > 1 ? m.fitBounds(b, { padding: [24, 24], maxZoom: 18 }) : m.setView(b[0], 16);
}
function chooser() {
  const areas = pending.filter(f => f.area);
  return `<div class="banner" style="border-color:var(--g2)"><b>This file has ${areas.length} boundaries — pick the one for this field.</b><div class="list" style="margin-top:8px">${areas.map((f, i) => `<button class="item" data-act="pickBoundary" data-id="${i}"><div><b>${esc(f.name)}</b> <span class="small muted">${esc(Object.values(Geo.guess(f.props)).filter(Boolean).join(' · '))}</span></div><span>${Geo.acres(f.area).toFixed(1)} ac</span></button>`).join('')}</div>
  <div class="row" style="margin-top:8px"><button class="btn sm" data-act="cancelPick">Cancel</button></div></div>`;
}
function setBoundary(fid, area, why) {
  const f = { ...fields.get(fid) }, c = Geo.centroid(area), ac = Geo.acres(area).toFixed(1);
  f.geom = JSON.stringify(area); if (c) { f.lat = c[1].toFixed(6); f.lng = c[0].toFixed(6); } f.acres = ac;
  put('fields', f); pending = null; busy = ''; armed = null; toast(`Boundary saved — ${ac} acres${why ? ' ' + why : ''}`); setTimeout(() => ensureSoils(fields.get(fid) || f), 600);
}

/* ---------- Field form ---------- */
function fieldForm() {
  const f0 = view.id ? fields.get(view.id) : { grower: filter.grower, years: { [season]: { crop: 'soybean' } } };
  const k = cy(f0), f = { ...f0, crop: k.crop, variety: k.variety, planted: k.planted };
  const gfarms = [...new Set(growerList().flatMap(g => g.farms || []))];
  const ng = view.geom ? Geo.acres(view.geom).toFixed(1) : '';
  const inp = (k, l, t = 'text', x = '', v = f[k]) => `<div><label for="f_${k}">${l}</label><input id="f_${k}" type="${t}" value="${esc(v || '')}" ${x}></div>`;
  return `<div class="title"><h2>${view.id ? 'Edit field' : 'New field'}</h2>${ng ? `<p class="muted" style="margin:0">Boundary drawn · ${ng} acres</p>` : ''}</div>
  <form id="fform" class="sec"><div class="grid">
    ${inp('name', 'Field name', 'text', 'required')}
    ${growerFarmPick('f', f.grower || '', f.farm || '')}
    <div><label for="f_crop">${season} crop</label><select id="f_crop"><option value="">—</option>${Object.entries(CROPS).map(([k, c]) => `<option value="${k}" ${k === f.crop ? 'selected' : ''}>${c.label}</option>`).join('')}${f.crop && !CROPS[f.crop] ? `<option value="${esc(f.crop)}" selected>${esc(cropLabel(f.crop))}</option>` : ''}</select></div>
    ${inp('variety', season + ' other hybrid / variety (not in the list)', 'text', '', String(k.variety || '').split(', ').filter(x => x && !fieldVarNames(k).includes(x)).join(', '))}
    <div style="grid-column:1/-1" id="fVarBox">${fieldVarBox(f.crop, k)}</div>
    ${inp('acres', 'Acres', 'number', 'step="0.1" min="0" inputmode="decimal"', ng || f.acres)}
    ${inp('planted', season + ' planting date', 'date')}
    ${view.geom ? '' : inp('lat', 'Latitude', 'text', 'inputmode="decimal" placeholder="e.g. 46.2652"') + inp('lng', 'Longitude', 'text', 'inputmode="decimal" placeholder="e.g. -96.6059"')}
  </div>
  <div style="margin-top:12px"><label for="f_legalText">Legal description (optional, replaces the automatic one: ${esc(legalLines(f0).trs || 'none yet')})</label><input id="f_legalText" value="${esc(f0.legalText || '')}" placeholder="e.g. E½ Sec 12 & W½ Sec 13, T139N R49W"></div>
  <label style="display:flex;gap:8px;align-items:center;margin-top:12px;color:inherit;font-weight:500"><input type="checkbox" id="f_current" ${f0.inactive ? '' : 'checked'}> Currently scouting this field (untick to keep it on file but off the map and lists)</label>
  <div style="margin-top:12px"><label for="f_notes">Notes (rotation, tillage, drainage tile, history)</label><textarea id="f_notes">${esc(f.notes || '')}</textarea></div>
  <div class="row" style="margin-top:14px"><button class="btn go" type="submit">Save field</button><button class="btn" type="button" data-act="${view.id ? 'field' : 'map'}" data-id="${esc(view.id || '')}">Cancel</button>
  ${view.id ? `<button class="btn warn" type="button" data-act="delField" data-id="${esc(view.id)}" style="margin-left:auto">${armed === 'f' + view.id ? 'Tap again to delete field and its visits' : 'Delete field'}</button>` : ''}</div></form>`;
}
// Field form: this season's varieties (type to find, tags to remove) and herbicide traits filled in from them.
function fieldVarBox(crop, k, fid = view.id) {
  const sel = (k.varieties || []).filter(id => varieties.has(id)), f = fields.get(fid) || {}, gid = f.growerId || growerByNameOnly(document.getElementById('f_grower')?.value)?.id;
  const used = new Map(); [...fields.values()].filter(x => gid && x.growerId === gid).forEach(x => Object.values(x.years || {}).forEach(y => (y?.varieties || []).forEach(id => used.set(id, (used.get(id) || 0) + 1))));
  const quick = [...used].sort((a, b) => b[1] - a[1]).map(([id]) => varieties.get(id)).filter(x => x && (!crop || x.crop === crop) && !sel.includes(x.id)).slice(0, 6);
  return `<label for="fv_q">${season} varieties planted</label>
  <div id="fvChips" class="row" style="margin-bottom:6px">${sel.map(id => varChip(varieties.get(id))).join('') || '<span class="small muted">None picked yet</span>'}</div>
  <div class="row"><input id="fv_q" list="fvList" placeholder="Type to find a variety, or a new name" style="flex:1 1 240px" autocomplete="off"><datalist id="fvList">${varList(crop).map(x => `<option value="${esc(varName(x))}">`).join('')}</datalist><button type="button" class="btn sm" data-act="fvAdd">Add</button></div>
  ${quick.length ? `<div class="row" style="margin-top:6px"><span class="small muted">This grower's varieties:</span>${quick.map(x => `<button type="button" class="btn sm" data-act="fvQuick" data-id="${esc(x.id)}">+ ${esc(varName(x))}</button>`).join('')}</div>` : ''}
  <div id="fvTraits" data-manual="${k.traitsManual ? '1' : ''}" data-crop="${esc(crop || '')}" style="margin-top:10px">${fvTraitsHtml(crop, sel, k.traits || [], !!k.traitsManual)}</div>`;
}
const varChip = x => x ? `<span class="vchip" data-id="${esc(x.id)}">${esc(varName(x))}${(x.traits || []).length ? ` <span class="small">(${esc(x.traits.join(', '))})</span>` : ''}<button type="button" data-act="fvDel" data-id="${esc(x.id)}" aria-label="Remove ${esc(varName(x))}">×</button></span>` : '';
const growerByNameOnly = n => n ? [...growerRecs.values()].find(g => (g.name || '').toLowerCase() === n.trim().toLowerCase()) : null;
const autoTraits = sel => [...new Set(sel.map(id => varieties.get(id)).filter(Boolean).flatMap(x => x.traits || []))];
function fvTraitsHtml(crop, sel, have, manual) {
  const auto = autoTraits(sel);
  if (sel.length && !manual) return `<label>${season} herbicide traits</label><div class="row">${auto.length ? `<b class="trait" style="margin:0">${esc(auto.join(' · '))}</b>` : '<span class="small muted">The picked varieties have no herbicide traits listed</span>'}<span class="small muted">from the varieties</span><button type="button" class="btn sm" data-act="fvManual">Change</button></div>`;
  const cur = manual ? have : have.length ? have : auto;
  return `<label>${season} herbicide traits${sel.length ? ' (set by hand)' : ''}</label><div class="row">${traitBoxes('f-trait', traitsForCrop(crop, cur), cur)}${sel.length ? '<button type="button" class="btn sm" data-act="fvAuto">Use the varieties\' traits</button>' : ''}</div>`;
}
const fvSel = () => [...document.querySelectorAll('#fvChips .vchip')].map(c => c.dataset.id);
function fvRefresh() {
  const t = document.getElementById('fvTraits'); if (!t) return; const sel = fvSel(), manual = t.dataset.manual === '1', have = [...document.querySelectorAll('.f-trait:checked')].map(c => c.value);
  t.innerHTML = fvTraitsHtml(t.dataset.crop, sel, have, manual);
  const ch = document.getElementById('fvChips'); if (ch && !sel.length) ch.innerHTML = '<span class="small muted">None picked yet</span>';
}
function fvAddVar(x) { const ch = document.getElementById('fvChips'); if (!ch || !x || fvSel().includes(x.id)) return; if (!fvSel().length) ch.innerHTML = ''; ch.insertAdjacentHTML('beforeend', varChip(x)); document.querySelector(`[data-act=fvQuick][data-id="${x.id}"]`)?.remove(); fvRefresh(); }
function fvAddTyped() {
  const q = document.getElementById('fv_q'), v = q?.value.trim(); if (!v) return; const crop = document.getElementById('fvTraits')?.dataset.crop || '';
  let x = [...varieties.values()].find(y => varName(y).toLowerCase() === v.toLowerCase() || (y.name || '').toLowerCase() === v.toLowerCase());
  if (!x) { if (!isBoss()) { toast('Pick a variety from the list'); return; } x = { id: uid(), name: v, company: '', crop, traits: [] }; put('varieties', x); toast(`Added "${v}" to the variety list. Fill in its traits there later.`); }
  q.value = ''; fvAddVar(x);
}
function saveField() {
  const g = k => document.getElementById('f_' + k)?.value.trim() ?? '';
  const base = view.id ? fields.get(view.id) : { id: uid(), created: today() };
  const years = { ...(base.years || (base.crop ? { [legacyYear(base)]: { crop: base.crop, variety: base.variety || '', planted: base.planted || '' } } : {})) };
  const vids = fvSel(), vs = vids.map(id => varieties.get(id)).filter(Boolean), manual = !vids.length || document.getElementById('fvTraits')?.dataset.manual === '1';
  years[season] = { ...(years[season] || {}), crop: g('crop'), variety: [...new Set([...vs.map(varName), ...g('variety').split(',').map(x => x.trim()).filter(Boolean)])].join(', '), varieties: vids, planted: g('planted'), traits: manual ? [...document.querySelectorAll('.f-trait:checked')].map(c => c.value) : autoTraits(vids), traitsManual: !!vids.length && manual };
  const gr = growerByName(g('grower')), farm = g('farm');
  if (gr && farm && !(gr.farms || []).includes(farm)) put('growers', { ...gr, farms: [...(gr.farms || []), farm] });
  const o = { ...base, name: g('name'), grower: gr?.name || '', growerId: gr?.id || '', farm, years, acres: g('acres'), notes: g('notes') };
  delete o.crop; delete o.variety; delete o.planted;
  if (document.getElementById('f_current')?.checked === false) o.inactive = true; else delete o.inactive;
  o.legalText = g('legalText'); if (!o.legalText) delete o.legalText;
  if (base.growerId !== o.growerId) fieldVisits(o.id).forEach(v => put('visits', isBoss() ? { ...v, growerId: o.growerId } : { ...v, growerId: o.growerId, shared: false, review: 'pending' }));
  if (!view.geom) { o.lat = g('lat'); o.lng = g('lng'); }
  if (view.drove) o.bdrv = { ...(o.bdrv || {}), last: today() };
  if (view.geom) { const c = Geo.centroid(view.geom); o.geom = JSON.stringify(view.geom); o.lat = c[1].toFixed(6); o.lng = c[0].toFixed(6); }
  if (!o.name) { toast('Give the field a name'); return; }
  put('fields', o); toast('Field saved'); go({ name: 'field', id: o.id });
}

/* ---------- Visit form ---------- */
function visitForm() {
  if (!fields.size) return `<div class="empty"><h2>Add a field first</h2><p class="muted">Scouting visits are filed under a field.</p><button class="btn go" data-act="mNewField">Draw a field on the map</button></div>`;
  if (!draft) {
    const old = view.vid ? visits.get(view.vid) : null;
    draft = old ? JSON.parse(JSON.stringify(old)) : { id: uid(), fieldId: view.id || nearestField() || filter.lastField || [...fields.keys()][0], date: today(), obs: [{ cat: 'Insect', sev: 'None' }], photos: [], pins: [], action: 'none' };
    draft.pins = draft.pins || []; draft.photos = draft.photos || [];
    // Neighbors: older visits kept one per side; carry crops and places over from the last visit this season.
    if (!Array.isArray(draft.nb)) {
      if (draft.nbrs && Object.keys(draft.nbrs).length) draft.nb = nbList(draft).map(x => ({ ...x, id: uid() }));
      else draft.nb = carryNb(draft);
      delete draft.nbrs;
    }
    draft.nb = nbList(draft);  // any place saved far from this field goes back beside it
  }
  const d = draft, f = fields.get(d.fieldId) || {}, crop = cropOf(f, yearOf(d.date)) || 'other', st = (CROPS[crop] || CROPS.other).stages;
  after = bindVisit;
  const opts = [...fields.values()].filter(x => isCurrent(x) || x.id === d.fieldId).sort((a, b) => ((a.grower || '') + a.name).localeCompare((b.grower || '') + b.name));
  const wo = watchOuts(d.fieldId);
  return `<div class="title"><h2>${view.vid ? 'Edit visit' : 'Scouting visit'}</h2></div>${wo.length ? `<div class="banner" style="border-color:var(--red)"><b>Watch-outs for ${esc(f.name || 'this field')}:</b><ul style="margin:6px 0 0;padding-left:20px">${wo.map(n => `<li>${esc(n.text)}</li>`).join('')}</ul></div>` : ''}<form id="vform">
  <div class="sec"><div class="grid">
    <div><label for="v_field">Field</label><select id="v_field">${opts.map(x => `<option value="${esc(x.id)}" ${x.id === d.fieldId ? 'selected' : ''}>${esc(x.name)}${x.grower ? ' — ' + esc(x.grower) : ''}</option>`).join('')}</select></div>
    <div><label for="v_date">Date</label><input id="v_date" type="date" value="${esc(d.date)}"></div>
    <div><label for="v_stage">Growth stage</label>${st.length ? `<select id="v_stage"><option value="">—</option>${st.map(s => `<option ${s === d.stage ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>` : `<input id="v_stage" value="${esc(d.stage || '')}">`}</div>
    ${scoutField(d)}
    <div style="grid-column:1/-1"><label for="v_cond">Weather</label><div class="row"><input id="v_cond" placeholder="e.g. 78°F, sunny, light SW wind" value="${esc(d.cond || '')}" style="flex:1 1 260px"><button type="button" class="btn sm" data-act="wxFill">${busy === 'wx' ? 'Getting weather…' : '☁ Fill from NWS'}</button></div></div>
  </div>
  ${f.id ? `<div class="vcrop"><b>${esc(cropLabel(crop) || 'No crop set')}</b>${cy(f, yearOf(d.date)).variety ? ` · ${esc(cy(f, yearOf(d.date)).variety)}` : ''}${traitTag(f, yearOf(d.date))}${f.acres ? ` <span class="muted">· ${esc(f.acres)} ac</span>` : ''}</div>` : ''}</div>
  ${standForm(d, f, crop)}
  <div class="sec"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Observations</h2><button class="btn sm" type="button" data-act="addObs">+ Add observation</button></div><div class="row no-print" style="margin:8px 0 4px"><span class="small muted">NDSU guides:</span>${guideLinks(3)}</div><div id="obsList">${d.obs.map((o, i) => obsRow(o, i, crop)).join('')}</div></div>
  ${condForm(d.conds || {})}
  <div class="sec"><div class="row" style="justify-content:space-between;margin-bottom:8px"><h2 style="margin:0">Trouble spots</h2><div class="row"><button class="btn sm gold" type="button" data-act="pinHere">📍 Pin where I'm standing</button>${fileBtn('wfile', 'Import GPS points', 'btn sm')}</div></div>
    <div id="vmap" class="lmap"></div><p class="small muted" style="margin:6px 0 0">Tap the map to drop a numbered spot, or pin your GPS position. Drag a spot to move it.</p>
    <div id="pinList"></div><datalist id="obsIssues"></datalist></div>
  <div class="sec"><h2>Surrounding fields</h2><p class="small muted" style="margin:0 0 8px">What's around this field, for spray planning with the wind. Tap the map where a neighboring field is and type its crop; the side (N, NE, E…) fills in by itself. Add as many on one side as there are. Drag a label to move it. Crops carry over from your last visit this season. Comments stay internal (left off grower and printed reports)${isBoss() ? "; tick Journal to also save one to this field's journal" : ''}.</p>
    <div id="nmap" class="lmap" style="height:360px"></div>
    <div class="row" style="margin:8px 0 2px"><span class="small muted">Or add by side:</span>${DIR8.map(([k, l]) => `<button type="button" class="btn sm" data-act="nbAdd" data-id="${k}" aria-label="Add a field to the ${l.toLowerCase()}">+ ${k}</button>`).join('')}</div>
    <datalist id="aroundList">${AROUND.map(c => `<option value="${esc(c)}">`).join('')}</datalist>
    <div id="nbRows"></div></div>
  <div class="sec"><h2>Photos</h2>${fileBtn('v_photo', '📷 Add photos')}<span id="upmsg" class="small muted"></span>
    <div class="thumbs" id="thumbs">${d.photos.map(thumb).join('')}</div></div>
  <div class="sec"><h2>${isBoss() ? 'Recommendation' : 'Status and follow-up'}</h2><div class="grid" style="margin-bottom:10px">
      <div><label for="v_action">Status</label><select id="v_action">${Object.entries(ACT).map(([k, l]) => `<option value="${k}" ${k === d.action ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div><label for="v_follow">Re-scout / follow-up by</label><input id="v_follow" type="date" value="${esc(d.followUp || '')}"></div></div>
    <div class="row small" style="margin-bottom:10px">Quick follow-up: ${[3, 5, 7, 14].map(n => `<button type="button" class="btn sm" data-act="fu" data-id="${n}">+${n} days</button>`).join('')}</div>
    ${!isBoss() ? '<p class="small muted" style="margin:0">Recommendations for the grower are added by Hoversten Crop Consulting when they review this report.</p>' : ''}
    ${isBoss() ? `<div class="row no-print" style="margin:0 0 10px"><span class="small muted">NDSU guides:</span>${guideLinks(4)}</div>` : ''}
    ${!isBoss() ? '' : mixes.size ? `<label for="v_mix">Use a tank mix</label><select id="v_mix"><option value="">${d.mix ? 'Replace with another tank mix…' : 'Pick a tank mix…'}</option>${mixOptions(crop, f)}</select>` : isBoss() ? '<p class="small muted" style="margin:0 0 8px">Set up tank mixes under <b>Products</b> to add one here in two taps.</p>' : ''}
    ${isBoss() && productList().length ? `<label for="v_addprod" style="margin-top:8px">${d.mix ? 'Add a product' : 'Or add products one at a time'}</label><select id="v_addprod"><option value="">+ Add a product…</option>${prodOptions()}</select>` : ''}
    ${isBoss() && d.mix ? visitMixTable(d, f, { fl: f?.id ? [f] : [], date: d.date || today(), skipOf: () => 'visit:' + d.id, nbOf: () => nbList(d) }) : ''}
    ${isBoss() ? `<label for="v_rec" style="margin-top:10px">Recommendation for the grower</label><textarea id="v_rec" placeholder="What you recommend, product and rate if applicable, timing, and what to watch for">${esc(d.rec || '')}</textarea>` : ''}
    <label for="v_notes" style="margin-top:10px">Internal notes (not in grower report)</label><textarea id="v_notes" style="min-height:60px">${esc(d.notes || '')}</textarea></div>
  ${!isBoss() ? '' : (() => { const jn = d.journalNoteId ? notes.get(d.journalNoteId) : null; return `<div class="sec"><div class="row" style="justify-content:space-between;margin-bottom:6px"><h2 style="margin:0">Field journal</h2><button class="btn sm" type="button" data-act="obsToJournal">Use today's observations</button></div>
    <p class="small muted" style="margin:0 0 8px">Anything worth remembering about this field beyond this season. Saved to the field's journal with the visit.</p>
    <textarea id="v_journal" style="min-height:70px" placeholder="e.g. Waterhemp escapes again on the west headland; consider a layered residual next year">${esc(jn?.text || '')}</textarea>
    <label style="display:flex;gap:8px;align-items:center;margin-top:8px;color:inherit;font-weight:500"><input type="checkbox" id="v_jwatch" ${jn?.watch ? 'checked' : ''}> Watch-out (keep at the top of the field's journal)</label></div>`; })()}
  <div class="row"><button class="btn go" type="submit">Save visit</button><button class="btn" type="button" data-act="${view.vid ? 'report' : 'back'}" data-id="${esc(view.vid || '')}">Cancel</button></div></form>`;
}
const thumb = p => `<figure><img data-photo="${esc(p)}" alt="Scouting photo"><button type="button" data-act="rmPhoto" data-id="${esc(p)}" aria-label="Remove photo">×</button></figure>`;
function nearestField() {
  const p = M.gps.pos; if (!p) return null;
  let best = null, bd = 1500;
  for (const f of fields.values()) { const c = locOf(f); if (!c) continue; const dd = M.dist([c.lng, c.lat], [p.lng, p.lat]); if (dd < bd) { bd = dd; best = f.id; } }
  return best;
}
function obsRow(o, i, crop) {
  return `<div class="obs" data-i="${i}"><div><label>Type</label><select class="o-cat">${CATS.map(c => `<option ${c === o.cat ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
    <div class="issue"><label>Issue</label><input class="o-issue" list="dl${i}" value="${esc(o.issue || '')}" placeholder="Start typing or pick"><datalist id="dl${i}">${sugg(crop, o.cat).map(s => `<option value="${esc(s)}">`).join('')}</datalist></div>
    <div><label>Severity</label><select class="o-sev">${SEV.map(s => `<option ${s === o.sev ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
    <div><label>Count / % / measure</label><input class="o-meas" value="${esc(o.meas || '')}" placeholder="e.g. 250 aphids/plant"></div>
    <div><label class="chk"><input type="checkbox" class="o-thr" ${o.thr ? 'checked' : ''}> At threshold</label></div>
    <div class="note"><input class="o-note" value="${esc(o.note || '')}" placeholder="Where in the field, pattern, notes" aria-label="Observation notes"></div>
    <div class="note" style="text-align:right"><button type="button" class="btn sm warn" data-act="rmObs" data-id="${i}">Remove</button></div></div>`;
}
function readPins() { document.querySelectorAll('.pinrow').forEach(r => { const p = draft.pins.find(x => x.n === +r.dataset.n); if (p) p.label = r.querySelector('.p-label').value.trim(); }); }
function readVisit() {
  const g = id => document.getElementById(id)?.value.trim() ?? '';
  const sd = readStand(); if (sd) { const c = standCalc(sd); if (c.n) { draft.stands = sd; if (c.avg != null) draft.stand = String(Math.round(c.avg)); } else if (draft.stands) { const had = standCalc(draft.stands).n; delete draft.stands; if (had) draft.stand = ''; } }
  Object.assign(draft, { fieldId: g('v_field'), date: g('v_date'), stage: g('v_stage'), scout: isBoss() ? g('v_scout') : (view.vid && draft.scout ? draft.scout : myName()),  cond: g('v_cond'), action: g('v_action'), followUp: g('v_follow'), notes: g('v_notes') });
  if (document.getElementById('v_rec')) draft.rec = g('v_rec');  // scouts don't have this box: their saves leave the recommendation alone
  draft.obs = [...document.querySelectorAll('.obs')].map(r => ({ cat: r.querySelector('.o-cat').value, issue: r.querySelector('.o-issue').value.trim(), sev: r.querySelector('.o-sev').value, meas: r.querySelector('.o-meas').value.trim(), thr: r.querySelector('.o-thr').checked, note: r.querySelector('.o-note').value.trim() }));
  readPins();
  draft.conds = readConds();
  readNb();
  // Changing a rate here also updates the recommendation wording, unless it was rewritten by hand.
  const before = draft.mix ? mixWording(draft.mix) : null;
  readMixBox(draft);
  if (before && (draft.rec || '').trim() === before) draft.rec = mixWording(draft.mix);
}
let vmap = null, pinLayer = null;
function bindVisit() {
  document.getElementById('v_field').onchange = () => {
    readVisit(); draft.stage = '';
    const f = fields.get(draft.fieldId) || {}, mine = (draft.nb || []).filter(x => !x.carried || x.note), seen = {};
    mine.forEach(x => { const k = seen[x.dir] = (seen[x.dir] ?? -1) + 1; Object.assign(x, spotFor(f, x.dir, k)); delete x.carried; });
    draft.nb = [...carryNb(draft).filter(c => !mine.some(m => m.dir === c.dir && m.crop === c.crop)), ...mine];
    render();
  };
  document.getElementById('obsList').addEventListener('change', e => {
    if (e.target.classList.contains('o-issue')) pinRows();
    if (!e.target.classList.contains('o-cat')) return;
    const r = e.target.closest('.obs'), crop = (cropOf(fields.get(draft.fieldId), yearOf(draft.date)) || 'other');
    r.querySelector('datalist').innerHTML = sugg(crop, e.target.value).map(s => `<option value="${esc(s)}">`).join('');
  });
  M.gps.start(); cleanups.push(() => { if (view.name !== 'visitForm' && !mapState.locate) M.gps.stop(); });
  const f = fields.get(draft.fieldId) || {}, polys = geomOf(f), c = locOf(f);
  vmap = M.makeMap(document.getElementById('vmap')); maps.push(vmap); cleanups.push(M.gpsLayer(vmap), () => { vmap = null; });
  if (polys.length) { L.polygon(M.toLL(polys), { color: '#e6bf45', weight: 3, fillOpacity: .06, interactive: false }).addTo(vmap); vmap.fitBounds(M.toLL(polys).flat(2), { padding: [20, 20] }); }
  else if (draft.pins.length) vmap.fitBounds(draft.pins.map(p => [p.lat, p.lng]), { padding: [40, 40], maxZoom: 17 });
  else if (c) vmap.setView([c.lat, c.lng], 16);
  else if (M.gps.pos) vmap.setView([M.gps.pos.lat, M.gps.pos.lng], 17);
  else vmap.setView([CFG.startView.lat, CFG.startView.lng], CFG.startView.zoom);
  pinLayer = L.layerGroup().addTo(vmap);
  vmap.on('click', e => addPin(e.latlng.lat, e.latlng.lng, ''));
  drawPins();
  const nel = document.getElementById('nmap');
  if (nel) {
    nmap = M.makeMap(nel); maps.push(nmap); cleanups.push(() => { nmap = null; nbLayer = null; });
    if (polys.length) L.polygon(M.toLL(polys), { color: '#e6bf45', weight: 3, fillOpacity: .06, interactive: false }).addTo(nmap);
    nbLayer = L.layerGroup().addTo(nmap);
    const fr = fieldFrame(f);
    if (fr) nmap.fitBounds([...M.toLL(polys).flat(2), ...['NE', 'SW', 'NW', 'SE'].map(k => { const q = spotFor(f, k); return [q.lat, q.lng]; }), ...draft.nb.filter(x => x.lat != null).map(x => [x.lat, x.lng])], { padding: [10, 10] });
    else if (M.gps.pos) nmap.setView([M.gps.pos.lat, M.gps.pos.lng], 15);
    else nmap.setView([CFG.startView.lat, CFG.startView.lng], CFG.startView.zoom);
    nmap.on('click', e => { const f = fields.get(draft.fieldId) || {}; if (!nearField(f, e.latlng.lat, e.latlng.lng)) { toast('That spot is far from this field — tap next to it'); return; } addNb(dirAt(f, e.latlng.lat, e.latlng.lng), e.latlng.lat, e.latlng.lng); });
    const box = document.getElementById('nbRows');
    box.addEventListener('change', e => {
      const r = e.target.closest('[data-nid]'); if (!r) return; readNb();
      if (e.target.classList.contains('n-dir')) { const x = draft.nb.find(n => n.id === r.dataset.nid); if (x) Object.assign(x, spotFor(fields.get(draft.fieldId) || {}, x.dir, draft.nb.filter(n => n.dir === x.dir && n !== x).length)); }
      drawNbMarkers();
    });
    box.addEventListener('input', e => { if (e.target.classList.contains('n-crop') || e.target.classList.contains('n-note')) { readNb(); drawNbMarkers(); } });
  }
  drawNbMarkers(); nbRows();
}
/* ---------- surrounding fields on the visit form ---------- */
let nmap = null, nbLayer = null;
function readNb() {
  if (!draft?.nb) return;
  document.querySelectorAll('#nbRows [data-nid]').forEach(r => { const x = draft.nb.find(n => n.id === r.dataset.nid); if (!x) return;
    const nv = { dir: r.querySelector('.n-dir').value, crop: r.querySelector('.n-crop').value.trim(), note: r.querySelector('.n-note').value.trim(), j: !!r.querySelector('.n-j')?.checked };
    if (x.carried && (nv.crop !== x.crop || nv.dir !== x.dir || nv.note)) delete x.carried; Object.assign(x, nv); });
}
function nbRows() {
  const el = document.getElementById('nbRows'); if (!el) return;
  el.innerHTML = nbSorted(draft.nb).map(x => `<div class="nbr" data-nid="${esc(x.id)}">
      <select class="n-dir" aria-label="Side">${DIR8.map(([k, l]) => `<option value="${k}" ${k === x.dir ? 'selected' : ''}>${k} · ${l}</option>`).join('')}</select>
      <input class="n-crop" list="aroundList" value="${esc(x.crop || '')}" placeholder="Crop or land use" aria-label="${dirName(x.dir)} crop">
      <input class="n-note" value="${esc(x.note || '')}" placeholder="Comment, e.g. Cercospora heavy" aria-label="${dirName(x.dir)} comment">
      ${isBoss() ? `<label class="chk"><input type="checkbox" class="n-j" ${x.j ? 'checked' : ''}> Journal</label>` : '<span></span>'}
      <button type="button" class="btn sm warn" data-act="nbDel" data-id="${esc(x.id)}" aria-label="Remove">×</button></div>`).join('') || '<p class="small muted" style="margin:6px 0 0">No neighboring fields yet.</p>';
}
function drawNbMarkers() {
  if (!nbLayer) return; nbLayer.clearLayers();
  const f = fields.get(draft.fieldId) || {};
  draft.nb.filter(x => x.lat != null).forEach(x => L.marker([x.lat, x.lng], { icon: nbIcon(x, true, true), draggable: true })
    .on('dragend', e => { readNb(); const q = e.target.getLatLng(); x.lat = +q.lat.toFixed(6); x.lng = +q.lng.toFixed(6); x.dir = dirAt(f, x.lat, x.lng); nbRows(); drawNbMarkers(); }).addTo(nbLayer));
}
function addNb(dir, lat, lng) {
  readNb();
  const f = fields.get(draft.fieldId) || {}, x = { id: uid(), dir, crop: '', note: '', ...(lat != null ? { lat: +(+lat).toFixed(6), lng: +(+lng).toFixed(6) } : spotFor(f, dir, draft.nb.filter(n => n.dir === dir).length)) };
  draft.nb.push(x); drawNbMarkers(); nbRows();
  document.querySelector(`[data-nid="${x.id}"] .n-crop`)?.focus({ preventScroll: true });
}
function drawPins() {
  if (!pinLayer) return; pinLayer.clearLayers();
  draft.pins.forEach(p => L.marker([p.lat, p.lng], { icon: M.spotIcon(p.n), draggable: true }).on('dragend', e => { const q = e.target.getLatLng(); p.lat = +q.lat.toFixed(6); p.lng = +q.lng.toFixed(6); pinRows(); }).addTo(pinLayer));
  pinRows();
}
function pinRows() {
  readPins();
  const issues = [...document.querySelectorAll('.o-issue')].map(i => i.value.trim()).filter(Boolean);
  const dl = document.getElementById('obsIssues'); if (dl) dl.innerHTML = issues.map(s => `<option value="${esc(s)}">`).join('');
  const el = document.getElementById('pinList'); if (!el) return;
  el.innerHTML = draft.pins.map(p => `<div class="pinrow" data-n="${p.n}"><b>${p.n}</b><input class="p-label" list="obsIssues" value="${esc(p.label || '')}" placeholder="What's here — e.g. Waterhemp patch, wet spot" aria-label="Spot ${p.n} note">
    <a class="small co" href="${gmap(p.lat, p.lng)}" target="_blank" rel="noopener">${(+p.lat).toFixed(5)}, ${(+p.lng).toFixed(5)}${p.acc ? ` ±${Math.round(p.acc)} m` : ''}</a><button type="button" class="btn sm warn" data-act="rmPin" data-id="${p.n}" aria-label="Remove spot ${p.n}">×</button></div>`).join('');
}
function addPin(lat, lng, label, acc) {
  readPins(); const n = draft.pins.reduce((m, p) => Math.max(m, p.n), 0) + 1;
  draft.pins.push({ n, lat: +(+lat).toFixed(6), lng: +(+lng).toFixed(6), label, ...(acc ? { acc: Math.round(acc) } : {}) }); drawPins();
  if (!label) document.querySelector(`.pinrow[data-n="${n}"] .p-label`)?.focus({ preventScroll: true });
}
async function shrink(file, max = 1600) {
  const bmp = await createImageBitmap(file);
  for (const [w, q] of [[max, .82], [1280, .75], [1024, .7], [800, .65]]) {
    const s = Math.min(1, w / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
    c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/jpeg', q); if (url.length < 850000) return url;
  }
  throw new Error('Photo too large');
}
async function addPhotos(files) {
  const msg = document.getElementById('upmsg');
  for (const [k, file] of files.entries()) {
    if (msg) msg.textContent = ` Saving ${k + 1} of ${files.length}…`;
    try { const data = await shrink(file), id = uid(); await store.putPhoto({ id, data, visitId: draft.id, created: new Date().toISOString() }); photoCache.set(id, data); draft.photos.push(id); document.getElementById('thumbs')?.insertAdjacentHTML('beforeend', thumb(id)); hydratePhotos(); }
    catch (e) { toast(e?.message || 'Could not add that photo'); }
  }
  if (msg) msg.textContent = '';
}
async function photoData(id) { if (photoCache.has(id)) return photoCache.get(id); const p = await store.getPhoto(id); const d = p?.data || ''; if (d) photoCache.set(id, d); return d; }
function hydratePhotos() { document.querySelectorAll('img[data-photo]:not([src])').forEach(async img => { const d = await photoData(img.dataset.photo); if (d && d.startsWith('data:image/')) img.src = d; else img.alt = 'Photo not synced yet'; }); }
function saveVisit() {
  readVisit();
  if (!fields.get(draft.fieldId)) { toast('Pick a field'); return; }
  draft.obs = draft.obs.filter(o => o.issue || o.meas || o.note);
  draft.nb = (draft.nb || []).filter(x => x.crop || x.note).map(({ carried, ...x }) => x);
  draft.updated = new Date().toISOString(); draft.growerId = fields.get(draft.fieldId)?.growerId || '';
  filter.lastField = draft.fieldId;
  // The visit's journal box becomes (or updates) a note in that field's journal, linked back to this visit.
  const boss = isBoss(), jt = boss ? (document.getElementById('v_journal')?.value || '').trim() : '', jw = !!document.getElementById('v_jwatch')?.checked;
  const jn = draft.journalNoteId ? notes.get(draft.journalNoteId) : null;
  // Scouts' reports wait for the owner's approval; editing one takes it back from the grower until it's approved again.
  if (!boss && store.mode === 'cloud') { const wasShared = draft.shared; draft.shared = false; draft.review = 'pending'; draft.submittedBy = user?.email || ''; draft.submitted = new Date().toISOString(); if (wasShared) toast('This report goes back for approval before the grower sees the changes'); }
  if (!boss) {} else if (jt) {
    const n = { ...(jn || { id: uid(), kind: 'field', created: new Date().toISOString(), by: draft.scout || user?.email || '' }), fieldId: draft.fieldId, growerId: draft.growerId, visitId: draft.id, text: jt, watch: jw, date: draft.date, season: yearOf(draft.date), updated: new Date().toISOString() };
    put('notes', n); draft.journalNoteId = n.id;
  } else if (jn) { del('notes', jn.id); delete draft.journalNoteId; }
  // Ticked neighbor comments go to the field journal as one note linked to this visit.
  const nj = !boss ? [] : nbSorted((draft.nb || []).filter(x => x.j && x.note)).map(x => `${dirName(x.dir)}${x.crop ? ' (' + x.crop + ')' : ''}: ${x.note}`);
  const old = draft.nbrNoteId ? notes.get(draft.nbrNoteId) : null;
  if (!boss) {} else if (nj.length) { const n = { ...(old || { id: uid(), kind: 'field', created: new Date().toISOString(), by: draft.scout || user?.email || '' }), fieldId: draft.fieldId, growerId: draft.growerId, visitId: draft.id, title: 'Neighboring fields', text: 'Neighboring fields — ' + nj.join('; '), date: draft.date, season: yearOf(draft.date), updated: new Date().toISOString() }; put('notes', n); draft.nbrNoteId = n.id; }
  else if (old) { del('notes', old.id); delete draft.nbrNoteId; }
  const v = draft; put('visits', v); toast(!boss && store.mode === 'cloud' ? 'Visit saved · sent to Hoversten Crop Consulting for approval' : jt || nj.length ? 'Visit saved · note added to the field journal' : v.shared ? 'Visit saved · the grower sees the update' : 'Visit saved'); go({ name: 'report', id: v.id });
}

/* ---------- Report ---------- */
/* ---------- neighboring fields: where they lie around a field ---------- */
const KYm = 110540, KXm = lat => 111320 * Math.cos(lat * Math.PI / 180);
function fieldFrame(f) {
  const polys = geomOf(f); let w, s, e, n;
  if (polys.length) [w, s, e, n] = M.bboxOf(polys);
  else { const c = locOf(f); if (!c) return null; [w, s, e, n] = [c.lng - .002, c.lat - .0014, c.lng + .002, c.lat + .0014]; }
  const cy = (s + n) / 2, kx = KXm(cy);
  return { cx: (w + e) / 2, cy, kx, hw: (e - w) / 2 * kx, hh: (n - s) / 2 * KYm };
}
// Which of the 8 sides a spot lies on, seen from the middle of the field.
function dirAt(f, lat, lng) {
  const F = fieldFrame(f); if (!F) return 'N';
  const b = (Math.atan2((lng - F.cx) * F.kx, (lat - F.cy) * KYm) * 180 / Math.PI + 360) % 360;
  return DIR8[Math.round(b / 45) % 8][0];
}
// A sensible spot for the k-th neighbor on a side, just outside the field.
function spotFor(f, dir, k = 0) {
  const F = fieldFrame(f); if (!F) return {};
  const [, , dx, dy] = DIR8.find(d => d[0] === dir) || DIR8[0], gap = Math.max(90, .45 * Math.max(F.hw, F.hh)), s = k ? (k % 2 ? 1 : -1) * Math.ceil(k / 2) : 0;
  let x = dx * (F.hw + gap), y = dy * (F.hh + gap);
  if (!dx) x += s * Math.max(160, .6 * F.hw); else if (!dy) y += s * Math.max(110, .45 * F.hh); else { x += dx * Math.abs(s) * gap * .8; y += dy * Math.abs(s) * gap * .8; }
  return { lat: +(F.cy + y / KYm).toFixed(6), lng: +(F.cx + x / F.kx).toFixed(6) };
}
// Crops and places of the neighbors from the last visit to this field this season (marked so they can be swapped if the field changes).
function carryNb(d) {
  const prev = fieldVisits(d.fieldId, yearOf(d.date)).find(v => v.id !== d.id && nbList(v).some(x => x.crop));
  return prev ? nbList(prev).filter(x => x.crop).map(x => ({ id: uid(), dir: x.dir, crop: x.crop, note: '', lat: x.lat, lng: x.lng, carried: true })) : [];
}
// Is a spot close enough to the field to be one of its neighbors? (within about 1.5 miles, more for big fields)
function nearField(f, lat, lng) {
  const F = fieldFrame(f); if (!F || lat == null) return true;
  const lim = Math.max(2500, 3 * Math.max(F.hw, F.hh));
  return Math.abs((lng - F.cx) * F.kx) <= F.hw + lim && Math.abs((lat - F.cy) * KYm) <= F.hh + lim;
}
// A visit's neighboring fields as a list, each with a place on the map. Older visits kept one per side (N, E, S, W).
function nbList(v) {
  const f = fields.get(v.fieldId) || {};
  const list = Array.isArray(v.nb) ? v.nb.map(x => ({ ...x })) : DIR8.filter(([k]) => v.nbrs?.[k] && (v.nbrs[k].crop || v.nbrs[k].note)).map(([k]) => ({ id: 'old' + k, dir: k, crop: v.nbrs[k].crop || '', note: v.nbrs[k].note || '', j: !!v.nbrs[k].j }));
  const seen = {};
  list.forEach(x => { const k = seen[x.dir] = (seen[x.dir] ?? -1) + 1; if (x.lat == null || !nearField(f, x.lat, x.lng)) Object.assign(x, spotFor(f, x.dir, k)); });
  return list;
}
const nbSorted = list => [...list].sort((a, b) => DIR8.findIndex(d => d[0] === a.dir) - DIR8.findIndex(d => d[0] === b.dir));
const nbIcon = (x, showNote, editing, lvl) => L.divIcon({ className: 'nbr-lbl' + (editing ? ' edit' : '') + (lvl ? ' d-' + lvl : ''), html: `<span><b>${esc(x.crop || (editing ? 'Crop?' : '—'))}</b>${showNote && x.note ? `<i>${esc(x.note)}</i>` : ''}</span>`, iconSize: [0, 0] });

/* ---------- Traits by crop, tolerance by active ingredient, and the variety library ---------- */
const CROP_TRAITS = { corn: ['Conventional', 'Roundup Ready', 'LibertyLink', 'Enlist corn'], soybean: ['Conventional', 'Roundup Ready', 'LibertyLink', 'Enlist E3', 'Xtend', 'XtendFlex', 'STS'], sugarbeet: ['Conventional', 'Roundup Ready'], wheat: ['Conventional', 'Clearfield', 'CoAXium'], sunflower: ['Conventional', 'Clearfield', 'ExpressSun'], canola: ['Conventional', 'Roundup Ready', 'LibertyLink', 'Clearfield'], drybean: ['Conventional'] };
const traitsForCrop = (c, have = []) => [...new Set([...(CROP_TRAITS[c] || TRAITS), ...have])];
const TOL = { gly: 'Glyphosate', glu: 'Glufosinate', '24d': '2,4-D', dic: 'Dicamba', imi: 'Imidazolinone (Clearfield)', su: 'Sulfonylurea (STS, ExpressSun)', fop: 'Quizalofop / FOPs (Enlist corn, CoAXium)' };
const TRAIT_TOL = { 'Roundup Ready': ['gly'], LibertyLink: ['glu'], 'Enlist E3': ['24d', 'gly', 'glu'], 'Enlist corn': ['24d', 'fop', 'gly', 'glu'], Xtend: ['dic', 'gly'], XtendFlex: ['dic', 'gly', 'glu'], Clearfield: ['imi'], STS: ['su'], ExpressSun: ['su'], CoAXium: ['fop'] };
const tolOfTraits = tr => new Set(tr.flatMap(t => TRAIT_TOL[t] || []));
const hasTol = p => !!((p.tolAI || []).length || (p.tolTraits || []).length);
// Is a crop with these traits safe for this product over the top? Products list tolerances by active ingredient (older ones by trait name).
const tolerates = (p, traits) => { const t = tolOfTraits(traits); return (p.tolAI || []).some(a => t.has(a)) || traits.some(x => (p.tolTraits || []).includes(x)); };
const tolText = p => [...(p.tolAI || []).map(a => TOL[a].split(' (')[0].replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase()) + '-tolerant'), ...(p.tolTraits || [])].join(' or ');
// Older products ticked trait names; start the active-ingredient boxes from what those traits share.
const tolAIOf = p => p.tolAI || ((p.tolTraits || []).length ? Object.keys(TOL).filter(a => p.tolTraits.every(t => (TRAIT_TOL[t] || []).includes(a))) : []);
const traitBoxes = (cls, list, have) => list.map(t => `<label class="chk" style="display:flex;gap:6px;align-items:center;margin:0 10px 0 0;color:inherit;font-weight:500"><input type="checkbox" class="${cls}" value="${esc(t)}" ${have.includes(t) ? 'checked' : ''}> ${esc(t)}</label>`).join('');

/* ---------- Variety traits and ratings, by crop ---------- */
// multi = tick any · one = pick one · text = type it · ratings = the seed company's numbers
const VTRAITS = {
  corn: [['above', 'Above-ground insect protection', 'multi', ['European corn borer (Bt)', 'Corn earworm / fall armyworm', 'Western bean cutworm (Vip3A)', 'None']],
    ['below', 'Below-ground (rootworm) protection', 'one', ['None', 'Bt rootworm, one mode', 'Rootworm, multiple modes (incl. RNAi)']],
    ['pkg', 'Trait package', 'text', 'e.g. VT2P, SmartStax PRO, Qrome, Viptera'], ['refuge', 'Refuge', 'one', ['Refuge-in-bag', 'Structured refuge needed', 'Not needed']],
    ['other', 'Other', 'multi', ['Drought tolerant', 'Non-GMO / food grade', 'Specialty (e.g. Enogen, waxy)']],
    ['ratings', 'Ratings', ['Goss\'s wilt', 'Northern corn leaf blight', 'Gray leaf spot', 'Tar spot', 'Stalk strength', 'Root strength', 'Drydown', 'Emergence']]],
  soybean: [['scn', 'SCN resistance source', 'one', ['PI 88788', 'Peking', 'PI 89772', 'PI 437654 (CystX)', 'Susceptible / none']],
    ['rps', 'Phytophthora resistance genes', 'multi', ['Rps1a', 'Rps1c', 'Rps1k', 'Rps3a', 'Rps6', 'Rps8']], ['oil', 'Oil profile', 'one', ['Standard', 'High oleic']],
    ['ratings', 'Ratings', ['Iron deficiency chlorosis (IDC)', 'White mold', 'Sudden death syndrome', 'Brown stem rot', 'Phytophthora field tolerance', 'Standability']]],
  sugarbeet: [['res', 'Resistance / tolerance', 'multi', ['Rhizomania', 'Rhizoctonia', 'Aphanomyces', 'Cercospora', 'Fusarium', 'Beet cyst nematode']],
    ['ratings', 'Ratings', ['Cercospora leaf spot', 'Rhizoctonia', 'Aphanomyces', 'Rhizomania', 'Fusarium yellows', 'Recoverable sugar']]],
  wheat: [['class', 'Class', 'one', ['Hard red spring', 'Durum', 'Hard red winter', 'Hard white']], ['ins', 'Insect tolerance', 'multi', ['Wheat midge tolerant (Sm1 blend)', 'Wheat stem sawfly (solid stem)']],
    ['ratings', 'Ratings', ['Scab (Fusarium head blight)', 'Leaf rust', 'Stem rust', 'Stripe rust', 'Tan spot', 'Bacterial leaf streak', 'Straw strength', 'Protein', 'Test weight']]],
  sunflower: [['type', 'Type', 'one', ['Oil, high oleic', 'Oil, NuSun (mid oleic)', 'Oil, linoleic', 'Confection']], ['res', 'Resistance / tolerance', 'multi', ['Downy mildew', 'Rust', 'Sclerotinia', 'Verticillium wilt']],
    ['ratings', 'Ratings', ['Downy mildew', 'Rust', 'Sclerotinia head rot', 'Stalk strength']]],
  canola: [['res', 'Resistance / tolerance', 'multi', ['Blackleg', 'Clubroot', 'Pod shatter']], ['bl', 'Blackleg resistance groups', 'text', 'e.g. A, C'],
    ['ratings', 'Ratings', ['Blackleg', 'Sclerotinia', 'Lodging']]],
  drybean: [['class', 'Market class', 'one', ['Pinto', 'Navy', 'Black', 'Light red kidney', 'Dark red kidney', 'Great Northern', 'Small red', 'Pink', 'Other']],
    ['res', 'Traits', 'multi', ['Upright / direct harvest', 'White mold tolerant', 'Common bacterial blight', 'Anthracnose', 'Rust', 'Bean common mosaic virus']],
    ['ratings', 'Ratings', ['White mold', 'Common bacterial blight', 'Anthracnose', 'Rust', 'Standability']]]
};
function varTraitsBox(crop, x = {}) {
  const l = VTRAITS[crop]; if (!l) return '';
  const t = x.vt || {}, r = x.vr || {}, chk = (cls, k, v, on, type = 'checkbox') => `<label class="chk" style="display:flex;gap:6px;align-items:center;margin:0 12px 4px 0;color:inherit;font-weight:500"><input type="${type}" class="${cls}" name="vt-${k}" data-k="${k}" value="${esc(v)}" ${on ? 'checked' : ''}> ${esc(v)}</label>`;
  return `<h3 style="font-size:20px;margin:16px 0 4px">${esc(cropLabel(crop))} traits and ratings</h3>
  ${l.map(([k, label, type, opts]) => type === 'multi' ? `<label>${esc(label)}</label><div class="row" style="margin-bottom:6px">${opts.map(o => chk('vt-m', k, o, (t[k] || []).includes(o))).join('')}</div>`
    : type === 'one' ? `<label>${esc(label)}</label><div class="row" style="margin-bottom:6px">${opts.map(o => chk('vt-o', k, o, t[k] === o, 'radio')).join('')}${t[k] ? `<button type="button" class="btn sm" data-act="vtClear" data-id="${k}">Clear</button>` : ''}</div>`
    : type === 'text' ? `<div style="margin-bottom:6px"><label for="vt_${k}">${esc(label)}</label><input id="vt_${k}" class="vt-t" data-k="${k}" value="${esc(t[k] || '')}" placeholder="${esc(opts)}"></div>`
    : `<label style="margin-top:6px">${esc(label)} <span class="small muted" style="font-weight:500">(the seed company's numbers)</span></label>
      <div class="row" style="margin-bottom:6px"><span class="small">Scale:</span><select id="y_scale" style="width:auto">${[['', 'not set'], ['1best', '1 = best'], ['9best', '9 = best']].map(([v, s]) => `<option value="${v}" ${(x.scale || '') === v ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
      <div class="driftgrid">${type.map(n => `<label class="dsite"><span>${esc(n)}</span><input class="vt-r" data-k="${esc(n)}" value="${esc(r[n] || '')}" style="width:70px" inputmode="decimal" aria-label="${esc(n)} rating"></label>`).join('')}</div>`).join('')}`;
}
function readVarTraits() {
  const vt = {}, vr = {};
  document.querySelectorAll('.vt-m:checked').forEach(c => (vt[c.dataset.k] = vt[c.dataset.k] || []).push(c.value));
  document.querySelectorAll('.vt-o:checked').forEach(c => vt[c.dataset.k] = c.value);
  document.querySelectorAll('.vt-t').forEach(c => { if (c.value.trim()) vt[c.dataset.k] = c.value.trim(); });
  document.querySelectorAll('.vt-r').forEach(c => { if (c.value.trim()) vr[c.dataset.k] = c.value.trim(); });
  return { vt, vr, scale: document.getElementById('y_scale')?.value || '' };
}
// One line for lists: "SCN PI 88788 · Rps1k, Rps3a · IDC 3, White mold 4 (1 = best)"
function varTraitLine(x) {
  const l = VTRAITS[x.crop] || [], t = x.vt || {}, r = Object.entries(x.vr || {});
  const parts = l.filter(([k, , type]) => typeof type === 'string' && t[k] && (!Array.isArray(t[k]) || t[k].length)).map(([k, label]) => `${k === 'scn' ? 'SCN ' : ''}${Array.isArray(t[k]) ? t[k].join(', ') : t[k]}`);
  return [...parts, r.length ? r.map(([k, v]) => `${k} ${v}`).join(', ') + (x.scale ? ` (${x.scale === '1best' ? '1' : '9'} = best)` : '') : ''].filter(Boolean).join(' · ');
}

// Variety library: entered once, picked on fields; a field's traits fill in from its varieties.
const varList = crop => [...varieties.values()].filter(x => !crop || x.crop === crop).sort((a, b) => (a.company + a.name).localeCompare(b.company + b.name));
const varName = x => [x.company, x.name].filter(Boolean).join(' ');
function varietiesView(tabs) {
  const boss = isBoss(), q = pq.toLowerCase(), l = varList().filter(x => !q || [x.name, x.company, cropLabel(x.crop), ...(x.traits || []), x.features].join(' ').toLowerCase().includes(q));
  return `<div class="title"><h2>Varieties</h2>${boss ? '<button class="btn go" data-act="newVariety">+ New variety</button>' : ''}</div>${tabs}
  <div class="list">${l.map(x => `<button class="item" data-act="${boss ? 'editVariety' : 'pTab'}" data-id="${boss ? esc(x.id) : 'varieties'}"><div><h3>${esc(varName(x))}</h3><div class="small muted">${esc([cropLabel(x.crop), x.maturity].filter(Boolean).join(' · '))}</div>
    <div class="small">${(x.traits || []).length ? `<b class="trait" style="margin:0">${esc(x.traits.join(' · '))}</b> ` : ''}${esc([varTraitLine(x), x.features].filter(Boolean).join(' · '))}</div></div></button>`).join('')
    || `<div class="empty"><h2>No varieties${q ? ' match' : ' yet'}</h2><p class="muted">${boss ? 'Add the hybrids and varieties your growers plant, with traits and features. Then pick them on each field and the traits fill in.' : 'Hoversten Crop Consulting sets these up.'}</p></div>`}</div>`;
}
function varietyForm() {
  const x = view.id ? varieties.get(view.id) || {} : { crop: 'soybean' };
  return `<div class="title"><h2>${view.id ? 'Edit variety' : 'New variety'}</h2></div><form id="varform" class="sec"><div class="grid">
    <div><label for="y_name">Variety / hybrid name</label><input id="y_name" required value="${esc(x.name || '')}" placeholder="e.g. AG09XF2"></div>
    <div><label for="y_company">Seed company / brand</label><input id="y_company" value="${esc(x.company || '')}" placeholder="e.g. Asgrow"></div>
    <div><label for="y_crop">Crop</label><select id="y_crop">${cropKeys().filter(k => k !== 'fallow').map(k => `<option value="${k}" ${k === x.crop ? 'selected' : ''}>${esc(cropLabel(k))}</option>`).join('')}</select></div>
    <div><label for="y_maturity">Maturity</label><input id="y_maturity" value="${esc(x.maturity || '')}" placeholder="e.g. 0.9 RM, 85-day, 2,200 GDU"></div>
    <div style="grid-column:1/-1"><label>Herbicide traits</label><div class="row" id="yTraits">${traitBoxes('y-trait', traitsForCrop(x.crop, x.traits || []), x.traits || [])}</div></div>
    <div style="grid-column:1/-1" id="yMore">${varTraitsBox(x.crop, x)}</div>
    <div style="grid-column:1/-1"><label for="y_features">Other notes on traits and features</label><input id="y_features" value="${esc(x.features || '')}" placeholder="Anything not covered above"></div>
    <div style="grid-column:1/-1"><label for="y_notes">Notes</label><textarea id="y_notes">${esc(x.notes || '')}</textarea></div></div>
    <div class="row" style="margin-top:14px"><button class="btn go" type="submit">Save variety</button><button class="btn" type="button" data-act="products">Cancel</button>
    ${view.id ? `<button class="btn warn" type="button" data-act="delVariety" data-id="${esc(view.id)}" style="margin-left:auto">${armed === 'y' + view.id ? 'Tap again to delete' : 'Delete'}</button>` : ''}</div></form>`;
}
function saveVariety() {
  const g = k => document.getElementById('y_' + k)?.value.trim() || '', base = view.id ? varieties.get(view.id) : { id: uid() };
  const o = { ...base, name: g('name'), company: g('company'), crop: g('crop'), maturity: g('maturity'), features: g('features'), notes: g('notes'), traits: [...document.querySelectorAll('.y-trait:checked')].map(c => c.value), ...readVarTraits() };
  if (!o.name) { toast('Name the variety'); return; }
  put('varieties', o); toast('Variety saved'); ptab = 'varieties'; go({ name: 'products' });
}
const fieldVarNames = (k) => (k.varieties || []).map(id => varieties.get(id)).filter(Boolean).map(varName);

/* ---------- Herbicide traits on fields, and drift to the neighbors ---------- */
const TRAITS = ['Conventional', 'Roundup Ready', 'LibertyLink', 'Enlist E3', 'Enlist corn', 'Xtend', 'XtendFlex', 'STS', 'Clearfield', 'ExpressSun', 'CoAXium'];
const traitsOf = (f, y = season) => cy(f, y).traits || [];
const traitTag = (f, y) => traitsOf(f, y).length ? ` <b class="trait">${esc(traitsOf(f, y).join(' · '))}</b>` : '';
const driftSites = () => ({ ...Object.fromEntries(cropKeys().map(k => [k, cropLabel(k)])), garden: 'Homes / gardens / farmsteads', public: 'Public / recreational areas', nonag: 'Non-ag areas (roadsides, ditches)', trees: 'Trees / shelterbelts', pasture: 'Pasture / hay / alfalfa / CRP', water: 'Water / wetlands' });
const DRIFT = { yes: 'Sensitive', maybe: 'Caution: may be sensitive', no: 'Not sensitive' };
const DCOL = { red: '#e0262b', yellow: '#f2c200', green: '#2fb34a' }, LVL = { red: 3, yellow: 2, green: 1 }, DWORD = { red: 'Sensitive', yellow: 'Caution', green: 'Not sensitive' };
// Reads a neighbor's crop as typed ("RR soybeans", "Enlist beans", "garden") into a crop or land use and its traits.
function parseNb(t) {
  const s = String(t || '').toLowerCase();
  const site = /dry ?beans?|pinto|navy|kidney|black beans?/.test(s) ? 'drybean' : /soy|\bbeans?\b/.test(s) ? 'soybean' : /sugar ?beets?|\bbeets?\b/.test(s) ? 'sugarbeet' : /corn/.test(s) ? 'corn' : /wheat|durum|barley|oats|small grain/.test(s) ? 'wheat' : /sunflower|sunnies/.test(s) ? 'sunflower' : /canola/.test(s) ? 'canola' : /fallow/.test(s) ? 'fallow'
    : /park|school|trail|camp|golf|church|cemetery|public|recreation|playground/.test(s) ? 'public' : /road|ditch|non-?ag|right.of.way|railroad|rail/.test(s) ? 'nonag' : /garden|home|house|yard|farmstead|town/.test(s) ? 'garden' : /tree|shelterbelt|grove|orchard|windbreak/.test(s) ? 'trees' : /pasture|hay|alfalfa|grass|crp/.test(s) ? 'pasture' : /water|wetland|slough|pond|lake|river|creek/.test(s) ? 'water' : '';
  const tr = [];
  if (/xtend ?flex|\bxf\b/.test(s)) tr.push('XtendFlex'); else if (/xtend/.test(s)) tr.push('Xtend');
  if (/enlist|\be3\b/.test(s)) tr.push(site === 'corn' ? 'Enlist corn' : 'Enlist E3');
  if (/\brr\b|roundup|round-up|truflex/.test(s)) tr.push('Roundup Ready');
  if (/\bll\b|liberty/.test(s)) tr.push('LibertyLink');
  if (/clearfield|\bcl\b/.test(s)) tr.push('Clearfield');
  if (/conv|non-?gmo|food grade|organic/.test(s)) tr.push('Conventional');
  return { site, traits: tr };
}
// One product against one neighbor: red (sensitive), yellow (caution), green (not sensitive), or null if not marked.
function driftOf(p, text) { const { site, traits } = parseNb(text); return driftOfSite(p, site, traits); }
// A crop with a trait: your own setting for that trait, or worked out from the crop's rating and the product's safe traits.
function driftTraitOf(p, site, trait) {
  const ov = p?.driftT?.[`${site}|${trait}`]; if (ov) return { v: ov, set: true };
  const base = p?.drift?.[site]; if (!base) return null;
  if (base !== 'no' && trait !== 'Conventional' && hasTol(p) && tolerates(p, [trait])) return { v: 'no', tol: true };
  return { v: base };
}
const LV = { no: 'green', maybe: 'yellow', yes: 'red' };
function driftOfSite(p, site, traits) {
  const s = p?.drift?.[site]; traits = traits || [];
  const ovs = Object.keys(p?.driftT || {}).filter(k => k.startsWith(site + '|'));
  if (site && traits.length && (s || ovs.length)) {
    const vs = traits.map(t => [t, driftTraitOf(p, site, t)]).filter(x => x[1]);
    if (vs.length) { const best = vs.find(x => x[1].v === 'no') || vs.find(x => x[1].v === 'maybe') || vs[0], cl = cropLabel(site).toLowerCase(), nm = best[0].toLowerCase().includes(cl) ? best[0] : `${best[0]} ${cl}`;
      return { lvl: LV[best[1].v], why: best[1].v === 'no' ? (best[1].tol ? `${best[0]} tolerates ${p.name}` : `${nm} is not sensitive to ${p.name}`) : best[1].v === 'maybe' ? `${nm} may be sensitive to ${p.name}` : `${nm} is sensitive to ${p.name}` }; }
  }
  if (!traits.length && s && s !== 'no' && ovs.some(k => p.driftT[k] === 'no') && !hasTol(p)) return { lvl: 'yellow', why: `sensitive to ${p.name} unless it's ${ovs.filter(k => p.driftT[k] === 'no').map(k => k.split('|')[1]).join(' or ')} (trait not recorded)` };
  if (!site || !s) return null;
  if (s === 'no') return { lvl: 'green', why: `not sensitive to ${p.name}` };
  if (s === 'maybe') return { lvl: 'yellow', why: `may be sensitive to ${p.name}` };
  if (hasTol(p) && tolerates(p, traits)) return { lvl: 'green', why: `${traits.join(', ')} tolerates ${p.name}` };
  if (hasTol(p) && !traits.length && cropKeys().includes(site) && site !== 'fallow') return { lvl: 'yellow', why: `sensitive to ${p.name} unless it's ${[tolText(p), ...ovs.filter(k => p.driftT[k] === 'no').map(k => k.split('|')[1])].filter(Boolean).join(' or ')} (trait not recorded)` };
  return { lvl: 'red', why: `sensitive to ${p.name}` };
}
// The whole mix against one neighbor: the worst product decides.
const itemProd = i => i.drift || i.driftT || i.tolTraits || i.tolAI ? i : products.get(i.productId) || i;
function driftFor(items, text) { const { site, traits } = parseNb(text); return driftForSite(items, site, traits); }
function driftForSite(items, site, traits) {
  let lvl = null; const why = [];
  (items || []).forEach(i => { const d = driftOfSite(itemProd(i), site, traits); if (!d) return; if (!lvl || LVL[d.lvl] > LVL[lvl]) lvl = d.lvl; why.push(d); });
  return lvl ? { lvl, why: why.filter(d => d.lvl === lvl).map(d => d.why) } : null;
}
// Colors each side of a field's boundary by the rated neighbor across from it.
function driftEdges(f, nb, items) {
  const polys = geomOf(f), out = [], F = fieldFrame(f); if (!polys.length || !F) return out;
  const rated = nb.filter(x => x.crop && x.lat != null).map(x => ({ ...x, d: driftFor(items, x.crop), di: DIR8.findIndex(d => d[0] === dirAt(f, x.lat, x.lng)) })).filter(x => x.d);
  if (!rated.length) return out;
  polys.forEach(p => p.forEach(r => { for (let k = 0; k < r.length - 1; k++) {
    const a = r[k], b = r[k + 1], mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], di = DIR8.findIndex(d => d[0] === dirAt(f, mid[1], mid[0]));
    let best = null, bd = Infinity;
    rated.forEach(x => { const diff = Math.min((x.di - di + 8) % 8, (di - x.di + 8) % 8); if (diff > 1) return; const dd = ((x.lng - mid[0]) * F.kx) ** 2 + ((x.lat - mid[1]) * KYm) ** 2; if (dd < bd) { bd = dd; best = x; } });
    if (best) out.push({ pts: [a, b], color: DCOL[best.d.lvl], lvl: best.d.lvl });
  } }));
  return out;
}
// Neighbors for a field this season: from its latest scouting visit that has them.
function nbForField(f, yr) { const v = fieldVisits(f.id, yr).find(x => nbList(x).some(n => n.crop)); return v ? nbList(v).filter(x => x.crop) : []; }
const MOVE = ['Contact', 'Systemic', 'Contact and systemic', 'Translaminar (locally systemic)'];
const MOVE_TIP = { Contact: 'needs thorough coverage of the target', 'Contact and systemic': 'good coverage helps the contact activity' };
const TOD = ['Dawn until 2 hours before sunset', '1 hour after sunrise until 2 hours before sunset', 'Daylight hours only', 'Not during temperature inversions', 'Evening, after bees stop foraging', 'Morning, after dew dries', 'Any time of day'];
const LABEL_NOTE = 'Recommendations are advice only. The pesticide label is the law: the applicator must read the entire label and follow all of its directions, restrictions and precautions, including rates, crop stage and timing, PPE, re-entry and preharvest intervals, rotation restrictions, and drift and buffer requirements. If anything here differs from the label, follow the label. Hoversten Crop Consulting is not responsible for results, crop injury, or damage from an application or from not following the label.';
const DRIFT_NOTE = 'Neighboring crops and drift ratings are a guide only. They are based on what Hoversten Crop Consulting recorded and may be incomplete or out of date. The applicator is responsible for confirming neighboring crops, wind and conditions at application, following all label drift and buffer requirements, and preventing off-target movement.';
const driftLegend = () => `<div class="dlegend"><b>Field edge colors: drift risk</b><span><i style="background:${DCOL.red}"></i>Sensitive to drift</span><span><i style="background:${DCOL.yellow}"></i>Caution: may be sensitive</span><span><i style="background:${DCOL.green}"></i>Not sensitive</span><span class="muted">No color: not rated</span></div>`;
const driftKey = () => `<p class="small" style="margin:6px 0 0">Field edges and neighbor labels on the map are colored by drift risk from this tank mix: <span style="color:${DCOL.red}">■</span> sensitive · <span style="color:${DCOL.yellow}">■</span> caution, may be sensitive · <span style="color:${DCOL.green}">■</span> not sensitive. Edges with no color have no rating.</p>`;
// Table of neighbors with their drift rating for a mix.
function driftTable(nb, items, notes) {
  const l = nbSorted(nb.filter(x => x.crop)); if (!l.length) return '';
  return `<table><thead><tr><th>Side</th><th>Crop / land use</th>${items ? '<th>Drift check</th>' : ''}${notes ? '<th class="no-print">Internal comment</th>' : ''}</tr></thead><tbody>${l.map(x => { const d = items ? driftFor(items, x.crop) : null;
    return `<tr><td>${dirName(x.dir)}</td><td>${esc(x.crop || '—')}</td>${items ? `<td>${d ? `<b style="color:${d.lvl === 'yellow' ? '#9a7a00' : DCOL[d.lvl]}">● ${DWORD[d.lvl]}</b> <span class="small">— ${esc(d.why.join('; '))}</span>` : '<span class="small muted">Not rated</span>'}</td>` : ''}${notes ? `<td class="no-print">${esc(x.note || '')}</td>` : ''}</tr>`; }).join('')}</tbody></table>`;
}
// Uses meant for before or after the crop, where a trait doesn't matter.
const NOT_POST = /burndown|preplant|pre-plant|preharvest|pre-harvest|post-harvest|postharvest|fallow|pre-emerg|\bpre\b/i;
function traitWarn(it, fl, yr) {
  const p = itemProd(it); if (!hasTol(p) || NOT_POST.test(it.use || '') || ((it.apTypes || []).length && !it.apTypes.includes('Postemerge'))) return [];
  return fl.filter(f => { const t = traitsOf(f, yr); return t.length && !tolerates(p, t) && !t.some(x => (it.use || '').toLowerCase().includes(x.toLowerCase())); })
    .map(f => `Possible concern: ${f.name} is ${traitsOf(f, yr).join(', ')}, and ${p.name} is marked safe over the top only on ${tolText(p)} crops. Check this is a labeled use for this field.`);
}
// Picks the label use that fits the field's traits (Roundup Ready field → the Roundup Ready row).
function pickUse(p, crop, traits) {
  const l = usesFor(p, crop); if (l.length < 2 || !traits?.length) return l[0]?.id;
  const lc = traits.map(t => t.toLowerCase());
  return (l.find(u => u.use && lc.some(t => t.includes(u.use.toLowerCase()) || u.use.toLowerCase().includes(t))) || l.find(u => !NOT_POST.test(u.use || '')) || l[0]).id;
}
// A map of fields with their neighbors, sides colored for drift (for printed recommendations).
function driftMap(fl, yr, items) {
  const polys = fl.flatMap(f => geomOf(f)), nbs = fl.map(f => [f, nbForField(f, yr)]);
  const labels = nbs.flatMap(([, nb]) => nb.map(x => { const d = driftFor(items, x.crop); return { lat: x.lat, lng: x.lng, text: x.crop, color: d ? DCOL[d.lvl] : '' }; }));
  const lines = nbs.flatMap(([f, nb]) => driftEdges(f, nb, items));
  if (!polys.length && !labels.length) return '';
  return Geo.svg(polys, [], [], labels, { imagery: true, lines, legend: true })?.html || '';
}

/* ---------- field conditions: soil, crop and cover crop ---------- */
const RATING = ['Excellent', 'Good', 'Fair', 'Poor', 'Very poor'];
const COND = {
  soil: { title: 'Soil', parts: [['moist', 'Moisture', ['Dry', 'Short', 'Adequate', 'Wet', 'Saturated / ponding']], ['surface', 'Surface', ['Good', 'Crusted', 'Compacted', 'Cloddy', 'Eroding', 'Heavy residue']], ['temp', 'Soil temp (°F)', null, 'numeric'], ['note', 'Notes', null]] },
  crop: { title: 'Crop', parts: [['cond', 'Condition', RATING], ['unif', 'Uniformity', ['Even', 'Somewhat uneven', 'Uneven']], ['vigor', 'Color / vigor', ['Healthy', 'Pale / yellowing', 'Stressed / wilting', 'Damaged']], ['note', 'Notes', null]] },
  cover: { title: 'Cover crop', parts: [['species', 'Species', null, '', 'coverList'], ['stage', 'Stage / height', null], ['cover', 'Ground cover %', null, 'numeric'], ['cond', 'Condition', RATING], ['term', 'Terminated / termination date', 'date'], ['note', 'Notes', null]] },
};
function condForm(c) {
  const fld = (g, [k, l, opts, im, list]) => { const v = c[g]?.[k] || '', id = `c_${g}_${k}`;
    return `<div><label for="${id}">${l}</label>${Array.isArray(opts) ? `<select id="${id}"><option value="">—</option>${opts.map(o => `<option ${o === v ? 'selected' : ''}>${o}</option>`).join('')}</select>` : `<input id="${id}" ${opts === 'date' ? 'type="date"' : ''} ${im ? `inputmode="${im}"` : ''} ${list ? `list="${list}"` : ''} value="${esc(v)}">`}</div>`; };
  return `<div class="sec"><h2>Field conditions</h2><p class="small muted" style="margin:0 0 8px">Fill in what applies; blank parts are left off the report.</p>
  <div class="condgrid">${Object.entries(COND).map(([g, d]) => `<div class="condcard"><h3>${d.title}</h3>${d.parts.map(p => fld(g, p)).join('')}</div>`).join('')}</div>
  <datalist id="coverList">${['Cereal rye', 'Winter rye', 'Winter wheat', 'Spring wheat', 'Oats', 'Barley', 'Radish', 'Turnip', 'Rapeseed', 'Clover', 'Hairy vetch', 'Peas', 'Multi-species mix'].map(x => `<option value="${x}">`).join('')}</datalist></div>`;
}
function readConds() {
  if (!document.getElementById('c_soil_moist')) return draft.conds || {};
  const out = {};
  Object.entries(COND).forEach(([g, d]) => { const o = {}; d.parts.forEach(([k]) => { const v = document.getElementById(`c_${g}_${k}`)?.value.trim(); if (v) o[k] = v; }); if (Object.keys(o).length) out[g] = o; });
  return out;
}
// One line per part, e.g. "Moisture: Adequate · Surface: Crusted · Soil temp 52°F — notes"
const condLine = (g, o) => [COND[g].parts.filter(([k]) => k !== 'note' && o[k]).map(([k, l]) => k === 'temp' ? `Soil temp ${o[k]}°F` : k === 'cover' ? `Ground cover ${o[k]}%` : k === 'term' ? `Terminated / termination ${fmt(o[k])}` : `${l}: ${o[k]}`).join(' · '), o.note].filter(Boolean).join(' — ');
const condRows = v => Object.keys(COND).filter(g => v.conds?.[g]).map(g => [COND[g].title, condLine(g, v.conds[g])]);

/* ---------- Applications: whether a recommendation was sprayed, and when ---------- */
const APST = { '': 'Not yet', applied: 'Applied', partly: 'Partly applied', not: 'Not applied' };
// key: "visit:<id>" or "rec:<id>:<fieldId>"
function appOf(key) { const [k, id, fid] = key.split(':'); return k === 'visit' ? visits.get(id)?.applied || {} : recs.get(id)?.applied?.[fid] || {}; }
function setApp(key, patch) {
  const [k, id, fid] = key.split(':');
  if (k === 'visit') { const v = visits.get(id); if (v) put('visits', { ...v, applied: { ...(v.applied || {}), ...patch } }); }
  else { const r = recs.get(id); if (r) put('recs', { ...r, applied: { ...(r.applied || {}), [fid]: { ...(r.applied?.[fid] || {}), ...patch } } }); }
}
const appCtl = (key, label) => { const a = appOf(key), on = !!a.status; return `<div class="aprow"><span>${label}</span><select class="ap-st" data-k="${esc(key)}" aria-label="Application status ${esc(label)}">${Object.entries(APST).map(([k, l]) => `<option value="${k}" ${k === (a.status || '') ? 'selected' : ''}>${l}</option>`).join('')}</select>${on && a.status !== 'not' ? `<input type="date" class="ap-dt" data-k="${esc(key)}" value="${esc(a.date || '')}" aria-label="Date applied">` : ''}</div>`; };
function appBox(rows) { return isBoss() ? `<div class="sec no-print" style="max-width:900px;margin-bottom:14px"><b>Application</b> <span class="small muted">— record when it's sprayed; rotation notes and the Crop plan use this.</span>${rows}</div>` : ''; }

function reportBody(v, img = id => '', liveMap = false) {
  const f = fields.get(v.fieldId) || {}, obs = (v.obs || []).filter(o => o.issue || o.meas), pins = v.pins || [];
  // The field map: boundary, trouble spots and the crops around it. Comments on neighbors stay internal (staff, in the app).
  const nb = nbList(v), staffLive = liveMap && staff(), nbShow = nbSorted(nb.filter(x => x.crop || (staffLive && x.note))), nbNotes = staffLive && nb.some(x => x.note);
  const its = v.mix?.items?.length ? v.mix.items : null, polys = geomOf(f), labels = nb.filter(x => x.lat != null && x.crop).map(x => { const d = its ? driftFor(its, x.crop) : null; return { lat: x.lat, lng: x.lng, text: x.crop, color: d ? DCOL[d.lvl] : '' }; });
  const hasMap = !!(polys.length || pins.length || labels.length), svgHtml = hasMap ? Geo.svg(polys, pins, [], labels, { imagery: true, lines: its ? driftEdges(f, nb, its) : [], legend: true })?.html || '' : '';
  return `${LOGO ? `<img class="replogo" src="${LOGO}" alt="Hoversten Crop Consulting">` : ''}<h2 style="font-size:34px;margin-bottom:4px">Scouting report — ${esc(f.name || '')}</h2>
  <p class="muted" style="margin:0 0 14px">${esc([f.grower, f.farm].filter(Boolean).join(' · '))} · ${fmt(v.date)}${v.scout ? ` · Scouted by ${esc(v.scout)}` : ''}</p>
  <dl class="facts" style="margin-bottom:16px"><div><dt>Crop</dt><dd>${esc(cropLabel(cropOf(f, yearOf(v.date))))}${cy(f, yearOf(v.date)).variety ? ` · ${esc(cy(f, yearOf(v.date)).variety)}` : ''}${traitTag(f, yearOf(v.date))}</dd></div><div><dt>Growth stage</dt><dd>${esc(v.stage || '—')}</dd></div>${legalShort(f) ? `<div><dt>Legal</dt><dd>${esc(legalShort(f))}</dd></div>` : ''}
    ${v.stand ? `<div><dt>Stand</dt><dd>${esc(isNaN(+v.stand) ? v.stand : (+v.stand).toLocaleString())} plants/ac${standCalc(v.stands).n ? ` <span class="small muted">(avg of ${standCalc(v.stands).n})</span>` : ''}</dd></div>` : ''}<div><dt>Weather</dt><dd>${esc(v.cond || '—')}</dd></div>
    <div><dt>Status</dt><dd>${pill(v.action || 'none')}</dd></div>${v.followUp ? `<div><dt>Next check</dt><dd>${fmt(v.followUp)}</dd></div>` : ''}</dl>
  ${condRows(v).length ? `<h3 style="font-size:22px;margin:10px 0 6px">Field conditions</h3><table><tbody>${condRows(v).map(([t, l]) => `<tr><th style="width:120px">${t}</th><td>${esc(l)}</td></tr>`).join('')}</tbody></table>` : ''}
  <h3 style="font-size:22px;margin:10px 0 6px">Observations</h3>
  ${obs.length ? `<div class="scroll"><table><thead><tr><th>Type</th><th>Issue</th><th>Severity</th><th>Measure</th><th>Notes</th></tr></thead><tbody>${obs.map(o => `<tr><td>${esc(o.cat)}</td><td><b>${esc(o.issue)}</b>${o.thr ? ' <span class="pill p-treat">At threshold</span>' : ''}</td><td>${esc(o.sev)}</td><td>${esc(o.meas)}</td><td>${esc(o.note)}</td></tr>`).join('')}</tbody></table></div>` : '<p>No pest, disease, weed or nutrient issues found.</p>'}
  ${hasMap ? `<h3 style="font-size:22px;margin:18px 0 6px">Field map</h3>${liveMap ? `<div id="rmap" class="lmap no-print"></div>${its && driftEdges(f, nb, its).length ? `<div class="no-print">${driftLegend()}</div>` : ''}<div class="print-only">${svgHtml}</div>` : svgHtml}` : ''}
  ${pins.length ? `<h3 style="font-size:20px;margin:14px 0 6px">Trouble spots</h3><table><thead><tr><th>#</th><th>What's there</th><th>Location</th></tr></thead><tbody>${pins.map(p => `<tr><td><b>${p.n}</b></td><td>${esc(p.label || '—')}</td><td><a href="${gmap(p.lat, p.lng)}" target="_blank" rel="noopener">${(+p.lat).toFixed(5)}, ${(+p.lng).toFixed(5)}</a></td></tr>`).join('')}</tbody></table>` : ''}
  ${standReport(v)}
  ${nbShow.length ? `<div class="${labels.length && !its ? 'no-print' : ''}"><h3 style="font-size:20px;margin:14px 0 6px">Surrounding fields</h3>
  ${its ? driftTable(nbShow, its, nbNotes) : `<table><thead><tr><th>Side</th><th>Crop / land use</th>${nbNotes ? '<th class="no-print">Internal comment</th>' : ''}</tr></thead><tbody>${nbShow.map(x => `<tr><td>${dirName(x.dir)}</td><td>${esc(x.crop || '—')}</td>${nbNotes ? `<td class="no-print">${esc(x.note || '')}</td>` : ''}</tr>`).join('')}</tbody></table>`}${its ? driftKey() : ''}</div>` : ''}
  ${v.rec || v.mix?.items?.length ? `<h3 style="font-size:22px;margin:18px 0 6px">Recommendation</h3>${v.rec ? `<p style="white-space:pre-wrap;margin:0">${esc(v.rec)}</p>` : ''}
  ${v.mix?.items?.length ? reportMixTable(v, f) : ''}<p class="small" style="margin:8px 0 0"><b>Drift:</b> ${DRIFT_NOTE}</p><p class="small" style="margin:6px 0 0"><b>Read and follow the label:</b> ${LABEL_NOTE}</p>` : ''}
  ${(v.photos || []).length && staff() ? `<h3 style="font-size:22px;margin:18px 0 6px">Photos</h3><div class="photos">${v.photos.map(p => liveMap ? `<img data-photo="${esc(p)}" alt="Field photo">` : `<img src="${img(p)}" alt="Field photo">`).join('')}</div>` : ''}`;
}
function report() {
  const v = visits.get(view.id); if (!v) return home();
  after = () => {
    const el = document.getElementById('rmap'); if (!el) return;
    const f = fields.get(v.fieldId) || {}, m = M.makeMap(el); maps.push(m);
    const polys = geomOf(f), pins = v.pins || [], b = pins.map(p => [p.lat, p.lng]), S = staff();
    if (polys.length) { L.polygon(M.toLL(polys), { color: '#e6bf45', weight: 3, fillOpacity: .06, interactive: false }).addTo(m); b.push(...M.toLL(polys).flat(2)); }
    const its = v.mix?.items?.length ? v.mix.items : null;
    if (its) driftEdges(f, nbList(v), its).forEach(e => L.polyline(e.pts.map(([x, y]) => [y, x]), { color: e.color, weight: 7, opacity: .95, interactive: false }).addTo(m));
    nbList(v).filter(x => x.lat != null && (x.crop || (S && x.note))).forEach(x => { L.marker([x.lat, x.lng], { icon: nbIcon(x, S, false, its && x.crop ? driftFor(its, x.crop)?.lvl : ''), interactive: false, keyboard: false }).addTo(m); b.push([x.lat, x.lng]); });
    pins.forEach(p => L.marker([p.lat, p.lng], { icon: M.spotIcon(p.n) }).bindTooltip(esc(p.label || 'Spot ' + p.n)).addTo(m));
    m.fitBounds(b, { padding: [24, 24], maxZoom: 18 });
  };
  if (!staff()) return `<div class="row" style="margin-bottom:14px"><button class="btn" data-act="field" data-id="${esc(v.fieldId)}">← ${esc(fname(v.fieldId))}</button><span style="flex:1"></span><button class="btn" data-act="copy" data-id="${esc(v.id)}">Copy as text</button><button class="btn" data-act="printRep">Print</button><button class="btn go" data-act="shareRep" data-id="${esc(v.id)}">Share report</button></div><div class="rep">${reportBody(v, undefined, true)}</div>`;
  return `<div class="row" style="margin-bottom:14px"><button class="btn" data-act="field" data-id="${esc(v.fieldId)}">← ${esc(fname(v.fieldId))}</button><button class="btn" data-act="reports">All reports</button><span style="flex:1"></span>
    ${isBoss() ? `<button class="btn" data-act="copy" data-id="${esc(v.id)}">Copy as text</button><button class="btn" data-act="printRep">Print</button><button class="btn" data-act="shareRep" data-id="${esc(v.id)}">Save as file</button><button class="btn" data-act="repToJournal" data-id="${esc(v.id)}">Add to journal</button><button class="btn" data-act="recForVisit" data-id="${esc(v.id)}">${v.rec || v.mix ? 'Edit recommendation' : 'Add recommendation'}</button>` : '<button class="btn" data-act="printRep">Print</button>'}<button class="btn" data-act="editVisit" data-id="${esc(v.id)}">Edit</button></div>
  ${store.mode === 'cloud' ? sendBox(v) : ''}
  ${v.mix?.items?.length ? appBox(appCtl('visit:' + v.id, esc(fields.get(v.fieldId)?.name || 'This field'))) : ''}
  <div class="rep">${reportBody(v, undefined, true)}</div>
  ${v.notes ? `<div class="sec" style="margin-top:14px;max-width:900px"><h2 style="font-size:20px">Internal notes</h2><p style="margin:0;white-space:pre-wrap">${esc(v.notes)}</p></div>` : ''}
  <div class="row" style="margin-top:14px">${v.followUp && !v.followDone ? `<button class="btn" data-act="done" data-id="${esc(v.id)}">Mark follow-up done</button>` : ''}<button class="btn warn" data-act="delVisit" data-id="${esc(v.id)}">${armed === 'v' + v.id ? 'Tap again to delete' : 'Delete visit'}</button></div>`;
}
function reportText(v) {
  const f = fields.get(v.fieldId) || {}, L2 = [`Scouting report — ${f.name || ''}${f.grower ? ' (' + f.grower + ')' : ''}`, `${fmt(v.date)} · ${cropLabel(cropOf(f, yearOf(v.date)))}${v.stage ? ' at ' + v.stage : ''}${legalShort(f) ? ' · ' + legalShort(f) : ''}`, `Status: ${ACT[v.action || 'none']}`, ''];
  const obs = (v.obs || []).filter(o => o.issue || o.meas);
  L2.push(obs.length ? 'Observations:' : 'No significant issues found.');
  obs.forEach(o => L2.push(`• ${o.issue || o.cat} — ${o.sev}${o.meas ? ', ' + o.meas : ''}${o.thr ? ' (at threshold)' : ''}${o.note ? ' — ' + o.note : ''}`));
  if (condRows(v).length) { L2.push('', 'Field conditions:'); condRows(v).forEach(([t, l]) => L2.push(`• ${t}: ${l}`)); }
  if (v.mix?.items?.length) { L2.push('', `Tank mix: ${v.mix.name}${v.mix.carrier ? ` in ${v.mix.carrier} gal/ac` : ''}`); applesSort(v.mix.items).forEach((i, k) => L2.push(`${k + 1}. ${i.name} — ${i.rate} ${i.unit === '% v/v' ? '% v/v' : i.unit + '/ac'}${i.epa ? ` (EPA Reg. No. ${i.epa})` : ''}`)); }
  if ((v.pins || []).length) { L2.push('', 'Trouble spots:'); v.pins.forEach(p => L2.push(`${p.n}. ${p.label || 'Spot'} — ${gmap(p.lat, p.lng)}`)); }
  const sc = nbSorted(nbList(v).filter(x => x.crop)).map(x => `${x.dir}: ${x.crop}`); if (sc.length) L2.push('', 'Surrounding fields: ' + sc.join(' · '));
  L2.push('', 'Recommendation:', v.rec || 'Continue regular scouting.');
  if (v.followUp) L2.push('', `Next check: ${fmt(v.followUp)}`);
  if (v.scout) L2.push('', `— ${v.scout}`);
  return L2.join('\n');
}
const safe = s => String(s || 'field').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'field';
async function shareFile(name, data, type) {
  const file = new File([data], name, { type });
  try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; } } catch (e) { if (e?.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}
async function shareReport(id) {
  const v = visits.get(id), f = fields.get(v.fieldId) || {}, urls = {};
  for (const p of v.photos || []) urls[p] = await photoData(p);
  const css = `.replogo{float:right;height:72px;width:auto;margin:0 0 8px 16px}body{font:15px/1.5 Arial,sans-serif;color:#152018;max-width:860px;margin:24px auto;padding:0 16px}h2,h3{font-family:"Arial Narrow",Arial,sans-serif;color:#1f4d2b}.muted{color:#566358}.facts{display:grid;grid-template-columns:repeat(3,1fr);gap:8px 16px}.facts dt{font-size:12px;color:#566358}.facts dd{margin:0;font-weight:bold}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:6px;border-bottom:1px solid #d9dfd2;vertical-align:top}.pill{font-size:12px;font-weight:bold;padding:2px 8px;border:1.5px solid currentColor;border-radius:99px}.p-treat{color:#a8241c}.p-monitor{color:#8a5900}.p-none{color:#2d6a3a}.map{width:100%;max-width:700px;height:auto;border:1px solid #d9dfd2;border-radius:8px}.photos{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.photos img{width:100%;border-radius:6px}`;
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Scouting report ${esc(f.name || '')} ${esc(v.date)}</title><style>${css}</style></head><body>${reportBody(v, p => urls[p] || '')}</body></html>`;
  await shareFile(`Scouting report ${safe(f.name)} ${v.date}.html`, html, 'text/html');
}

// Where a report stands with the grower: waiting for approval, approved, or sent to their HCC Connect.
function sendBox(v) {
  const g = growerRecs.get(v.growerId || fields.get(v.fieldId)?.growerId), hasLogin = g && [...members.values()].some(m => m.role === 'grower' && m.growerId === g.id);
  const who = v.submittedBy ? esc(members.get(v.submittedBy)?.name || v.submittedBy) : 'a scout';
  const box = (color, inner) => `<div class="sec no-print" style="max-width:900px;margin-bottom:14px;border-left:5px solid ${color}">${inner}</div>`;
  if (!isBoss()) return box(v.shared ? 'var(--green, #2e7d32)' : 'var(--straw, #e6bf45)', `<b>${v.shared ? `Sent to ${esc(g?.name || 'the grower')} on ${fmt((v.sharedAt || '').slice(0, 10))}` : v.review === 'approved' ? 'Approved — not sent to the grower' : 'Waiting for approval'}</b><div class="small muted">Hoversten Crop Consulting reviews scout reports and sends them to growers. Editing a sent report takes it back for approval.</div>`);
  if (v.shared) return box('var(--green, #2e7d32)', `<div class="row" style="justify-content:space-between"><div><b>Sent to ${esc(g?.name || 'the grower')}</b> <span class="small muted">on ${fmt((v.sharedAt || '').slice(0, 10))}. They see it in HCC Connect${hasLogin ? '' : ' once they have a login (Settings → Team)'}. Changes you make show up for them right away.</span></div><button class="btn sm warn" data-act="unshareRep" data-id="${esc(v.id)}">${armed === 'u' + v.id ? 'Tap again' : 'Stop sharing'}</button></div>`);
  if (!g) return box('#999', `<b>Not sent</b> <span class="small muted">This field isn't linked to a grower yet. Edit the field and pick its grower to send reports.</span>`);
  const pend = v.review === 'pending';
  return box(pend ? 'var(--straw, #e6bf45)' : '#999', `<div class="row" style="justify-content:space-between"><div><b>${pend ? `Waiting for your approval` : `Not sent to ${esc(g.name)}`}</b> <span class="small muted">${pend ? `Submitted by ${who}${v.submitted ? ' on ' + fmt(v.submitted.slice(0, 10)) : ''}. Edit anything first if needed.` : v.review === 'approved' ? 'Approved, kept internal.' : ''}${hasLogin ? '' : ` ${esc(g.name)} doesn't have an HCC Connect login yet — add one in Settings → Team.`}</span></div>
    <div class="row">${pend && !v.rec && !v.mix ? `<button class="btn sm" data-act="recForVisit" data-id="${esc(v.id)}">Add recommendation</button>` : ''}<button class="btn sm go" data-act="sendRep" data-id="${esc(v.id)}">${pend ? 'Approve & send to grower' : 'Send to grower'}</button>${pend ? `<button class="btn sm" data-act="approveOnly" data-id="${esc(v.id)}">Approve, don't send</button>` : ''}</div></div>`);
}

/* ---------- Equipment on farms, and the retailer list ---------- */
const EQ_TYPES = { 'Power units': ['Tractor', 'Self-propelled sprayer', 'Combine', 'Swather / windrower', 'Floater / spreader truck'], Implements: ['Planter', 'Drill / air seeder', 'Pull-type sprayer', 'Tillage', 'Strip-till bar', 'Fertilizer / NH3 applicator', 'Beet harvester', 'Beet defoliator', 'Other'] };
const SELLS = ['Seed', 'Chemical', 'Fertilizer', 'Custom application', 'Agronomy / scouting', 'Soil sampling', 'Fuel', 'Equipment'];
const locsOf = r => r?.locations?.length ? r.locations : r?.town || r?.phone ? [{ id: 'main', town: r.town || '', phone: r.phone || '' }] : [];
/* Addresses: Street / Address line 2 / City, State, Zip. Older single-line addresses go in Street. */
const ADDR = ['street', 'line2', 'city', 'state', 'zip'];
const addrOf = (o, k = 'address') => { const a = o?.[k]; return a && typeof a === 'object' ? a : { street: typeof a === 'string' ? a : '', city: o?.town || '' }; };
const cityLine = a => [[a.city, a.state].filter(Boolean).join(', '), a.zip].filter(Boolean).join(' ');
const addrLines = a => [a.street, a.line2, cityLine(a)].filter(Boolean);
const addrHtml = a => addrLines(a).map(esc).join('<br>');
// Address boxes, by id prefix (grower form) or by class (repeating rows).
function addrInputs(a, pre, byClass) {
  const at = k => byClass ? `class="${pre}${k}"` : `id="${pre}${k}"`, lab = (k, t) => byClass ? '' : `<label for="${pre}${k}">${t}</label>`;
  return `<div class="addr" style="grid-column:1/-1">${byClass ? '' : '<label>Address</label>'}
    <input ${at('street')} value="${esc(a.street || '')}" placeholder="Street" aria-label="Street" autocomplete="address-line1">
    <input ${at('line2')} value="${esc(a.line2 || '')}" placeholder="Address line 2 (optional)" aria-label="Address line 2" autocomplete="address-line2" style="margin-top:4px">
    <div class="addr3" style="margin-top:4px"><input ${at('city')} value="${esc(a.city || '')}" placeholder="City" aria-label="City" autocomplete="address-level2"><input ${at('state')} value="${esc(a.state || '')}" placeholder="State" aria-label="State" maxlength="2" style="text-transform:uppercase" autocomplete="address-level1"><input ${at('zip')} value="${esc(a.zip || '')}" placeholder="Zip" aria-label="Zip" inputmode="numeric" autocomplete="postal-code"></div></div>`;
}
const readAddr = (get) => { const a = Object.fromEntries(ADDR.map(k => [k, get(k)])); a.state = a.state.toUpperCase(); return ADDR.some(k => a[k]) ? a : null; };
const mainLoc = r => { const l = locsOf(r); return l.find(x => x.id === r?.mainLoc) || l[0] || null; };
const locSummary = r => { const l = locsOf(r), m = mainLoc(r); return m ? `${locCity(m) || locName(m)}${l.length > 1 ? ` +${l.length - 1} more` : ''}` : ''; };
const locCity = l => addrOf(l).city || l.town || '';
const locName = l => { const a = addrOf(l); return [a.city || l.town, a.state].filter(Boolean).join(', ') || a.street || 'Location'; };
const locRow = (l = {}, main = false) => `<div class="locrow" data-id="${esc(l.id || uid())}" style="border-top:1px dashed var(--line);padding:8px 0"><div class="row" style="justify-content:space-between"><label title="Main location" style="display:flex;gap:6px;align-items:center;margin:0;color:inherit;font-weight:600"><input type="radio" name="lc-main" class="lc-main" ${main ? 'checked' : ''}> Main location</label><button type="button" class="btn sm warn" data-act="locDel" aria-label="Remove location">×</button></div>
  ${addrInputs(addrOf(l), 'lc-', true)}<div class="row" style="margin-top:4px"><input class="lc-phone" value="${esc(l.phone || '')}" placeholder="Phone" inputmode="tel" style="flex:1 1 140px" aria-label="Phone"><input class="lc-notes" value="${esc(l.notes || '')}" placeholder="Notes, e.g. chemical warehouse" style="flex:2 1 200px" aria-label="Notes"></div></div>`;
const retailerList = () => [...retailers.values()].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
const eqLine = e => [e.make, e.model].filter(Boolean).join(' ') + (e.size ? ` · ${e.size}` : '') + (e.details ? ` · ${e.details}` : '');
const buyLine = b => { const r = retailers.get(b.retailerId), lc = locsOf(r).find(l => l.id === b.locId); return `${r ? r.name : b.name || 'Retailer'}${lc && locsOf(r).length > 1 ? ` – ${locName(lc)}` : ''}${(b.what || []).length ? ` (${b.what.join(', ')})` : ''}${b.rep ? ` · rep ${b.rep}` : ''}`; };
function eqRow(e = {}) {
  return `<div class="eqrow" data-id="${esc(e.id || uid())}"><select class="eq-type" aria-label="Type">${Object.entries(EQ_TYPES).map(([g, l]) => `<optgroup label="${g}">${l.map(t => `<option ${t === e.type ? 'selected' : ''}>${t}</option>`).join('')}</optgroup>`).join('')}</select>
    <input class="eq-make" value="${esc(e.make || '')}" placeholder="Manufacturer, e.g. John Deere" aria-label="Manufacturer"><input class="eq-model" value="${esc(e.model || '')}" placeholder="Model, e.g. 1775NT" aria-label="Model">
    <input class="eq-size" value="${esc(e.size || '')}" placeholder="Width / size, e.g. 24 row 30 in, 120 ft, 1,200 gal" aria-label="Width or size"><input class="eq-details" value="${esc(e.details || '')}" placeholder="Details (optional)" aria-label="Details">
    <button type="button" class="btn sm warn" data-act="eqDel" aria-label="Remove">×</button></div>`;
}
function buyRow(b = {}) {
  const r = retailers.get(b.retailerId), what = r?.sells?.length ? r.sells : SELLS, dl = 'reps-' + (b.retailerId || 'x');
  return `<div class="buyrow" data-id="${esc(b.id || uid())}"><div class="row"><select class="by-ret" aria-label="Retailer" style="flex:1 1 220px"><option value="">Pick a retailer…</option>${retailerList().map(x => `<option value="${esc(x.id)}" ${x.id === b.retailerId ? 'selected' : ''}>${esc(x.name)}${mainLoc(x)?.town ? ` · ${esc(locSummary(x))}` : ''}</option>`).join('')}</select>
    ${locsOf(r).length > 1 ? `<select class="by-loc" aria-label="Location" style="flex:1 1 160px"><option value="">Any location</option>${[mainLoc(r), ...locsOf(r).filter(l => l !== mainLoc(r))].map(l => `<option value="${esc(l.id)}" ${l.id === b.locId ? 'selected' : ''}>${esc(locName(l))}${l === mainLoc(r) ? ' (main)' : ''}</option>`).join('')}</select>` : ''}
    <input class="by-rep" list="${dl}" value="${esc(b.rep || '')}" placeholder="Their rep" style="flex:1 1 180px" aria-label="Rep"><datalist id="${dl}">${(r?.reps || []).map(p => `<option value="${esc(p.name)}">`).join('')}</datalist>
    <button type="button" class="btn sm warn" data-act="buyDel" aria-label="Remove">×</button></div>
    <div class="row" style="margin-top:4px"><span class="small muted">Buys:</span>${what.map(w => `<label class="chk" style="display:flex;gap:5px;align-items:center;margin:0 10px 0 0;color:inherit;font-weight:500"><input type="checkbox" class="by-what" value="${esc(w)}" ${(b.what || []).includes(w) ? 'checked' : ''}> ${esc(w)}</label>`).join('')}</div></div>`;
}
const readEq = () => [...document.querySelectorAll('.eqrow')].map(r => { const g = c => r.querySelector('.eq-' + c)?.value.trim() || ''; return { id: r.dataset.id, type: g('type'), make: g('make'), model: g('model'), size: g('size'), details: g('details') }; }).filter(e => e.make || e.model || e.size || e.details);
const readBuys = () => [...document.querySelectorAll('.buyrow')].map(r => ({ id: r.dataset.id, retailerId: r.querySelector('.by-ret').value, locId: r.querySelector('.by-loc')?.value || '', rep: r.querySelector('.by-rep').value.trim(), what: [...r.querySelectorAll('.by-what:checked')].map(c => c.value) })).filter(b => b.retailerId);
// Retailers: entered once, with what they sell and their reps.
function retailersView() {
  const l = retailerList(), boss = isBoss();
  const users = id => growerList().filter(g => Object.values(g.farmInfo || {}).some(d => (d.buys || []).some(b => b.retailerId === id)));
  return `<div class="title"><h2>Retailers</h2><div class="row"><button class="btn" data-act="growersPage">← Growers</button>${boss ? '<button class="btn go" data-act="newRetailer">+ New retailer</button>' : ''}</div></div>
  <div class="list">${l.map(r => `<button class="item" data-act="${boss ? 'editRetailer' : 'growersPage'}" data-id="${esc(r.id)}"><div><h3>${esc(r.name)}${locsOf(r).length ? ` <span class="small muted" style="font-weight:500">· ${esc(locSummary(r))}</span>` : ''}</h3>
    <div class="small">${esc((r.sells || []).join(', '))}</div><div class="small muted">${(r.reps || []).map(p => esc([p.name, p.handles].filter(Boolean).join(': '))).join(' · ')}${users(r.id).length ? ` · used by ${users(r.id).map(g => esc(g.name)).join(', ')}` : ''}</div></div></button>`).join('')
    || `<div class="empty"><h2>No retailers yet</h2><p class="muted">Add the co-ops and dealers in your area, with what they sell and their reps. Then check them off in each grower's farm details.</p></div>`}</div>`;
}
const repRow = (p = {}) => `<div class="row reprow" style="margin:4px 0"><input class="rp-name" value="${esc(p.name || '')}" placeholder="Name" style="flex:1 1 160px" aria-label="Rep name"><input class="rp-handles" value="${esc(p.handles || '')}" placeholder="Handles, e.g. seed" style="flex:1 1 140px" aria-label="What they handle"><input class="rp-phone" value="${esc(p.phone || '')}" placeholder="Phone" inputmode="tel" style="flex:1 1 130px" aria-label="Phone"><input class="rp-email" value="${esc(p.email || '')}" placeholder="Email" inputmode="email" style="flex:1 1 180px" aria-label="Email"><button type="button" class="btn sm warn" data-act="repDel" aria-label="Remove rep">×</button></div>`;
function retailerForm() {
  const r = view.id ? retailers.get(view.id) || {} : {};
  return `<div class="title"><h2>${view.id ? 'Edit retailer' : 'New retailer'}</h2></div><form id="rtform" class="sec"><div class="grid">
    <div><label for="rt_name">Name</label><input id="rt_name" required value="${esc(r.name || '')}" placeholder="e.g. CHS Ag Services"></div>
    <div><label for="rt_phone">Main phone</label><input id="rt_phone" inputmode="tel" value="${esc(r.phone || '')}"></div></div>
    <label style="margin-top:12px">Locations <span class="small muted" style="font-weight:500">(tick the main one; lists show only it)</span></label><div id="locList">${(locsOf(r).length ? locsOf(r) : [{}]).map((l, i) => locRow(l, mainLoc(r) ? l.id === mainLoc(r).id : i === 0)).join('')}</div><button type="button" class="btn sm" data-act="locAdd">+ Add a location</button>
    <label style="margin-top:12px">Sells</label><div class="row">${SELLS.map(w => `<label class="chk" style="display:flex;gap:6px;align-items:center;margin:0 12px 0 0;color:inherit;font-weight:500"><input type="checkbox" class="rt-sell" value="${esc(w)}" ${(r.sells || []).includes(w) ? 'checked' : ''}> ${esc(w)}</label>`).join('')}</div>
    <label style="margin-top:12px">Reps</label><div id="repList">${(r.reps?.length ? r.reps : [{}]).map(repRow).join('')}</div><button type="button" class="btn sm" data-act="repAdd">+ Add a rep</button>
    <label for="rt_notes" style="margin-top:12px">Notes</label><textarea id="rt_notes">${esc(r.notes || '')}</textarea>
    <div class="row" style="margin-top:14px"><button class="btn go" type="submit">Save retailer</button><button class="btn" type="button" data-act="retailersPage">Cancel</button>
    ${view.id ? `<button class="btn warn" type="button" data-act="delRetailer" data-id="${esc(view.id)}" style="margin-left:auto">${armed === 'RT' + view.id ? 'Tap again to delete' : 'Delete'}</button>` : ''}</div></form>`;
}
function saveRetailer() {
  const g = k => document.getElementById('rt_' + k)?.value.trim() || '', base = view.id ? retailers.get(view.id) : { id: uid() };
  const locations = [...document.querySelectorAll('.locrow')].map(r => { const q = k => r.querySelector('.lc-' + k)?.value.trim() || '', ad = readAddr(q); return { id: r.dataset.id, ...(ad ? { address: ad } : {}), town: ad?.city || '', phone: q('phone'), notes: q('notes') }; }).filter(l => l.address || l.phone || l.notes);
  const mr = [...document.querySelectorAll('.locrow')].find(r => r.querySelector('.lc-main')?.checked), mainId = locations.some(l => l.id === mr?.dataset.id) ? mr.dataset.id : locations[0]?.id || '';
  const o = { ...base, name: g('name'), town: locations.find(l => l.id === mainId)?.town || '', locations, mainLoc: mainId, phone: g('phone'), notes: g('notes'), sells: [...document.querySelectorAll('.rt-sell:checked')].map(c => c.value),
    reps: [...document.querySelectorAll('.reprow')].map(r => Object.fromEntries(['name', 'handles', 'phone', 'email'].map(k => [k, r.querySelector('.rp-' + k).value.trim()]))).filter(p => p.name || p.phone || p.email) };
  if (!o.name) { toast('Name the retailer'); return; }
  put('retailers', o); toast('Retailer saved'); go(view.back || { name: 'retailers' });
}

/* ---------- Farm details: row widths, seeding rates, equipment… per farm (or the whole operation) ---------- */
const FD_TEXT = [['applicator', 'Who applies'], ['tillage', 'Tillage system'], ['drainage', 'Drainage / irrigation'], ['access', 'Access notes (gate codes, way in, parking)'], ['notes', 'Other notes']];
const FD_OLD = [['planter', 'Planter / drill (older note)'], ['sprayer', 'Sprayer (older note)'], ['retailer', 'Retailers (older note)'], ['reps', 'Reps (older note)']];
const FD_CROPS = () => cropKeys().filter(k => k !== 'fallow');
// A farm's details, with anything blank filled from the whole operation's.
function farmInfo(g, farm) {
  const a = g?.farmInfo?.['*'] || {}, b = farm ? g?.farmInfo?.[farm] || {} : {}, o = { ...a };
  Object.entries(b).forEach(([k, v]) => { if (v && typeof v !== 'object') o[k] = v; });
  o.rows = { ...(a.rows || {}), ...Object.fromEntries(Object.entries(b.rows || {}).filter(([, v]) => v)) };
  o.seed = { ...(a.seed || {}), ...Object.fromEntries(Object.entries(b.seed || {}).filter(([, v]) => v)) };
  o.equip = [...(a.equip || []), ...(b.equip || [])];
  const bb = b.buys || []; o.buys = [...bb, ...(a.buys || []).filter(x => !bb.some(y => y.retailerId === x.retailerId))];
  return o;
}
const TILE = ['', 'Pattern tiled', 'Partly tiled', 'Random / spot tile', 'No tile', 'Not sure'];
const FLD_TEXT = [['tileSpacing', 'Tile spacing (ft)'], ['tileDepth', 'Tile depth (ft)'], ['tileYear', 'Year tiled'], ['tileOutlet', 'Outlets / lift station'], ['soil', 'Soils (types, salinity, IDC-prone spots)'], ['hazards', 'Hazards (rocks, power lines, wells, wet spots)']];
// A field's details: its own, then its farm's, then the whole operation's.
function farmInfoOf(f) {
  const o = farmInfo(growerRecs.get(f?.growerId), f?.farm), d = f?.details || {};
  Object.entries(d).forEach(([k, v]) => { if (v && typeof v !== 'object') o[k] = v; });
  o.rows = { ...o.rows, ...Object.fromEntries(Object.entries(d.rows || {}).filter(([, v]) => v)) }; o.seed = { ...o.seed, ...Object.fromEntries(Object.entries(d.seed || {}).filter(([, v]) => v)) };
  return o;
}
const tileLine = d => d.tile ? [d.tile, d.tileSpacing ? `${d.tileSpacing} ft spacing` : '', d.tileDepth ? `${d.tileDepth} ft deep` : '', d.tileYear ? `in ${d.tileYear}` : ''].filter(Boolean).join(', ') : '';
function fieldDetailsSec(f) {
  if (!staff()) return '';
  const own = f.details || {}, d = farmInfoOf(f), mine = k => own[k] ? '' : ' <span class="small muted">(farm)</span>';
  const rows = FD_CROPS().filter(k => d.rows?.[k] || d.seed?.[k]).map(k => `<div><dt>${esc(cropLabel(k))}</dt><dd>${[d.rows?.[k] ? `${esc(d.rows[k])} in rows` : '', d.seed?.[k] ? `seeded ${esc(d.seed[k])}` : ''].filter(Boolean).join(' · ')}${own.rows?.[k] || own.seed?.[k] ? '' : ' <span class="small muted">(farm)</span>'}</dd></div>`);
  const tx = [['tile', 'Tile', tileLine(d)], ['tileOutlet', 'Outlets / lift station'], ['soil', 'Soils'], ['hazards', 'Hazards'], ...FD_TEXT.map(([k, l]) => [k, l.split(' (')[0]])].filter(([k, , v]) => v ?? d[k]).map(([k, l, v]) => `<div><dt>${esc(l)}</dt><dd style="white-space:pre-wrap">${esc(v ?? d[k])}${mine(k)}</dd></div>`);
  const any = rows.length || tx.length;
  return `<div class="sec"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Field details</h2>${isBoss() ? `<button class="btn sm" data-act="editFieldDetails" data-id="${esc(f.id)}">${Object.keys(own).length ? 'Edit' : '+ Add details'}</button>` : ''}</div>
  ${any ? `<dl class="facts" style="margin-top:8px">${[...rows, ...tx].join('')}</dl>` : '<p class="small muted" style="margin:6px 0 0">Tile, soils, hazards, row widths and access for this field. Anything left blank comes from the farm details.</p>'}</div>`;
}
const rowWidthOf = (f, crop) => num(farmInfoOf(f).rows?.[crop]);
const fdLines = d => [...FD_CROPS().filter(k => d.rows?.[k] || d.seed?.[k]).map(k => `<div><dt>${esc(cropLabel(k))}</dt><dd>${[d.rows?.[k] ? `${esc(d.rows[k])} in rows` : '', d.seed?.[k] ? `seeded ${esc(d.seed[k])}` : ''].filter(Boolean).join(' · ')}</dd></div>`),
  ...((d.equip || []).length ? [`<div style="grid-column:1/-1"><dt>Equipment</dt><dd>${d.equip.map(e => `<div><b>${esc(e.type)}</b>: ${esc(eqLine(e))}</div>`).join('')}</dd></div>`] : []),
  ...((d.buys || []).length ? [`<div style="grid-column:1/-1"><dt>Buys from</dt><dd>${d.buys.map(b => `<div>${esc(buyLine(b))}</div>`).join('')}</dd></div>`] : []),
  ...[...FD_TEXT, ...FD_OLD].filter(([k]) => d[k]).map(([k, l]) => `<div><dt>${esc(l.split(' (')[0])}</dt><dd style="white-space:pre-wrap">${esc(d[k])}</dd></div>`)].join('');
function farmDetailsSec(g) {
  if (!staff()) return '';
  const keys = ['*', ...(g.farms || [])];
  return `<div class="sec"><h2>Farm details</h2><p class="small muted" style="margin:0 0 8px">Row widths, seeding rates, equipment and access, entered once. Each farm uses the whole operation's details for anything left blank. Row widths fill in stand counts.</p>
  ${keys.map(k => { const own = g.farmInfo?.[k] || {}, d = k === '*' ? own : farmInfo(g, k), any = fdLines(own);
    return `<div style="border-top:1px solid var(--line);padding:8px 0"><div class="row" style="justify-content:space-between"><h3 style="font-size:20px;margin:0">${esc(k === '*' ? 'Whole operation' : k)}</h3>${isBoss() ? `<button class="btn sm" data-act="editFarm" data-id="${esc(g.id + '|' + k)}">${any ? 'Edit' : '+ Add details'}</button>` : ''}</div>
    ${any ? `<dl class="facts" style="margin-top:6px">${fdLines(d)}</dl>` : `<p class="small muted" style="margin:4px 0 0">${k === '*' ? 'Nothing yet.' : 'Uses the whole operation\'s details.'}</p>`}</div>`; }).join('')}</div>`;
}
function farmForm() {
  const fl = view.fid ? fields.get(view.fid) : null, g = growerRecs.get(fl ? fl.growerId : view.gid) || {}, k = view.farm, d = fl ? fl.details || {} : g.farmInfo?.[k] || {}, base = fl ? farmInfo(g, fl.farm) : k === '*' ? {} : farmInfo(g, '');
  return `<div class="title"><h2>${fl ? `Field details · ${esc(fl.name)}` : `Farm details · ${esc(k === '*' ? 'Whole operation' : k)}`}</h2><p class="muted" style="margin:0">${esc([g.name, fl?.farm].filter(Boolean).join(' · '))}</p></div><form id="fdform" class="sec">
  ${fl ? `<h3 style="font-size:20px;margin:0 0 6px">Tile and soils</h3><div class="grid" style="margin-bottom:12px"><div><label for="fd_tile">Tile</label><select id="fd_tile">${TILE.map(t => `<option ${t === (d.tile || '') ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    ${FLD_TEXT.map(([f, l]) => `<div ${['tileOutlet', 'soil', 'hazards'].includes(f) ? 'style="grid-column:1/-1"' : ''}><label for="fd_${f}">${l}</label><input id="fd_${f}" value="${esc(d[f] || '')}"></div>`).join('')}</div>` : ''}
  <h3 style="font-size:20px;margin:0 0 6px">By crop</h3>${fl || k !== '*' ? `<p class="small muted" style="margin:0 0 6px">Leave blank to use the ${fl ? 'farm' : 'whole operation'}'s (shown in gray).</p>` : ''}
  <div class="scroll"><table class="ratetab"><thead><tr><th>Crop</th><th>Row width (in)</th><th>Usual seeding rate</th></tr></thead><tbody>${FD_CROPS().map(c => `<tr><td><b>${esc(cropLabel(c))}</b></td>
    <td><input class="fd-row" data-crop="${c}" inputmode="decimal" value="${esc(d.rows?.[c] || '')}" placeholder="${esc(base.rows?.[c] || (c === 'sugarbeet' ? 'e.g. 22' : ['wheat', 'canola'].includes(c) ? 'e.g. 7.5' : 'e.g. 30'))}" style="width:100px"></td>
    <td><input class="fd-seed" data-crop="${c}" value="${esc(d.seed?.[c] || '')}" placeholder="${esc(base.seed?.[c] || (c === 'corn' ? 'e.g. 32,000 seeds/ac' : c === 'soybean' ? 'e.g. 140,000 seeds/ac' : c === 'wheat' ? 'e.g. 1.4 million/ac' : ''))}"></td></tr>`).join('')}</tbody></table></div>
  ${fl ? '' : `<h3 style="font-size:20px;margin:16px 0 4px">Equipment</h3>${k !== '*' ? '<p class="small muted" style="margin:0 0 6px">The whole operation\'s equipment is included; add only what\'s specific to this farm.</p>' : ''}
    <div id="eqList">${(d.equip || []).map(eqRow).join('')}</div><button type="button" class="btn sm" data-act="eqAdd">+ Add equipment</button>
    <h3 style="font-size:20px;margin:16px 0 4px">Retailers they buy from</h3>${retailers.size ? '' : '<p class="small muted" style="margin:0 0 6px">Add retailers first: Growers → Retailers.</p>'}
    <div id="buyList">${(d.buys || []).map(buyRow).join('')}</div><div class="row"><button type="button" class="btn sm" data-act="buyAdd">+ Add a retailer</button><button type="button" class="btn sm" data-act="retailersPage">Manage retailers</button></div>
    ${FD_OLD.some(([f]) => d[f]) ? `<div class="grid" style="margin-top:10px">${FD_OLD.filter(([f]) => d[f]).map(([f, l]) => `<div style="grid-column:1/-1"><label for="fd_${f}">${l} <span class="muted">(clear it once moved above)</span></label><textarea id="fd_${f}" rows="2">${esc(d[f])}</textarea></div>`).join('')}</div>` : ''}`}
  <div class="grid" style="margin-top:12px">${FD_TEXT.map(([f, l]) => `<div ${['access', 'notes', 'reps', 'retailer'].includes(f) ? 'style="grid-column:1/-1"' : ''}><label for="fd_${f}">${l}</label>${['access', 'notes', 'reps', 'retailer'].includes(f) ? `<textarea id="fd_${f}" rows="2" placeholder="${esc(base[f] || (f === 'retailer' ? 'e.g. CHS Ag Services: chemical, fertilizer\nCentra Sota: seed' : ''))}">${esc(d[f] || '')}</textarea>` : `<input id="fd_${f}" value="${esc(d[f] || '')}" placeholder="${esc(base[f] || '')}">`}</div>`).join('')}</div>
  <div class="row" style="margin-top:14px"><button class="btn go" type="submit">${fl ? 'Save field details' : 'Save farm details'}</button><button class="btn" type="button" data-act="${fl ? 'field' : 'grower'}" data-id="${esc(fl ? fl.id : view.gid)}">Cancel</button></div></form>`;
}
function saveFarm() {
  const fl = view.fid ? fields.get(view.fid) : null, g = growerRecs.get(view.gid);
  const pick = cls => Object.fromEntries([...document.querySelectorAll(cls)].map(x => [x.dataset.crop, x.value.trim()]).filter(([, v]) => v));
  const d = { rows: pick('.fd-row'), seed: pick('.fd-seed'), ...Object.fromEntries([...FD_TEXT, ...FD_OLD].map(([f]) => [f, document.getElementById('fd_' + f)?.value.trim() || '']).filter(([, v]) => v)) };
  if (!fl) { d.equip = readEq(); d.buys = readBuys(); }
  if (Object.values(d.rows).some(v => num(v) == null)) { toast('Row widths should be numbers (inches)'); return; }
  if (fl) { ['tile', ...FLD_TEXT.map(x => x[0])].forEach(f => { const v = document.getElementById('fd_' + f)?.value.trim(); if (v) d[f] = v; }); put('fields', { ...fl, details: d }); toast('Field details saved'); go({ name: 'field', id: fl.id }); return; }
  if (!g) return;
  put('growers', { ...g, farmInfo: { ...(g.farmInfo || {}), [view.farm]: d } }); toast('Farm details saved'); go({ name: 'grower', id: g.id });
}

/* ---------- Stand counts: several counts by zone, averaged ---------- */
const STAND_M = { row: 'Plants in a length of row', beet: 'Plants per 100 ft of row (sugarbeets)', sqft: 'Plants per square foot (drilled)' };
const defMethod = (crop, rw) => crop === 'sugarbeet' ? 'beet' : ['wheat', 'canola'].includes(crop) || (rw && rw <= 10) ? 'sqft' : 'row';
const thouLen = rw => rw ? Math.round(43560 / 1000 / (rw / 12) * 10) / 10 : null;   // 1/1000 acre of row
function standCalc(s) {
  if (!s) return { zones: [], avg: null, n: 0 };
  const rw = num(s.rowIn), len = s.method === 'beet' ? 100 : num(s.len) || thouLen(rw), area = num(s.area) || 1;
  const pa = n => s.method === 'sqft' ? n / area * 43560 : rw && len ? n * 43560 / (len * rw / 12) : null;
  const raw = n => s.method === 'sqft' ? n / area : n;
  const cs = (s.counts || []).filter(c => num(c.n) != null).map(c => ({ zone: c.zone || 'Field', n: num(c.n) }));
  const by = new Map(); cs.forEach(c => { if (!by.has(c.zone)) by.set(c.zone, []); by.get(c.zone).push(c.n); });
  const avg = l => l.reduce((a, b) => a + b, 0) / l.length;
  const zones = [...by].map(([z, l]) => ({ zone: z, n: l.length, raw: avg(l.map(raw)), pa: pa(avg(l)) }));
  const all = cs.map(c => c.n);
  return { zones, n: all.length, raw: all.length ? avg(all.map(raw)) : null, avg: all.length ? pa(avg(all)) : null, len, rw, unit: s.method === 'sqft' ? 'plants/sq ft' : s.method === 'beet' ? 'per 100 ft' : len ? `per ${len} ft` : '' };
}
const fmtPA = x => x == null ? '—' : Math.round(x).toLocaleString();
function standOut(s) {
  const c = standCalc(s); if (!c.n) return '<p class="small muted" style="margin:6px 0 0">Add counts to see the average.</p>';
  if (c.avg == null) return '<p class="small" style="margin:6px 0 0;color:var(--red)">Enter the row width to convert to plants per acre.</p>';
  return `<div class="small" style="margin-top:6px">${c.zones.length > 1 ? c.zones.map(z => `<div>${esc(z.zone)}: <b>${fmtPA(z.pa)}</b> plants/ac <span class="muted">(${r3(z.raw)} ${c.unit}, ${z.n} count${z.n === 1 ? '' : 's'})</span></div>`).join('') : ''}
    <div style="font-size:16px;margin-top:4px">Field average: <b>${fmtPA(c.avg)} plants/ac</b> <span class="muted small">(${r3(c.raw)} ${c.unit}, ${c.n} count${c.n === 1 ? '' : 's'})</span></div></div>`;
}
function standForm(d, f, crop) {
  const rw0 = rowWidthOf(f, crop), s = d.stands || { method: defMethod(crop, rw0), rowIn: rw0 ? String(rw0) : '', counts: [{ zone: '', n: '' }] }, m = s.method || 'row';
  const zl = [...new Set([...(s.counts || []).map(c => c.zone).filter(Boolean), 'Zone 1', 'Zone 2', 'Zone 3', 'Low ground', 'Hilltop', 'Headland'])];
  return `<div class="sec" id="standSec"><h2>Stand counts</h2>
  ${d.stand && !d.stands ? `<p class="small muted" style="margin:0 0 6px">Entered before: ${esc(d.stand)} plants/ac. Add counts below to replace it.</p>` : ''}
  <div class="grid"><div><label for="st_method">Method</label><select id="st_method">${Object.entries(STAND_M).map(([k, l]) => `<option value="${k}" ${k === m ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    ${m !== 'sqft' ? `<div><label for="st_row">Row width (in)</label><input id="st_row" inputmode="decimal" value="${esc(s.rowIn || '')}" placeholder="${rw0 ? rw0 : 'e.g. 30'}">${rw0 ? '<div class="small muted">From farm details</div>' : ''}</div>` : ''}
    ${m === 'row' ? `<div><label for="st_len">Length of row counted (ft)</label><input id="st_len" inputmode="decimal" value="${esc(s.len || '')}" placeholder="${thouLen(num(s.rowIn) || rw0) ? thouLen(num(s.rowIn) || rw0) + ' = 1/1000 acre' : 'e.g. 17.4'}"></div>` : ''}
    ${m === 'sqft' ? `<div><label for="st_area">Area of each count (sq ft)</label><input id="st_area" inputmode="decimal" value="${esc(s.area || '')}" placeholder="1 (or hoop area, e.g. 2.4)"></div>` : ''}</div>
  <div id="stRows" style="margin-top:8px">${(s.counts || []).map((c, i) => standRow(c, i, m)).join('')}</div><datalist id="zoneList">${zl.map(z => `<option value="${esc(z)}">`).join('')}</datalist>
  <button type="button" class="btn sm" data-act="stAdd">+ Add count</button><div id="standOut">${standOut(s)}</div></div>`;
}
const standRow = (c, i, m) => `<div class="row strow" style="margin:4px 0"><input class="st-zone" list="zoneList" value="${esc(c.zone || '')}" placeholder="Zone (optional)" style="flex:1 1 140px" aria-label="Zone"><input class="st-n" inputmode="decimal" value="${esc(c.n ?? '')}" placeholder="${m === 'beet' ? 'Plants in 100 ft' : m === 'sqft' ? 'Plants counted' : 'Plants counted'}" style="flex:1 1 120px" aria-label="Count ${i + 1}"><button type="button" class="btn sm warn" data-act="stDel" aria-label="Remove count">×</button></div>`;
function readStand() {
  const m = document.getElementById('st_method')?.value; if (!m) return null;
  const counts = [...document.querySelectorAll('.strow')].map(r => ({ zone: r.querySelector('.st-zone').value.trim(), n: r.querySelector('.st-n').value.trim() })).filter(c => c.n || c.zone);
  return { method: m, rowIn: document.getElementById('st_row')?.value.trim() || '', len: document.getElementById('st_len')?.value.trim() || '', area: document.getElementById('st_area')?.value.trim() || '', counts };
}
function standReport(v) {
  const c = standCalc(v.stands); if (!c.n || c.avg == null) return '';
  const s = v.stands;
  return `<h3 style="font-size:20px;margin:14px 0 6px">Stand counts</h3><table><thead><tr><th>Zone</th><th>Counts</th><th>Average</th><th>Plants / ac</th></tr></thead><tbody>${c.zones.map(z => `<tr><td>${esc(z.zone)}</td><td>${z.n}</td><td>${r3(z.raw)} ${esc(c.unit)}</td><td><b>${fmtPA(z.pa)}</b></td></tr>`).join('')}
  ${c.zones.length > 1 ? `<tr><td><b>Field</b></td><td>${c.n}</td><td>${r3(c.raw)} ${esc(c.unit)}</td><td><b>${fmtPA(c.avg)}</b></td></tr>` : ''}</tbody></table>
  <p class="small muted" style="margin:4px 0 0">${esc(STAND_M[s.method] || '')}${s.method !== 'sqft' && c.rw ? `, ${c.rw} in rows` : ''}${s.method === 'sqft' && num(s.area) && num(s.area) !== 1 ? `, ${s.area} sq ft per count` : ''}.</p>`;
}

/* ---------- Who scouted: from the signed-in account ---------- */
const ownerName = () => { try { return localStorage.getItem('fs:myname') || localStorage.getItem('fs:scout') || ''; } catch { return ''; } };
const myName = () => isBoss() ? ownerName() || (user?.email || '').split('@')[0] || 'Owner' : me.name || user?.email || '';
const teamNames = () => [...new Set([myName(), ...[...members.values()].filter(m => m.role !== 'grower').map(m => m.name || m.id)])].filter(Boolean);
function scoutField(d) {
  if (!isBoss()) return `<div><label for="v_scout">Scouted by</label><input id="v_scout" value="${esc(view.vid && d.scout ? d.scout : myName())}" readonly style="background:var(--soft, #f3f4ef)"></div>`;
  const cur = d.scout || myName(), l = [...new Set([cur, ...teamNames()])].filter(Boolean);
  return `<div><label for="v_scout">Scouted by</label><select id="v_scout">${l.map(n => `<option ${n === cur ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>`;
}

/* ---------- Weather from the National Weather Service ---------- */
async function nwsWeather(lat, lng) {
  if (DEMO) return '79°F, Sunny, wind S 8 mph, 52% humidity (example weather, demo)';
  const j = u => fetch(u, { headers: { Accept: 'application/geo+json' } }).then(r => { if (!r.ok) throw new Error('Weather service ' + r.status); return r.json(); });
  const pt = await j(`https://api.weather.gov/points/${(+lat).toFixed(4)},${(+lng).toFixed(4)}`);
  const st = await j(pt.properties.observationStations), sid = st.features?.[0]?.properties?.stationIdentifier; if (!sid) throw new Error('No weather station nearby');
  const ob = (await j(`https://api.weather.gov/stations/${sid}/observations/latest`)).properties;
  const F = c => c == null ? null : Math.round(c * 9 / 5 + 32), mph = k => k == null ? null : Math.round(k / 1.609);
  const dir = x => x == null ? '' : ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'][Math.round(x / 22.5) % 16];
  const t = F(ob.temperature?.value), w = mph(ob.windSpeed?.value), g = mph(ob.windGust?.value), rh = ob.relativeHumidity?.value;
  return [t != null ? `${t}°F` : '', ob.textDescription || '', w != null ? (w === 0 ? 'calm' : `wind ${dir(ob.windDirection?.value)} ${w} mph${g ? ` gusting ${g}` : ''}`) : '', rh != null ? `${Math.round(rh)}% humidity` : ''].filter(Boolean).join(', ')
    + ` (NWS ${sid}${ob.timestamp ? ', ' + new Date(ob.timestamp).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''})`;
}
/* ---------- Map layers: planting, variety, fertilizer, zone and yield maps on a field ---------- */
const LKINDS = { planting: 'Planting / as-planted', population: 'Population', variety: 'Variety', fert: 'Fertilizer / Rx', zone: 'Zones', yield: 'Yield', soil: 'Soil samples', ssurgo: 'Soil types (Web Soil Survey)', other: 'Other' };
const guessKind = n => /popul|\bpop\b/i.test(n) ? 'population' : /variet|hybrid/i.test(n) ? 'variety' : /plant|seed/i.test(n) ? 'planting' : /fert|nitrogen|potash|phos|\brx\b|presc|urea|lime/i.test(n) ? 'fert' : /zone|\bmz\b/i.test(n) ? 'zone' : /yield|harvest/i.test(n) ? 'yield' : /soil|sample|grid/i.test(n) ? 'soil' : 'other';
const fieldLayers = fid => [...layers.values()].filter(l => l.fieldId === fid).sort((a, b) => (b.year || '').localeCompare(a.year || '') || (a.name || '').localeCompare(b.name || ''));
const layerOn = new Set();   // layers switched on, this session
const layerOp = new Map(), layerRefs = new Map();   // see-through setting per layer (this session), and what's drawn for each
const opOf = l => layerOp.get(l.id) ?? l.op ?? (l.type === 'image' ? .7 : .6);
let aligning = null;          // { id, b } while lining up a picture over the field
const LAYER_MAX = 880000;     // stays under the database's 1 MB per record
const featsOf = l => { try { return JSON.parse(l.feats || '[]'); } catch { return []; } };
const rnd6 = c => [Math.round(c[0] * 1e6) / 1e6, Math.round(c[1] * 1e6) / 1e6];
function simplify(pts, tol) {   // Douglas–Peucker, in degrees
  if (pts.length < 4 || !tol) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; const st = [[0, pts.length - 1]];
  while (st.length) { const [a, b] = st.pop(); let mx = 0, at = -1; const [x1, y1] = pts[a], [x2, y2] = pts[b], dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy || 1e-18;
    for (let i = a + 1; i < b; i++) { const t = Math.max(0, Math.min(1, ((pts[i][0] - x1) * dx + (pts[i][1] - y1) * dy) / L2)), ex = x1 + t * dx - pts[i][0], ey = y1 + t * dy - pts[i][1], d = ex * ex + ey * ey; if (d > mx) { mx = d; at = i; } }
    if (at > 0 && mx > tol * tol) { keep[at] = 1; st.push([a, at], [at, b]); } }
  return pts.filter((_, i) => keep[i]);
}
// Shapes stored compactly; very detailed maps are simplified (and point maps thinned) to fit.
function packFeats(feats) {
  let tol = 0, every = 1;
  for (let k = 0; k < 12; k++) {
    const s = r => simplify(r.map(rnd6), tol), pts = feats.filter(f => f.pt);
    const out = JSON.stringify(feats.filter((f, i) => !f.pt || pts.indexOf(f) % every === 0).map(f => ({ p: f.props || {}, ...(f.polys ? { polys: f.polys.map(p => p.map(s).filter(r => r.length > 3)).filter(p => p.length) } : f.line ? { line: s(f.line) } : { pt: rnd6(f.pt) }) })));
    if (out.length <= LAYER_MAX) return { feats: out, thinned: tol > 0 || every > 1 };
    if (pts.length > feats.length / 2) every *= 2; else tol = tol ? tol * 2.5 : 3e-6;
  }
  throw new Error('This map is too detailed to store. Export it with fewer zones or points and try again.');
}
// Which attribute to color by: a rate, variety or zone column if there is one.
function pickAttr(feats) {
  const keys = [...new Set(feats.flatMap(f => Object.keys(f.props || f.p || {})))], vals = k => feats.map(f => (f.props || f.p || {})[k]).filter(v => v !== '' && v != null);
  const varied = keys.filter(k => new Set(vals(k)).size > 1);
  return varied.find(k => /rate|target|appl|ratemass|seed|variet|hybrid|product|zone|yld|yield|vol/i.test(k)) || varied[0] || '';
}
const RAMP = ['#d7191c', '#fdae61', '#ffffbf', '#a6d96a', '#1a9641'];
function layerStyle(l, feats) {
  const a = l.attr, vals = feats.map(f => f.p?.[a]).filter(v => v !== '' && v != null), nums = vals.map(num).filter(v => v != null);
  if (a && nums.length && nums.length >= vals.length * .9 && new Set(nums).size > 6) {
    const s = [...nums].sort((x, y) => x - y), brk = [1, 2, 3, 4].map(i => s[Math.floor(i * s.length / 5)]);
    const col = f => { const n = num(f.p?.[a]); if (n == null) return '#999'; let i = 0; while (i < 4 && n >= brk[i]) i++; return RAMP[i]; };
    return { col, leg: RAMP.map((c, i) => [c, `${r3(i ? brk[i - 1] : s[0])} – ${r3(i < 4 ? brk[i] : s.at(-1))}`]) };
  }
  if (a && vals.length) { const cats = [...new Set(vals.map(String))].sort((x, y) => x.localeCompare(y, undefined, { numeric: true })).slice(0, 40), cc = Object.fromEntries(cats.map((c, i) => [c, PALETTE[i % PALETTE.length]]));
    return { col: f => cc[String(f.p?.[a])] || '#999', leg: cats.map(c => [cc[c], c]) }; }
  return { col: () => '#e6bf45', leg: [] };
}
function fieldBounds(f, aspect) {
  const p = geomOf(f).flat(2), c = locOf(f);
  let s, w, n, e;
  if (p.length) { s = Math.min(...p.map(x => x[1])); n = Math.max(...p.map(x => x[1])); w = Math.min(...p.map(x => x[0])); e = Math.max(...p.map(x => x[0])); }
  else { const lat = c?.lat ?? CFG.startView.lat, lng = c?.lng ?? CFG.startView.lng; s = lat - .004; n = lat + .004; w = lng - .006; e = lng + .006; }
  if (!aspect) return [[s, w], [n, e]];
  // Fit the picture around the field, keeping its shape.
  const cl = (s + n) / 2, cg = (w + e) / 2, kx = Math.cos(cl * Math.PI / 180), Wm = (e - w) * kx, Hm = n - s;
  let W, H; if (aspect > Wm / Hm) { W = Wm * 1.15; H = W / aspect; } else { H = Hm * 1.15; W = H * aspect; }
  return [[cl - H / 2, cg - W / 2 / kx], [cl + H / 2, cg + W / 2 / kx]];
}
// A legend picture, small enough to sit beside the image in one record.
function keyImage(c) { let mx = 700, q = .8, url = ''; for (let k = 0; k < 8; k++) { const sc = Math.min(1, mx / Math.max(c.width, c.height)), o = document.createElement('canvas'); o.width = Math.round(c.width * sc); o.height = Math.round(c.height * sc); const x = o.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, o.width, o.height); x.drawImage(c, 0, 0, o.width, o.height); url = o.toDataURL('image/jpeg', q); if (url.length <= KEY_MAX) break; if (q > .55) q -= .1; else mx = Math.round(mx * .8); } return url; }
const KEY_MAX = 120000;   // legend picture; it shares the 1 MB record with the map picture
function shrinkCanvas(c, max = LAYER_MAX) {
  let mx = 1800, q = .75, url;
  for (let k = 0; k < 8; k++) {
    const sc = Math.min(1, mx / Math.max(c.width, c.height)), o = document.createElement('canvas'); o.width = Math.round(c.width * sc); o.height = Math.round(c.height * sc);
    const x = o.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, o.width, o.height); x.drawImage(c, 0, 0, o.width, o.height);
    url = o.toDataURL('image/jpeg', q); if (url.length <= max) return { img: url, w: o.width, h: o.height };
    if (q > .5) q -= .1; else mx = Math.round(mx * .8);
  }
  throw new Error('That picture is too large to store');
}
async function pdfImage(file) {
  const pdfjs = await import('./pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = new URL('./pdf.worker.min.mjs', import.meta.url).href;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise, pg = await doc.getPage(1);
  const v0 = pg.getViewport({ scale: 1 }), v = pg.getViewport({ scale: Math.min(4, 2400 / Math.max(v0.width, v0.height)) });
  const c = document.createElement('canvas'); c.width = Math.round(v.width); c.height = Math.round(v.height);
  const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  await pg.render({ canvasContext: ctx, canvas: c, viewport: v }).promise;
  return { ...shrinkCanvas(c), pages: doc.numPages };
}
async function fileImage(file) {
  const b = await createImageBitmap(file), c = document.createElement('canvas'); c.width = b.width; c.height = b.height; c.getContext('2d').drawImage(b, 0, 0); return shrinkCanvas(c);
}
/* ---------- Picking a page and cutting out the map (PDFs and pictures) ---------- */
async function loadPdf(file) { const pdfjs = await import('./pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = new URL('./pdf.worker.min.mjs', import.meta.url).href; return pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise; }
async function renderPage(doc, n, long) {
  const pg = await doc.getPage(n), v0 = pg.getViewport({ scale: 1 }), v = pg.getViewport({ scale: Math.min(6, long / Math.max(v0.width, v0.height)) });
  const c = document.createElement('canvas'); c.width = Math.round(v.width); c.height = Math.round(v.height); const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  await pg.render({ canvasContext: ctx, canvas: c, viewport: v }).promise; return c;
}
function overlay(html) { const o = document.createElement('div'); o.className = 'cropview'; o.innerHTML = html; document.body.appendChild(o); return o; }
// Several pages: show them all and let the user pick one.
function pickPage(doc) {
  return new Promise(async ok => {
    const n = Math.min(doc.numPages, 60), o = overlay(`<div class="cropbar"><b>Pick the page with the map</b> <span class="small">${doc.numPages} pages${doc.numPages > 60 ? ' (first 60 shown)' : ''}</span><span style="flex:1"></span><button class="btn" data-x="cancel">Cancel</button></div><div class="pagegrid"></div>`);
    o.querySelector('[data-x=cancel]').onclick = () => { o.remove(); ok(0); };
    const grid = o.querySelector('.pagegrid');
    for (let k = 1; k <= n; k++) { const b = document.createElement('button'); b.className = 'pagethumb'; b.innerHTML = `<span class="small">Page ${k}</span>`; b.onclick = () => { o.remove(); ok(k); }; grid.appendChild(b); }
    for (let k = 1; k <= n && o.isConnected; k++) { try { const c = await renderPage(doc, k, 260); const im = new Image(); im.src = c.toDataURL('image/jpeg', .7); grid.children[k - 1].prepend(im); } catch {} }
  });
}
// Drag a box around the map; returns the cut-out canvas (or the whole page), or null to cancel.
function cropCanvas(src, canBack, opt = {}) {
  return new Promise(ok => {
    const o = overlay(`<div class="cropbar"><b>${esc(opt.title || 'Drag a box around the map')}</b><button class="btn sm" data-x="zout" aria-label="Zoom out">−</button><button class="btn sm" data-x="zin" aria-label="Zoom in">+</button><span class="small">Zoom in on a small map first, then drag.</span><span style="flex:1"></span>${canBack ? '<button class="btn" data-x="back">← Pages</button>' : ''}${opt.skip ? '<button class="btn" data-x="skip">Skip, no legend</button>' : '<button class="btn" data-x="cancel">Cancel</button><button class="btn" data-x="whole">Use the whole page</button>'}<button class="btn go" data-x="use" disabled>Use this part</button></div>
      <div class="cropwrap"><div class="cropstage"><img alt="Page"><div class="cropsel" hidden></div></div></div>`);
    const img = o.querySelector('img'), sel = o.querySelector('.cropsel'), stage = o.querySelector('.cropstage'), use = o.querySelector('[data-x=use]');
    img.src = src.toDataURL('image/jpeg', .85);
    let a = null, r = null;
    const pt = e => { const b = img.getBoundingClientRect(); return [Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)), Math.max(0, Math.min(1, (e.clientY - b.top) / b.height))]; };
    const draw = () => { if (!r) return; sel.hidden = false; Object.assign(sel.style, { left: r[0] * 100 + '%', top: r[1] * 100 + '%', width: (r[2] - r[0]) * 100 + '%', height: (r[3] - r[1]) * 100 + '%' }); use.disabled = (r[2] - r[0]) < .02 || (r[3] - r[1]) < .02; };
    stage.addEventListener('pointerdown', e => { e.preventDefault(); stage.setPointerCapture(e.pointerId); a = pt(e); r = [a[0], a[1], a[0], a[1]]; draw(); });
    stage.addEventListener('pointermove', e => { if (!a) return; const p = pt(e); r = [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.max(a[0], p[0]), Math.max(a[1], p[1])]; draw(); });
    stage.addEventListener('pointerup', () => { a = null; });
    let z = 1, base = 0; const zoom = k => { if (!base) base = img.getBoundingClientRect().width; z = Math.max(1, Math.min(6, z * k)); Object.assign(img.style, { maxWidth: 'none', maxHeight: 'none', width: base * z + 'px' }); };
    o.querySelector('[data-x=zin]').onclick = () => zoom(1.5); o.querySelector('[data-x=zout]').onclick = () => zoom(1 / 1.5);
    const done = v => { o.remove(); ok(v); };
    o.querySelector('[data-x=cancel]')?.addEventListener('click', () => done(null));
    o.querySelector('[data-x=skip]')?.addEventListener('click', () => done('skip'));
    o.querySelector('[data-x=back]')?.addEventListener('click', () => done('back'));
    o.querySelector('[data-x=whole]')?.addEventListener('click', () => done(src));
    use.onclick = () => { const [x0, y0, x1, y1] = r, w = Math.round((x1 - x0) * src.width), h = Math.round((y1 - y0) * src.height), c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(src, Math.round(x0 * src.width), Math.round(y0 * src.height), w, h, 0, 0, w, h); done(c); };
    o._r = v => { r = v; draw(); };   // tests
  });
}
// A PDF: pick a page (if more than one), then cut out the map.
async function pdfPickCrop(file) {
  const doc = await loadPdf(file);
  for (;;) {
    const n = doc.numPages > 1 ? await pickPage(doc) : 1; if (!n) return null;
    busy = 'Reading map…'; const page = await renderPage(doc, n, 3200);
    const c = await cropCanvas(page, doc.numPages > 1); if (c === 'back') continue; if (!c) return null;
    const k = await cropCanvas(page, false, { title: 'Now drag a box around the legend (key)', skip: true });
    return { c, key: k && k !== 'skip' ? k : null, page: n, pages: doc.numPages };
  }
}
async function addLayerFiles(files, f) {
  const one = files[0], e = (one.name.split('.').pop() || '').toLowerCase(), base = one.name.replace(/\.[^.]+$/, '');
  busy = 'Reading map…'; render();
  try {
    let l = { id: uid(), fieldId: f.id, growerId: f.growerId || '', name: base, kind: guessKind(one.name), year: season, created: today() };
    if (['pdf', 'png', 'jpg', 'jpeg', 'webp', 'heic', 'heif', 'gif'].includes(e)) {
      let cut;
      if (e === 'pdf') cut = await pdfPickCrop(one);
      else { const bm = await createImageBitmap(one), c0 = document.createElement('canvas'); c0.width = bm.width; c0.height = bm.height; c0.getContext('2d').drawImage(bm, 0, 0); const c = await cropCanvas(c0, false); if (c) { const k = await cropCanvas(c0, false, { title: 'Now drag a box around the legend (key)', skip: true }); cut = { c, key: k && k !== 'skip' ? k : null }; } else cut = null; }
      if (!cut) { busy = ''; render(); return; }
      const key = cut.key ? keyImage(cut.key) : '', im = { ...shrinkCanvas(cut.c, LAYER_MAX - key.length) }, b = fieldBounds(f, im.w / im.h);
      if (cut.page) l.name = cut.pages > 1 ? `${l.name} (page ${cut.page})` : l.name;
      l = { ...l, type: 'image', img: im.img, b, op: .7, ...(key ? { keyImg: key } : {}) };
      await put('layers', l); layerOn.add(l.id); aligning = { id: l.id, b }; busy = ''; render();
      toast('Drag the corners to line it up with the field, then tap Save position'); return;
    }
    const feats = await Geo.read(files); if (!feats.length) throw new Error('No shapes found in that file');
    const pk = packFeats(feats); l = { ...l, type: 'vector', feats: pk.feats, n: feats.length, attr: pickAttr(feats) };
    await put('layers', l); layerOn.add(l.id); busy = ''; render(); toast(`Map added: ${feats.length} shape${feats.length === 1 ? '' : 's'}${pk.thinned ? ' (simplified to fit)' : ''}`);
  } catch (err) { busy = ''; render(); toast(err.message || String(err)); }
}
// Draws the switched-on layers on a field map; returns legends.
// The key on the map itself: each switched-on layer's colors, or the legend cut from its PDF.
function mapKey(el, f) {
  const on = fieldLayers(f.id).filter(l => layerOn.has(l.id) && (l.type === 'image' ? l.keyImg : true)); el.querySelector('.mapkey')?.remove(); if (!on.length) return;
  const parts = on.map(l => { if (l.type === 'image') return `<div class="mk"><b>${esc(l.name)}</b><img src="${l.keyImg}" alt="Legend for ${esc(l.name)}"></div>`;
    const st = layerStyle(l, featsOf(l)); if (!st.leg.length) return ''; return `<div class="mk"><b>${esc(l.name)}${l.attr ? ` · ${esc(l.attr)}` : ''}</b>${st.leg.slice(0, 14).map(([c, t]) => `<div class="mkrow"><i style="background:${c}"></i>${esc(t)}</div>`).join('')}${st.leg.length > 14 ? `<div class="small">+${st.leg.length - 14} more</div>` : ''}</div>`; }).filter(Boolean);
  if (!parts.length) return;
  const d = document.createElement('div'); d.className = 'mapkey'; d.innerHTML = `<button type="button" class="mkhead" aria-expanded="true">Key ▾</button><div class="mkbody">${parts.join('')}</div>`;
  d.querySelector('.mkhead').onclick = ev => { ev.stopPropagation(); const b = d.querySelector('.mkbody'); b.hidden = !b.hidden; ev.target.textContent = b.hidden ? 'Key ▸' : 'Key ▾'; };
  ['pointerdown', 'wheel', 'dblclick', 'touchstart'].forEach(t => d.addEventListener(t, ev => ev.stopPropagation(), { passive: true }));
  el.appendChild(d);
}
function drawLayers(m, f) {
  const el = document.getElementById('fmap'); if (el) mapKey(el, f);
  fieldLayers(f.id).filter(l => layerOn.has(l.id) || aligning?.id === l.id).forEach(l => {
    if (l.type === 'image') { const ov = L.imageOverlay(l.img, aligning?.id === l.id ? aligning.b : bOf(l) || fieldBounds(fields.get(l.fieldId) || {}), { opacity: aligning?.id === l.id ? aligning.op ?? opOf(l) : opOf(l), interactive: false }).addTo(m); layerRefs.set(l.id, [ov]); if (aligning?.id === l.id) alignHandles(m, ov); return; }
    const fs = featsOf(l), st = layerStyle(l, fs), tip = x => esc([l.attr ? `${l.attr}: ${x.p?.[l.attr] ?? '—'}` : '', ...Object.entries(x.p || {}).filter(([k]) => k !== l.attr).slice(0, 4).map(([k, v]) => `${k}: ${v}`)].filter(Boolean).join(' · '));
    const refs = [], op = opOf(l); layerRefs.set(l.id, refs);
    fs.forEach(x => { const c = st.col(x);
      const sh = x.polys ? L.polygon(M.toLL(x.polys), { color: c, weight: 1, opacity: op, fillColor: c, fillOpacity: op }) : x.line ? L.polyline(x.line.map(([a, b]) => [b, a]), { color: c, weight: 4, opacity: op }) : L.circleMarker([x.pt[1], x.pt[0]], { radius: 4, color: c, weight: 0, fillColor: c, fillOpacity: op });
      sh.bindTooltip(tip(x)).addTo(m); refs.push(sh); });
  });
}
function alignHandles(m, ov) {
  const ico = t => L.divIcon({ className: 'alh', html: `<span>${t}</span>`, iconSize: [34, 34] });
  const nw = L.marker([aligning.b[1][0], aligning.b[0][1]], { draggable: true, icon: ico('↖') }).addTo(m), se = L.marker([aligning.b[0][0], aligning.b[1][1]], { draggable: true, icon: ico('↘') }).addTo(m);
  const mid = () => [(aligning.b[0][0] + aligning.b[1][0]) / 2, (aligning.b[0][1] + aligning.b[1][1]) / 2], mv = L.marker(mid(), { draggable: true, icon: ico('✥') }).addTo(m);
  const set = () => { ov.setBounds(aligning.b); nw.setLatLng([aligning.b[1][0], aligning.b[0][1]]); se.setLatLng([aligning.b[0][0], aligning.b[1][1]]); mv.setLatLng(mid()); };
  nw.on('drag', e => { const p = e.target.getLatLng(); aligning.b = [[aligning.b[0][0], p.lng], [p.lat, aligning.b[1][1]]]; ov.setBounds(aligning.b); mv.setLatLng(mid()); });
  se.on('drag', e => { const p = e.target.getLatLng(); aligning.b = [[p.lat, aligning.b[0][1]], [aligning.b[1][0], p.lng]]; ov.setBounds(aligning.b); mv.setLatLng(mid()); });
  let from = null; mv.on('dragstart', () => { from = mid(); }).on('drag', e => { const p = e.target.getLatLng(), dl = p.lat - from[0], dg = p.lng - from[1]; from = [p.lat, p.lng]; aligning.b = aligning.b.map(([a, b]) => [a + dl, b + dg]); ov.setBounds(aligning.b); nw.setLatLng([aligning.b[1][0], aligning.b[0][1]]); se.setLatLng([aligning.b[0][0], aligning.b[1][1]]); });
  const norm = () => { const [[a, b], [c, d]] = aligning.b; aligning.b = [[Math.min(a, c), Math.min(b, d)], [Math.max(a, c), Math.max(b, d)]]; set(); };
  [nw, se].forEach(k => k.on('dragend', norm)); mv.on('dragend', set);
}
function alignBar(f) {
  const l = aligning && layers.get(aligning.id); if (!l || l.fieldId !== f.id) return '';
  return `<div class="alignbar"><div><b>Lining up "${esc(l.name)}"</b><div class="small">Drag ↖ and ↘ to stretch it and ✥ to move it until the field on the picture sits on the boundary.</div></div>
    <div class="row"><label class="small" style="margin:0;color:inherit;display:flex;gap:6px;align-items:center">Fade <input type="range" id="al_op" min="0.2" max="1" step="0.05" value="${aligning.op ?? l.op ?? .7}" style="width:130px"></label><button class="btn sm" data-act="alFit">Start over</button>
    <span style="flex:1"></span><button class="btn sm" data-act="alCancel">Cancel lining up</button><button class="btn sm go" data-act="alSave">Done, save position</button></div></div>`;
}
/* ---------- Soil map from the USDA soil survey (the data behind Web Soil Survey) ---------- */
const SDA_URL = 'https://sdmdataaccess.sc.egov.usda.gov/Tabular/post.rest';
const soilBusy = new Set();
const gkOf = f => { const g = f?.geom || ''; let h = 0; for (let i = 0; i < g.length; i++) h = (h * 31 + g.charCodeAt(i)) | 0; return String(h); };
const soilLayerOf = fid => fieldLayers(fid).find(l => l.kind === 'ssurgo');
function polysWkt(polys) {
  const ring = r => { const c = r.map(p => `${(+p[0]).toFixed(6)} ${(+p[1]).toFixed(6)}`); if (c[0] !== c.at(-1)) c.push(c[0]); return `(${c.join(', ')})`; };
  return `MULTIPOLYGON(${polys.map(p => `(${p.map(ring).join(', ')})`).join(', ')})`;
}
// Polygons out of WKT (POLYGON, MULTIPOLYGON or GEOMETRYCOLLECTION); lines and points are skipped.
function wktPolys(s) {
  let i = 0; const out = [], sp = () => { while (/\s/.test(s[i])) i++; };
  const word = () => { sp(); const m = /^[A-Z]+/i.exec(s.slice(i)); i += m ? m[0].length : 0; return (m?.[0] || '').toUpperCase(); };
  const nest = () => { sp(); if (s[i] !== '(') return null; i++; const a = [];
    for (;;) { sp(); if (s[i] === '(') a.push(nest()); else { let j = i; while (i < s.length && s[i] !== ',' && s[i] !== ')') i++; const t = s.slice(j, i).trim(); if (t) a.push(t.split(/\s+/).slice(0, 2).map(Number)); }
      sp(); if (s[i] === ',') { i++; continue; } if (s[i] === ')') { i++; return a; } return a; } };
  const geom = () => { const t = word(); sp(); if (s.slice(i, i + 5).toUpperCase() === 'EMPTY') { i += 5; return; }
    if (t === 'GEOMETRYCOLLECTION') { sp(); i++; for (;;) { geom(); sp(); if (s[i] === ',') { i++; continue; } i++; return; } }
    const b = nest(); if (!b) return; if (t === 'POLYGON') out.push(b); else if (t === 'MULTIPOLYGON') b.forEach(p => out.push(p)); };
  try { geom(); } catch {}
  return out.filter(p => p[0]?.length > 3);
}
async function sdaQuery(sql) {
  const r = await fetch(SDA_URL, { method: 'POST', body: new URLSearchParams({ query: sql, format: 'JSON+COLUMNNAME' }) });
  if (!r.ok) throw new Error(`The soil survey service didn't answer (${r.status}). Try again later.`);
  const t = await r.text(); if (!t.trim()) return [];
  const j = JSON.parse(t), tb = j.Table || []; if (tb.length < 2) return [];
  const [cols, ...rows] = tb; return rows.map(r => Object.fromEntries(cols.map((c, k) => [c, r[k]])));
}
async function soilsFor(polys) {
  const g = `geometry::STGeomFromText('${polysWkt(polys)}', 4326).MakeValid()`;
  const rows = await sdaQuery(`SELECT P.mukey, M.musym, M.muname, M.farmlndcl, A.drclassdcd, A.slopegraddcp, A.hydgrpdcd, P.mupolygongeo.STIntersection(${g}).STAsText() AS wkt
    FROM mupolygon P INNER JOIN mapunit M ON M.mukey = P.mukey LEFT OUTER JOIN muaggatt A ON A.mukey = P.mukey
    WHERE P.mupolygongeo.STIntersects(${g}) = 1`);
  const by = new Map();
  rows.forEach(r => { const ps = wktPolys(r.wkt || ''); if (!ps.length) return; const u = by.get(r.mukey) || { ...r, polys: [] }; u.polys.push(...ps); by.set(r.mukey, u); });
  return [...by.values()].map(u => ({ ...u, ac: Geo.acres(u.polys) })).filter(u => u.ac > .05).sort((a, b) => b.ac - a.ac);
}
async function ensureSoils(f, force) {
  if (!f?.geom || !isBoss() || soilBusy.has(f.id)) return;
  if (DEMO || !navigator.onLine) { if (force) toast(DEMO ? 'Soil maps are turned off in the demo' : 'You need a connection to get the soil map'); return; }
  const old = soilLayerOf(f.id), gk = gkOf(f); if (old && old.gk === gk && !force) return;
  soilBusy.add(f.id); if (force && !editing()) render();
  try {
    const polys = geomOf(f), units = await soilsFor(polys); if (!units.length) throw new Error('No soil survey data was found for this boundary');
    const total = Geo.acres(polys) || units.reduce((t, u) => t + u.ac, 0);
    const feats = units.map(u => ({ polys: u.polys, props: { Soil: `${u.musym} – ${u.muname}`, 'Map unit': u.musym, Drainage: u.drclassdcd || '', 'Slope %': u.slopegraddcp ?? '', 'Hydrologic group': u.hydgrpdcd || '', 'Farmland class': u.farmlndcl || '' } }));
    const pk = packFeats(feats), cur = fields.get(f.id) || f;
    const soils = units.map(u => ({ sym: u.musym, name: u.muname, ac: +u.ac.toFixed(1), pct: Math.round(u.ac / total * 100), drain: u.drclassdcd || '', slope: u.slopegraddcp ?? '', hyd: u.hydgrpdcd || '', farm: u.farmlndcl || '' }));
    await put('layers', { ...(old || {}), id: old?.id || uid(), fieldId: f.id, growerId: cur.growerId || '', name: 'Soils (Web Soil Survey)', kind: 'ssurgo', type: 'vector', feats: pk.feats, n: feats.length, attr: 'Soil', op: old?.op ?? .55, gk, soils, source: 'USDA NRCS Soil Survey (SSURGO)', fetched: today(), created: old?.created || today() });
    toast(`Soil map ${old ? 'updated' : 'added'}: ${soils.length} soil type${soils.length === 1 ? '' : 's'} on ${cur.name || 'the field'}`);
  } catch (e) { if (force) toast(e.message || String(e)); else console.warn('Soil map', e); }
  finally { soilBusy.delete(f.id); if (!editing()) render(); }
}
function soilTable(f) {
  const l = soilLayerOf(f.id); if (!l?.soils?.length) return '';
  return `<details class="soiltab" style="margin-top:8px"><summary style="cursor:pointer"><b>Soil types</b> <span class="small muted">· ${l.soils.length} from the USDA soil survey${l.fetched ? ', ' + fmt(l.fetched) : ''}</span></summary>
  <div class="scroll"><table style="margin-top:6px"><thead><tr><th>Map unit</th><th>Soil</th><th>Acres</th><th>% of field</th><th>Drainage</th><th>Slope %</th></tr></thead><tbody>${l.soils.map(s => `<tr><td><b>${esc(s.sym)}</b></td><td>${esc(s.name)}${s.farm ? `<div class="small muted">${esc(s.farm)}</div>` : ''}</td><td>${s.ac}</td><td>${s.pct}%</td><td>${esc(s.drain || '—')}</td><td>${esc(String(s.slope ?? '—'))}</td></tr>`).join('')}</tbody></table></div>
  <p class="small muted" style="margin:4px 0 0">Soil survey maps are made at a scale of about 1:12,000 to 1:24,000, so lines are approximate. Source: USDA NRCS, Web Soil Survey.</p></details>`;
}
function layersSec(f) {
  const l = fieldLayers(f.id), boss = isBoss();
  if (!l.length && !boss) return '';
  return `<div class="layers" style="margin-top:10px">
  <div class="row" style="justify-content:space-between"><b>Map layers</b><span class="row" style="gap:6px">${boss && f.geom && !DEMO ? `<button class="btn sm" data-act="getSoils" data-id="${esc(f.id)}" ${soilBusy.has(f.id) ? 'disabled' : ''}>${soilBusy.has(f.id) ? 'Getting soil map…' : soilLayerOf(f.id) ? 'Refresh soil map' : '+ Soil map'}</button>` : ''}${boss ? fileBtn('lfile', busy === 'Reading map…' ? busy : '+ Add a map', 'btn sm', 'multiple accept=".zip,.shp,.dbf,.prj,.shx,.kml,.kmz,.geojson,.json,.pdf,.png,.jpg,.jpeg,.webp,.heic"') : ''}</span></div>
  ${l.length ? `<div class="list" style="margin-top:6px">${l.map(x => { const on = layerOn.has(x.id), st = on && x.type === 'vector' ? layerStyle(x, featsOf(x)) : null;
    return `<div class="item" style="cursor:default;display:block"><div class="row" style="justify-content:space-between"><label style="display:flex;gap:8px;align-items:center;margin:0;color:inherit;font-weight:600"><input type="checkbox" class="l-on" data-id="${esc(x.id)}" ${on ? 'checked' : ''} style="width:20px;height:20px"> ${esc(x.name)}</label>
      <span class="small muted">${esc([LKINDS[x.kind] || 'Map', x.year, x.type === 'image' ? 'picture' : `${x.n || ''} shapes`].filter(Boolean).join(' · '))}</span>${boss ? `<button class="btn sm" data-act="editLayer" data-id="${esc(x.id)}">Edit</button>` : ''}</div>
      ${on ? `<label class="small" style="display:flex;gap:8px;align-items:center;margin:6px 0 0;color:inherit;font-weight:500">See-through <input type="range" class="l-op" data-id="${esc(x.id)}" min="0.1" max="1" step="0.05" value="${opOf(x)}" style="flex:1;max-width:260px" aria-label="${esc(x.name)} transparency"> Solid</label>` : ''}
      ${st?.leg.length ? `<div class="dlegend" style="font-size:13px">${x.attr ? `<b>${esc(x.attr)}</b>` : ''}${st.leg.slice(0, 16).map(([c, t]) => `<span><i style="background:${c};height:12px;width:16px"></i>${esc(t)}</span>`).join('')}${st.leg.length > 16 ? `<span class="muted">+${st.leg.length - 16} more</span>` : ''}</div>` : ''}</div>`; }).join('')}</div>`
    : `<p class="small muted" style="margin:4px 0 0">Add planting, variety, fertilizer, zone or yield maps. Shapefiles (.zip, or .shp with .dbf and .prj), KML/KMZ and GeoJSON become colored layers. PDFs and pictures are laid over the field for you to line up. The soil map comes in by itself when you add a boundary.</p>`}${soilTable(f)}</div>`;
}
function layerForm() {
  const l = layers.get(view.id); if (!l) return '<p>Map not found.</p>';
  const keys = l.type === 'vector' ? [...new Set(featsOf(l).flatMap(x => Object.keys(x.p || {})))] : [];
  return `<div class="title"><h2>Edit map layer</h2><p class="muted" style="margin:0">${esc(fields.get(l.fieldId)?.name || '')}</p></div><form id="lform" class="sec"><div class="grid">
    <div><label for="l_name">Name</label><input id="l_name" value="${esc(l.name || '')}"></div>
    <div><label for="l_kind">Kind of map</label><select id="l_kind">${Object.entries(LKINDS).map(([k, t]) => `<option value="${k}" ${k === l.kind ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div><label for="l_year">Season</label><input id="l_year" inputmode="numeric" value="${esc(l.year || '')}"></div>
    ${l.type === 'vector' ? `<div><label for="l_attr">Color by</label><select id="l_attr"><option value="">One color</option>${keys.map(k => `<option ${k === l.attr ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select></div>`
      : `<div><label for="l_op">Fade (0.2 to 1)</label><input id="l_op" type="number" min="0.2" max="1" step="0.05" value="${esc(l.op ?? .7)}"></div>`}</div>
    ${l.keyImg ? `<div style="margin-top:10px"><label>Legend (key)</label><img src="${l.keyImg}" alt="Legend" style="max-width:260px;border:1px solid var(--line);border-radius:6px;display:block"><label style="display:flex;gap:8px;align-items:center;margin-top:6px;color:inherit;font-weight:500"><input type="checkbox" id="l_nokey"> Remove this legend</label></div>` : ''}
    ${l.type === 'image' ? `<div style="margin-top:14px"><label>Position on the field</label><button class="btn" type="button" data-act="alStart" data-id="${esc(l.id)}">Line up on the map…</button><span class="small muted" style="margin-left:8px">Saves the changes above first.</span></div>` : ''}
    <div class="row" style="margin-top:18px;border-top:1px solid var(--line);padding-top:12px"><button class="btn go" type="submit">Save changes</button><button class="btn" type="button" data-act="field" data-id="${esc(l.fieldId)}">Cancel</button>
    <button class="btn warn" type="button" data-act="delLayer" data-id="${esc(l.id)}" style="margin-left:auto">${armed === 'L' + l.id ? 'Tap again to delete' : 'Delete map'}</button></div></form>`;
}
function saveLayerQuiet() { const l = layers.get(view.id), g = k => document.getElementById('l_' + k)?.value.trim() ?? ''; if (!l) return; const o = { ...l, name: g('name') || l.name, kind: g('kind'), year: g('year') }; if (l.type === 'image') o.op = Math.min(1, Math.max(.2, num(g('op')) ?? .7)); if (document.getElementById('l_nokey')?.checked) delete o.keyImg; put('layers', o); }
function saveLayer() {
  const l = layers.get(view.id), g = k => document.getElementById('l_' + k)?.value.trim() ?? '';
  const o = { ...l, name: g('name') || l.name, kind: g('kind'), year: g('year') };
  if (l.type === 'vector') o.attr = g('attr'); else o.op = Math.min(1, Math.max(.2, num(g('op')) ?? .7));
  if (document.getElementById('l_nokey')?.checked) delete o.keyImg;
  put('layers', o); layerOn.add(o.id); toast('Map saved'); go({ name: 'field', id: l.fieldId });
}

/* ---------- Main map: color fields by drift sensitivity to a product or tank mix ---------- */
const driftBy = () => { try { return localStorage.getItem('fs:driftby') || ''; } catch { return ''; } };
function driftItems() {
  const v = driftBy(), [t, id] = [v.slice(0, 1), v.slice(2)];
  if (t === 'p' && products.has(id)) return { items: [{ productId: id }], name: products.get(id).name };
  if (t === 'm' && mixes.has(id)) return { items: (mixes.get(id).items || []).filter(i => i.productId), name: mixes.get(id).name };
  return null;
}
const driftPicker = () => `<select id="m_drift" aria-label="Drift sensitivity to"><option value="">Sensitivity to…</option>${mixList().length ? `<optgroup label="Tank mixes">${mixList().map(m => `<option value="m:${esc(m.id)}" ${driftBy() === 'm:' + m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</optgroup>` : ''}<optgroup label="Products">${productList().filter(p => p.type !== 'Adjuvant').map(p => `<option value="p:${esc(p.id)}" ${driftBy() === 'p:' + p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</optgroup></select>`;
/* ---------- Weed control ratings and prices on products ---------- */
// Ratings are 0–10 (NDSU-style). Letters work too: E 9, G 8, F 7, P 5, N 2.
const RLET = { E: 9, G: 8, F: 7, P: 5, N: 2 };
const rateNum = v => { const s = String(v ?? '').trim().toUpperCase(); if (!s) return null; if (RLET[s[0]] != null && !/\d/.test(s)) return RLET[s[0]] - (s.includes('-') ? .5 : 0) + (s.includes('+') ? .5 : 0); const n = num(s); return n == null ? null : Math.max(0, Math.min(10, n)); };
const ratingOf = (p, weed) => { const r = p?.ratings || {}, k = Object.keys(r).find(x => x.toLowerCase() === String(weed).toLowerCase()); return k ? rateNum(r[k]) : null; };
function ratingsBox(p) {
  const r = p.ratings || {}, extra = Object.keys(r).filter(k => !WEEDS.some(w => w.toLowerCase() === k.toLowerCase())), list = [...WEEDS, ...extra], n = Object.values(r).filter(v => rateNum(v) != null).length;
  return `<details class="pest" style="margin-top:14px"><summary style="cursor:pointer;font-weight:700;font-size:18px">Weed control ratings ${n ? `<span class="small muted" style="font-weight:500">· ${n} rated</span>` : ''}</summary>
  <p class="small muted" style="margin:6px 0">0–10, or letters as in the NDSU guide (E 9, G 8, F 7, P 5, N 2). Leave blank if the label doesn't list it. Used to check chemical plans against the weeds you've scouted.</p>
  <div class="driftgrid" id="ratingList">${list.map(w => `<label class="dsite"><span>${esc(w)}</span><input class="p-rate" data-weed="${esc(w)}" value="${esc(r[w] ?? r[Object.keys(r).find(k => k.toLowerCase() === w.toLowerCase())] ?? '')}" style="width:70px" aria-label="${esc(w)} rating"></label>`).join('')}</div>
  <div class="row" style="margin-top:6px"><input id="p_newweed" placeholder="Another weed" style="max-width:220px"><button type="button" class="btn sm" data-act="addWeedRate">+ Add weed</button></div>
  <p class="small muted" style="margin:10px 0 0">Soil residual is set under <b>Mixing and application → Activity</b>.</p></details>`;
}
const readRatings = () => Object.fromEntries([...document.querySelectorAll('.p-rate')].map(x => [x.dataset.weed, x.value.trim()]).filter(([, v]) => v));
// Prices are kept apart from products (only you can read them).
const PER = ['gal', 'qt', 'pt', 'fl oz', 'lb', 'oz', 'ton', 'acre'];
const priceOf = id => prices.get(id) || null;
// Cost per acre of one item at its rate, or null.
// The price that applies: this farm's, else this grower's, else the general one.
function priceFor(pid, gid, farm) {
  const rows = gid ? gpRows(gid).filter(r => r.productId === pid && num(r.price) != null) : [], g = rows.find(r => r.farm === farm) || rows.find(r => r.farm === '*'); if (g) return g;
  const pr = priceOf(pid); if (!pr) return null; const f = pr.farms || {}, hit = (gid && (f[`${gid}|${farm || ''}`] || f[`${gid}|*`])); return hit && num(hit.price) != null ? hit : num(pr.price) != null ? pr : null; }
function costAc(i, gid, farm) { const pr = priceFor(i.productId, gid, farm); if (!pr) return null; if (pr.per === 'acre') return num(pr.price);
  if (i.unit === '% v/v') return null; const a = convAmt(i.rate, i.unit, pr.per === 'ton' ? 'lb' : pr.per); return a == null ? null : a * num(pr.price) / (pr.per === 'ton' ? 2000 : 1); }
const money = x => x == null ? '—' : '$' + x.toFixed(2);
const priceBox = p => isBoss() ? `<h3 style="font-size:20px;margin:16px 0 4px">Price (your reference only)</h3><p class="small muted" style="margin:0 0 6px">Kept separately from the product; growers and scouts never see it. Used for cost per acre in plans.</p>
  <div class="row"><span class="small" style="min-width:150px"><b>General price</b></span><input id="p_price" inputmode="decimal" value="${esc(priceOf(p.id)?.price || '')}" placeholder="e.g. 32.50" style="max-width:140px" aria-label="Price"> <span>per</span> <select id="p_per" style="width:auto">${PER.map(u => `<option ${u === (priceOf(p.id)?.per || (DRY[p.unit] ? 'lb' : 'gal')) ? 'selected' : ''}>${u}</option>`).join('')}</select></div>
  <p class="small muted" style="margin:8px 0 0">A grower's own prices (booked or quoted, by farm) are on that grower's page under <b>Input prices</b>, and growers can enter them in HCC Connect.</p>` : '';
function priceRow(r = {}, p = {}) {
  const g = growerRecs.get(r.gid), per = r.per || priceOf(p.id)?.per || (DRY[p.unit] ? 'lb' : 'gal');
  return `<div class="row pfrow" style="margin:4px 0"><select class="pf-g" style="flex:1 1 180px" aria-label="Grower"><option value="">Pick a grower…</option>${growerList().map(x => `<option value="${esc(x.id)}" ${x.id === r.gid ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
    <select class="pf-f" style="flex:1 1 150px" aria-label="Farm"><option value="*">Whole operation</option>${(g?.farms || []).map(fm => `<option ${fm === r.farm ? 'selected' : ''}>${esc(fm)}</option>`).join('')}</select>
    <input class="pf-p" inputmode="decimal" value="${esc(r.price || '')}" placeholder="Price" style="max-width:110px" aria-label="Price"><select class="pf-u" style="width:auto" aria-label="Per">${PER.map(u => `<option ${u === per ? 'selected' : ''}>${u}</option>`).join('')}</select>
    <button type="button" class="btn sm warn" data-act="pfDel" aria-label="Remove">×</button></div>`;
}

/* ---------- PPE checklist (saved as plain text so reports read the same) ---------- */
const PPE = ['Long-sleeved shirt and long pants', 'Coveralls over short-sleeved shirt and short pants', 'Chemical-resistant gloves', 'Shoes plus socks', 'Chemical-resistant footwear plus socks', 'Protective eyewear', 'Face shield or goggles', 'Chemical-resistant apron (mixing and loading)', 'Chemical-resistant headgear for overhead exposure', 'Respirator (see label for type)'];
const ppeKey = t => t.toLowerCase().replace(/[^a-z]/g, '');
function ppeSplit(txt) {
  let rest = String(txt || ''); const on = new Set();
  PPE.forEach(x => { const re = new RegExp(x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'); if (re.test(rest)) { on.add(x); rest = rest.replace(re, ''); } });
  rest = rest.split(/[,;\n]/).map(t => t.trim()).filter(t => t && !/^(and|plus)$/i.test(t)).join(', ');
  return { on, rest };
}
function ppeBox(txt) {
  const { on, rest } = ppeSplit(txt);
  return `<div><label>Personal protective equipment from the label</label><div class="ppe-list" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:2px 12px;margin:4px 0">${PPE.map((x, i) => `<label class="chk" style="font-weight:normal"><input type="checkbox" class="p-ppe" value="${esc(x)}" ${on.has(x) ? 'checked' : ''}> ${esc(x)}</label>`).join('')}</div>
  <input id="p_ppeOther" value="${esc(rest)}" placeholder="Other PPE from the label (optional)" aria-label="Other PPE"></div>`;
}
const readPpe = () => [...document.querySelectorAll('.p-ppe:checked')].map(c => c.value).concat((document.getElementById('p_ppeOther')?.value || '').trim() || []).join(', ');

/* ---------- Input prices for a grower (entered by you or by the grower) ---------- */
const gpRows = gid => gprices.get(gid)?.rows || [];
function gpRow(r = {}, g) {
  const p = products.get(r.productId), per = r.per || (p && DRY[p.unit] ? 'lb' : 'gal');
  return `<div class="row gprow" data-id="${esc(r.id || uid())}" data-by="${esc(r.by || '')}" style="margin:4px 0;border-top:1px dashed var(--line);padding-top:6px">
    <select class="gp-p" style="flex:2 1 220px" aria-label="Product"><option value="">Pick a product…</option>${prodOptions().replace(`value="${esc(r.productId || '§')}"`, `value="${esc(r.productId || '§')}" selected`)}</select>
    <select class="gp-f" style="flex:1 1 150px" aria-label="Farm"><option value="*">All farms</option>${(g?.farms || []).map(fm => `<option ${fm === r.farm ? 'selected' : ''}>${esc(fm)}</option>`).join('')}</select>
    <input class="gp-v" inputmode="decimal" value="${esc(r.price || '')}" placeholder="Price $" style="max-width:110px" aria-label="Price"><select class="gp-u" style="width:auto" aria-label="Per">${PER.map(u => `<option ${u === per ? 'selected' : ''}>${u}</option>`).join('')}</select>
    <button type="button" class="btn sm warn" data-act="gpDel" aria-label="Remove">×</button>${r.by ? `<span class="small muted" style="flex-basis:100%">Entered by ${r.by === 'grower' ? 'the grower' : 'Hoversten Crop Consulting'}${r.updated ? ' · ' + fmt(r.updated) : ''}</span>` : ''}</div>`;
}
function gpSec(g) {
  if (!isBoss()) return '';
  const l = gpRows(g.id);
  return `<div class="sec"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Input prices</h2><button class="btn sm" data-act="gpEdit" data-id="${esc(g.id)}">${l.length ? 'Edit' : '+ Add prices'}</button></div>
  <p class="small muted" style="margin:4px 0 8px">What this grower pays (booked or quoted). Used for their plans' cost per acre ahead of your general prices. ${esc(g.name)} can add and change these in HCC Connect too.</p>
  ${l.length ? `<table><thead><tr><th>Product</th><th>Farm</th><th>Price</th><th>Entered by</th></tr></thead><tbody>${l.map(r => `<tr><td>${esc(products.get(r.productId)?.name || 'Product')}</td><td>${esc(r.farm === '*' ? 'All farms' : r.farm)}</td><td>$${esc(r.price)} / ${esc(r.per)}</td><td class="small">${r.by === 'grower' ? 'Grower' : 'HCC'}${r.updated ? ' · ' + fmt(r.updated) : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="small muted" style="margin:0">None yet.</p>'}</div>`;
}
function gpForm() {
  const gid = staff() ? view.gid : me.growerId, g = growerRecs.get(gid) || { id: gid, farms: [] }, l = gpRows(gid);
  return `<div class="title"><h2>${staff() ? `Input prices · ${esc(g.name || '')}` : 'My input prices'}</h2></div><form id="gpform" class="sec">
    <p class="small" style="margin-top:0">${staff() ? 'Prices this grower pays. Plans use a farm’s price first, then "All farms", then your general price.' : 'Enter what you pay for products so Hoversten Crop Consulting can estimate what a program will cost you. Only you and Hoversten Crop Consulting can see these.'}</p>
    <div id="gpList">${l.map(r => gpRow(r, g)).join('')}</div>
    <button type="button" class="btn sm" data-act="gpAdd">+ Add a price</button>
    <div class="row" style="margin-top:14px"><button class="btn go" type="submit">Save prices</button><button class="btn" type="button" data-act="${staff() ? 'grower' : 'settings'}" data-id="${esc(gid)}">Cancel</button></div></form>`;
}
function saveGp() {
  const gid = staff() ? view.gid : me.growerId, old = new Map(gpRows(gid).map(r => [r.id, r])), by = staff() ? 'hcc' : 'grower';
  const rows = [...document.querySelectorAll('.gprow')].map(r => { const x = { id: r.dataset.id, productId: r.querySelector('.gp-p').value, farm: r.querySelector('.gp-f').value, price: r.querySelector('.gp-v').value.trim(), per: r.querySelector('.gp-u').value };
    const o = old.get(x.id), same = o && ['productId', 'farm', 'price', 'per'].every(k => o[k] === x[k]); return same ? o : { ...x, by, updated: today() }; }).filter(r => r.productId && r.price);
  if (rows.some(r => num(r.price) == null)) { toast('Prices should be numbers'); return; }
  put('gprices', { id: gid, growerId: gid, rows }); toast('Prices saved'); go(staff() ? { name: 'grower', id: gid } : { name: 'settings' });
}

/* ---------- Chemical plans: a season's passes for a grower's fields, checked against rotation, traits, weeds and labels ---------- */
const PASSES = ['Fall', 'Burndown', 'PRE', 'Early POST', 'Late POST', 'Layered residual', 'Preharvest'];
const planYear = () => String(+THIS_YEAR + (new Date().getMonth() >= 7 ? 1 : 0));
let pldraft = null, plRead = null;
const planList = () => [...plans.values()].sort((a, b) => (b.year || '').localeCompare(a.year || '') || (a.name || '').localeCompare(b.name || ''));
// What scouting found: weeds by field over the last three seasons.
function weedsSeen(fl, yr) {
  const by = new Map(), from = String(+yr - 3);
  visits.forEach(v => { if (!fl.some(f => f.id === v.fieldId) || yearOf(v.date) < from) return;
    (v.obs || []).filter(o => o.cat === 'Weed' && o.issue).forEach(o => { const k = o.issue.trim(), e = by.get(k.toLowerCase()) || { weed: k, n: 0, fields: new Set(), sev: 0, resist: false };
      e.n++; e.fields.add(v.fieldId); e.sev = Math.max(e.sev, SEV.indexOf(o.sev)); if (/resist/i.test(o.note || '') || /resist/i.test(o.issue)) e.resist = true; by.set(k.toLowerCase(), e); }); });
  return [...by.values()].sort((a, b) => b.fields.size - a.fields.size || b.sev - a.sev);
}
function planChecks(d) {
  const fl = (d.fieldIds || []).map(id => fields.get(id)).filter(Boolean), crop = d.crop, yr = d.year, out = { warn: [], info: [], rot: [], next: [] };
  const plantBy = `${yr}-05-01`;
  fl.forEach(f => { const r = restrictions(f, `${+yr - 1}-01-01`).by[crop]; if (r?.until && r.until > plantBy) out.rot.push({ f, text: restrText(crop, r) }); else if (r?.note) out.rot.push({ f, text: restrText(crop, r), soft: true }); });
  const all = (d.passes || []).flatMap(ps => (ps.items || []).map(i => ({ ...i, pass: ps.name })));
  // Trait tolerance, label rates and timing, per pass
  (d.passes || []).forEach(ps => (ps.items || []).forEach(i => { const p = products.get(i.productId);
    traitWarn({ ...i, use: `${i.use || ''} ${ps.name}` }, fl, yr).forEach(w => out.warn.push(`${ps.name}: ${w}`));
    const rw = rangeWarn(p, i.rate, crop, i.useId); if (rw) out.warn.push(`${ps.name}: ${i.name} — ${rw}`); }));
  // Season max and number of applications across the whole plan
  const byP = new Map(); all.forEach(i => { const e = byP.get(i.productId) || []; e.push(i); byP.set(i.productId, e); });
  byP.forEach((l, id) => { const p = products.get(id); if (!p || p.type === 'Adjuvant') return; const R = rateFor(p, crop, l[0].useId), mx = num(R.maxSeason), ma = num(R.maxApps);
    const tot = l.reduce((t, i) => t + (convAmt(i.rate, i.unit, p.unit) || 0), 0);
    if (mx != null && tot > mx + 1e-9) out.warn.push(`${p.name}: ${r3(tot)} ${p.unit}/ac in the plan, over the season max of ${mx}`);
    if (ma != null && l.length > ma) out.warn.push(`${p.name}: ${l.length} applications planned, the label allows ${ma}`);
    const rot = Object.entries(p.rotation || {}).filter(([k, r]) => k !== 'other' && num(r.months) != null && (r.unit === 'days' ? num(r.months) > 300 : num(r.months) > 10)).map(([k, r]) => `${cropLabel(k)} ${r.months} ${r.unit === 'days' ? 'days' : 'mo'}`);
    if (rot.length) out.next.push(`${p.name}: ${rot.join(', ')}`); });
  // Residual layering
  const res = ps => (ps.items || []).some(i => products.get(i.productId)?.residual);
  const pre = (d.passes || []).filter(ps => /PRE|Burndown|Fall/.test(ps.name)), post = (d.passes || []).filter(ps => /POST|Layered/.test(ps.name));
  if (pre.length && !pre.some(res)) out.info.push('No soil residual in the burndown/PRE passes.');
  if (post.length && pre.some(res) && !post.some(res)) out.info.push('No layered residual in a POST pass to overlap the PRE.');
  if (pre.some(res) && post.some(res)) out.info.push('✓ Overlapping residuals: PRE plus a residual in POST.');
  return out;
}
// Weeds × passes: best rating in each pass, and how many effective groups hit each weed.
function weedMatrix(d) {
  const ws = d.weeds || [], ps = d.passes || [];
  return ws.map(w => { const cells = ps.map(p => { let best = null, who = ''; (p.items || []).forEach(i => { const r = ratingOf(products.get(i.productId), w); if (r != null && (best == null || r > best)) { best = r; who = i.name; } }); return { best, who }; });
    const grp = new Set(); ps.forEach(p => (p.items || []).forEach(i => { const pr = products.get(i.productId), r = ratingOf(pr, w); if (r != null && r >= 8) String(pr.group || i.group || '?').split(/[+,&/]/).map(x => x.trim()).filter(Boolean).forEach(g => grp.add(g)); }));
    const top = Math.max(-1, ...cells.map(c => c.best ?? -1)); return { w, cells, groups: [...grp], top }; });
}
const rcol = r => r == null ? '' : r >= 9 ? '#1a9641' : r >= 8 ? '#77c35f' : r >= 7 ? '#e6bf45' : r >= 5 ? '#f08a4b' : '#d7191c';
function plansView(tabs) {
  const l = planList();
  return `<div class="title"><h2>Chemical plans</h2><button class="btn go" data-act="newPlan">+ New plan</button></div>${tabs}
  <div class="list">${l.map(p => { const g = growerRecs.get(p.growerId), c = planChecks(p); return `<button class="item" data-act="editPlan" data-id="${esc(p.id)}"><div><h3>${esc(p.name || 'Plan')}</h3><div class="small muted">${esc([g?.name, cropLabel(p.crop), p.year, `${(p.fieldIds || []).length} fields`].filter(Boolean).join(' · '))}</div>
    <div class="small">${(p.passes || []).map(ps => `${esc(ps.name)}: ${esc((ps.items || []).map(i => i.name).join(' + ') || '—')}`).join(' · ')}</div></div>${c.warn.length + c.rot.filter(r => !r.soft).length ? `<span class="pill p-treat">${c.warn.length + c.rot.filter(r => !r.soft).length} to check</span>` : '<span class="pill p-new">OK</span>'}</button>`; }).join('')
  || '<div class="empty"><h2>No plans yet</h2><p class="muted">Build a season\'s herbicide program for a grower: pick the fields, the weeds you\'ve seen, and the passes. The app checks rotation, traits, labels, weed ratings and modes of action.</p></div>'}</div>`;
}
function planForm() {
  if (!pldraft || pldraft._for !== (view.id || 'new')) { const p = view.id ? plans.get(view.id) : null; pldraft = p ? JSON.parse(JSON.stringify(p)) : { id: uid(), name: '', growerId: view.pre?.growerId || '', crop: 'soybean', year: planYear(), fieldIds: [], weeds: [], passes: [{ id: uid(), name: 'PRE', items: [] }, { id: uid(), name: 'Early POST', items: [] }], notes: '' }; pldraft._for = view.id || 'new'; }
  const d = pldraft, g = growerRecs.get(d.growerId), gf = g ? growerFields(g.id).filter(f => activeIn(f, d.year) && !f.inactive) : [], fl = d.fieldIds.map(id => fields.get(id)).filter(Boolean);
  const ac = fl.reduce((t, f) => t + (num(f.acres) || 0), 0), seen = weedsSeen(fl.length ? fl : gf, d.year), wl = [...new Set([...seen.map(s => s.weed), ...d.weeds, ...WEEDS])];
  const C = planChecks(d), MX = weedMatrix(d), traits = [...new Set(fl.flatMap(f => traitsOf(f, d.year)))];
  // Cost per acre, acre-weighted over the fields (each field at its own farm's price).
  const fcost = (items, f) => { const l = items.map(i => costAc(i, d.growerId, f?.farm || '')); return l.some(x => x != null) ? l.reduce((t, x) => t + (x || 0), 0) : null; };
  const avgCost = items => { if (!fl.length || !ac) return fcost(items, null); let t = 0, any = false; fl.forEach(f => { const c = fcost(items, f); if (c != null) { any = true; t += c * (num(f.acres) || 0); } }); return any ? t / ac : null; };
  const passCost = ps => avgCost(ps.items || []), tot = (d.passes || []).map(passCost).reduce((t, x) => t + (x || 0), 0);
  const itemCost = i => avgCost([i]);
  return `<div class="title"><h2>${view.id ? 'Chemical plan' : 'New chemical plan'}</h2><div class="row"><button class="btn" data-act="printPlan">Print</button></div></div>
  <form id="plform"><div class="sec"><div class="grid">
    <div><label for="pl_name">Plan name</label><input id="pl_name" value="${esc(d.name)}" placeholder="e.g. 2027 soybeans: waterhemp program"></div>
    <div><label for="pl_grower">Grower</label><select id="pl_grower"><option value="">—</option>${growerList().map(x => `<option value="${esc(x.id)}" ${x.id === d.growerId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
    <div><label for="pl_crop">Crop</label><select id="pl_crop">${cropKeys().filter(k => k !== 'fallow').map(k => `<option value="${k}" ${k === d.crop ? 'selected' : ''}>${esc(cropLabel(k))}</option>`).join('')}</select></div>
    <div><label for="pl_year">Season</label><input id="pl_year" inputmode="numeric" value="${esc(d.year)}"></div></div>
    ${g ? `<h3 style="font-size:20px;margin:14px 0 6px">Fields <span class="small muted" style="font-weight:500">${fl.length} picked · ${fmtN(ac)} ac${traits.length ? ` · traits: ${esc(traits.join(', '))}` : ''}</span></h3>
      <div class="row"><button type="button" class="btn sm" data-act="plPickCrop">Pick fields planned to ${esc(cropLabel(d.crop))} in ${esc(d.year)}</button><button type="button" class="btn sm" data-act="plPickNone">Clear</button></div>
      <div class="fpick" style="margin-top:6px">${gf.map(f => { const k = cy(f, d.year), last = cy(f, String(+d.year - 1)); return `<label class="chk" style="display:flex;gap:8px;align-items:center;margin:4px 0;color:inherit;font-weight:500"><input type="checkbox" class="pl-f" value="${esc(f.id)}" ${d.fieldIds.includes(f.id) ? 'checked' : ''}> ${esc(f.name)} <span class="small muted">${esc([f.farm, f.acres ? f.acres + ' ac' : '', k.crop ? `${d.year}: ${cropLabel(k.crop)}` : `${d.year}: crop not set`, last.crop ? `${+d.year - 1}: ${cropLabel(last.crop)}` : ''].filter(Boolean).join(' · '))}</span>${traitTag(f, d.year)}</label>`; }).join('') || '<p class="small muted">No current fields for this grower.</p>'}</div>` : '<p class="small muted" style="margin:10px 0 0">Pick a grower to choose fields.</p>'}
  </div>
  <div class="sec"><h2>Weeds to target</h2>${seen.length ? `<p class="small" style="margin:0 0 6px"><b>Seen in scouting (last 3 seasons):</b> ${seen.map(s => `${esc(s.weed)} <span class="muted">(${s.fields.size} field${s.fields.size === 1 ? '' : 's'}, up to ${SEV[s.sev] || '—'})</span>${s.resist ? ' <b style="color:var(--red)">resistance noted</b>' : ''}`).join(' · ')}</p>` : '<p class="small muted" style="margin:0 0 6px">No weeds recorded on these fields in the last 3 seasons. Pick the ones you expect.</p>'}
    <div class="row">${wl.map(w => `<label class="chk" style="display:flex;gap:6px;align-items:center;margin:0 10px 4px 0;color:inherit;font-weight:500"><input type="checkbox" class="pl-w" value="${esc(w)}" ${d.weeds.includes(w) ? 'checked' : ''}> ${esc(w)}</label>`).join('')}</div>
    ${seen.length && !d.weeds.length ? '<button type="button" class="btn sm" data-act="plWeedsSeen">Target the weeds seen</button>' : ''}</div>
  <div class="sec"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Passes</h2><button type="button" class="btn sm" data-act="plAddPass">+ Add a pass</button></div>
    ${(d.passes || []).map((ps, k) => { const pc = passCost(ps); return `<div class="mixbox" style="margin-top:10px"><div class="row" style="justify-content:space-between"><select class="pl-pname" data-k="${k}" style="width:auto;font-weight:700">${[...new Set([...PASSES, ps.name])].map(n => `<option ${n === ps.name ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
      <div class="row"><select class="pl-mix" data-k="${k}" style="width:auto" aria-label="Use a tank mix"><option value="">Use a tank mix…</option>${mixOptions(d.crop, fl[0] || {})}</select><button type="button" class="btn sm warn" data-act="plDelPass" data-id="${k}">Remove pass</button></div></div>
      <div class="scroll"><table><thead><tr><th>Product</th><th>Group</th><th>Rate / ac</th>${isBoss() ? '<th class="pl-cost">Cost / ac</th>' : ''}<th></th></tr></thead><tbody>${(ps.items || []).map((i, j) => { const p = products.get(i.productId);
        return `<tr><td><b>${esc(i.name)}</b><div class="small muted">${esc(i.use || '')}${p?.residual ? ` · residual${p.resLen ? ' ' + esc(p.resLen) : ''}` : ''}</div></td><td>${esc(i.group || p?.group || '—')}</td><td style="white-space:nowrap"><input class="pl-rate" data-k="${k}" data-j="${j}" value="${esc(i.rate || '')}" inputmode="decimal" style="width:80px;display:inline-block"> ${esc(i.unit || '')}</td>${isBoss() ? `<td class="pl-cost">${money(itemCost(i))}</td>` : ''}<td><button type="button" class="btn sm warn" data-act="plDelItem" data-id="${k}:${j}">×</button></td></tr>`; }).join('')}</tbody></table></div>
      <div class="row" style="margin-top:6px"><select class="pl-add" data-k="${k}" style="width:auto"><option value="">+ Add a product…</option>${productList().map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select>${pc != null ? `<span class="small pl-cost" style="margin-left:auto"><b>${money(pc)}/ac</b>${ac ? ` · ${money(pc * ac)} for ${fmtN(ac)} ac` : ''}</span>` : ''}
      ${ps.items?.length && d.growerId && fl.length && view.id ? `<button type="button" class="btn sm go" data-act="plToRec" data-id="${k}">Make recommendation</button>` : ''}</div></div>`; }).join('')}
    ${tot ? `<p class="pl-cost" style="margin:10px 0 0;font-size:18px"><b>Program cost: ${money(tot)}/ac</b>${ac ? ` · ${money(tot * ac)} for ${fmtN(ac)} ac` : ''} <span class="small muted">(your reference; products without a price aren't counted)</span></p>` : ''}</div>
  <div class="sec"><h2>Checks</h2>
    ${C.rot.length ? `<p style="margin:0 0 4px"><b>Rotation:</b></p>${C.rot.map(r => `<div class="small" style="color:${r.soft ? '#9a6a00' : 'var(--red)'}">⚠ ${esc(r.f.name)}: ${esc(r.text)}</div>`).join('')}` : fl.length ? '<div class="small" style="color:#227a35">✓ No rotation restrictions against this crop from past applications.</div>' : ''}
    ${C.warn.map(w => `<div class="small" style="color:var(--red)">⚠ ${esc(w)}</div>`).join('')}${C.info.map(w => `<div class="small">${esc(w)}</div>`).join('')}
    ${C.next.length ? `<p class="small" style="margin:8px 0 0"><b>Limits next year's crops:</b> ${esc(C.next.join(' · '))}</p>` : ''}
    ${MX.length && d.passes?.length ? `<h3 style="font-size:20px;margin:12px 0 6px">Weed control by pass</h3><div class="scroll"><table><thead><tr><th>Weed</th>${d.passes.map(p => `<th>${esc(p.name)}</th>`).join('')}<th>Effective groups</th></tr></thead><tbody>${MX.map(r => `<tr><td><b>${esc(r.w)}</b></td>${r.cells.map(c => `<td title="${esc(c.who)}">${c.best != null ? `<span class="rchip" style="background:${rcol(c.best)}">${r3(c.best)}</span>` : '<span class="muted">—</span>'}</td>`).join('')}
      <td>${r.groups.length ? esc(r.groups.join(', ')) : ''} ${r.top < 7 ? '<b style="color:var(--red)">gap</b>' : r.groups.length < 2 ? '<b style="color:#9a6a00">only one group</b>' : '✓'}</td></tr>`).join('')}</tbody></table></div>
      <p class="small muted" style="margin:4px 0 0">Ratings from your products (0–10). "Effective" means rated 8 or better. Aim for two or more effective groups on each tough weed. A dash means no rating entered.</p>` : ''}</div>
  <div class="sec"><label for="pl_notes">Notes</label><textarea id="pl_notes">${esc(d.notes || '')}</textarea>
    <div class="row" style="margin-top:14px"><button class="btn go" type="submit">Save plan</button><button class="btn" type="button" data-act="plansTab">Cancel</button>
      <select id="pl_copy" style="width:auto"><option value="">Try this plan for another grower…</option>${growerList().filter(x => x.id !== d.growerId).map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select>
      ${view.id ? `<button class="btn warn" type="button" data-act="delPlan" data-id="${esc(view.id)}" style="margin-left:auto">${armed === 'PL' + view.id ? 'Tap again to delete' : 'Delete plan'}</button>` : ''}</div></div></form>`;
}
function readPlan() {
  const d = pldraft; if (!d || !document.getElementById('plform')) return d;
  const g = k => document.getElementById('pl_' + k)?.value.trim() ?? '';
  Object.assign(d, { name: g('name'), growerId: g('grower'), crop: g('crop') || d.crop, year: g('year') || d.year, notes: g('notes'), fieldIds: [...document.querySelectorAll('.pl-f:checked')].map(c => c.value), weeds: [...document.querySelectorAll('.pl-w:checked')].map(c => c.value) });
  document.querySelectorAll('.pl-rate').forEach(x => { const it = d.passes[+x.dataset.k]?.items[+x.dataset.j]; if (it) it.rate = x.value.trim(); });
  return d;
}
function planSnap(i, d) { const f = fields.get(d.fieldIds[0]); return snapItem(i, d.crop, pickUse(products.get(i.productId), d.crop, f ? traitsOf(f, d.year) : [])); }
function savePlan() { const d = readPlan(); if (!d.name) d.name = `${d.year} ${cropLabel(d.crop)} plan`; const { _for, ...o } = d; put('plans', o); toast('Plan saved'); pldraft = null; ptab = 'plans'; go({ name: 'planForm', id: o.id }); }
/* ---------- Scanned notebook pages on journal notes ---------- */
const scanCache = new Map();
let nform = null;   // { key, id, scans, follow } while a note form is open
// A "scanned" look: grayscale, paper stretched to white and pencil to dark.
function enhancePage(c) {
  const mx = 1700, sc = Math.min(1, mx / Math.max(c.width, c.height)), o = document.createElement('canvas'); o.width = Math.round(c.width * sc); o.height = Math.round(c.height * sc);
  const x = o.getContext('2d'); x.drawImage(c, 0, 0, o.width, o.height);
  // Even out shading: estimate the paper's brightness everywhere from a blurred small copy, then divide it out.
  const sw = Math.max(8, Math.round(o.width / 28)), sh = Math.max(8, Math.round(o.height / 28)), sm = document.createElement('canvas'); sm.width = sw; sm.height = sh;
  const sx = sm.getContext('2d'); sx.filter = 'blur(2px)'; sx.drawImage(o, 0, 0, sw, sh);
  const bgc = document.createElement('canvas'); bgc.width = o.width; bgc.height = o.height; const bx = bgc.getContext('2d'); bx.imageSmoothingEnabled = true; bx.drawImage(sm, 0, 0, o.width, o.height);
  const bg = bx.getImageData(0, 0, o.width, o.height).data, im = x.getImageData(0, 0, o.width, o.height), d = im.data;
  for (let i = 0; i < d.length; i += 4) {
    const y = d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11, b = Math.max(40, bg[i] * .3 + bg[i + 1] * .59 + bg[i + 2] * .11);
    const t = Math.max(0, Math.min(1, (y / b - .5) / (.9 - .5))), v = Math.round(255 * Math.pow(t, 1.8));
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  x.putImageData(im, 0, 0);
  let q = .72, url = o.toDataURL('image/jpeg', q); while (url.length > LAYER_MAX && q > .35) { q -= .1; url = o.toDataURL('image/jpeg', q); }
  return url;
}
async function scanFiles(files) {
  const out = [];
  for (const file of files) {
    if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') {
      const pdfjs = await import('./pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = new URL('./pdf.worker.min.mjs', import.meta.url).href;
      const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
      for (let k = 1; k <= Math.min(doc.numPages, 20); k++) { const pg = await doc.getPage(k), v0 = pg.getViewport({ scale: 1 }), v = pg.getViewport({ scale: Math.min(4, 2000 / Math.max(v0.width, v0.height)) });
        const c = document.createElement('canvas'); c.width = Math.round(v.width); c.height = Math.round(v.height); const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
        await pg.render({ canvasContext: ctx, canvas: c, viewport: v }).promise; out.push(enhancePage(c)); }
    } else { const b = await createImageBitmap(file), c = document.createElement('canvas'); c.width = b.width; c.height = b.height; c.getContext('2d').drawImage(b, 0, 0); out.push(enhancePage(c)); }
  }
  return out;
}
async function addScans(files) {
  if (!nform) return; const msg = document.getElementById('scanmsg'); if (msg) msg.textContent = ' Scanning…';
  try { const pages = await scanFiles(files); for (const data of pages) { const id = uid(); await store.put('scans', { id, noteId: nform.id, data, created: new Date().toISOString() }); scanCache.set(id, data); nform.scans.push(id); }
    toast(`${pages.length} page${pages.length === 1 ? '' : 's'} added`); }
  catch (e) { toast('Could not read that: ' + (e.message || e)); }
  if (msg) msg.textContent = ''; const box = document.getElementById('scanThumbs'); if (box) box.innerHTML = scanThumbs(nform.scans, true); fillScans();
}
const scanThumbs = (ids, edit) => (ids || []).map((id, k) => `<span class="scanth"><img data-scan="${esc(id)}" alt="Page ${k + 1}" data-act="scanView" data-id="${esc(id)}">${edit ? `<button type="button" class="btn sm warn" data-act="scanDel" data-id="${esc(id)}" aria-label="Remove page ${k + 1}">×</button>` : ''}</span>`).join('');
async function fillScans() {
  for (const img of document.querySelectorAll('img[data-scan]:not([src])')) { const id = img.dataset.scan; let d = scanCache.get(id);
    if (!d) { try { d = (await store.get('scans', id))?.data; } catch {} if (d) scanCache.set(id, d); }
    if (d) img.src = d; else img.alt = 'Page not available offline'; }
}
/* ---------- Meeting notes and follow-ups on notes ---------- */
const MEET = ['Education / CE', 'Grower', 'Supplier / sales', 'Other'];
const fuRow = (u = {}) => `<div class="row furow" data-id="${esc(u.id || uid())}" style="margin:4px 0"><input type="checkbox" class="fu-done" ${u.done ? 'checked' : ''} aria-label="Done"><input class="fu-text" value="${esc(u.text || '')}" placeholder="What needs more attention or research" style="flex:3 1 240px" aria-label="Follow-up"><input class="fu-due" type="date" value="${esc(u.due || '')}" style="flex:1 1 140px" aria-label="Due"><button type="button" class="btn sm warn" data-act="fuDel" aria-label="Remove">×</button></div>`;
const readFu = () => [...document.querySelectorAll('.furow')].map(r => ({ id: r.dataset.id, text: r.querySelector('.fu-text').value.trim(), due: r.querySelector('.fu-due').value, done: r.querySelector('.fu-done').checked })).filter(u => u.text);
const openFu = () => [...notes.values()].flatMap(n => (n.follow || []).filter(u => !u.done).map(u => ({ n, u }))).sort((a, b) => (a.u.due || '9999').localeCompare(b.u.due || '9999'));
function noteFollowSec() {
  const l = openFu(), t = today(); if (!l.length) return '';
  return `<h2 style="font-size:24px;margin:22px 0 8px">From your notes <span class="small muted" style="font-weight:500">${l.length} open</span></h2><div class="list">${l.map(({ n, u }) => `<div class="item" style="cursor:default"><div><h3 style="font-size:18px">${esc(u.text)}</h3><div class="small muted"><a href="#" data-act="editNote" data-id="${esc(n.id)}">${esc(NOTE_KINDS[n.kind] || 'Note')} · ${esc(noteContext(n))}</a> · ${fmt(n.date)}</div></div>
    <div class="row">${u.due ? `<span class="pill ${u.due < t ? 'p-treat' : u.due === t ? 'p-monitor' : 'p-new'}">${u.due < t ? 'Overdue · ' : u.due === t ? 'Today · ' : ''}${fmt(u.due)}</span>` : ''}<button class="btn sm" data-act="fuDone" data-id="${esc(n.id + '|' + u.id)}">Done</button></div></div>`).join('')}</div>`;
}
/* ---------- Demo mode (?demo): a made-up operation on this device only, never synced ---------- */
const DEMO_G = 'demo-g';
const demoView = () => { try { return localStorage.getItem('fs:demoview') || 'grower'; } catch { return 'grower'; } };
const demoYear = () => String(+THIS_YEAR - (new Date().getMonth() >= 6 ? 0 : 1));
function demoBar() {
  if (!DEMO) return '';
  return `<div class="demobar no-print"><b>DEMO · made-up data, drawn on public NDSU research land, not a real farm</b><span class="row" style="gap:6px">View as:<button class="btn sm ${demoView() === 'grower' ? 'on' : ''}" data-act="demoView" data-id="grower">Grower (HCC Connect)</button><button class="btn sm ${demoView() === 'owner' ? 'on' : ''}" data-act="demoView" data-id="owner">Consultant (HoverView)</button><button class="btn sm" data-act="demoReset">Reset demo</button><button class="btn sm" data-act="demoExit">Exit demo</button></span></div>`;
}
function demoPic(kind) {
  const c = document.createElement('canvas'); c.width = 640; c.height = 480; const x = c.getContext('2d');
  x.fillStyle = '#5b4a35'; x.fillRect(0, 0, 640, 480); for (let i = 0; i < 400; i++) { x.fillStyle = `rgba(${90 + Math.random() * 40},${70 + Math.random() * 30},45,.6)`; x.fillRect(Math.random() * 640, Math.random() * 480, 6, 6); }
  x.save(); x.translate(320, 240); x.rotate(-.35); x.fillStyle = kind === 'beet' ? '#3f8a35' : '#5e9e3a'; x.beginPath(); x.ellipse(0, 0, 230, 140, 0, 0, Math.PI * 2); x.fill();
  x.strokeStyle = '#2f6b28'; x.lineWidth = 5; x.beginPath(); x.moveTo(-220, 0); x.lineTo(220, 0); x.stroke();
  if (kind === 'beet') for (let i = 0; i < 40; i++) { const a = Math.random() * 6.28, r = Math.random(), px = Math.cos(a) * 200 * r, py = Math.sin(a) * 120 * r; x.fillStyle = '#c9b58a'; x.beginPath(); x.arc(px, py, 7, 0, 6.28); x.fill(); x.strokeStyle = '#6b2f1f'; x.lineWidth = 3; x.stroke(); }
  else for (let i = 0; i < 70; i++) { const a = Math.random() * 6.28, r = Math.random() * .8, px = Math.cos(a) * 200 * r, py = Math.sin(a) * 120 * r; x.fillStyle = '#e9e3a0'; x.beginPath(); x.ellipse(px, py, 5, 3.5, a, 0, 6.28); x.fill(); }
  x.restore(); x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(0, 440, 640, 40); x.fillStyle = '#fff'; x.font = 'bold 20px sans-serif'; x.fillText('EXAMPLE PHOTO · DEMO', 16, 467);
  return c.toDataURL('image/jpeg', .7);
}
async function seedDemo() {
  const Y = demoYear(), P = String(+Y - 1), d = (m, day) => `${Y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`, w = [];
  const put2 = (c, o) => w.push(store.put(c, o));
  const box = (a, b, wd, h) => [[[[a, b], [a, b + h], [a + wd, b + h], [a + wd, b], [a, b]]]];
  const W1 = .00534, H1 = .00362;   // a quarter mile each way at this latitude
  const legal = n => ({ custom: `Example legal description ${n} (demo only)` });
  // Retailer, varieties, products, mixes
  put2('retailers', { id: 'demo-r1', name: 'Example Co-op (demo)', phone: '555-0150', sells: ['Seed', 'Chemical', 'Fertilizer', 'Custom application'], locations: [{ id: 'l1', address: { street: '1 Main Street', city: 'Anytown', state: 'ND', zip: '00000' }, town: 'Anytown' }], mainLoc: 'l1', reps: [{ name: 'Pat Example', handles: 'chemical' }, { name: 'Sam Sample', handles: 'seed' }] });
  const V = { b: ['demo-v1', 'EB-22 (example beet)', 'sugarbeet', ['Roundup Ready']], c: ['demo-v2', 'EC-95 (example hybrid)', 'corn', ['Roundup Ready', 'LibertyLink']], s: ['demo-v3', 'ES-09E (example soybean)', 'soybean', ['Enlist E3']], sc: ['demo-v4', 'ES-07 (example soybean)', 'soybean', ['Conventional']], wt: ['demo-v5', 'EW-1 (example wheat)', 'wheat', ['Conventional']] };
  Object.values(V).forEach(([id, name, crop, traits]) => put2('varieties', { id, name, company: 'Example Seed Co.', crop, traits, maturity: crop === 'corn' ? '95-day' : crop === 'soybean' ? '0.9 RM' : '', features: 'Demo variety — not a real product' }));
  const PR = [
    { id: 'demo-p1', name: 'Example Glyphosate (demo)', type: 'Herbicide', form: 'SL', group: '9', unit: 'fl oz', rei: '4', uses: [{ id: 'u1', crop: 'soybean', use: 'Roundup Ready', rate: '32', rateMax: '44', maxSeason: '88', retreat: '10', apTypes: ['Postemerge'], phi: '14 days' }, { id: 'u2', crop: '', rate: '32', rateMax: '44' }], tolAI: ['gly'], drift: { corn: 'yes', wheat: 'yes', soybean: 'yes', sugarbeet: 'yes', garden: 'yes' }, ratings: { Waterhemp: '5', Kochia: '6', 'Common lambsquarters': '9', 'Green foxtail': '9' } },
    { id: 'demo-p2', name: 'Example 2,4-D choline (demo)', type: 'Herbicide', form: 'SL', group: '4', unit: 'fl oz', rei: '48', uses: [{ id: 'u1', crop: 'soybean', use: 'Enlist E3', rate: '32', maxSeason: '96', retreat: '12', apTypes: ['Postemerge'], phi: '30 days' }], tolAI: ['24d'], drift: { soybean: 'yes', sugarbeet: 'yes', drybean: 'yes', sunflower: 'yes', canola: 'yes', garden: 'yes', trees: 'yes', corn: 'no', wheat: 'maybe' }, ratings: { Waterhemp: '8', Kochia: '7', 'Common ragweed': '9', 'Common lambsquarters': '8' } },
    { id: 'demo-p3', name: 'Example Residual (demo)', type: 'Herbicide', form: 'EC', group: '15', unit: 'pt', rei: '12', residual: true, uses: [{ id: 'u1', crop: 'soybean', rate: '1.33', apTypes: ['Preemerge', 'Postemerge'] }, { id: 'u2', crop: 'sugarbeet', rate: '1', apTypes: ['Postemerge'] }], ratings: { Waterhemp: '9', 'Green foxtail': '9', Kochia: '4' } },
    { id: 'demo-p4', name: 'Example Fungicide (demo)', type: 'Fungicide', form: 'SC', group: '3 + 11', unit: 'fl oz', rei: '12', uses: [{ id: 'u1', crop: 'sugarbeet', rate: '14', maxSeason: '56', retreat: '14', phi: '14 days' }, { id: 'u2', crop: '', rate: '10' }] },
    { id: 'demo-p5', name: 'Example Insecticide (demo)', type: 'Insecticide', form: 'EC', group: '3A', unit: 'fl oz', rei: '24', uses: [{ id: 'u1', crop: 'soybean', rate: '3.2', phi: '30 days' }, { id: 'u2', crop: '', rate: '3.2' }] },
    { id: 'demo-p6', name: 'Example AMS (demo)', type: 'Adjuvant', adjKind: 'AMS / water conditioner', unit: 'lb', uses: [{ id: 'c-', crop: '', rate: '8.5' }] },
    { id: 'demo-p7', name: 'Example NIS (demo)', type: 'Adjuvant', adjKind: 'Nonionic surfactant (NIS)', unit: '% v/v', uses: [{ id: 'c-', crop: '', rate: '0.25' }] }];
  PR.forEach(p => put2('products', p));
  const it = (id, rate, extra = {}) => { const p = PR.find(x => x.id === id); return { productId: id, name: p.name, type: p.type, form: p.form || '', group: p.group || '', rate, unit: p.unit, rei: p.rei || '', ...(p.adjKind ? { adjKind: p.adjKind } : {}), ...(p.tolAI ? { tolAI: p.tolAI } : {}), ...(p.drift ? { drift: p.drift } : {}), ...extra }; };
  const mixF = { mixId: 'demo-m1', name: 'Beet fungicide (example)', carrier: '15', crop: 'sugarbeet', items: [it('demo-p4', '14', { phi: '14 days' }), it('demo-p7', '0.25')] };
  const mixS = { mixId: 'demo-m2', name: 'Soybean POST (example)', carrier: '15', crop: 'soybean', items: [it('demo-p6', '8.5'), it('demo-p3', '1.33'), it('demo-p2', '32', { use: 'Soybean · Enlist E3', phi: '30 days' }), it('demo-p7', '0.25')] };
  put2('mixes', { id: 'demo-m1', name: mixF.name, crops: ['sugarbeet'], carrier: '15', items: mixF.items.map(i => ({ productId: i.productId, rate: i.rate })) });
  put2('mixes', { id: 'demo-m2', name: mixS.name, crops: ['soybean'], carrier: '15', items: mixS.items.map(i => ({ productId: i.productId, rate: i.rate })) });
  // Grower
  put2('growers', { id: DEMO_G, seedVer: 3, name: 'Example Farm (Joe Farmer)', phone: '555-0100', email: 'joe@example.com', address: { street: '123 Example Road', city: 'Anytown', state: 'ND', zip: '00000' }, farms: ['Home Place', 'River Farm'], notes: 'DEMO grower — not a real operation.',
    farmInfo: { '*': { rows: { sugarbeet: '22', corn: '30', soybean: '30', wheat: '7.5' }, seed: { corn: '32,000 seeds/ac', soybean: '150,000 seeds/ac', sugarbeet: '62,000 seeds/ac' }, tillage: 'Minimum till', drainage: 'Most fields pattern tiled', applicator: 'Grower sprays; co-op flies fungicide', access: 'Example: gate code 0000',
      equip: [{ id: 'e1', type: 'Tractor', make: 'Example Tractor Co.', model: 'T-400', size: '400 hp' }, { id: 'e2', type: 'Planter', make: 'Example Implement', model: 'P-24', size: '24 row, 30 in' }, { id: 'e3', type: 'Self-propelled sprayer', make: 'Example Sprayer', model: 'S-1200', size: '120 ft, 1,200 gal' }],
      buys: [{ id: 'b1', retailerId: 'demo-r1', locId: 'l1', what: ['Chemical', 'Fertilizer'], rep: 'Pat Example' }] } } });
  // Fields
  const FL = [
    ['demo-f1', 'Example 1 · North 80', 'Home Place', 'sugarbeet', 'wheat', V.b, [-99.1400, 47.5045, W1, H1 * 2], -60],
    ['demo-f2', 'Example 2 · Home 40', 'Home Place', 'corn', 'soybean', V.c, [-99.1400, 47.5003, W1, H1], -55],
    ['demo-f3', 'Example 3 · West 80', 'Home Place', 'soybean', 'corn', V.s, [-99.1462, 47.5003, W1, H1 * 2], -45],
    ['demo-f4', 'Example 4 · South 40', 'River Farm', 'wheat', 'sugarbeet', V.wt, [-99.1400, 47.4961, W1, H1], -75],
    ['demo-f5', 'Example 5 · Creek 40', 'River Farm', 'soybean', 'wheat', V.sc, [-99.1462, 47.4961, W1, H1], -45],
    ['demo-f6', 'Example 6 · Tiled 90', 'River Farm', 'corn', 'soybean', V.c, [-99.1524, 47.4961, W1, H1 * 2.25], -55]];
  const planted = { sugarbeet: d(4, 28), corn: d(5, 5), soybean: d(5, 18), wheat: d(4, 20) };
  FL.forEach(([id, name, farm, crop, prev, v, b], n) => { const g = box(...b), c = Geo.centroid(g);
    put2('fields', { id, created: d(1, 15), name, grower: 'Example Farm (Joe Farmer)', growerId: DEMO_G, farm, acres: Geo.acres(g).toFixed(1), geom: JSON.stringify(g), lat: c[1].toFixed(6), lng: c[0].toFixed(6), legalText: `Example legal description ${n + 1} (demo only)`, notes: 'Demo field — made-up data.',
      years: { [Y]: { crop, variety: v[1], varieties: [v[0]], traits: v[3], planted: planted[crop] }, [P]: { crop: prev } }, bdrv: { last: `${+Y - 2}-04-20`, every: 4 },
      ...(id === 'demo-f6' ? { details: { tile: 'Pattern tiled', tileSpacing: '50', tileDepth: '3.5', tileYear: String(+Y - 4), tileOutlet: 'Lift station at the SW corner (example)', hazards: 'Power line along the east edge (example)' } } : {}) }); });
  const fc = id => { const f = FL.find(x => x[0] === id); return [f[6][0] + f[6][2] / 2, f[6][1] + f[6][3] / 2]; };
  const nbAt = (id, dir, crop) => { const [x, y] = fc(id), f = FL.find(z => z[0] === id), dx = f[6][2] * .75, dy = f[6][3] * .75, o = { N: [0, dy], S: [0, -dy], E: [dx, 0], W: [-dx, 0] }[dir]; return { id: uid(), dir, crop, lat: +(y + o[1]).toFixed(6), lng: +(x + o[0]).toFixed(6) }; };
  // Photos
  const ph1 = 'demo-ph1', ph2 = 'demo-ph2'; await store.putPhoto({ id: ph1, data: demoPic('beet'), visitId: 'demo-v1b' }); await store.putPhoto({ id: ph2, data: demoPic('aphid'), visitId: 'demo-v3b' });
  const st = (method, rowIn, counts, len) => ({ method, rowIn, len: len || '', area: '', counts: counts.map(([zone, n]) => ({ zone, n: String(n) })) });
  const vis = (id, fieldId, date, stage, obs, extra = {}) => put2('visits', { id, fieldId, growerId: DEMO_G, date, stage, scout: 'Example Scout', obs, pins: [], photos: [], action: 'none', shared: true, review: 'approved', sharedAt: date + 'T18:00:00Z', approvedAt: date + 'T17:00:00Z', ...extra });
  vis('demo-v1a', 'demo-f1', d(6, 12), '6-leaf', [{ cat: 'Weed', issue: 'Kochia', sev: 'Low', meas: 'Scattered escapes', thr: false, note: 'North end' }], { cond: '74°F, Sunny, wind S 9 mph (example weather)', action: 'monitor', stands: st('beet', '22', [['Zone 1', 205], ['Zone 1', 198], ['Zone 2', 182], ['Zone 2', 176]]), stand: '47200', rec: 'Stand is good. Keep an eye on kochia escapes on the north end.' });
  vis('demo-v1b', 'demo-f1', d(7, 22), 'Row closure', [{ cat: 'Disease', issue: 'Cercospora leaf spot', sev: 'Moderate', meas: '1–3 spots per leaf on older leaves', thr: true, note: 'East half worse' }], { cond: '82°F, Humid, wind SE 6 mph (example weather)', action: 'treat', photos: [ph1], nb: [nbAt('demo-f1', 'N', 'Corn (example)'), nbAt('demo-f1', 'E', 'Soybeans (example)')],
    rec: 'Start the fungicide program now; conditions favor Cercospora.', mix: mixF, applied: { status: 'applied', date: d(7, 25) }, followUp: d(8, 5) });
  vis('demo-v2a', 'demo-f2', d(6, 18), 'V6', [{ cat: 'Weed', issue: 'Waterhemp', sev: 'Low', meas: 'A few in the wheel tracks', thr: false }], { cond: '78°F, Partly cloudy, wind SW 12 mph (example weather)', action: 'monitor', stands: st('row', '30', [['Zone 1', 32], ['Zone 1', 31], ['Zone 2', 29], ['Zone 2', 30]]), stand: '30600' });
  vis('demo-v2b', 'demo-f2', d(7, 29), 'R2', [{ cat: 'Insect', issue: 'Western bean cutworm', sev: 'Low', meas: 'Egg masses on 2% of plants', thr: false }], { cond: '84°F, Sunny, wind S 10 mph (example weather)', action: 'monitor', rec: 'Below threshold; recheck in a week.' });
  vis('demo-v3a', 'demo-f3', d(6, 25), 'V3', [{ cat: 'Weed', issue: 'Waterhemp', sev: 'Moderate', meas: '2–4 in. tall, emerging flush', thr: true, note: 'Likely glyphosate resistant' }, { cat: 'Other', issue: 'Iron deficiency chlorosis', sev: 'Low', meas: 'Yellow patches on high-pH knolls', thr: false }], { cond: '76°F, Sunny, wind W 8 mph (example weather)', action: 'treat', nb: [nbAt('demo-f3', 'W', 'Sugarbeets (example)'), nbAt('demo-f3', 'N', 'Corn (example)')], stands: st('row', '30', [['', 11], ['', 12], ['', 10]], '17.4'), stand: '132700' });
  vis('demo-v3b', 'demo-f3', d(8, 4), 'R3', [{ cat: 'Insect', issue: 'Soybean aphid', sev: 'Moderate', meas: '180 aphids per plant, increasing', thr: false }], { cond: '81°F, Partly cloudy, wind NW 7 mph (example weather)', action: 'monitor', photos: [ph2], followUp: d(8, 11), rec: 'Approaching threshold (250/plant, increasing). Recheck in 4–5 days.' });
  vis('demo-v4a', 'demo-f4', d(6, 10), 'Flag leaf', [{ cat: 'Disease', issue: 'Tan spot', sev: 'Low', meas: 'Lower leaves only', thr: false }, { cat: 'Insect', issue: 'Wheat midge', sev: 'None', meas: 'No midge on trap', thr: false }], { cond: '70°F, Cloudy, wind N 11 mph (example weather)', stands: st('sqft', '', [['', 28], ['', 31], ['', 26]]), stand: '1234200' });
  vis('demo-v5a', 'demo-f5', d(7, 2), 'R1', [{ cat: 'Weed', issue: 'Common lambsquarters', sev: 'Low', meas: 'Patchy', thr: false }], { cond: '79°F, Sunny, wind S 6 mph (example weather)', action: 'none' });
  vis('demo-v6a', 'demo-f6', d(7, 15), 'VT', [{ cat: 'Disease', issue: 'Northern corn leaf blight', sev: 'Low', meas: 'Lesions below the ear leaf', thr: false }], { cond: '85°F, Humid, wind S 14 mph (example weather)', action: 'monitor', shared: false, review: '', sharedAt: '', approvedAt: '', rec: 'Watch upper canopy after rain.' });
  // A recommendation on its own (two fields), and an applied record
  put2('recs', { id: 'demo-r1', date: d(6, 27), growerId: DEMO_G, fieldIds: ['demo-f3', 'demo-f5'], title: 'Soybean POST with layered residual', rec: 'Apply Soybean POST (example) before waterhemp passes 4 in. Example Residual adds a layered residual.', mix: mixS, shared: true, sharedAt: d(6, 27) + 'T15:00:00Z', applyBy: d(7, 3),
    applied: { 'demo-f3': { status: 'applied', date: d(6, 30) }, 'demo-f5': { status: 'applied', date: d(7, 1) } } });
  // Crop notes, journal, layers, plan, activities
  put2('cropnotes', { id: 'demo-cn1', crop: 'sugarbeet', date: d(7, 20), title: 'Sugarbeet update (example)', parts: { cond: 'Rows closing across the area. Good stands.', diseases: 'Cercospora showing up early on susceptible varieties. First fungicide at row closure.', todo: 'Plan your first Cercospora application now. Rotate modes of action.' }, growerIds: [DEMO_G], shared: true, sharedAt: d(7, 20) + 'T12:00:00Z' });
  put2('notes', { id: 'demo-n1', kind: 'field', fieldId: 'demo-f6', growerId: DEMO_G, watch: true, text: 'Example watch-out: wet spot on the NE corner stays wet into June.', date: d(5, 1), season: Y, created: d(5, 1) });
  put2('notes', { id: 'demo-n2', kind: 'meeting', meetType: 'Grower', title: 'Winter planning (example)', growerId: DEMO_G, fieldIds: [], text: 'Example meeting notes: talked about waterhemp on the Home Place and next year\'s soybean plan.', follow: [{ id: 'f1', text: 'Price out the soybean residual program (example)', due: `${+Y + 1}-01-15`, done: false }], date: d(12, 10), season: Y, created: d(12, 10) });
  const zx = FL[5][6], zone = (k, x0, x1, nm) => ({ p: { Zone: nm }, polys: [[[[x0, zx[1]], [x0, zx[1] + zx[3]], [x1, zx[1] + zx[3]], [x1, zx[1]], [x0, zx[1]]]]] });
  put2('layers', { id: 'demo-l1', fieldId: 'demo-f6', growerId: DEMO_G, name: 'Management zones (example)', kind: 'zone', year: Y, type: 'vector', attr: 'Zone', n: 3, created: d(3, 1),
    feats: JSON.stringify([zone(0, zx[0], zx[0] + zx[2] * .35, 'High'), zone(1, zx[0] + zx[2] * .35, zx[0] + zx[2] * .7, 'Medium'), zone(2, zx[0] + zx[2] * .7, zx[0] + zx[2], 'Low')]) });
  put2('plans', { id: 'demo-pl1', name: `${+Y + 1} soybeans: waterhemp program (example)`, growerId: DEMO_G, crop: 'soybean', year: String(+Y + 1), fieldIds: ['demo-f1', 'demo-f2'], weeds: ['Waterhemp', 'Kochia', 'Common lambsquarters'],
    passes: [{ id: 'pa', name: 'PRE', items: [it('demo-p3', '1.33')] }, { id: 'pb', name: 'Early POST', items: [it('demo-p6', '8.5'), it('demo-p2', '32'), it('demo-p1', '32'), it('demo-p3', '1.33')] }], notes: 'Example plan.' });
  put2('activities', { id: 'demo-a1', date: d(4, 15), growerId: DEMO_G, type: 'Soil sampling', fieldIds: ['demo-f1', 'demo-f2'], acres: '240', hours: '3', notes: 'Example activity' });
  await Promise.all(w);
  try { localStorage.setItem('fs:season', `${Y}|${THIS_YEAR}`); } catch {}
  M.setPref('view', JSON.stringify({ lat: 47.5010, lng: -99.1450, z: 15 }));
  season = Y;
}
/* ---------- Boundary drives: drive each field's edge, then again every few years ---------- */
const BD_FIRST = '2027';  // fields never driven are due this spring
const bdOf = f => ({ last: f.bdrv?.last || '', every: +(f.bdrv?.every || 4) });
const bdDue = f => { const b = bdOf(f); return b.last ? String(+b.last.slice(0, 4) + b.every) : BD_FIRST; };
// The spring we're planning for: this year until June, then next year.
const nextSpring = () => String(+today().slice(0, 4) + (+today().slice(5, 7) > 6 ? 1 : 0));
function markDriven(fid, date) { const f = fields.get(fid); if (f) put('fields', { ...f, bdrv: { ...(f.bdrv || {}), last: date || today() } }); }
function bdBox(f) {
  const b = bdOf(f), due = bdDue(f), now = due <= nextSpring(), boss = isBoss();
  return `<div class="sec"><div class="row" style="justify-content:space-between"><div><h2 style="margin:0 0 4px">Boundary drive</h2>
    <p class="small" style="margin:0">${b.last ? `Last driven ${fmt(b.last)}` : 'Not driven yet'} · ${now ? `<b style="color:#9a6a00">due spring ${due}</b>` : `next due spring ${due}`}</p></div>
    ${boss ? `<div class="row"><label class="small" style="margin:0;color:inherit">Redrive every <select class="bd-every" data-id="${esc(f.id)}" style="width:auto;display:inline-block">${[3, 4, 5].map(n => `<option value="${n}" ${n === b.every ? 'selected' : ''}>${n} years</option>`).join('')}</select></label><button class="btn sm" data-act="bdDone" data-id="${esc(f.id)}">Mark driven today</button></div>` : ''}</div>
    <p class="small muted" style="margin:6px 0 0">Saving a boundary with <b>Record drive</b> marks it driven automatically.</p></div>`;
}
function bdList() {
  const sp = nextSpring(), l = [...fields.values()].filter(f => isCurrent(f) && bdDue(f) <= sp).sort((a, b) => ((a.grower || '') + (a.farm || '') + a.name).localeCompare((b.grower || '') + (b.farm || '') + b.name));
  if (!l.length) return '';
  return `<h2 style="font-size:24px;margin:22px 0 8px">Boundaries to drive · spring ${sp} <span class="small muted" style="font-weight:500">${l.length} field${l.length === 1 ? '' : 's'}</span></h2>
  <div class="list">${l.map(f => { const b = bdOf(f), c = locOf(f); return `<div class="item" style="cursor:default"><div><h3><a href="#" data-act="field" data-id="${esc(f.id)}">${esc(f.name)}</a></h3><div class="small muted">${esc([f.grower, f.farm, f.acres ? f.acres + ' ac' : ''].filter(Boolean).join(' · '))}</div>
    <div class="small">${b.last ? `Last driven ${fmt(b.last)} · every ${b.every} years` : 'Never driven'}</div></div><div class="row">${c ? `<a class="btn sm" href="${gdir(c.lat, c.lng)}" target="_blank" rel="noopener">Directions ↗</a>` : ''}${isBoss() ? `<button class="btn sm" data-act="bdDone" data-id="${esc(f.id)}">Mark driven</button>` : ''}</div></div>`; }).join('')}</div>`;
}
/* ---------- Follow-ups ---------- */
/* ---------- Reports: every scouting report in one list ---------- */
const rf = { q: '', grower: '', status: '', year: '' };
const sendState = v => v.shared ? 'sent' : v.review === 'pending' ? 'pending' : 'not';
const sendPill = v => { const s = sendState(v); return s === 'sent' ? '<span class="small" style="color:var(--green, #2e7d32);font-weight:600">✓ Sent to grower</span>' : s === 'pending' ? '<span class="small" style="color:#9a6b00;font-weight:600">Waiting for approval</span>' : '<span class="small muted">Not sent</span>'; };
let batch = null;   // Set of report ids picked for sending, while batch mode is on
const canSend = v => !v.shared && !!(v.growerId || fields.get(v.fieldId)?.growerId) && growerRecs.has(v.growerId || fields.get(v.fieldId)?.growerId);
const sentVersion = v => { const now = new Date().toISOString(), gid = v.growerId || fields.get(v.fieldId)?.growerId || ''; return { ...v, growerId: gid, shared: true, sharedAt: now, sharedBy: user?.email || '', ...(v.review ? { review: 'approved', approvedAt: v.review === 'approved' ? v.approvedAt || now : now } : {}) }; };
function reportsView() {
  if (rtab === 'recs') return recsView();
  if (rtab === 'cnotes') return cnotesView();
  const yr = rf.year || season, S = staff();
  const yrs = [...new Set([...visits.values()].map(v => yearOf(v.date)).concat([season]))].sort().reverse();
  const gs = [...new Set([...visits.values()].map(v => fields.get(v.fieldId)?.grower).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const txt = v => { const f = fields.get(v.fieldId) || {}; return [f.name, f.grower, f.farm, v.stage, v.scout, v.rec, ...(v.obs || []).map(o => o.issue + ' ' + (o.note || ''))].join(' ').toLowerCase(); };
  const list = [...visits.values()].filter(v => (yr === 'all' || yearOf(v.date) === yr) && (!rf.grower || fields.get(v.fieldId)?.grower === rf.grower) && (!rf.status || (rf.status.startsWith('r:') ? sendState(v) === rf.status.slice(2) : (v.action || 'none') === rf.status)) && (!rf.q || txt(v).includes(rf.q.toLowerCase())))
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.updated || '').localeCompare(a.updated || ''));
  let month = '';
  const rows = list.map(v => { const f = fields.get(v.fieldId) || {}, m = (v.date || '').slice(0, 7), head = m !== month ? (month = m, `<h3 style="font-size:20px;margin:14px 0 6px">${new Date(m + '-01T00:00').toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h3>`) : '';
    const iss = (v.obs || []).filter(o => o.issue).map(o => `${o.issue} (${o.sev}${o.thr ? ', at threshold' : ''})`);
    const can = batch && canSend(v);
    return `${head}${batch ? `<label class="item" style="grid-template-columns:auto minmax(0,1fr) auto;${can ? 'cursor:pointer' : 'opacity:.55'}">${can ? `<input type="checkbox" class="bpick" data-id="${esc(v.id)}" ${batch.has(v.id) ? 'checked' : ''} style="width:22px;height:22px">` : '<span style="width:22px"></span>'}` : `<button class="item" data-act="report" data-id="${esc(v.id)}">`}<div><h3>${esc(f.name || '(deleted field)')} <span class="small muted" style="font-weight:500">· ${fmt(v.date)}${v.stage ? ' · ' + esc(v.stage) : ''}</span></h3>
      <div class="small muted">${esc([f.grower, f.farm].filter(Boolean).join(' · '))}${v.scout && S ? ' · ' + esc(v.scout) : ''}${(v.pins || []).length ? ` · ${v.pins.length} spot${v.pins.length === 1 ? '' : 's'}` : ''}</div>
      <div class="small">${esc(iss.join(' · ')) || '<span class="muted">No issues recorded</span>'}</div>
      ${v.rec ? `<div class="small muted">${esc(v.rec.slice(0, 160))}${v.rec.length > 160 ? '…' : ''}</div>` : ''}</div><div style="display:grid;gap:4px;justify-items:end">${pill(v.action || 'none')}${S && store.mode === 'cloud' ? sendPill(v) : ''}</div>${batch ? '</label>' : '</button>'}`; }).join('');
  const sendable = list.filter(canSend);
  const boss = S && isBoss() && store.mode === 'cloud';
  return `<div class="title"><h2>${S ? 'Scouting reports' : 'Your reports'}</h2><div class="row"><p class="muted" style="margin:0">${list.length} report${list.length === 1 ? '' : 's'}</p>${boss && !batch ? `<button class="btn sm go" data-act="batchStart">Send to growers…</button>` : ''}</div></div>
  ${batch ? '' : rTabs()}
  ${batch ? `<div class="sec" style="border-left:5px solid var(--green, #2e7d32);margin-bottom:10px;position:sticky;top:0;z-index:5"><b>Send reports to growers</b>
    <p class="small muted" style="margin:4px 0 8px">Tick the reports to send, or use the filters below (grower, season, status) and pick all. Scout reports you tick are approved as they're sent. Reports already sent, or on fields with no grower, can't be ticked.</p>
    <div class="row"><button class="btn sm" data-act="batchAll">Pick all ${sendable.length} shown</button><button class="btn sm" data-act="batchNone">Clear</button><span style="flex:1"></span><button class="btn go" data-act="batchSend" id="bsend" ${batch.size ? '' : 'disabled'}>Send ${batch.size} report${batch.size === 1 ? '' : 's'}</button><button class="btn" data-act="batchStop">Cancel</button></div></div>` : ''}
  <div class="row" style="margin-bottom:10px"><input id="rq" type="search" placeholder="Search field, issue, recommendation…" value="${esc(rf.q)}" style="flex:2 1 220px" aria-label="Search reports">
    <select id="ry" style="flex:0 1 auto;width:auto" aria-label="Season"><option value="all" ${yr === 'all' ? 'selected' : ''}>All seasons</option>${yrs.map(y => `<option value="${y}" ${y === yr ? 'selected' : ''}>${y} season</option>`).join('')}</select>
    ${S ? `<select id="rg" style="flex:1 1 160px;width:auto" aria-label="Grower"><option value="">All growers</option>${gs.map(g => `<option ${g === rf.grower ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select>
    <select id="rs" style="flex:0 1 auto;width:auto" aria-label="Status"><option value="">Any status</option>${Object.entries(ACT).map(([k, l]) => `<option value="${k}" ${k === rf.status ? 'selected' : ''}>${l}</option>`).join('')}${store.mode === 'cloud' ? [['pending', 'Waiting for approval'], ['sent', 'Sent to grower'], ['not', 'Not sent']].map(([k, l]) => `<option value="r:${k}" ${'r:' + k === rf.status ? 'selected' : ''}>${l}</option>`).join('') : ''}</select>` : ''}</div>
  ${S && isBoss() && store.mode === 'cloud' && rf.status !== 'r:pending' && (() => { const n = [...visits.values()].filter(v => v.review === 'pending').length; return n ? `<div class="sec" style="border-left:5px solid var(--straw, #e6bf45);margin-bottom:10px"><div class="row" style="justify-content:space-between"><b>${n} scout report${n === 1 ? '' : 's'} waiting for your approval</b><button class="btn sm go" data-act="showPending">Review</button></div></div>` : ''; })()}
  <div class="list">${rows || `<div class="empty"><h2>No reports${rf.q || rf.grower || rf.status ? ' match' : ' yet'}</h2><p class="muted">${S ? 'Scouting visits show up here as soon as they are saved.' : 'Reports appear here as Hoversten Crop Consulting shares them.'}</p></div>`}</div>`;
}
function follow() {
  const t = today(), vs = [...visits.values()].filter(v => v.followUp && !v.followDone).sort((a, b) => a.followUp.localeCompare(b.followUp));
  return `<div class="title"><h2>Follow-ups</h2><p class="muted" style="margin:0">${vs.filter(v => v.followUp <= t).length} due or overdue</p></div>
  <div class="list">${vs.map(v => { const od = v.followUp < t, due = v.followUp === t, f = fields.get(v.fieldId) || {};
    return `<button class="item" data-act="report" data-id="${esc(v.id)}"><div><h3>${esc(fname(v.fieldId))}</h3><div class="small muted">${esc(f.grower || '')} · last visit ${fmt(v.date)}${v.stage ? ' at ' + esc(v.stage) : ''}</div>
    <div class="small">${(v.obs || []).filter(o => o.issue).map(o => esc(o.issue)).join(', ') || 'Re-scout'}${(v.pins || []).length ? ` · ${v.pins.length} spot${v.pins.length === 1 ? '' : 's'} to re-check` : ''}</div></div>
    <span class="pill ${od ? 'p-treat' : due ? 'p-monitor' : 'p-new'}">${od ? 'Overdue · ' : due ? 'Today · ' : ''}${fmt(v.followUp)}</span></button>`; }).join('') || ((isBoss() && openFu().length) ? '' : '<div class="empty"><h2>All caught up</h2><p class="muted">Set a follow-up date on a visit and it shows up here.</p></div>')}</div>${backupDue() ? `<div class="banner" style="margin-top:18px"><b>Time for a backup.</b> ${lastBackup() ? `The last one on this device was ${fmt(lastBackup())}.` : 'None made on this device yet.'} <button class="btn sm go" data-act="backup" style="margin-left:8px">Back up everything</button></div>` : ''}${isBoss() ? noteFollowSec() : ''}${staff() ? bdList() : ''}`;
}

/* ---------- Products and tank mixes ---------- */
const PTYPES = ['Herbicide', 'Insecticide', 'Fungicide', 'Adjuvant', 'Fertilizer', 'Seed treatment', 'Other'];
const UNITS = ['fl oz', 'oz', 'pt', 'qt', 'gal', 'lb', '% v/v'];
// Converts a total to the next bigger unit where that reads better (e.g. 312 fl oz → 2.4 gal).
const bigUnit = (n, u) => u === 'fl oz' && n >= 128 ? [n / 128, 'gal'] : u === 'pt' && n >= 8 ? [n / 8, 'gal'] : u === 'qt' && n >= 4 ? [n / 4, 'gal'] : u === 'oz' && n >= 16 ? [n / 16, 'lb'] : [n, u];
const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : null; };
const fmtN = n => n >= 100 ? Math.round(n).toLocaleString() : (+n.toFixed(n >= 10 ? 1 : 2)).toString();
const eaLink = reg => `https://ordspub.epa.gov/ords/pesticides/f?p=PPLS:102:::NO::P102_REG_NUM:${encodeURIComponent(reg)}`;
const LABEL_SITES = [['CDMS label database', 'https://www.cdms.net/Label-Database'], ['Greenbook', 'https://www.greenbook.net/']];
const productList = () => [...products.values()].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
const mixList = () => [...mixes.values()].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
let ptab = 'products', pq = '';
function productsView() {
  const boss = isBoss(), q = pq.toLowerCase();
  const tabs = `<div class="row" style="margin-bottom:12px"><button class="btn sm ${ptab === 'products' ? 'on' : ''}" data-act="pTab" data-id="products">Products (${products.size})</button><button class="btn sm ${ptab === 'mixes' ? 'on' : ''}" data-act="pTab" data-id="mixes">Tank mixes (${mixes.size})</button><button class="btn sm ${ptab === 'varieties' ? 'on' : ''}" data-act="pTab" data-id="varieties">Varieties (${varieties.size})</button>${isBoss() ? `<button class="btn sm ${ptab === 'plans' ? 'on' : ''}" data-act="pTab" data-id="plans">Plans (${plans.size})</button>` : ''}<input id="pq" type="search" placeholder="Search" value="${esc(pq)}" style="flex:1 1 200px" aria-label="Search products and mixes"></div>`;
  if (ptab === 'varieties') return varietiesView(tabs);
  if (ptab === 'plans' && isBoss()) return plansView(tabs);
  if (ptab === 'mixes') {
    const l = mixList().filter(m => !q || [m.name, m.target, ...(m.items || []).map(i => products.get(i.productId)?.name)].join(' ').toLowerCase().includes(q));
    return `<div class="title"><h2>Tank mixes</h2>${boss ? '<button class="btn go" data-act="newMix">+ New tank mix</button>' : ''}</div>${tabs}
    <div class="list">${l.map(m => `<button class="item" data-act="${boss ? 'editMix' : 'pTab'}" data-id="${boss ? esc(m.id) : 'mixes'}"><div><h3>${esc(m.name)}</h3><div class="small muted">${esc([(m.crops || []).map(cropLabel).join(', '), m.target, (m.scope || []).length ? 'Only for ' + scopeLabel(m) : ''].filter(Boolean).join(' · '))}</div>
      <div class="small">${(m.items || []).map(i => `${esc(products.get(i.productId)?.name || '?')} ${esc(i.rate || '')} ${esc(i.unit || '')}`).join(' + ')}${m.carrier ? ` · ${esc(m.carrier)} gal/ac` : ''}</div></div>${mixREI(m) ? `<span class="small muted">REI ${mixREI(m)} h</span>` : ''}</button>`).join('')
      || `<div class="empty"><h2>No tank mixes${q ? ' match' : ' yet'}</h2><p class="muted">${boss ? 'Build your go-to mixes once (products, rates, water), then add one to a recommendation in two taps.' : 'Hoversten Crop Consulting sets these up.'}</p></div>`}</div>`;
  }
  const l = productList().filter(p => !q || [p.name, p.ai, p.epa, p.type, p.maker].join(' ').toLowerCase().includes(q));
  return `<div class="title"><h2>Products</h2>${boss ? '<button class="btn go" data-act="newProduct">+ New product</button>' : ''}</div>${tabs}
  <div class="list">${l.map(p => `<button class="item" data-act="${boss ? 'editProduct' : 'pTab'}" data-id="${boss ? esc(p.id) : 'products'}"><div><h3>${esc(p.name)}${p.rup ? ' <span class="pill p-treat">RUP</span>' : ''}</h3>
    <div class="small muted">${esc([p.type, p.group ? 'Group ' + p.group : '', p.ai, p.epa ? 'EPA Reg. No. ' + p.epa : ''].filter(Boolean).join(' · '))}</div>
    <div class="small">${esc(usesLine(p))}${p.unit && usesOf(p).length ? ' ' + esc(p.unit) + '/ac' : ''}${p.rei ? ` · REI ${esc(p.rei)} h` : ''}</div></div>
    ${p.epa ? `<a class="btn sm" href="${eaLink(p.epa)}" target="_blank" rel="noopener">EPA label ↗</a>` : ''}</button>`).join('')
    || `<div class="empty"><h2>No products${q ? ' match' : ' yet'}</h2><p class="muted">${boss ? 'Add the herbicides, insecticides, fungicides and adjuvants you recommend, with EPA numbers, rates and REI.' : 'Hoversten Crop Consulting sets these up.'}</p></div>`}</div>
  <p class="small muted">Label lookups: ${LABEL_SITES.map(([l, u]) => `<a href="${u}" target="_blank" rel="noopener">${l} ↗</a>`).join(' · ')} · <a href="https://ordspub.epa.gov/ords/pesticides/f?p=PPLS:1" target="_blank" rel="noopener">EPA label search ↗</a>. Always check the current label before recommending.</p>`;
}
function productForm() {
  const p = view.id ? products.get(view.id) || {} : view.copy ? { ...products.get(view.copy), id: undefined, name: (products.get(view.copy)?.name || '') + ' (copy)' } : {};
  const inp = (k, l, x = '', t = 'text') => `<div><label for="p_${k}">${l}</label><input id="p_${k}" type="${t}" value="${esc(p[k] ?? '')}" ${x}></div>`;
  after = driftAutoLabels;
  return `<div class="title"><h2>${view.id ? 'Edit product' : 'New product'}</h2></div>
  <form id="pform" class="sec ${p.type === 'Adjuvant' ? 'adj' : ''}">
  <p class="small muted adjonly" style="margin:0 0 10px">Adjuvant: just the basics. Change Type to add a pesticide with full label details.</p>
  <div class="mixbox pest" style="margin-top:0"><b>Start from EPA's records</b> <span class="small muted">— type part of the product name and search, or enter the EPA Reg. No. below and tap Fill from EPA. Blank boxes get filled; anything you've typed stays.</span>
    <div class="row" style="margin-top:8px"><input id="epaQ" placeholder="Product name, e.g. Liberty" style="flex:1 1 220px" aria-label="Search EPA by product name"><button type="button" class="btn sm" data-act="epaSearch">Search EPA</button></div>
    <div id="epaStat" class="small" style="margin-top:6px"></div><div id="epaRes" class="list" style="margin-top:6px"></div></div>
  <h3 class="lblsec" style="font-size:20px;margin:18px 0 4px;border-top:1px solid var(--line);padding-top:12px">Front panel</h3>
  <div class="grid">
    ${inp('name', 'Product name', 'required placeholder="e.g. Liberty 280 SL"')}
    <div><label for="p_type">Type</label><select id="p_type">${PTYPES.map(t => `<option ${t === p.type ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div class="pest">${inp('group', 'Group number (WSSA/HRAC, IRAC or FRAC)', 'placeholder="e.g. 14, or 2 + 15"')}</div>
    <div class="pest">${inp('ai', 'Active ingredient(s)', 'placeholder="e.g. glufosinate-ammonium 24.5%"')}</div><div class="pest">${inp('form', 'Formulation', 'placeholder="e.g. SL, EC, WG"')}</div>
    <div class="pest"><label for="p_aiConc">Active ingredient concentration</label><div class="row" style="flex-wrap:nowrap"><input id="p_aiConc" inputmode="decimal" value="${esc(p.aiConc || '')}" placeholder="e.g. 2.34" style="flex:1 1 90px"><select id="p_aiUnit" style="width:auto" aria-label="Concentration unit"><option value="lbgal" ${p.aiUnit !== 'pct' ? 'selected' : ''}>lb a.i./gal (liquid)</option><option value="pct" ${p.aiUnit === 'pct' ? 'selected' : ''}>% a.i. (dry)</option></select></div><div class="small muted">Lets you write rates as lb a.i./ac. On the label, e.g. "2.34 lb per gallon".</div></div>
    <div class="pest"><label for="p_signal">Signal word</label><select id="p_signal">${['', 'Caution', 'Warning', 'Danger'].map(t => `<option value="${t}" ${t === (p.signal || '') ? 'selected' : ''}>${t || '—'}</option>`).join('')}</select></div>
    <div class="pest" style="align-self:end"><label style="display:flex;gap:8px;align-items:center;margin:0 0 10px;color:inherit;font-weight:500"><input type="checkbox" id="p_rup" ${p.rup ? 'checked' : ''}> Restricted use pesticide (RUP)</label></div>
    <div class="pest"><label for="p_epa">EPA Reg. No.</label><div class="row" style="flex-wrap:nowrap"><input id="p_epa" value="${esc(p.epa || '')}" placeholder="e.g. 264-829"><button type="button" class="btn sm" data-act="epaFill" style="white-space:nowrap">Fill from EPA</button></div></div>
    ${inp('maker', 'Company')}
    <div class="adjonly"><label for="p_adjKind">Kind of adjuvant</label><select id="p_adjKind">${['', ...ADJ_KINDS].map(t => `<option ${t === (p.adjKind || '') ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    ${inp('labelUrl', 'Label link (PDF)', 'placeholder="https://…"', 'url')}${inp('sdsUrl', 'SDS link', 'placeholder="https://…"', 'url')}
  </div>
  <div class="pest">
  <h3 class="lblsec" style="font-size:20px;margin:18px 0 4px;border-top:1px solid var(--line);padding-top:12px">Precautionary statements</h3>
  ${ppeBox(p.ppe)}
  <h3 class="lblsec" style="font-size:20px;margin:18px 0 4px;border-top:1px solid var(--line);padding-top:12px">Agricultural use requirements</h3>
  <div class="grid"><div class="pest">${inp('rei', 'REI (hours)', 'inputmode="numeric"')}</div></div>
  <h3 class="lblsec" style="font-size:20px;margin:18px 0 4px;border-top:1px solid var(--line);padding-top:12px">Mixing and application</h3>
  <p class="small muted" style="margin:0 0 6px">Water, nozzles and adjuvants show as suggestions in tank mixes and recommendations, where you can change them.</p>
  <div class="grid">
    ${inp('water', 'Suggested water (gal/ac)', 'inputmode="decimal" placeholder="e.g. 15"')}${inp('waterMin', 'Label minimum water (gal/ac)', 'inputmode="decimal" placeholder="e.g. 10 by ground"')}
    ${inp('rainfast', 'Rainfast', 'placeholder="e.g. 1 hour; 30 minutes"')}
    <div style="grid-column:1/-1"><label for="p_tod">Time of day to apply</label><input id="p_tod" list="todList" value="${esc(p.tod || '')}" placeholder="e.g. 1 hour after sunrise until 2 hours before sunset"><datalist id="todList">${TOD.map(t => `<option value="${esc(t)}">`).join('')}</datalist></div>
    <div style="grid-column:1/-1"><label for="p_nozzle">Nozzle / droplet size</label><input id="p_nozzle" value="${esc(p.nozzle || '')}" placeholder="e.g. Medium to coarse droplets; flat-fan or air-induction, 40–60 psi"></div>
  </div>
  <h4 style="margin:12px 0 4px">Activity</h4>
  <div class="grid">
    <div><label for="p_moa">Contact or systemic</label><select id="p_moa"><option value="">—</option>${MOVE.map(x => `<option ${x === p.moa ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
    <div style="align-self:end"><label style="display:flex;gap:8px;align-items:center;margin:0 0 10px;color:inherit;font-weight:500"><input type="checkbox" id="p_residual" ${p.residual ? 'checked' : ''}> Has soil residual activity</label></div>
    ${inp('resLen', 'How long the residual lasts', 'placeholder="e.g. 3–4 weeks"')}
    <div style="grid-column:1/-1"><label for="p_actTime">When to expect results</label><input id="p_actTime" value="${esc(p.actTime || '')}" placeholder="e.g. Yellowing in 3–5 days, complete control in 7–14 days"></div>
  </div>
  <h4 style="margin:12px 0 4px">Suggested adjuvants</h4>
  <p class="small muted" style="margin:0 0 6px">Adjuvants the label calls for or you like with this product. They show as quick-add buttons in tank mixes and recommendations; nothing is added on its own.</p>
  ${[0, 1, 2].map(n => { const a = p.adjuvants?.[n] || {}, al = productList().filter(x => x.id !== p.id).sort((x, y) => (y.type === 'Adjuvant') - (x.type === 'Adjuvant')); return `<div class="mixrow adjrow"><select class="ad-prod" aria-label="Adjuvant ${n + 1}"><option value="">${al.length ? 'Pick an adjuvant…' : 'Add adjuvants to your library first'}</option>${al.map(x => `<option value="${esc(x.id)}" ${x.id === a.productId ? 'selected' : ''}>${esc(x.name)}${x.type ? ' · ' + esc(x.type) : ''}</option>`).join('')}</select><input class="ad-rate" inputmode="decimal" value="${esc(a.rate || '')}" placeholder="Rate" aria-label="Rate"><select class="ad-unit" aria-label="Unit">${UNITS.map(u => `<option ${u === (a.unit || '% v/v') ? 'selected' : ''}>${u}</option>`).join('')}</select><span class="small muted">/ac</span><input class="ad-note" value="${esc(a.note || '')}" placeholder="Note, e.g. required by label" aria-label="Note"></div>`; }).join('')}
  </div>
  <h3 class="lblsec" style="font-size:20px;margin:18px 0 4px;border-top:1px solid var(--line);padding-top:12px">Crops and rates</h3>
  <div class="grid"><div class="pest">${inp('crops', 'Labeled crops', 'placeholder="e.g. soybean, corn, canola"')}</div><div><label for="p_unit">Rate unit (per acre)</label><select id="p_unit">${UNITS.map(u => `<option ${u === (p.unit || 'fl oz') ? 'selected' : ''}>${u}</option>`).join('')}</select></div></div>
  <div class="grid">${['rate', 'rateMin', 'rateMax'].map((k, n) => `<div class="adjonly"><label for="p_a${k}">${['Usual rate', 'Label lowest', 'Label highest'][n]}</label><input id="p_a${k}" inputmode="decimal" value="${esc(usesOf(p).find(u => !u.crop)?.[k] || usesOf(p)[0]?.[k] || '')}"></div>`).join('')}</div>
  <div class="pest">
  <p class="small muted" style="margin:0 0 6px">One row per use on the label. Add a second row for the same crop when the label differs by use, e.g. corn · grain and corn · silage, soybean · conventional and soybean · Roundup Ready, or corn · sweet corn. "Any other crop" covers crops without a row. Rates are per acre, in the unit above. Tap <b>More</b> for season max, PHI, retreat interval and timing; leave anything blank that doesn't apply.</p>
  <div id="useList">${(usesOf(p).length ? usesOf(p) : [{}]).map(useRow).join('')}</div>
  <datalist id="useNames">${USE_NAMES.map(n => `<option value="${n}">`).join('')}</datalist>
  <button type="button" class="btn sm" data-act="useAdd" style="margin-top:6px">+ Add a use</button>
  <h3 class="lblsec" style="font-size:20px;margin:18px 0 4px;border-top:1px solid var(--line);padding-top:12px">Rotational crop restrictions</h3>
  <p class="small muted" style="margin:0 0 6px">Time from application until each crop can be planted, in months or days as the label gives it. Leave blank for no restriction. Fields this is applied to get a rotation note, and the Crop plan flags conflicts.</p>
  <div class="scroll"><table class="ratetab"><thead><tr><th>Crop</th><th>Interval</th><th>Note (e.g. bioassay, field corn only)</th></tr></thead><tbody>
  ${Object.keys(CROPS).filter(k => k !== 'other').map(k => { const r = p.rotation?.[k] || {}; return `<tr><td><b>${esc(cropLabel(k))}</b></td><td><input class="rot-m" data-crop="${k}" inputmode="decimal" value="${esc(r.months || '')}" aria-label="${esc(cropLabel(k))} interval" style="width:80px;display:inline-block"> <select class="rot-u" data-crop="${k}" style="width:auto;display:inline-block" aria-label="${esc(cropLabel(k))} months or days"><option value="">months</option><option value="days" ${r.unit === 'days' ? 'selected' : ''}>days</option></select></td><td><input class="rot-n" data-crop="${k}" value="${esc(r.note || '')}" aria-label="${esc(cropLabel(k))} note"></td></tr>`; }).join('')}
  </tbody></table></div>
  <div style="margin-top:8px"><label for="p_rotOther">Other crops</label><input id="p_rotOther" value="${esc(p.rotation?.other || '')}" placeholder="e.g. canola 18 months; dry beans 10 months; potatoes 18 months"></div>
  </div>
  <h3 class="lblsec" style="font-size:20px;margin:18px 0 4px;border-top:1px solid var(--line);padding-top:12px">Your information</h3>
  <p class="small muted" style="margin:0 0 6px">Not from the label: your own notes, ratings and prices.</p>
  <div class="pest">
  <h4 style="margin:8px 0 4px">Traits and drift</h4>
  <p class="small muted" style="margin:0 0 6px">Safe over the top on crops tolerant to (by active ingredient). A recommendation on a field whose traits don't give that tolerance is flagged as a possible concern; burndown, preplant and preharvest uses aren't flagged. Example: glufosinate covers LibertyLink, Enlist E3 and XtendFlex.</p>
  <div class="row">${Object.entries(TOL).map(([k, l]) => `<label class="chk" style="display:flex;gap:6px;align-items:center;margin:0 12px 0 0;color:inherit;font-weight:500"><input type="checkbox" class="p-tolai" value="${k}" ${tolAIOf(p).includes(k) ? 'checked' : ''}> ${esc(l)}</label>`).join('')}</div>
  <p class="small muted" style="margin:10px 0 6px">How each neighboring crop or land use handles drift from this product. Sides of the field map on recommendations are colored to match: red sensitive, yellow caution, green not sensitive. A sensitive crop with one of the safe traits above shows green; with no trait recorded it shows yellow.</p>
  <p class="small muted" style="margin:0 0 6px">Open <b>By trait</b> under a crop to set conventional and traited crops separately, for example conventional corn sensitive to Liberty but LibertyLink and Enlist corn not. Left on <i>Auto</i>, a trait follows the crop's rating unless it tolerates this product.</p>
  <div class="driftgrid">${Object.entries(driftSites()).map(([k, l]) => { const tr = (CROP_TRAITS[k] || []).length > 1 ? CROP_TRAITS[k] : null, sel = `<label class="dsite"><span>${esc(l)}</span><select class="p-drift" data-site="${k}" aria-label="${esc(l)} drift"><option value="">—</option>${Object.entries(DRIFT).map(([v, t]) => `<option value="${v}" ${p.drift?.[k] === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
    if (!tr) return sel; const nset = tr.filter(t => p.driftT?.[`${k}|${t}`]).length;
    return `<div>${sel}<details class="dtr" data-site="${k}" style="margin:2px 0 4px 10px" ${nset ? 'open' : ''}><summary class="small" style="cursor:pointer">By trait${nset ? ` (${nset} set)` : ''}</summary>${tr.map(t => `<label class="dsite small" style="font-weight:normal;margin:3px 0"><span>${esc(t)}</span><select class="p-driftT" data-k="${esc(k + '|' + t)}" data-site="${k}" data-trait="${esc(t)}" aria-label="${esc(t + ' ' + l)} drift"><option value="">Auto</option>${Object.entries(DRIFT).map(([v, tt]) => `<option value="${v}" ${p.driftT?.[`${k}|${t}`] === v ? 'selected' : ''}>${tt}</option>`).join('')}</select></label>`).join('')}</details></div>`; }).join('')}</div>
  ${ratingsBox(p)}
  ${priceBox(p)}
  </div>
  <div style="margin-top:12px"><label for="p_notes">Notes</label><textarea id="p_notes" placeholder="Mixing order, adjuvant requirements, rotation restrictions…">${esc(p.notes || '')}</textarea></div>  <p class="small muted">Find the label: ${p.epa ? `<a href="${eaLink(p.epa)}" target="_blank" rel="noopener">EPA, by reg. no. ↗</a> · ` : ''}${LABEL_SITES.map(([l, u]) => `<a href="${u}" target="_blank" rel="noopener">${l} ↗</a>`).join(' · ')}</p>
  <div class="row" style="margin-top:14px"><button class="btn go" type="submit">Save product</button><button class="btn" type="button" data-act="products">Cancel</button>${view.id ? `<button class="btn" type="button" data-act="dupProduct" data-id="${esc(view.id)}">Duplicate</button>` : ''}${view.id ? `<button class="btn warn" type="button" data-act="delProduct" data-id="${esc(view.id)}" style="margin-left:auto">${armed === 'P' + view.id ? 'Tap again to delete' : 'Delete product'}</button>` : ''}</div></form>`;
}
/* EPA's Pesticide Product Label System (PPLS) data service: public, by registration number or product name. */
const EPA_API = 'https://ordspub.epa.gov/ords/pesticides/cswu';
// Collects every object in EPA's answer, whatever its nesting, and reads fields by name in any letter case.
const epaWalk = (o, out = []) => { if (Array.isArray(o)) o.forEach(x => epaWalk(x, out)); else if (o && typeof o === 'object') { out.push(o); Object.values(o).forEach(v => epaWalk(v, out)); } return out; };
const ek = (o, k) => { for (const [kk, v] of Object.entries(o || {})) if (kk.toUpperCase().replace(/\s/g, '') === k) return v; };
const ekS = (o, k) => { const v = ek(o, k); return v != null && typeof v !== 'object' ? String(v).trim() : ''; };
async function epaGet(path) { const r = await fetch(EPA_API + path, { headers: { Accept: 'application/json' } }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }
function epaSet(id, val, force) { const el = document.getElementById(id); if (!el || !val) return false; if (el.type === 'checkbox') { if (!el.checked) el.checked = !!val; return true; } if (el.tagName === 'SELECT') { const o = [...el.options].find(x => x.value.toLowerCase() === String(val).toLowerCase() || x.text.toLowerCase() === String(val).toLowerCase()); if (o && (force || !el.value)) el.value = o.value; return !!o; } if (force || !el.value.trim()) el.value = val; return true; }
async function epaFill(regIn) {
  const st = document.getElementById('epaStat'), reg = (regIn || document.getElementById('p_epa')?.value || '').trim();
  if (!reg) { st.textContent = 'Enter the EPA Reg. No. first (it\'s on the label, e.g. 264-829).'; return; }
  st.textContent = 'Looking up ' + reg + ' at EPA…';
  try {
    const all = epaWalk(await epaGet('/ppls/' + encodeURIComponent(reg))), first = k => { for (const o of all) { const v = ekS(o, k); if (v) return v; } return ''; };
    const name = first('PRODUCTNAME'); if (!name) throw new Error('not found');
    const ais = all.filter(o => ekS(o, 'ACTIVE_ING')).map(o => `${ekS(o, 'ACTIVE_ING')}${ekS(o, 'ACTIVE_ING_PERCENT') ? ' ' + ekS(o, 'ACTIVE_ING_PERCENT') + '%' : ''}`);
    const co = all.find(o => ek(o, 'COMPANYINFO')), coName = co ? (epaWalk(ek(co, 'COMPANYINFO')).map(o => ekS(o, 'NAME')).find(Boolean) || '') : '';
    const pdfs = all.filter(o => ekS(o, 'PDFFILE')).map(o => ({ f: ekS(o, 'PDFFILE'), d: ekS(o, 'PDFFILE_ACCEPTED_DATE') })).sort((a, b) => b.d.localeCompare(a.d));
    const types = all.map(o => ekS(o, 'TYPE')).filter(Boolean).join(' '), sites = all.map(o => ekS(o, 'SITE')).filter(Boolean).join(' | ');
    const type = /herbicide/i.test(types) ? 'Herbicide' : /insecticide/i.test(types) ? 'Insecticide' : /fungicide/i.test(types) ? 'Fungicide' : '';
    const cropHits = [['corn', /corn/i], ['soybean', /soybean/i], ['wheat', /wheat/i], ['sugarbeet', /sugar ?beet/i], ['sunflower', /sunflower/i], ['drybean', /dry bean|beans?, dry|navy|pinto|kidney bean/i], ['canola', /canola|rapeseed/i]].filter(([, r]) => r.test(sites)).map(([k]) => k), crops = cropHits.map(k => cropLabel(k).toLowerCase());
    const sig = first('SIGNAL_WORD'), rup = /^y/i.test(first('RUP_YN')), status = first('PRODUCT_STATUS');
    const pdf = pdfs[0]?.f ? (/^https?:/.test(pdfs[0].f) ? pdfs[0].f : 'https://www3.epa.gov/pesticides/chem_search/ppls/' + pdfs[0].f.toLowerCase()) : '';
    epaSet('p_epa', reg); epaSet('p_name', name.replace(/\b\w+/g, w => w.length > 3 ? w[0] + w.slice(1).toLowerCase() : w)); epaSet('p_maker', coName); epaSet('p_ai', ais.join(', ')); epaSet('p_form', first('FORMULATION'));
    epaSet('p_type', type); epaSet('p_signal', sig ? sig[0].toUpperCase() + sig.slice(1).toLowerCase() : ''); if (rup) epaSet('p_rup', true); epaSet('p_crops', crops.join(', ')); epaSet('p_labelUrl', pdf); const ul = document.getElementById('useList'); if (ul && !readUses().length && cropHits.length) ul.innerHTML = cropHits.map(k => useRow({ crop: k })).join('');
    st.innerHTML = `<b>Filled from EPA:</b> ${esc(name)}${status ? ' · ' + esc(status) : ''}${/cancel/i.test(status) ? ' <b style="color:var(--red)">— this registration is cancelled</b>' : ''}. Check it against the label, then add the rates, REI and PHI from the label${pdf ? ` (<a href="${pdf}" target="_blank" rel="noopener">open the label ↗</a>)` : ''}.`;
  } catch (e) {
    st.innerHTML = `Couldn't get ${esc(reg)} from EPA's product lookup (${esc(e.message || 'no answer')}). <a href="${eaLink(reg)}" target="_blank" rel="noopener">Open EPA's page for it ↗</a> and copy the details in.`;
  }
}
async function epaSearch() {
  const q = document.getElementById('epaQ')?.value.trim(), st = document.getElementById('epaStat'), res = document.getElementById('epaRes');
  if (!q || q.length < 3) { st.textContent = 'Type at least 3 letters of the product name.'; return; }
  st.textContent = 'Searching EPA for "' + q + '"…'; res.innerHTML = '';
  try {
    const all = epaWalk(await epaGet('/ProductSearch/partialprodsearch/v2/riname/' + encodeURIComponent(q))), seen = new Set();
    const hits = all.map(o => ({ reg: ekS(o, 'EPAREGNO') || ekS(o, 'REG_NUM') || ekS(o, 'REGNUM'), name: ekS(o, 'PRODUCTNAME') || ekS(o, 'PRODUCT_NAME'), status: ekS(o, 'PRODUCT_STATUS') || ekS(o, 'STATUS') }))
      .filter(h => h.reg && h.name && !seen.has(h.reg) && seen.add(h.reg)).sort((a, b) => (/cancel/i.test(a.status) - /cancel/i.test(b.status)) || a.name.localeCompare(b.name)).slice(0, 30);
    st.textContent = hits.length ? `${hits.length}${hits.length === 30 ? '+' : ''} found — tap one to fill the form.` : 'Nothing found at EPA under that name. Try fewer letters, or enter the EPA Reg. No. from the label.';
    res.innerHTML = hits.map(h => `<button type="button" class="item" data-act="epaPick" data-id="${esc(h.reg)}"><div><b>${esc(h.name)}</b><div class="small muted">EPA Reg. No. ${esc(h.reg)}${h.status ? ' · ' + esc(h.status) : ''}</div></div></button>`).join('');
  } catch (e) { st.innerHTML = `Couldn't search EPA from here (${esc(e.message || 'no answer')}). <a href="https://ordspub.epa.gov/ords/pesticides/f?p=PPLS:1" target="_blank" rel="noopener">Search on EPA's site ↗</a>, then enter the EPA Reg. No. and tap Fill from EPA.`; }
}
function saveProduct() {
  const v = k => document.getElementById('p_' + k)?.value.trim() || '';
  const o = { ...(view.id ? products.get(view.id) : { id: uid(), created: today() }), updated: new Date().toISOString(), rup: document.getElementById('p_rup').checked };
  ['name', 'type', 'maker', 'epa', 'ai', 'form', 'group', 'aiConc', 'aiUnit', 'unit', 'rei', 'signal', 'crops', 'labelUrl', 'sdsUrl', 'notes', 'water', 'waterMin', 'nozzle', 'rainfast', 'tod', 'resLen', 'actTime', 'moa', 'adjKind'].forEach(k => o[k] = v(k)); o.ppe = readPpe();
  o.ratings = readRatings(); o.residual = !!document.getElementById('p_residual')?.checked;
  if (isBoss() && document.getElementById('p_price')) { const pv = v('price'), per = v('per'), farms = Object.fromEntries([...document.querySelectorAll('.pfrow')].map(r => [r.querySelector('.pf-g').value, r.querySelector('.pf-f').value, r.querySelector('.pf-p').value.trim(), r.querySelector('.pf-u').value]).filter(([g, , pr]) => g && pr).map(([g, f, pr, u]) => [`${g}|${f}`, { price: pr, per: u }]));
    Object.entries({ ...(prices.get(o.id)?.farms || {}), ...farms }).forEach(([k, v]) => { const [gid, farm] = k.split('|'); if (!growerRecs.has(gid)) return; const rows = gpRows(gid).filter(r => !(r.productId === o.id && r.farm === farm)); put('gprices', { id: gid, growerId: gid, rows: [...rows, { id: uid(), productId: o.id, farm, price: v.price, per: v.per, by: 'hcc', updated: today() }] }); });
    if (pv) put('prices', { id: o.id, price: pv, per }); else if (prices.has(o.id)) del('prices', o.id); }
  o.tolAI = [...document.querySelectorAll('.p-tolai:checked')].map(c => c.value); o.tolTraits = [];
  o.drift = Object.fromEntries([...document.querySelectorAll('.p-drift')].filter(x => x.value).map(x => [x.dataset.site, x.value]));
  o.driftT = Object.fromEntries([...document.querySelectorAll('.p-driftT')].filter(x => x.value).map(x => [x.dataset.k, x.value]));
  o.adjuvants = [...document.querySelectorAll('.adjrow')].map(r => ({ productId: r.querySelector('.ad-prod').value, rate: r.querySelector('.ad-rate').value.trim(), unit: r.querySelector('.ad-unit').value, note: r.querySelector('.ad-note').value.trim() })).filter(a => a.productId);
  // Label uses (crop + use, rates, limits). The first row per crop and the "any other crop" row are also kept in the older layout.
  o.uses = o.type === 'Adjuvant' ? [{ id: usesOf(view.id ? products.get(view.id) : {}).find(u => !u.crop)?.id || 'c-', crop: '', use: '', ...Object.fromEntries(['rate', 'rateMin', 'rateMax'].map(k => [k, v('a' + k)]).filter(([, x]) => x)) }].filter(u => u.rate || u.rateMin || u.rateMax) : readUses();
  ['rate', 'rateMin', 'rateMax', 'phi'].forEach(f => o[f] = o.uses.find(u => !u.crop)?.[f] || '');
  o.cropRates = {}; o.uses.forEach(u => { if (u.crop && !o.cropRates[u.crop]) o.cropRates[u.crop] = Object.fromEntries(['rate', 'rateMin', 'rateMax', 'phi'].map(f => [f, u[f] || '']).filter(([, x]) => x)); });
  o.rotation = Object.fromEntries(Object.keys(CROPS).filter(k => k !== 'other').map(k => [k, { months: document.querySelector(`.rot-m[data-crop="${k}"]`)?.value.trim() || '', ...(document.querySelector(`.rot-u[data-crop="${k}"]`)?.value === 'days' ? { unit: 'days' } : {}), note: document.querySelector(`.rot-n[data-crop="${k}"]`)?.value.trim() || '' }]).filter(([, r]) => r.months || r.note));
  if (v('rotOther')) o.rotation.other = v('rotOther');
  if (!o.crops && Object.keys(o.cropRates).length) o.crops = Object.keys(o.cropRates).map(cropLabel).join(', ').toLowerCase();
  const bad = o.uses.find(u => [u.rate, u.rateMin, u.rateMax, u.maxSeason].some(x => x && num(x) == null)); if (bad) { toast(`Check the numbers for ${useLabel(bad)}`); return; }
  if (!o.name) { toast('Add the product name'); return; }
  put('products', o); toast('Product saved'); ptab = 'products'; go({ name: 'products' });
}
// Tank mixes
let xdraft = null;
const mixREI = m => Math.max(0, ...(m.items || []).map(i => num(products.get(i.productId)?.rei ?? i.rei) || 0)) || 0;
/* ---------- Label uses: a crop plus a use (Roundup Ready, silage, sweet corn…), each with its own rates and limits ---------- */
const USE_NAMES = ['Conventional', 'Roundup Ready', 'LibertyLink', 'Enlist', 'Xtend', 'Clearfield', 'Glyphosate-tolerant', 'Glufosinate-tolerant', 'Grain', 'Forage', 'Sweet corn', 'Popcorn', 'Seed production', 'Burndown', 'Preplant', 'Preharvest', 'Post-harvest', 'Fallow'];
const USE_MORE = [['maxSeason', 'Max per season (rate unit/ac)', 'decimal', 'e.g. 64'], ['maxApps', 'Max applications per season', 'numeric', 'e.g. 2'], ['phi', 'PHI (pre-harvest interval)', '', 'e.g. 60 days grain, 30 days forage'], ['retreat', 'Minimum days between applications', 'numeric', 'e.g. 14'], ['restrict', 'Restrictions', '', 'e.g. no grazing or feeding forage; replant only to corn'], ['note', 'Note', '', 'e.g. not for seed corn']];
const APTYPES = ['Preplant', 'Preemerge', 'Postemerge', 'Preharvest', 'Post-harvest', 'Fall applied', 'Fallow'];
// Timing in words: "Postemerge · V2 to V8 · 12 in or V8, whichever first"
const timingOf = u => [(u.apTypes || []).join(', '), u.stageFrom || u.stageTo ? [u.stageFrom || 'start', u.stageTo].filter(Boolean).join(' to ') : '', u.timingNote || (!u.stageFrom && !u.stageTo && !(u.apTypes || []).length ? u.timing : '')].filter(Boolean).join(' · ');
// A product's uses; older products (rates by crop) are read the same way.
function usesOf(p) {
  if (!p) return []; if (Array.isArray(p.uses)) return p.uses;
  const out = Object.entries(p.cropRates || {}).map(([crop, r]) => ({ id: 'c-' + crop, crop, use: '', ...r }));
  if (p.rate || p.rateMin || p.rateMax || p.phi) out.push({ id: 'c-', crop: '', use: '', rate: p.rate || '', rateMin: p.rateMin || '', rateMax: p.rateMax || '', phi: p.phi || '' });
  return out;
}
const useLabel = u => u ? [u.crop ? cropLabel(u.crop) : 'Any other crop', u.use].filter(Boolean).join(' · ') : '';
// The uses that apply to a crop: its own rows, else the "any other crop" row.
function usesFor(p, crop) { const l = usesOf(p), own = l.filter(u => crop && u.crop === crop); return own.length ? own : l.filter(u => !u.crop); }
function useOf(p, crop, useId) { const l = usesFor(p, crop); return l.find(u => useId && u.id === useId) || l[0] || null; }
const LIMITS = ['phi', 'maxSeason', 'maxApps', 'retreat', 'timing', 'restrict'];
// A product's rates and limits for one crop and use, filled in from the "any other crop" row where blank.
function rateFor(pr, crop, useId) {
  const u = useOf(pr, crop, useId) || {}, gen = usesOf(pr).find(x => !x.crop) || {}, pick = k => (u[k] ?? '') !== '' ? u[k] : gen[k] ?? '';
  return { rate: pick('rate'), rateMin: pick('rateMin'), rateMax: pick('rateMax'), phi: pick('phi'), maxSeason: pick('maxSeason'), maxApps: pick('maxApps'), retreat: pick('retreat'), timing: timingOf(u), apTypes: u.apTypes || [], restrict: pick('restrict'), note: u.note || '', useId: u.id || '', use: u.use || '', useLabel: u.id ? useLabel(u) : '', own: !!(crop && u.crop === crop), n: usesFor(pr, crop).length };
}
function rangeWarn(pr, rate, crop, useId) {
  if (!pr) return ''; const r = num(rate), R = rateFor(pr, crop, useId), lo = num(R.rateMin), hi = num(R.rateMax), on = R.own || R.use ? ` for ${R.useLabel}` : '';
  return r == null ? '' : hi != null && r > hi ? `Above the label's highest rate${on} (${R.rateMax} ${pr.unit})` : lo != null && r < lo ? `Below the label's lowest rate${on} (${R.rateMin} ${pr.unit})` : '';
}
// For tank mixes, which don't pick a use: fine if the rate fits any use for the crop.
function rangeWarnAny(pr, rate, crop) { const l = usesFor(pr, crop); if (l.length < 2) return rangeWarn(pr, rate, crop); return l.some(u => !rangeWarn(pr, rate, crop, u.id)) ? '' : rangeWarn(pr, rate, crop, l[0].id); }
const cropKeys = () => Object.keys(CROPS).filter(k => k !== 'other');
function useRow(u = {}) {
  const hint = [timingOf(u), u.maxSeason ? `max ${u.maxSeason}/season` : '', u.maxApps ? `${u.maxApps} apps` : '', u.phi ? `PHI ${u.phi}` : '', u.retreat ? `${u.retreat} days between` : '', u.restrict ? 'restrictions' : ''].filter(Boolean).join(' · ');
  const st = CROPS[u.crop]?.stages || [], legacyNote = !u.stageFrom && !u.stageTo && !(u.apTypes || []).length ? u.timing || '' : '';
  const stSel = (cls, v, ph) => `<select class="${cls}" aria-label="${ph}"><option value="">${ph}</option>${[...new Set([...st, ...(v ? [v] : [])])].map(x => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`;
  const box = (k, ph) => `<label class="ulab"><span>${ph}</span><input class="u-${k}" inputmode="decimal" value="${esc(u[k] ?? '')}"></label>`;
  return `<div class="userow" data-id="${esc(u.id || uid())}">
    <select class="u-crop" aria-label="Crop"><option value="">Any other crop</option>${cropKeys().map(k => `<option value="${k}" ${k === u.crop ? 'selected' : ''}>${esc(cropLabel(k))}</option>`).join('')}</select>
    <input class="u-use" list="useNames" value="${esc(u.use || '')}" placeholder="Use (optional)" aria-label="Use, e.g. Roundup Ready or silage">
    ${box('rate', 'Usual rate')}${box('rateMin', 'Label lowest')}${box('rateMax', 'Label highest')}
    <button type="button" class="btn sm warn" data-act="useDel" aria-label="Remove this use">×</button>
    <details class="usemore"><summary class="small">More${hint ? ` <span class="muted">· ${esc(hint)}</span>` : ''}</summary>
      <div style="margin-top:6px"><label>Application type</label><div class="row">${APTYPES.map(t => `<label class="chk" style="display:flex;gap:6px;align-items:center;margin:0 10px 0 0;color:inherit;font-weight:500"><input type="checkbox" class="u-ap" value="${t}" ${(u.apTypes || []).includes(t) ? 'checked' : ''}> ${t}</label>`).join('')}</div></div>
      <div class="grid" style="margin-top:6px"><div><label>Crop stage: first</label>${st.length || u.stageFrom ? stSel('u-stageFrom', u.stageFrom, 'First stage') : '<input class="u-stageFrom" placeholder="e.g. emergence" value="' + esc(u.stageFrom || '') + '">'}</div>
        <div><label>Crop stage: last</label>${st.length || u.stageTo ? stSel('u-stageTo', u.stageTo, 'Last stage') : '<input class="u-stageTo" placeholder="e.g. before bloom" value="' + esc(u.stageTo || '') + '">'}</div>
        <div style="grid-column:1/-1"><label>Timing note</label><input class="u-timingNote" value="${esc(u.timingNote || legacyNote)}" placeholder="e.g. up to 12 in or V8, whichever comes first"></div>
        ${USE_MORE.map(([k, l, im, ph]) => `<div ${k === 'restrict' || k === 'note' ? 'style="grid-column:1/-1"' : ''}><label>${l}</label><input class="u-${k}" ${im ? `inputmode="${im}"` : ''} value="${esc(u[k] ?? '')}" placeholder="${ph}"></div>`).join('')}</div></details></div>`;
}
const USE_KEYS = ['rate', 'rateMin', 'rateMax', 'stageFrom', 'stageTo', 'timingNote', ...USE_MORE.map(x => x[0])];
function readUseRow(r) { const g = c => r.querySelector('.u-' + c)?.value.trim() || '', ap = [...r.querySelectorAll('.u-ap:checked')].map(c => c.value);
  const u = { id: r.dataset.id, crop: g('crop'), use: g('use'), ...Object.fromEntries(USE_KEYS.map(k => [k, g(k)]).filter(([, x]) => x)), ...(ap.length ? { apTypes: ap } : {}) }; const t = timingOf(u); if (t) u.timing = t; return u; }
function readUses() { return [...document.querySelectorAll('.userow')].map(readUseRow).filter(u => u.crop || u.use || u.apTypes || USE_KEYS.some(k => u[k])); }
// Short summary for lists: "Corn · Grain 22–32 · Corn · Silage 22"
const usesLine = p => usesOf(p).map(u => `${useLabel(u)} ${u.rateMin || u.rate || '?'}${u.rateMax && u.rateMax !== (u.rateMin || u.rate) ? '–' + u.rateMax : ''}`).join(' · ');

/* ---------- What's been applied: season totals, retreat intervals ---------- */
// An amount per acre in another unit of the same kind (fl oz ↔ gal, oz ↔ lb); null when they don't convert.
function convAmt(rate, from, to) { const r = num(rate); if (r == null) return null; if (from === to || !from) return r; if (LIQ[from] && LIQ[to]) return r * LIQ[from] / LIQ[to]; if (DRY[from] && DRY[to]) return r * DRY[from] / DRY[to]; return null; }
// Every product applied to a field: recommendations marked applied or partly applied, and Spray entries in the field history.
function fieldSprays(f, skip = '') {
  const ids = new Set(landIds(f)), base = skip.split(':').slice(0, 2).join(':');
  const out = [], add = (date, items, src, key) => { if (!date || key === skip || (base && key.startsWith(base + ':')) || key === base) return; (items || []).forEach(i => { if (i.productId && i.type !== 'Adjuvant' && i.unit !== '% v/v') out.push({ ...i, date, src, key }); }); };
  visits.forEach(v => { if (ids.has(v.fieldId) && v.mix?.items && ['applied', 'partly'].includes(v.applied?.status)) add(v.applied.date || v.date, v.mix.items, 'Scouting report ' + fmt(v.date), 'visit:' + v.id); });
  recs.forEach(r => (r.fieldIds || []).filter(id => ids.has(id)).forEach(id => { const a = r.applied?.[id]; if (r.mix?.items && ['applied', 'partly'].includes(a?.status)) add(a.date || r.date, r.mix.items, recTitle(r), `rec:${r.id}:${id}`); }));
  [...ids].map(id => fields.get(id)).filter(Boolean).flatMap(x => x.history || []).forEach(h => { if (h.type !== 'Spray' || !h.productId) return; const m = String(h.amount || '').match(/([\d.]+)\s*(fl\.? ?oz|oz|pt|qt|gal|lb)\b/i); add(h.date || `${h.year}-07-01`, [{ productId: h.productId, name: h.pname || products.get(h.productId)?.name || 'Product', type: products.get(h.productId)?.type || '', rate: m?.[1] || '', unit: (m?.[2] || '').toLowerCase().replace(/fl\.? ?oz/, 'fl oz') }], 'Field history', 'hist:' + h.id); });
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
// Per product, this season on this field: applications, total per acre, and the label's limits.
function seasonUse(f, year, skip) {
  const by = new Map(), crop = cropOf(f, year) || cropOf(combosOf(f).find(c => activeIn(c, String(year))), year);
  fieldSprays(f, skip).filter(a => a.date.slice(0, 4) === String(year)).forEach(a => {
    const p = products.get(a.productId), R = p ? rateFor(p, crop, a.useId) : a, unit = p?.unit || a.unit;
    const e = by.get(a.productId) || { productId: a.productId, name: p?.name || a.name, unit, apps: [], total: 0, odd: false, max: num(R.maxSeason), maxApps: num(R.maxApps), retreat: num(R.retreat) };
    if (!p && a.name && a.name !== 'Product') e.name = a.name; ['max', 'maxApps', 'retreat'].forEach((k, n) => { if (e[k] == null) e[k] = num(R[['maxSeason', 'maxApps', 'retreat'][n]]); });
    const amt = convAmt(a.rate, a.unit, unit); if (amt == null) e.odd = true; else e.total += amt;
    e.apps.push(a); by.set(a.productId, e);
  });
  return [...by.values()];
}
const daysApart = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 864e5);
// Checks one product in a recommendation against what's already gone on each field this season.
function limitNotes(it, fl, date, skipOf) {
  const warn = [], info = [], yr = yearOf(date), p = products.get(it.productId), unit = p?.unit || it.unit;
  const T = tracts(fl);
  T.forEach(({ land: f, as }) => {
    const R = p ? rateFor(p, cropOf(as, yr), it.useId) : it, e = seasonUse(f, yr, skipOf(as)).find(x => x.productId === it.productId), nm = T.length > 1 ? `${as !== f ? as.name + ' – ' : ''}${f.name}: ` : '';
    const max = num(R.maxSeason), add = convAmt(it.rate, it.unit, unit), had = e?.total || 0;
    if (max != null && add != null) { if (had + add > max + 1e-9) warn.push(`${nm}over the season max of ${max} ${unit}/ac${had ? ` (${r3(had)} already applied, this makes ${r3(had + add)})` : ''}`); else if (had) info.push(`${nm}${r3(had)} of ${max} ${unit}/ac used this season; this makes ${r3(had + add)}`); }
    else if (had) info.push(`${nm}${r3(had)} ${unit}/ac already applied this season`);
    const ma = num(R.maxApps); if (ma != null && e && e.apps.length + 1 > ma) warn.push(`${nm}this would be application ${e.apps.length + 1}; the label allows ${ma} per season`);
    const rt = num(R.retreat), last = e?.apps.filter(a => a.date <= date).pop();
    if (rt != null && last && daysApart(last.date, date) < rt) warn.push(`${nm}last applied ${fmt(last.date)}; the label needs at least ${rt} days between applications (not before ${fmt(addDays(last.date, rt))})`);
  });
  return { warn, info };
}
// Field page: product use this season, for staff and growers.
function fieldUseSec(f) {
  const l = seasonUse(f, season); if (!l.length) return '';
  return `<div class="sec"><h2>Product use · ${season}</h2><div class="scroll"><table><thead><tr><th>Product</th><th>Applied</th><th>Season total / ac</th><th>Label max / season</th></tr></thead><tbody>
  ${l.map(e => { const over = e.max != null && e.total > e.max + 1e-9; return `<tr><td><b>${esc(e.name)}</b></td><td class="small">${e.apps.map(a => `${fmt(a.date)} · ${esc(a.rate || '?')} ${esc(a.unit || '')}`).join('<br>')}</td>
    <td>${e.odd && !e.total ? '—' : `${r3(e.total)} ${esc(e.unit)}`}${e.odd ? ' <span class="small muted">(some amounts not counted)</span>' : ''}</td>
    <td>${e.max != null ? `${e.max} ${esc(e.unit)}${over ? ' <b style="color:var(--red)">⚠ over</b>' : ` <span class="small muted">· ${r3(Math.max(0, e.max - e.total))} left</span>`}` : '<span class="muted">—</span>'}${e.maxApps != null ? `<div class="small muted">${e.apps.length} of ${e.maxApps} applications</div>` : ''}</td></tr>`; }).join('')}
  </tbody></table></div><p class="small muted" style="margin:6px 0 0">Counts applications marked applied or partly applied${staff() ? ', and Spray entries in the field history' : ''}. Always check the current label.</p></div>`;
}
function mixForm() {
  if (!xdraft || xdraft._for !== (view.id || 'new')) { const m = view.id ? mixes.get(view.id) : null; xdraft = m ? JSON.parse(JSON.stringify(m)) : { id: uid(), items: [{ productId: '', rate: '', unit: '' }], crops: [], carrier: '15' }; xdraft._for = view.id || 'new'; }
  const m = xdraft, pl = productList();
  if (!pl.length) return `<div class="title"><h2>New tank mix</h2></div><div class="empty"><h2>Add products first</h2><p class="muted">A tank mix is built from products in your library.</p><button class="btn go" data-act="newProduct">+ New product</button></div>`;
  return `<div class="title"><h2>${view.id ? 'Edit tank mix' : 'New tank mix'}</h2></div>
  <form id="xform" class="sec"><div class="grid">
    <div><label for="x_name">Mix name</label><input id="x_name" required value="${esc(m.name || '')}" placeholder="e.g. Soybean POST — waterhemp"></div>
    <div><label for="x_target">Target / purpose</label><input id="x_target" value="${esc(m.target || '')}" placeholder="e.g. Waterhemp, lambsquarters up to 4 in"></div>
    <div><label for="x_carrier">Water (gal/ac)</label><input id="x_carrier" inputmode="decimal" value="${esc(m.carrier || '')}"><div class="row" style="margin-top:4px">${waterBtns(m.items.filter(x => x.productId), 'xWater', m.carrier)}</div>${waterWarn(m.items.filter(x => x.productId), m.carrier) ? `<div class="small" style="color:var(--red)">⚠ ${esc(waterWarn(m.items.filter(x => x.productId), m.carrier))}</div>` : ''}</div>
    <div><label for="x_nozzle">Nozzles / droplet size</label><input id="x_nozzle" value="${esc(m.nozzle || '')}" placeholder="${esc(nozzleHint(m.items) || 'e.g. Coarse droplets, air-induction')}">${nozzleHint(m.items) && nozzleHint(m.items) !== m.nozzle ? `<div class="small muted">From the products: ${esc(nozzleHint(m.items))} <button type="button" class="btn sm" data-act="xNozzle">Use this</button></div>` : ''}</div></div>
  <label style="margin-top:12px">Crops</label><div class="row">${Object.keys(CROPS).filter(k => k !== 'other').map(k => `<label class="chk" style="display:flex;gap:6px;align-items:center;margin:0 10px 0 0;color:inherit"><input type="checkbox" class="x-crop" value="${k}" ${(m.crops || []).includes(k) ? 'checked' : ''}> ${cropLabel(k)}</label>`).join('')}</div>
  <label style="margin-top:12px">Use for${(m.scope || []).length ? '' : ' · every grower and farm'}</label>
  <p class="small muted" style="margin:0 0 4px">Leave everything unticked to offer this mix everywhere. Tick a grower for all their farms, or just certain farms. On those farms it's listed first.</p>
  <div class="fpick">${growerList().map(g => `<label class="chk"><input type="checkbox" class="x-scope" value="${esc(g.id)}|" ${(m.scope || []).includes(g.id + '|') ? 'checked' : ''}> <b>${esc(g.name)}</b> <span class="small muted">all farms</span></label>${(g.farms || []).map(fm => `<label class="chk" style="padding-left:22px"><input type="checkbox" class="x-scope" value="${esc(g.id)}|${esc(fm)}" ${(m.scope || []).includes(g.id + '|' + fm) ? 'checked' : ''}> ${esc(fm)}</label>`).join('')}`).join('') || '<p class="small muted">Add growers first to keep a mix to certain farms.</p>'}</div>
  <h3 style="font-size:20px;margin:14px 0 6px">Products</h3><p class="small muted" style="margin:0 0 4px">Enter them in any order: they're put in A.P.P.L.E.S. mixing order by formulation when you save, and on every rec sheet. Fill in each product's formulation (e.g. WG, SC, EC, SL) so it lands in the right spot.</p>
  ${m.items.map((it, i) => { const pr = products.get(it.productId), w = [...new Set(((m.crops || []).length ? m.crops : ['']).map(c => rangeWarnAny(pr, it.rate, c)).filter(Boolean))].join(' · '); return `<div class="mixrow" data-i="${i}">
    <select class="x-prod" data-i="${i}" aria-label="Product ${i + 1}"><option value="">Pick a product…</option>${pl.map(p => `<option value="${esc(p.id)}" ${p.id === it.productId ? 'selected' : ''}>${esc(p.name)}${p.type ? ' · ' + esc(p.type) : ''}</option>`).join('')}</select>
    <input class="x-rate" inputmode="decimal" value="${esc(it.rate || '')}" placeholder="Rate" aria-label="Rate">
    <select class="x-unit" aria-label="Unit">${UNITS.map(u => `<option ${u === (it.unit || pr?.unit || 'fl oz') ? 'selected' : ''}>${u}</option>`).join('')}</select><span class="small muted">/ac</span>
    <button type="button" class="btn sm warn" data-act="xDel" data-id="${i}" aria-label="Remove">×</button>
    ${aiPerUnit(pr, it.unit || pr?.unit) ? `<div class="small" style="grid-column:1/-1">or by active ingredient: <input class="x-ai" data-i="${i}" inputmode="decimal" value="${esc(aiOf(pr, it.rate, it.unit || pr?.unit) != null ? r3(aiOf(pr, it.rate, it.unit || pr?.unit)) : '')}" style="width:80px;display:inline-block;padding:4px 6px" aria-label="lb a.i. per acre"> lb a.i./ac${pr?.group ? ` · Group ${esc(pr.group)}` : ''}</div>` : pr?.group ? `<div class="small muted" style="grid-column:1/-1">Group ${esc(pr.group)}</div>` : ''}
    ${w ? `<div class="small" style="grid-column:1/-1;color:var(--red)">⚠ ${esc(w)}</div>` : ''}</div>`; }).join('')}
  ${adjBtns(m.items.filter(x => x.productId), 'xAdj')}
  <button type="button" class="btn sm" data-act="xAdd" style="margin-top:6px">+ Add a product</button>
  <div style="margin-top:12px"><label for="x_rec">Recommendation wording (optional)</label><textarea id="x_rec" style="min-height:60px" placeholder="Filled into the recommendation when you use this mix. Leave blank to use the products and rates.">${esc(m.recText || '')}</textarea></div>
  <div style="margin-top:10px"><label for="x_notes">Notes</label><textarea id="x_notes" style="min-height:50px" placeholder="Timing, weather limits, spray-quality tips…">${esc(m.notes || '')}</textarea></div>
  <div class="row" style="margin-top:14px"><button class="btn go" type="submit">Save tank mix</button><button class="btn" type="button" data-act="products">Cancel</button>${view.id ? `<button class="btn warn" type="button" data-act="delMix" data-id="${esc(view.id)}" style="margin-left:auto">${armed === 'X' + view.id ? 'Tap again to delete' : 'Delete tank mix'}</button>` : ''}</div></form>`;
}
function readMix() {
  if (!xdraft) return; const g = id => document.getElementById(id)?.value.trim() ?? '';
  Object.assign(xdraft, { name: g('x_name'), target: g('x_target'), carrier: g('x_carrier'), nozzle: g('x_nozzle'), recText: g('x_rec'), notes: g('x_notes'), crops: [...document.querySelectorAll('.x-crop:checked')].map(c => c.value), scope: [...document.querySelectorAll('.x-scope:checked')].map(c => c.value) });
  document.querySelectorAll('.mixrow').forEach(r => { const it = xdraft.items[+r.dataset.i]; if (it) Object.assign(it, { productId: r.querySelector('.x-prod').value, rate: r.querySelector('.x-rate').value.trim(), unit: r.querySelector('.x-unit').value }); });
}
function saveMix() {
  readMix(); const m = { ...xdraft }; delete m._for;
  m.items = applesSort(m.items.filter(i => i.productId));  // saved in A.P.P.L.E.S. mixing order
  if (!m.name) { toast('Name the tank mix'); return; } if (!m.items.length) { toast('Add at least one product'); return; }
  m.updated = new Date().toISOString(); put('mixes', m); xdraft = null; toast('Tank mix saved'); ptab = 'mixes'; go({ name: 'products' });
}
/* ---------- Active ingredient rates, MOA groups, adjuvant suggestions ---------- */
const LIQ = { 'fl oz': 1 / 128, pt: 1 / 8, qt: 1 / 4, gal: 1 }, DRY = { oz: 1 / 16, lb: 1 };
// Pounds of active ingredient in one unit of product (liquids by lb a.i./gal, dry by % a.i.).
function aiPerUnit(p, unit) { const c = num(p?.aiConc); if (!c) return null; return p.aiUnit === 'pct' ? (DRY[unit] ? DRY[unit] * c / 100 : null) : (LIQ[unit] ? LIQ[unit] * c : null); }
const aiOf = (p, rate, unit) => { const k = aiPerUnit(p, unit), r = num(rate); return k && r != null ? r * k : null; };
const rateFromAi = (p, ai, unit) => { const k = aiPerUnit(p, unit), a = num(ai); return k && a != null ? a / k : null; };
const r3 = n => String(+n.toFixed(n < 1 ? 3 : 2));
const aiTxt = (p, rate, unit) => { const a = aiOf(p, rate, unit); return a == null ? '' : `${r3(a)} lb a.i./ac`; };
const prodOf = i => ({ ...(products.get(i.productId) || {}), ...Object.fromEntries(['aiConc', 'aiUnit', 'group'].filter(k => i[k]).map(k => [k, i[k]])) });
const grpOf = i => i.group || products.get(i.productId)?.group || '';
// "Groups: 2, 14, 15 (herbicide) · 3, 11 (fungicide)"
function groupsLine(items) { const by = {}; items.forEach(i => { const g = grpOf(i); if (!g) return; const t = (i.type || products.get(i.productId)?.type || 'other').toLowerCase(); (by[t] = by[t] || new Set()); String(g).split(/[+,/&]| and /).map(x => x.trim()).filter(Boolean).forEach(x => by[t].add(x)); }); return Object.entries(by).map(([t, set]) => `${[...set].join(', ')} (${t})`).join(' · '); }
// Adjuvants a mix's products call for that aren't in it yet.
function adjSuggest(items) { const have = new Set(items.map(i => i.productId)), out = []; items.forEach(i => (products.get(i.productId)?.adjuvants || []).forEach(a => { if (a.productId && !have.has(a.productId) && products.get(a.productId)) { have.add(a.productId); out.push({ ...a, for: products.get(i.productId)?.name }); } })); return out; }
const adjBtns = (items, act) => { const l = adjSuggest(items); return l.length ? `<div class="row" style="margin-top:6px"><span class="small muted">Suggested adjuvants:</span>${l.map(a => `<button type="button" class="btn sm" data-act="${act}" data-id="${esc(a.productId)}|${esc(a.rate || '')}|${esc(a.unit || '')}" title="Suggested with ${esc(a.for || '')}${a.note ? ' — ' + esc(a.note) : ''}">+ ${esc(products.get(a.productId).name)}${a.rate ? ` ${esc(a.rate)} ${esc(a.unit || '')}` : ''}</button>`).join('')}</div>` : ''; };
// A copy of a library product for a visit or recommendation, as it stands today.
function snapItem(i, crop, useId) { const p = products.get(i.productId) || {}, R = rateFor(p, crop, useId ?? i.useId); return { productId: i.productId, name: p.name || '?', epa: p.epa || '', ai: p.ai || '', type: p.type || '', form: p.form || '', group: p.group || '', aiConc: p.aiConc || '', aiUnit: p.aiUnit || '', rate: i.rate, unit: i.unit || p.unit || '', rei: p.rei || '', ...(p.rainfast ? { rainfast: p.rainfast } : {}), ...(p.tod ? { tod: p.tod } : {}), ...(p.resLen ? { resLen: p.resLen } : {}), ...(p.moa ? { moa: p.moa } : {}), ...(p.actTime ? { actTime: p.actTime } : {}), rup: !!p.rup, ...(p.adjKind ? { adjKind: p.adjKind } : {}), ...(p.tolTraits?.length ? { tolTraits: p.tolTraits } : {}), ...(p.tolAI?.length ? { tolAI: p.tolAI } : {}), ...(p.ppe ? { ppe: p.ppe } : {}), ...(p.drift && Object.keys(p.drift).length ? { drift: p.drift } : {}), ...(p.driftT && Object.keys(p.driftT).length ? { driftT: p.driftT } : {}), ...useBits(R) }; }
// The chosen label use and its limits, copied into a recommendation.
const useBits = R => ({ useId: R.useId || '', use: R.n > 1 || R.use ? R.useLabel : '', phi: R.phi || '', maxSeason: R.maxSeason || '', maxApps: R.maxApps || '', retreat: R.retreat || '', timing: R.timing || '', apTypes: R.apTypes || [], restrict: R.restrict || '' });
// Reads the editable parts of a recommendation's tank mix: rates, water, nozzles.
function readMixBox(d) {
  if (!d?.mix) return;
  document.querySelectorAll('.vm-rate').forEach(r => { const it = d.mix.items[+r.dataset.i]; if (it) it.rate = r.value.trim(); });
  const w = document.getElementById('vm_water'), n = document.getElementById('vm_nozzle'); if (w) d.mix.carrier = w.value.trim(); if (n) d.mix.nozzle = n.value.trim();
}
// Water suggestions from the products in a mix, as quick buttons (like adjuvants).
function waterBtns(items, act, cur) {
  const seen = new Set(), l = items.map(i => products.get(i.productId)).filter(p => p?.water && !seen.has(p.water) && seen.add(p.water));
  return l.length ? `<span class="small muted">Suggested:</span>${l.map(p => `<button type="button" class="btn sm ${String(cur) === String(p.water) ? 'on' : ''}" data-act="${act}" data-id="${esc(p.water)}" title="From ${esc(p.name)}">${esc(p.water)} gal/ac</button>`).join('')}` : '';
}
const waterWarn = (items, carrier) => { const c = num(carrier); if (c == null) return ''; const lo = items.map(i => products.get(i.productId)).filter(p => num(p?.waterMin) != null && c < num(p.waterMin)); return lo.length ? `Below the label minimum water for ${lo.map(p => `${p.name} (${p.waterMin} gal/ac)`).join(', ')}` : ''; };
const nozzleHint = items => [...new Set(items.map(i => products.get(i.productId)?.nozzle).filter(Boolean))].join('; ');

/* ---------- Mixing order (A.P.P.L.E.S.), from each product's formulation ---------- */
// Step, label. AMS / water conditioners go in first; adjuvants and surfactants near the end; fertilizer last.
const APPLES = [[0, 'Water conditioner (AMS)'], [1, 'Water-soluble packets (PVA)'], [2, 'Soluble powders (SG, SP)'], [3, 'Dry: WG, DF, WP'], [4, 'Liquid flowables / suspensions (SC, F, ME)'], [5, 'Emulsifiables (EC, EW, OD)'], [6, 'Solutions (SL)'], [7, 'Adjuvants / surfactants / oils'], [8, 'Fertilizer / micronutrients']];
function mixStep(i) {
  const p = products.get(i.productId) || {}, f = ` ${(i.form || p.form || '').toUpperCase()} `, n = `${i.name || p.name || ''}`.toUpperCase(), t = (i.type || p.type || '').toLowerCase();
  const ak = i.adjKind || p.adjKind || '';
  if (/AMS|water cond|Compatibility|Defoamer|Buffer/.test(ak)) return /Compatibility|Defoamer/.test(ak) ? -0.5 : 0;
  if (/\bAMS\b|AMMONIUM SULFATE|WATER CONDITION/.test(n) && !/SURFACTANT|NIS\b|COMPLETE/.test(n)) return 0;
  if (t === 'fertilizer') return 8;
  if (/\b(WSP|WSB)\b|SOLUBLE PACKET|WATER.SOLUBLE BAG|PVA/.test(f)) return 1;
  if (/\b(SG|SP)\b|SOLUBLE (POWDER|GRANULE)/.test(f)) return 2;
  if (/\b(WG|WDG|DF|WDF|XP|WP|G|DG)\b|WETTABLE|DISPERSIBLE GRAN|DRY FLOWABLE|GRANULAR|POWDER/.test(f)) return 3;
  if (/\b(SC|F|FL|ASC|ME|CS|SE|SUSP)\b|FLOWABLE|SUSPENSION|MICROENCAP/.test(f)) return 4;
  if (/\b(EC|EW|OD|E)\b|EMULSIF|OIL DISPERSION/.test(f)) return 5;
  if (/\b(SL|S|L|LC|SOLUTION)\b|SOLUBLE (CONCENTRATE|LIQUID)|SOLUTION/.test(f)) return 6;
  if (t === 'adjuvant') return 7;
  return 6.5;  // formulation not filled in: after the herbicides it's most likely to be, before adjuvants
}
const ADJ_KINDS = ['Nonionic surfactant (NIS)', 'Crop oil concentrate (COC)', 'Methylated seed oil (MSO)', 'High surfactant oil (HSOC)', 'AMS / water conditioner', 'Drift reduction', 'Deposition aid', 'Compatibility agent', 'Defoamer', 'Buffer / acidifier', 'Sticker / spreader', 'Other'];
const applesSort = items => items.map((x, k) => [x, k]).sort((a, b) => mixStep(a[0]) - mixStep(b[0]) || a[1] - b[1]).map(([x]) => x);
const stepLabel = i => { const s = mixStep(i), g = grpOf(i); return (g ? `Group ${g} · ` : '') + (s === 6.5 ? 'Formulation not set' : APPLES.find(a => a[0] === s)[1]); };
// Products for the "+ Add a product" picker, grouped by type.
const prodOptions = () => { const by = {}; productList().forEach(p => (by[p.type || 'Other'] = by[p.type || 'Other'] || []).push(p)); return Object.entries(by).map(([t, l]) => `<optgroup label="${esc(t)}">${l.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</optgroup>`).join(''); };
// Adds one product to a recommendation's tank mix (starting one if there isn't any).
function addProduct(d, pid, crop, traits) {
  const p = products.get(pid); if (!p) return; const before = d.mix ? mixWording(d.mix) : null;
  if (!d.mix) d.mix = { name: 'Products', carrier: p.water || '', nozzle: p.nozzle || '', crop: crop || '', items: [] };
  if (d.mix.items.some(i => i.productId === pid)) { toast(`${p.name} is already in this recommendation`); return; }
  const useId = pickUse(p, crop, traits), R = rateFor(p, crop, useId);
  d.mix.items = applesSort([...d.mix.items, snapItem({ productId: pid, rate: R.rate || '', unit: p.unit }, crop, useId)]);
  if (d.mix.mixId) { d.mix.name = d.mix.name.endsWith(' + more') ? d.mix.name : d.mix.name + ' + more'; delete d.mix.mixId; }
  if (!(d.rec || '').trim() || (d.rec || '').trim() === before) d.rec = mixWording(d.mix);
}
const mixWording = m => m.recText || `Apply ${m.name === 'Products' ? '' : m.name + ': '}${applesSort(m.items).map(i => `${i.name} at ${i.rate} ${i.unit === '% v/v' ? '% v/v' : i.unit + '/ac'}`).join(' + ')}${m.carrier ? ` in ${m.carrier} gal/ac water` : ''}.`;
// A mix can be kept to certain growers or farms (scope: "growerId|farm", farm blank = the whole operation). Empty scope = every farm.
const mixFits = (m, f) => !(m.scope || []).length || (f && (m.scope.includes(`${f.growerId}|`) || m.scope.includes(`${f.growerId}|${f.farm || ''}`)));
const scopeLabel = m => (m.scope || []).map(k => { const [gid, fm] = k.split('|'); const g = growerRecs.get(gid)?.name || 'Unknown grower'; return fm ? `${g} · ${fm}` : `${g} (all farms)`; }).join(', ');
function mixOptions(crop, f) {
  const l = mixList().filter(m => mixFits(m, f)), mine = l.filter(m => (m.scope || []).length && (m.crops || []).includes(crop)), gen = l.filter(m => !(m.scope || []).length && (m.crops || []).includes(crop)), rest = l.filter(m => !mine.includes(m) && !gen.includes(m));
  const o = m => `<option value="${esc(m.id)}">${esc(m.name)}${m.target ? ' — ' + esc(m.target) : ''}</option>`, grp = (lab, xs) => xs.length ? `<optgroup label="${esc(lab)}">${xs.map(o).join('')}</optgroup>` : '';
  const where = f ? [f.grower, f.farm].filter(Boolean).join(' · ') : '';
  return grp(`For ${where || 'this farm'} — ${cropLabel(crop) || 'this crop'}`, mine) + grp(`For ${cropLabel(crop) || 'this crop'}`, gen) + grp('Other mixes', rest);
}
// Copies the mix into the visit as it stands today, so later library edits don't change past recommendations.
function useMix(id, target, crop, traits) {
  const d = target || draft;
  const m = mixes.get(id); if (!m) return;
  const items = (m.items || []).map(i => snapItem(i, crop, pickUse(products.get(i.productId), crop, traits)));
  const old = d.mix; d.mix = { mixId: m.id, name: m.name, carrier: m.carrier || '', nozzle: m.nozzle || nozzleHint(m.items || []), target: m.target || '', crop: crop || '', items: applesSort(items) };
  const w = mixWording(d.mix), cur = (document.getElementById('v_rec')?.value || d.rec || '').trim();
  d.rec = !cur || (old && cur === mixWording(old)) ? w : cur + '\n\n' + w;
  toast(`${m.name} added to the recommendation`);
}
const mixTotals = (it, acres) => { const r = num(it.rate), a = num(acres); if (r == null || !a || it.unit === '% v/v') return ''; const [n, u] = bigUnit(r * a, it.unit); return `${fmtN(n)} ${u}`; };
// In the recommendation form: neighbors flagged red or yellow for this mix.
function driftBox(fl, items, nbOf) {
  const rows = fl.flatMap(f => nbSorted(nbOf(f)).map(x => ({ f, x, d: driftFor(items, x.crop) })).filter(r => r.d && r.d.lvl !== 'green'));
  const rated = fl.some(f => nbOf(f).some(x => driftFor(items, x.crop)));
  if (!rows.length) return rated ? `<p class="small" style="margin:6px 0 0;color:#227a35">✓ Drift check: no sensitive neighbors marked.</p>` : '';
  return `<div class="small" style="margin-top:6px"><b>Drift check:</b>${rows.map(r => `<div style="color:${r.d.lvl === 'red' ? DCOL.red : '#9a7a00'}">● ${fl.length > 1 ? esc(r.f.name) + ', ' : ''}${dirName(r.x.dir)} · ${esc(r.x.crop)}: ${esc(r.d.why.join('; '))}</div>`).join('')}</div>`;
}
function visitMixTable(d, f, ctx = {}) {
  const m = d.mix, ac = f.acres, rei = Math.max(0, ...m.items.map(i => num(i.rei) || 0)), fl = ctx.fl || [], date = ctx.date || today(), skipOf = ctx.skipOf || (() => '');
  const ww = waterWarn(m.items, m.carrier), nh = nozzleHint(m.items);
  return `<div class="mixbox"><div class="row" style="justify-content:space-between"><b>Tank mix: ${esc(m.name)}</b><button type="button" class="btn sm warn" data-act="vMixClear">Remove mix</button></div>
  <div class="scroll"><table><thead><tr><th>Product</th><th>EPA Reg. No.</th><th>Rate / ac</th>${ac ? `<th>For ${esc(ac)} ac</th>` : ''}<th></th></tr></thead><tbody>${m.items.map((i, k) => {
    const pr = products.get(i.productId), ul = usesFor(pr, m.crop), w = rangeWarn(pr, i.rate, m.crop, i.useId), L = fl.length ? limitNotes(i, fl, date, skipOf) : { warn: [], info: [] }, tw = traitWarn(i, fl, yearOf(date));
    return `<tr><td><b>${k + 1}. ${esc(i.name)}</b>${i.rup ? ' <span class="pill p-treat">RUP</span>' : ''}<div class="small muted">${esc(stepLabel(i))}</div>
    ${ul.length > 1 ? `<select class="vm-use" data-i="${k}" aria-label="${esc(i.name)} label use" style="margin-top:4px;padding:4px 6px">${ul.map(u => `<option value="${esc(u.id)}" ${u.id === i.useId ? 'selected' : ''}>${esc(useLabel(u))}</option>`).join('')}</select>` : ''}
    ${[i.timing ? 'Timing: ' + i.timing : '', i.phi ? 'PHI ' + i.phi : '', i.retreat ? `${i.retreat} days between applications` : '', i.maxSeason ? `max ${i.maxSeason} ${i.unit}/season` : ''].filter(Boolean).length ? `<div class="small muted">${esc([i.timing ? 'Timing: ' + i.timing : '', i.phi ? 'PHI ' + i.phi : '', i.retreat ? `${i.retreat} days between applications` : '', i.maxSeason ? `max ${i.maxSeason} ${i.unit}/season` : ''].filter(Boolean).join(' · '))}</div>` : ''}
    ${[w, ...L.warn].filter(Boolean).map(x => `<div class="small" style="color:var(--red)">⚠ ${esc(x)}</div>`).join('')}${tw.map(x => `<div class="small" style="color:#9a6a00">⚠ ${esc(x)}</div>`).join('')}${L.info.map(x => `<div class="small muted">${esc(x)}</div>`).join('')}</td>
    <td>${esc(i.epa || '—')}</td><td style="white-space:nowrap"><input class="vm-rate" data-i="${k}" value="${esc(i.rate || '')}" inputmode="decimal" style="width:80px;display:inline-block" aria-label="${esc(i.name)} rate"> ${esc(i.unit)}${aiPerUnit(prodOf(i), i.unit) ? `<div class="small">or <input class="vm-ai" data-i="${k}" value="${esc(aiOf(prodOf(i), i.rate, i.unit) != null ? r3(aiOf(prodOf(i), i.rate, i.unit)) : '')}" inputmode="decimal" style="width:70px;display:inline-block;padding:4px 6px" aria-label="${esc(i.name)} lb a.i. per acre"> lb a.i.</div>` : ''}</td>${ac ? `<td>${mixTotals(i, ac)}</td>` : ''}<td><button type="button" class="btn sm warn" data-act="vMixDel" data-id="${k}" aria-label="Remove ${esc(i.name)}">×</button></td></tr>`; }).join('')}</tbody></table></div>
  ${adjBtns(m.items, 'vAdj')}
  ${driftBox(fl, m.items, ctx.nbOf || (x => nbForField(x, yearOf(date))))}
  <div class="grid" style="margin-top:8px"><div><label for="vm_water">Water (gal/ac)</label><input id="vm_water" inputmode="decimal" value="${esc(m.carrier || '')}"><div class="row" style="margin-top:4px">${waterBtns(m.items, 'vWater', m.carrier)}</div>${ww ? `<div class="small" style="color:var(--red)">⚠ ${esc(ww)}</div>` : ''}</div>
    <div><label for="vm_nozzle">Nozzles / droplet size</label><input id="vm_nozzle" value="${esc(m.nozzle || '')}" placeholder="${esc(nh || 'e.g. Medium to coarse droplets, flat-fan')}">${nh && nh !== m.nozzle ? `<div class="small muted">From the products: ${esc(nh)} <button type="button" class="btn sm" data-act="vNozzle">Use this</button></div>` : ''}</div></div>
  <p class="small muted" style="margin:6px 0 0">${groupsLine(m.items) ? `Groups: ${esc(groupsLine(m.items))}. ` : ''}${rei ? `REI: ${rei} hours (longest in the mix). ` : ''}Rates, water and nozzles here can be changed for this recommendation only.</p></div>`;
}
function logistics(rows) {
  rows = rows.filter(r => r[1]); if (!rows.length) return '';
  return `<details class="logi" style="margin-top:10px"><summary style="cursor:pointer;font-weight:600;font-size:17px">Logistics <span class="small muted" style="font-weight:normal">— water, nozzles, timing, rainfast, residual, results, intervals and PPE</span></summary>
  <table style="margin-top:6px"><tbody>${rows.map(([k, v]) => `<tr><th style="text-align:left;width:34%;vertical-align:top">${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</tbody></table></details>`;
}
addEventListener('beforeprint', () => document.querySelectorAll('details.logi').forEach(d => d.open = true));
function reportMixTable(v, f) {
  const m = v.mix, ac = f.acres, rei = Math.max(0, ...m.items.map(i => num(i.rei) || 0)), lim = (k, fn) => m.items.filter(i => i[k]).map(i => `${i.name}${i.use ? ` (${i.use})` : ''}: ${fn(i)}`);
  const pv = (i, k) => i[k] || products.get(i.productId)?.[k], per = k => m.items.filter(i => pv(i, k)).map(i => `${i.name}: ${pv(i, k)}`);
  const resl = m.items.filter(i => pv(i, 'resLen') || products.get(i.productId)?.residual).map(i => `${i.name}: ${pv(i, 'resLen') || 'yes'}`), acts = per('actTime');
  const moas = m.items.filter(i => pv(i, 'moa')).map(i => `${i.name}: ${pv(i, 'moa').toLowerCase()}${MOVE_TIP[pv(i, 'moa')] ? ` (${MOVE_TIP[pv(i, 'moa')]})` : ''}`);
  const rfs = per('rainfast'), todAll = [...new Set(m.items.map(i => pv(i, 'tod')).filter(Boolean))], tods = todAll.length === 1 && m.items.length > 1 ? todAll : per('tod');
  const phis = lim('phi', i => i.phi), rts = lim('retreat', i => `${i.retreat} days`), rsx = lim('restrict', i => i.restrict), ppes = [...new Set(m.items.filter(i => i.ppe).map(i => `${i.name}: ${i.ppe}`))], mxs = lim('maxSeason', i => `${i.maxSeason} ${i.unit}/ac${i.maxApps ? `, ${i.maxApps} applications` : ''}`);
  return `<h3 style="font-size:20px;margin:14px 0 6px">Tank mix: ${esc(m.name)}</h3>
  <p class="small" style="margin:0 0 6px">Mixing order (A.P.P.L.E.S.): fill the tank ½–¾ with water and start agitation, then add in the order below, letting each go into solution before the next. Follow any label directions that differ.</p>
  <div class="scroll"><table><thead><tr><th>#</th><th>Product</th><th>Active ingredient</th><th>EPA Reg. No.</th><th>Rate / ac</th>${ac ? `<th>Total for ${esc(ac)} ac</th>` : ''}</tr></thead><tbody>${applesSort(m.items).map((i, k) => `<tr><td><b>${k + 1}</b></td><td><b>${esc(i.name)}</b>${i.rup ? ' (RUP)' : ''}<div class="small muted">${esc(stepLabel(i))}</div>${i.use ? `<div class="small">Label use: ${esc(i.use)}</div>` : ''}${i.timing ? `<div class="small">Timing: ${esc(i.timing)}</div>` : ''}</td><td>${esc(i.ai || '—')}</td><td>${esc(i.epa || '—')}</td><td>${esc(i.rate)} ${esc(i.unit)}${aiTxt(prodOf(i), i.rate, i.unit) ? `<div class="small muted">${aiTxt(prodOf(i), i.rate, i.unit)}</div>` : ''}</td>${ac ? `<td>${mixTotals(i, ac) || '—'}</td>` : ''}</tr>`).join('')}</tbody></table></div>
  <p class="small" style="margin:6px 0 0">${m.carrier ? `<b>Water: ${esc(m.carrier)} gal/ac.</b> ` : ''}${rei ? `<b>REI: ${rei} hours.</b> ` : ''}Always read and follow the label.</p>
  ${logistics([['Water', m.carrier ? `${m.carrier} gal/ac` : ''], ['Nozzles', m.nozzle], ['Time of day', tods.join('; ')], ['Contact or systemic', moas.join('; ')], ['Rainfast', rfs.join('; ')], ['Soil residual', resl.join('; ')], ['When to expect results', acts.join('; ')], ['REI', rei ? `${rei} hours (longest in the mix)` : ''], ['PHI', phis.join('; ')], ['Minimum days between applications', rts.join('; ')], ['Max per season', mxs.join('; ')], ['Restrictions', rsx.join('; ')], ['PPE', ppes.join('; ')], ['Mode-of-action groups', groupsLine(m.items)]])}`;
}

/* ---------- Recommendations: added to a scout's report, or written on their own for one or more fields ---------- */
let rdraft = null, rtab = 'visits';
const recFields = r => (r.fieldIds || []).map(id => fields.get(id)).filter(Boolean);
const acresOf = fl => fl.reduce((t, f) => t + (num(f.acres) || 0), 0);
const recTitle = r => r.title || recFields(r).map(f => f.name).join(', ') || 'Recommendation';
function recBody(d, crop, acres, f, ctx) {
  return `<div class="row no-print" style="margin:0 0 10px"><span class="small muted">NDSU guides:</span>${guideLinks(4)}</div>
  ${mixes.size ? `<label for="v_mix">Use a tank mix</label><select id="v_mix"><option value="">${d.mix ? 'Replace with another tank mix…' : 'Pick a tank mix…'}</option>${mixOptions(crop, f)}</select>` : '<p class="small muted" style="margin:0 0 8px">Set up tank mixes under <b>Products</b> to add one here in two taps.</p>'}
  ${productList().length ? `<label for="v_addprod" style="margin-top:8px">${d.mix ? 'Add a product' : 'Or add products one at a time'}</label><select id="v_addprod"><option value="">+ Add a product…</option>${prodOptions()}</select>` : ''}
  ${d.mix ? visitMixTable(d, { acres: acres ? fmtN(acres) : '' }, ctx) : ''}
  <label for="v_rec" style="margin-top:10px">Recommendation for the grower</label><textarea id="v_rec" placeholder="What you recommend, product and rate if applicable, timing, and what to watch for">${esc(d.rec || '')}</textarea>`;
}
function recForm() {
  const key = view.vid ? 'v:' + view.vid : view.id || 'new';
  if (!rdraft || rdraft._for !== key) {
    if (view.vid) { const v = visits.get(view.vid); if (!v) return reportsView(); rdraft = { kind: 'visit', action: v.action || 'none', followUp: v.followUp || '', rec: v.rec || '', ...(v.mix ? { mix: JSON.parse(JSON.stringify(v.mix)) } : {}) }; }
    else { const r = view.id ? recs.get(view.id) : null; rdraft = r ? JSON.parse(JSON.stringify(r)) : { id: uid(), date: today(), growerId: view.pre?.growerId || '', fieldIds: view.pre?.fieldIds || [], title: '', rec: '' }; rdraft.kind = 'rec'; }
    rdraft._for = key;
  }
  const d = rdraft;
  if (d.kind === 'visit') {
    const v = visits.get(view.vid), f = fields.get(v.fieldId) || {}, crop = cropOf(f, yearOf(v.date)) || 'other', obs = (v.obs || []).filter(o => o.issue);
    return `<div class="title"><h2>Recommendation</h2></div>
    <div class="sec"><p style="margin:0"><b>${esc(f.name || '')}</b>${f.grower ? ' · ' + esc(f.grower) : ''} · scouted ${fmt(v.date)}${v.scout ? ' by ' + esc(v.scout) : ''}${v.stage ? ' · ' + esc(v.stage) : ''}</p>
      <p class="small" style="margin:6px 0 0">${obs.map(o => `${esc(o.issue)} (${esc(o.sev)}${o.thr ? ', at threshold' : ''})`).join(' · ') || 'No issues recorded'}</p>${v.notes ? `<p class="small muted" style="margin:6px 0 0">Internal notes: ${esc(v.notes)}</p>` : ''}</div>
    <form id="rform" class="sec"><div class="grid" style="margin-bottom:10px">
      <div><label for="r_action">Status</label><select id="r_action">${Object.entries(ACT).map(([k, l]) => `<option value="${k}" ${k === d.action ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div><label for="r_follow">Re-scout / follow-up by</label><input id="r_follow" type="date" value="${esc(d.followUp || '')}"></div></div>
      ${recBody(d, crop, num(f.acres), f, { fl: f.id ? [f] : [], date: today(), skipOf: () => 'visit:' + v.id, nbOf: () => nbList(v) })}
      <div class="row" style="margin-top:14px"><button class="btn go" type="submit">Save recommendation</button><button class="btn" type="button" data-act="report" data-id="${esc(view.vid)}">Cancel</button></div></form>`;
  }
  const g = growerRecs.get(d.growerId), fl = g ? [...fields.values()].filter(f => f.growerId === g.id && (isCurrent(f) || d.fieldIds.includes(f.id))).sort((a, b) => ((a.farm || '') + a.name).localeCompare((b.farm || '') + b.name)) : [];
  after = () => {   // pick fields on a map: tap to tick or untick
    const el = document.getElementById('rpmap'); if (!el) return;
    const m = M.makeMap(el); maps.push(m); const b = [];
    fl.forEach(f => { const p = geomOf(f), on = d.fieldIds.includes(f.id), col = on ? '#e6bf45' : '#ffffff'; let sh;
      if (p.length) { sh = L.polygon(M.toLL(p), { color: col, weight: on ? 4 : 2, fillColor: on ? '#e6bf45' : '#ffffff', fillOpacity: on ? .45 : .12 }); b.push(...M.toLL(p).flat(2)); }
      else { const c = locOf(f); if (!c) return; sh = L.circleMarker([c.lat, c.lng], { radius: 11, color: '#fff', weight: 3, fillColor: on ? '#e6bf45' : '#888', fillOpacity: 1 }); b.push([c.lat, c.lng]); }
      sh.bindTooltip(esc(f.name), { permanent: true, direction: 'center', className: 'flabel' }).on('click', () => { readRec(); d.fieldIds = on ? d.fieldIds.filter(x => x !== f.id) : [...d.fieldIds, f.id]; render(); }).addTo(m); });
    b.length > 1 ? m.fitBounds(b, { padding: [24, 24], maxZoom: 17 }) : b.length && m.setView(b[0], 15);
  };
  const sel = fl.filter(f => d.fieldIds.includes(f.id)), acres = acresOf(sel), yr = yearOf(d.date || today()), crop = sel.length ? cropOf(sel[0], yr) || 'other' : 'other';
  return `<div class="title"><h2>${view.id ? 'Edit recommendation' : 'New recommendation'}</h2></div>
  <form id="rform" class="sec"><div class="grid">
    <div><label for="r_grower">Grower</label><select id="r_grower" required><option value="">Pick a grower…</option>${growerList().map(x => `<option value="${esc(x.id)}" ${x.id === d.growerId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
    <div><label for="r_date">Date</label><input id="r_date" type="date" value="${esc(d.date || today())}"></div>
    <div><label for="r_applyBy">Apply by (optional)</label><input id="r_applyBy" type="date" value="${esc(d.applyBy || '')}"></div>
    <div><label for="r_title">Title (optional)</label><input id="r_title" value="${esc(d.title || '')}" placeholder="e.g. Fungicide for Cercospora"></div></div>
  ${g ? `<label style="margin-top:12px">Fields${sel.length ? ` · ${sel.length} picked, ${fmtN(acres)} ac` : ''}</label>${fl.some(f => geomOf(f).length || locOf(f)) ? '<div id="rpmap" class="lmap" style="height:320px;margin-bottom:8px"></div><p class="small muted" style="margin:-2px 0 6px">Tap a field on the map, or tick it in the list.</p>' : ''}<div class="fpick">${fl.map(f => `<label class="chk"><input type="checkbox" class="r-f" value="${esc(f.id)}" ${d.fieldIds.includes(f.id) ? 'checked' : ''}> <span><b>${esc(f.name)}</b> <span class="small muted">${esc([f.farm, cropLabel(cropOf(f, yr)), f.acres ? f.acres + ' ac' : ''].filter(Boolean).join(' · '))}</span>${traitTag(f, yr)}</span></label>`).join('') || '<p class="small muted">This grower has no fields yet.</p>'}</div>` : '<p class="small muted" style="margin:10px 0 0">Pick a grower to choose fields.</p>'}
  <div style="margin-top:12px">${recBody(d, crop, acres, sel[0], { fl: sel, date: d.applyBy || d.date || today(), skipOf: x => `rec:${d.id}:${x.id}` })}</div>
  <div style="margin-top:10px"><label for="r_notes">Internal notes (not shown to the grower)</label><textarea id="r_notes" style="min-height:50px">${esc(d.notes || '')}</textarea></div>
  <div class="row" style="margin-top:14px"><button class="btn go" type="submit">Save recommendation</button><button class="btn" type="button" data-act="${view.id ? 'rec' : 'recsList'}" data-id="${esc(view.id || '')}">Cancel</button>${view.id ? `<button class="btn warn" type="button" data-act="delRec" data-id="${esc(view.id)}" style="margin-left:auto">${armed === 'Q' + view.id ? 'Tap again to delete' : 'Delete'}</button>` : ''}</div></form>`;
}
function readRec() {
  const d = rdraft; if (!d) return; const g = id => document.getElementById(id)?.value.trim() ?? '';
  if (d.kind === 'visit') Object.assign(d, { action: g('r_action'), followUp: g('r_follow') });
  else { Object.assign(d, { growerId: g('r_grower'), date: g('r_date') || today(), applyBy: g('r_applyBy'), title: g('r_title'), notes: g('r_notes') }); if (document.querySelector('.r-f')) d.fieldIds = [...document.querySelectorAll('.r-f:checked')].map(c => c.value); }
  if (document.getElementById('v_rec')) d.rec = g('v_rec');
  const before = d.mix ? mixWording(d.mix) : null;
  readMixBox(d);
  if (before && (d.rec || '').trim() === before) d.rec = mixWording(d.mix);
}
function saveRec() {
  readRec(); const d = rdraft;
  if (d.kind === 'visit') {
    const v = visits.get(view.vid), o = { ...v, action: d.action, followUp: d.followUp, rec: d.rec, recBy: user?.email || '', recAt: new Date().toISOString() };
    if (d.mix) o.mix = d.mix; else delete o.mix;
    put('visits', o); rdraft = null; toast(v.shared ? 'Recommendation saved · the grower sees it now' : 'Recommendation saved'); go({ name: 'report', id: v.id }); return;
  }
  if (!d.growerId) { toast('Pick a grower'); return; } if (!d.fieldIds.length) { toast('Pick at least one field'); return; } if (!d.rec && !d.mix) { toast('Write the recommendation or add a tank mix'); return; }
  const o = { ...d, grower: growerRecs.get(d.growerId)?.name || '', by: d.by || user?.email || '', updated: new Date().toISOString() };
  delete o._for; delete o.kind; if (!o.mix) delete o.mix; if (!o.created) o.created = today();
  put('recs', o); rdraft = null; toast(o.shared ? 'Recommendation saved · the grower sees the update' : 'Recommendation saved'); go({ name: 'rec', id: o.id });
}
function recDoc(r, S) {
  const fl = recFields(r), acres = acresOf(fl), yr = yearOf(r.date);
  return `${LOGO ? `<img class="replogo" src="${LOGO}" alt="Hoversten Crop Consulting">` : ''}<h2 style="font-size:34px;margin-bottom:4px">Recommendation — ${esc(recTitle(r))}</h2>
  <p class="muted" style="margin:0 0 14px">${esc(r.grower || growerRecs.get(r.growerId)?.name || '')} · ${fmt(r.date)}</p>
  <dl class="facts" style="margin-bottom:16px">${r.applyBy ? `<div><dt>Apply by</dt><dd>${fmt(r.applyBy)}</dd></div>` : ''}<div><dt>Total acres</dt><dd>${acres ? fmtN(acres) : '—'}</dd></div></dl>
  <h3 style="font-size:22px;margin:10px 0 6px">Field${fl.length === 1 ? '' : 's'}</h3>
  <table><thead><tr><th>Field</th><th>Farm</th><th>Crop</th><th>Acres</th><th>Legal</th></tr></thead><tbody>${fl.map(f => `<tr><td><b>${esc(f.name)}</b></td><td>${esc(f.farm || '—')}</td><td>${esc(cropLabel(cropOf(f, yr)) || '—')}${traitTag(f, yr)}</td><td>${esc(f.acres || '—')}</td><td>${esc(legalShort(f) || '—')}</td></tr>`).join('')}</tbody></table>
  <h3 style="font-size:22px;margin:18px 0 6px">Recommendation</h3>${r.rec ? `<p style="white-space:pre-wrap;margin:0">${esc(r.rec)}</p>` : ''}
  ${r.mix?.items?.length ? reportMixTable({ mix: r.mix }, { acres: acres ? fmtN(acres) : '' }) : ''}
  ${(() => { if (!r.mix?.items?.length) return ''; const its = r.mix.items, nbs = fl.map(f => [f, nbForField(f, yr)]).filter(([, nb]) => nb.length), map = driftMap(fl, yr, its);
    return `${map ? `<h3 style="font-size:22px;margin:18px 0 6px">Field map and neighbors</h3>${map}` : ''}${nbs.map(([f, nb]) => `<h3 style="font-size:18px;margin:12px 0 4px">Around ${esc(f.name)}</h3>${driftTable(nb, its, false)}`).join('')}${nbs.length ? driftKey() : map ? '<p class="small muted">No neighboring crops recorded yet. They come from the latest scouting visit to each field this season.</p>' : ''}`; })()}
  <p class="small" style="margin:8px 0 0"><b>Drift:</b> ${DRIFT_NOTE}</p><p class="small" style="margin:6px 0 0"><b>Read and follow the label:</b> ${LABEL_NOTE}</p>
  ${S && r.notes ? `<div class="no-print" style="margin-top:14px"><h3 style="font-size:18px;margin:0 0 4px">Internal notes</h3><p style="margin:0;white-space:pre-wrap">${esc(r.notes)}</p></div>` : ''}`;
}
function recSendBox(r) {
  const g = growerRecs.get(r.growerId), hasLogin = g && [...members.values()].some(m => m.role === 'grower' && m.growerId === g.id);
  const box = (color, inner) => `<div class="sec no-print" style="max-width:900px;margin-bottom:14px;border-left:5px solid ${color}">${inner}</div>`;
  if (r.shared) return box('var(--green)', `<div class="row" style="justify-content:space-between"><div><b>Sent to ${esc(g?.name || 'the grower')}</b> <span class="small muted">on ${fmt((r.sharedAt || '').slice(0, 10))}. Changes you make show up for them right away.</span></div><button class="btn sm warn" data-act="unshareRec" data-id="${esc(r.id)}">${armed === 'U' + r.id ? 'Tap again' : 'Stop sharing'}</button></div>`);
  return box('#999', `<div class="row" style="justify-content:space-between"><div><b>Not sent to ${esc(g?.name || 'the grower')}</b>${hasLogin ? '' : ` <span class="small muted">${esc(g?.name || 'This grower')} doesn't have an HCC Connect login yet — add one in Settings → Team.</span>`}</div><button class="btn sm go" data-act="sendRec" data-id="${esc(r.id)}">Send to grower</button></div>`);
}
function recView() {
  const r = recs.get(view.id); if (!r) { rtab = 'recs'; return reportsView(); }
  const S = staff(), boss = isBoss();
  return `<div class="row" style="margin-bottom:14px"><button class="btn" data-act="recsList">← Recommendations</button><span style="flex:1"></span><button class="btn" data-act="copyRec" data-id="${esc(r.id)}">Copy as text</button><button class="btn" data-act="printRep">Print</button>${boss ? `<button class="btn" data-act="editRec" data-id="${esc(r.id)}">Edit</button>` : ''}</div>
  ${boss && store.mode === 'cloud' ? recSendBox(r) : ''}${r.mix?.items?.length ? appBox(recFields(r).map(f => appCtl(`rec:${r.id}:${f.id}`, esc(f.name) + (f.acres ? ` <span class="small muted">${esc(f.acres)} ac</span>` : ''))).join('')) : ''}<div class="rep">${recDoc(r, S)}</div>`;
}
function recText(r) {
  const fl = recFields(r), L2 = [`Recommendation — ${recTitle(r)}`, `${r.grower || ''} · ${fmt(r.date)}${r.applyBy ? ' · apply by ' + fmt(r.applyBy) : ''}`, `Fields: ${fl.map(f => `${f.name}${f.acres ? ' (' + f.acres + ' ac)' : ''}`).join(', ')}`, ''];
  if (r.rec) L2.push(r.rec);
  if (r.mix?.items?.length) { L2.push('', `Tank mix: ${r.mix.name}${r.mix.carrier ? ` in ${r.mix.carrier} gal/ac` : ''}`); applesSort(r.mix.items).forEach((i, k) => L2.push(`${k + 1}. ${i.name} — ${i.rate} ${i.unit === '% v/v' ? '% v/v' : i.unit + '/ac'}${i.use ? ` · ${i.use}` : ''}${i.phi ? ` · PHI ${i.phi}` : ''}${i.epa ? ` (EPA Reg. No. ${i.epa})` : ''}`)); if (r.mix.nozzle) L2.push(`Nozzles: ${r.mix.nozzle}`); }
  return L2.join('\n');
}
function recsView() {
  const S = staff(), boss = isBoss(), yr = rf.year || season;
  const yrs = [...new Set([...recs.values()].map(r => yearOf(r.date)).concat([season]))].sort().reverse(), gs = [...new Set([...recs.values()].map(r => r.grower).filter(Boolean))].sort();
  const list = [...recs.values()].filter(r => (yr === 'all' || yearOf(r.date) === yr) && (!rf.grower || r.grower === rf.grower) && (!rf.q || [recTitle(r), r.grower, r.rec, r.mix?.name, ...recFields(r).map(f => f.name)].join(' ').toLowerCase().includes(rf.q.toLowerCase())))
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.updated || '').localeCompare(a.updated || ''));
  return `<div class="title"><h2>Recommendations</h2><div class="row"><p class="muted" style="margin:0">${list.length} recommendation${list.length === 1 ? '' : 's'}</p>${S ? '<button class="btn sm" data-act="totals">Product totals</button>' : ''}${boss ? '<button class="btn sm go" data-act="newRec">+ New recommendation</button>' : ''}</div></div>
  ${rTabs()}
  <div class="row" style="margin-bottom:10px"><input id="rq" type="search" placeholder="Search field, product, wording…" value="${esc(rf.q)}" style="flex:2 1 220px" aria-label="Search recommendations">
    <select id="ry" style="flex:0 1 auto;width:auto" aria-label="Season"><option value="all" ${yr === 'all' ? 'selected' : ''}>All seasons</option>${yrs.map(y => `<option value="${y}" ${y === yr ? 'selected' : ''}>${y} season</option>`).join('')}</select>
    ${S ? `<select id="rg" style="flex:1 1 160px;width:auto" aria-label="Grower"><option value="">All growers</option>${gs.map(g => `<option ${g === rf.grower ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select>` : ''}</div>
  <div class="list">${list.map(r => `<button class="item" data-act="rec" data-id="${esc(r.id)}"><div><h3>${esc(recTitle(r))} <span class="small muted" style="font-weight:500">· ${fmt(r.date)}</span></h3>
    <div class="small muted">${esc([r.grower, recFields(r).map(f => f.name).join(', ')].filter(Boolean).join(' · '))}</div>
    <div class="small">${esc((r.mix?.name ? r.mix.name + ' — ' : '') + (r.rec || '').slice(0, 140))}</div></div>${S && store.mode === 'cloud' ? (r.shared ? '<span class="small" style="color:var(--green);font-weight:600">✓ Sent to grower</span>' : '<span class="small muted">Not sent</span>') : ''}</button>`).join('')
    || `<div class="empty"><h2>No recommendations${rf.q || rf.grower ? ' match' : ' yet'}</h2><p class="muted">${boss ? 'Write one for any field or group of fields, with or without a scouting visit.' : S ? 'Recommendations from Hoversten Crop Consulting show up here.' : 'Recommendations appear here as Hoversten Crop Consulting sends them.'}</p></div>`}</div>`;
}
/* Product totals: how much of each product your recommendations call for. */
const tf = { grower: '', year: '', sent: 'all' };
// Converts an amount to gallons (liquids) or pounds (dry); % v/v uses the water rate.
function baseAmt(rate, unit, acres, carrier) {
  const r = num(rate), a = num(acres); if (r == null || !a) return null;
  const L = { 'fl oz': 1 / 128, pt: 1 / 8, qt: 1 / 4, gal: 1 }, D = { oz: 1 / 16, lb: 1 };
  if (L[unit]) return { n: r * a * L[unit], u: 'gal' }; if (D[unit]) return { n: r * a * D[unit], u: 'lb' };
  if (unit === '% v/v') { const c = num(carrier); return c ? { n: r / 100 * c * a, u: 'gal' } : null; }
  return { n: r * a, u: unit };
}
// Every recommendation with a tank mix: on scouting reports and on their own.
function recSources() {
  const out = [];
  visits.forEach(v => { if (!v.mix?.items?.length) return; const f = fields.get(v.fieldId) || {}; out.push({ kind: 'visit', id: v.id, date: v.date, grower: f.grower || '', growerId: f.growerId, label: `${f.name || '?'} · scouting report`, acres: num(f.acres), mix: v.mix, shared: !!v.shared }); });
  recs.forEach(r => { if (!r.mix?.items?.length) return; const fl = recFields(r); out.push({ kind: 'rec', id: r.id, date: r.date, grower: r.grower || '', growerId: r.growerId, label: recTitle(r), acres: acresOf(fl), mix: r.mix, shared: !!r.shared }); });
  return out;
}
function totalsView() {
  const yr = tf.year || season, gs = [...new Set(recSources().map(x => x.grower).filter(Boolean))].sort();
  const src = recSources().filter(x => (yr === 'all' || yearOf(x.date) === yr) && (!tf.grower || x.grower === tf.grower) && (tf.sent === 'all' || (tf.sent === 'sent') === x.shared)).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const P = new Map(), skipped = [];
  src.forEach(x => x.mix.items.forEach(i => {
    const b = baseAmt(i.rate, i.unit, x.acres, x.mix.carrier); if (!b) { skipped.push(`${i.name} (${x.label})`); return; }
    const k = (i.productId || i.name) + '|' + b.u; if (!P.has(k)) P.set(k, { name: i.name, epa: i.epa, type: i.type, u: b.u, n: 0, acres: 0, rows: [] });
    const p = P.get(k); p.n += b.n; p.acres += x.acres; p.rows.push({ x, i, b });
  }));
  const list = [...P.values()].sort((a, b) => (a.type || '').localeCompare(b.type || '') || a.name.localeCompare(b.name));
  return `<div class="row no-print" style="margin-bottom:14px"><button class="btn" data-act="recsList">← Recommendations</button><span style="flex:1"></span><button class="btn" data-act="copyTotals">Copy as text</button><button class="btn" data-act="printRep">Print</button></div>
  <div class="row no-print" style="margin-bottom:12px">
    <select id="t_year" style="width:auto" aria-label="Season"><option value="all" ${yr === 'all' ? 'selected' : ''}>All seasons</option>${[...new Set(recSources().map(x => yearOf(x.date)).concat([season]))].sort().reverse().map(y => `<option value="${y}" ${y === yr ? 'selected' : ''}>${y} season</option>`).join('')}</select>
    <select id="t_grower" style="width:auto" aria-label="Grower"><option value="">All growers</option>${gs.map(g => `<option ${g === tf.grower ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select>
    <select id="t_sent" style="width:auto" aria-label="Which recommendations">${[['all', 'All recommendations'], ['sent', 'Sent to growers'], ['not', 'Not sent yet']].map(([k, l]) => `<option value="${k}" ${k === tf.sent ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
  <div class="rep">${LOGO ? `<img class="replogo" src="${LOGO}" alt="Hoversten Crop Consulting">` : ''}<h2 style="font-size:34px;margin-bottom:4px">Product totals</h2>
  <p class="muted" style="margin:0 0 14px">${esc(tf.grower || 'All growers')} · ${yr === 'all' ? 'all seasons' : yr + ' season'} · ${{ all: 'all recommendations', sent: 'sent to growers', not: 'not sent yet' }[tf.sent]} · ${src.length} recommendation${src.length === 1 ? '' : 's'}</p>
  ${list.length ? `<div class="scroll"><table><thead><tr><th>Product</th><th>EPA Reg. No.</th><th>Total needed</th><th>Acres</th><th>Recs</th></tr></thead><tbody>${list.map(p => `<tr><td><b>${esc(p.name)}</b>${p.type ? ` <span class="small muted">${esc(p.type)}</span>` : ''}</td><td>${esc(p.epa || '—')}</td><td><b>${fmtN(p.n)} ${p.u}</b></td><td>${fmtN(p.acres)}</td><td>${p.rows.length}</td></tr>`).join('')}</tbody></table></div>
  <h3 style="font-size:22px;margin:18px 0 6px">Where it goes</h3>
  ${list.map(p => `<p style="margin:10px 0 4px"><b>${esc(p.name)}</b> — ${fmtN(p.n)} ${p.u}</p><table><tbody>${p.rows.map(({ x, i, b }) => `<tr><td>${fmt(x.date)}</td><td>${esc(x.grower)}</td><td>${esc(x.label)}</td><td>${esc(i.rate)} ${esc(i.unit)}/ac × ${fmtN(x.acres)} ac</td><td>${fmtN(b.n)} ${b.u}</td></tr>`).join('')}</tbody></table>`).join('')}`
  : `<div class="empty"><h2>Nothing to add up</h2><p class="muted">Product totals come from recommendations with a tank mix${tf.grower || tf.sent !== 'all' ? ' that match these filters' : ''}.</p></div>`}
  ${skipped.length ? `<p class="small muted">Not counted (field acres or rate missing): ${esc(skipped.join('; '))}.</p>` : ''}
  <p class="small muted">Liquids are totaled in gallons and dry products in pounds. Always check the label before buying or mixing.</p></div>`;
}
function totalsText() {
  const t = document.querySelector('.rep table'); if (!t) return '';
  return ['Product totals — ' + (document.querySelector('.rep p.muted')?.textContent || ''), ...[...t.querySelectorAll('tbody tr')].map(r => [...r.cells].map(c => c.textContent.trim()).join(' · '))].join('\n');
}
const rTabs = () => `<div class="row" style="margin-bottom:10px"><button class="btn sm ${rtab === 'visits' || !['recs', 'cnotes'].includes(rtab) ? 'on' : ''}" data-act="rTab" data-id="visits">Scouting reports</button><button class="btn sm ${rtab === 'recs' ? 'on' : ''}" data-act="rTab" data-id="recs">Recommendations${recs.size ? ` (${recs.size})` : ''}</button><button class="btn sm ${rtab === 'cnotes' ? 'on' : ''}" data-act="rTab" data-id="cnotes">Crop notes${cnotes.size ? ` (${cnotes.size})` : ''}</button></div>`;

/* ---------- Crop notes: general notes by crop, for the part of the season when field-by-field reports aren't needed ---------- */
let cdraft = null;
const CN_PARTS = [['cond', 'Crop condition'], ['insects', 'Insects'], ['diseases', 'Diseases'], ['weeds', 'Weeds'], ['general', 'General notes'], ['todo', 'What to do']];
const cnTitle = n => n.title || `${n.crop ? cropLabel(n.crop) : 'All crops'} notes`;
function cnotesView() {
  const S = staff(), yr = rf.year || season;
  const yrs = [...new Set([...cnotes.values()].map(n => yearOf(n.date)).concat([season]))].sort().reverse();
  const list = [...cnotes.values()].filter(n => (yr === 'all' || yearOf(n.date) === yr) && (!rf.q || [cnTitle(n), ...CN_PARTS.map(([k]) => n[k])].join(' ').toLowerCase().includes(rf.q.toLowerCase()))).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  return `<div class="title"><h2>Crop notes</h2><div class="row"><p class="muted" style="margin:0">${list.length} note${list.length === 1 ? '' : 's'}</p>${S ? '<button class="btn sm go" data-act="newCnote">+ New crop notes</button>' : ''}</div></div>
  ${rTabs()}
  <div class="row" style="margin-bottom:10px"><input id="rq" type="search" placeholder="Search crop notes…" value="${esc(rf.q)}" style="flex:2 1 220px" aria-label="Search crop notes">
    <select id="ry" style="flex:0 1 auto;width:auto" aria-label="Season"><option value="all" ${yr === 'all' ? 'selected' : ''}>All seasons</option>${yrs.map(y => `<option value="${y}" ${y === yr ? 'selected' : ''}>${y} season</option>`).join('')}</select></div>
  <div class="list">${list.map(n => `<button class="item" data-act="cnote" data-id="${esc(n.id)}"><div><h3>${esc(cnTitle(n))} <span class="small muted" style="font-weight:500">· ${fmt(n.date)}</span></h3><div class="small">${esc((n.general || n.cond || n.insects || n.diseases || '').slice(0, 160))}</div></div>${S && store.mode === 'cloud' ? (n.shared ? `<span class="small" style="color:var(--green);font-weight:600">✓ Sent to ${(n.growerIds || []).length} grower${(n.growerIds || []).length === 1 ? '' : 's'}</span>` : '<span class="small muted">Not sent</span>') : ''}</button>`).join('')
    || `<div class="empty"><h2>No crop notes${rf.q ? ' match' : ' yet'}</h2><p class="muted">${S ? 'For later in the season: one set of notes about a crop across your area, instead of a report for every field.' : 'General crop notes from Hoversten Crop Consulting show up here.'}</p></div>`}</div>`;
}
function cnoteForm() {
  const key = view.id || 'new';
  if (!cdraft || cdraft._for !== key) { const n = view.id ? cnotes.get(view.id) : null; cdraft = n ? JSON.parse(JSON.stringify(n)) : { id: uid(), date: today(), crop: '', title: '', growerIds: [] }; cdraft._for = key; }
  const d = cdraft, boss = isBoss(), yr = yearOf(d.date || today());
  const growsIt = g => !d.crop || growerFields(g.id).some(f => cropOf(f, yr) === d.crop);
  return `<div class="title"><h2>${view.id ? 'Edit crop notes' : 'New crop notes'}</h2></div>
  <form id="cform" class="sec"><div class="grid">
    <div><label for="cn_date">Date</label><input id="cn_date" type="date" value="${esc(d.date || today())}"></div>
    <div><label for="cn_crop">Crop</label><select id="cn_crop"><option value="">All crops / general</option>${Object.keys(CROPS).filter(k => k !== 'other').map(k => `<option value="${k}" ${k === d.crop ? 'selected' : ''}>${cropLabel(k)}</option>`).join('')}</select></div>
    <div><label for="cn_title">Title (optional)</label><input id="cn_title" value="${esc(d.title || '')}" placeholder="e.g. Late-season soybean update"></div></div>
  ${CN_PARTS.filter(([k]) => k !== 'todo' || boss).map(([k, l]) => `<div style="margin-top:10px"><label for="cn_${k}">${l}</label><textarea id="cn_${k}" style="min-height:${k === 'general' ? 90 : 56}px" placeholder="${k === 'todo' ? 'What growers should do or watch for' : ''}">${esc(d[k] || '')}</textarea></div>`).join('')}
  ${boss ? `<label style="margin-top:12px">Growers to send to${d.crop ? ` <span class="small muted">— ticked: growers with ${esc(cropLabel(d.crop).toLowerCase())} this season</span>` : ''}</label>
  <div class="fpick">${growerList().filter(g => !g.inactive).map(g => `<label class="chk"><input type="checkbox" class="cn-g" value="${esc(g.id)}" ${(d.growerIds || []).includes(g.id) || (!view.id && !d._touched && growsIt(g)) ? 'checked' : ''}> ${esc(g.name)}</label>`).join('') || '<p class="small muted">No growers yet.</p>'}</div>` : '<p class="small muted" style="margin-top:10px">Hoversten Crop Consulting reviews crop notes and sends them to growers.</p>'}
  <div class="row" style="margin-top:14px"><button class="btn go" type="submit">Save crop notes</button><button class="btn" type="button" data-act="${view.id ? 'cnote' : 'cnList'}" data-id="${esc(view.id || '')}">Cancel</button>${view.id && boss ? `<button class="btn warn" type="button" data-act="delCnote" data-id="${esc(view.id)}" style="margin-left:auto">${armed === 'C' + view.id ? 'Tap again to delete' : 'Delete'}</button>` : ''}</div></form>`;
}
function readCnote() {
  const d = cdraft; if (!d) return; const g = id => document.getElementById(id)?.value.trim() ?? '';
  Object.assign(d, { date: g('cn_date') || today(), crop: g('cn_crop'), title: g('cn_title') });
  CN_PARTS.forEach(([k]) => { if (document.getElementById('cn_' + k)) d[k] = g('cn_' + k); });
  if (document.querySelector('.cn-g')) { d.growerIds = [...document.querySelectorAll('.cn-g:checked')].map(c => c.value); d._touched = true; }
}
function saveCnote() {
  readCnote(); const o = { ...cdraft, by: cdraft.by || user?.email || '', updated: new Date().toISOString() };
  delete o._for; delete o._touched; if (!CN_PARTS.some(([k]) => o[k])) { toast('Write some notes first'); return; }
  if (!isBoss() && store.mode === 'cloud') { o.shared = false; delete o.todo; }
  put('cropnotes', o); cdraft = null; toast(o.shared ? 'Saved · growers see the update' : 'Crop notes saved'); go({ name: 'cnote', id: o.id });
}
function cnoteView() {
  const n = cnotes.get(view.id); if (!n) { rtab = 'cnotes'; return reportsView(); }
  const S = staff(), boss = isBoss(), gs = (n.growerIds || []).map(id => growerRecs.get(id)?.name).filter(Boolean);
  return `<div class="row" style="margin-bottom:14px"><button class="btn" data-act="cnList">← Crop notes</button><span style="flex:1"></span><button class="btn" data-act="printRep">Print</button>${boss || (S && !n.shared && !n.todo) ? `<button class="btn" data-act="editCnote" data-id="${esc(n.id)}">Edit</button>` : ''}</div>
  ${boss && store.mode === 'cloud' ? `<div class="sec no-print" style="max-width:900px;margin-bottom:14px;border-left:5px solid ${n.shared ? 'var(--green)' : '#999'}"><div class="row" style="justify-content:space-between"><div><b>${n.shared ? `Sent to ${gs.length} grower${gs.length === 1 ? '' : 's'}` : 'Not sent'}</b> <span class="small muted">${gs.length ? esc(gs.join(', ')) : 'No growers ticked — Edit to pick who gets these notes.'}</span></div>
    ${n.shared ? `<button class="btn sm warn" data-act="unshareCnote" data-id="${esc(n.id)}">${armed === 'N' + n.id ? 'Tap again' : 'Stop sharing'}</button>` : `<button class="btn sm go" data-act="sendCnote" data-id="${esc(n.id)}" ${gs.length ? '' : 'disabled'}>Send to growers</button>`}</div></div>` : ''}
  <div class="rep">${LOGO ? `<img class="replogo" src="${LOGO}" alt="Hoversten Crop Consulting">` : ''}<h2 style="font-size:34px;margin-bottom:4px">${esc(cnTitle(n))}</h2><p class="muted" style="margin:0 0 14px">Hoversten Crop Consulting · ${fmt(n.date)}</p>
  ${CN_PARTS.filter(([k]) => n[k]).map(([k, l]) => `<h3 style="font-size:22px;margin:14px 0 4px">${l}</h3><p style="white-space:pre-wrap;margin:0">${esc(n[k])}</p>`).join('')}</div>`;
}

/* ---------- Billable activity log (yours only) ---------- */
const ACT_TYPES = ['Scouting', 'Soil sampling', 'Recommendation / planning', 'Meeting / consult', 'Imagery / drone', 'Travel', 'Other'];
const bf = { from: '', to: '', grower: '', show: 'all' };
let adraft = null;
function billRows() {
  const from = bf.from || `${THIS_YEAR}-01-01`, to = bf.to || today(), inR = d => d && d >= from && d <= to, rows = [];
  visits.forEach(v => { if (!inR(v.date)) return; const f = fields.get(v.fieldId) || {}; rows.push({ k: 'v:' + v.id, date: v.date, gid: f.growerId, grower: f.grower || '', type: 'Scouting visit', what: f.name || '?', acres: num(f.acres) || 0, hours: '', by: v.scout || '', billed: !!v.billed, auto: true }); });
  recs.forEach(r => { if (!inR(r.date)) return; const fl = recFields(r); rows.push({ k: 'r:' + r.id, date: r.date, gid: r.growerId, grower: r.grower || '', type: 'Recommendation', what: recTitle(r), acres: acresOf(fl), hours: '', by: '', billed: !!r.billed, auto: true }); });
  activities.forEach(a => { if (!inR(a.date)) return; rows.push({ k: 'a:' + a.id, date: a.date, gid: a.growerId, grower: growerRecs.get(a.growerId)?.name || '', type: a.type, what: [(a.fieldIds || []).map(id => fields.get(id)?.name).filter(Boolean).join(', '), a.notes].filter(Boolean).join(' — '), acres: num(a.acres) || 0, hours: a.hours || '', by: a.by || '', billed: !!a.billed, auto: false }); });
  return rows.filter(r => (!bf.grower || r.gid === bf.grower) && (bf.show === 'all' || (bf.show === 'unbilled') !== r.billed)).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}
function billingView() {
  if (!isBoss()) return home();
  const rows = billRows(), by = {};
  rows.forEach(r => { const g = by[r.gid || '-'] = by[r.gid || '-'] || { name: r.grower || 'No grower', n: 0, acres: 0, hours: 0, open: 0, types: {} }; g.n++; g.acres += r.acres; g.hours += num(r.hours) || 0; if (!r.billed) g.open++; g.types[r.type] = (g.types[r.type] || 0) + 1; });
  return `<div class="row no-print" style="margin-bottom:12px"><button class="btn" data-act="growers">← Growers</button><span style="flex:1"></span><button class="btn" data-act="billCsv">Download CSV</button><button class="btn" data-act="printRep">Print</button><button class="btn go" data-act="newAct">+ Log activity</button></div>
  <div class="row no-print" style="margin-bottom:12px"><label class="small" style="display:flex;gap:6px;align-items:center;margin:0;color:inherit">From <input id="b_from" type="date" value="${esc(bf.from || `${THIS_YEAR}-01-01`)}" style="width:auto"></label><label class="small" style="display:flex;gap:6px;align-items:center;margin:0;color:inherit">to <input id="b_to" type="date" value="${esc(bf.to || today())}" style="width:auto"></label>
    <select id="b_grower" style="width:auto" aria-label="Grower"><option value="">All growers</option>${growerList().map(g => `<option value="${esc(g.id)}" ${g.id === bf.grower ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select>
    <select id="b_show" style="width:auto" aria-label="Which"><option value="all" ${bf.show === 'all' ? 'selected' : ''}>Everything</option><option value="unbilled" ${bf.show === 'unbilled' ? 'selected' : ''}>Not billed yet</option><option value="billed" ${bf.show === 'billed' ? 'selected' : ''}>Billed</option></select></div>
  <div class="rep"><h2 style="font-size:34px;margin-bottom:4px">Activity log</h2><p class="muted" style="margin:0 0 12px">${fmt(bf.from || `${THIS_YEAR}-01-01`)} – ${fmt(bf.to || today())} · ${rows.length} activit${rows.length === 1 ? 'y' : 'ies'}. Scouting visits and recommendations are counted automatically; log anything else with + Log activity.</p>
  <h3 style="font-size:22px;margin:6px 0">By grower</h3>
  <div class="scroll"><table><thead><tr><th>Grower</th><th>Activities</th><th>Acres</th><th>Hours</th><th>Not billed</th></tr></thead><tbody>${Object.values(by).sort((a, b) => a.name.localeCompare(b.name)).map(g => `<tr><td><b>${esc(g.name)}</b><div class="small muted">${esc(Object.entries(g.types).map(([t, n]) => `${n} ${t.toLowerCase()}`).join(' · '))}</div></td><td>${g.n}</td><td>${fmtN(g.acres)}</td><td>${g.hours ? fmtN(g.hours) : '—'}</td><td>${g.open ? `<b>${g.open}</b>` : '0'}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Nothing in this range.</td></tr>'}</tbody></table></div>
  <h3 style="font-size:22px;margin:16px 0 6px">Every activity</h3>
  <div class="scroll"><table><thead><tr><th>Date</th><th>Grower</th><th>What</th><th>Acres</th><th>Hours</th><th>Billed</th></tr></thead><tbody>${rows.map(r => `<tr><td style="white-space:nowrap">${fmt(r.date)}</td><td>${esc(r.grower)}</td><td><b>${esc(r.type)}</b>${r.what ? `<div class="small">${esc(r.what)}</div>` : ''}${r.auto ? '' : ` <button class="btn sm no-print" data-act="editAct" data-id="${esc(r.k.slice(2))}">Edit</button>`}</td><td>${r.acres ? fmtN(r.acres) : '—'}</td><td>${esc(r.hours || '—')}</td><td><input type="checkbox" class="bill-x" data-k="${esc(r.k)}" ${r.billed ? 'checked' : ''} aria-label="Billed"></td></tr>`).join('')}</tbody></table></div></div>`;
}
function actForm() {
  const key = view.id || 'new';
  if (!adraft || adraft._for !== key) { const a = view.id ? activities.get(view.id) : null; adraft = a ? JSON.parse(JSON.stringify(a)) : { id: uid(), date: today(), type: 'Scouting', growerId: bf.grower || '', fieldIds: [] }; adraft._for = key; }
  const d = adraft, fl = d.growerId ? growerFields(d.growerId) : [];
  return `<div class="title"><h2>${view.id ? 'Edit activity' : 'Log activity'}</h2></div>
  <form id="aform" class="sec"><div class="grid">
    <div><label for="a_date">Date</label><input id="a_date" type="date" value="${esc(d.date)}"></div>
    <div><label for="a_type">Activity</label><select id="a_type">${ACT_TYPES.map(t => `<option ${t === d.type ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div><label for="a_grower">Grower</label><select id="a_grower"><option value="">—</option>${growerList().map(g => `<option value="${esc(g.id)}" ${g.id === d.growerId ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select></div>
    <div><label for="a_hours">Hours</label><input id="a_hours" inputmode="decimal" value="${esc(d.hours || '')}"></div>
    <div><label for="a_acres">Acres</label><input id="a_acres" inputmode="decimal" value="${esc(d.acres || '')}" placeholder="${fl.length ? 'Fills from ticked fields' : ''}"></div></div>
  ${fl.length ? `<label style="margin-top:12px">Fields (optional)</label><div class="fpick">${fl.map(f => `<label class="chk"><input type="checkbox" class="a-f" value="${esc(f.id)}" ${(d.fieldIds || []).includes(f.id) ? 'checked' : ''}> ${esc(f.name)} <span class="small muted">${esc(f.acres || '')} ac</span></label>`).join('')}</div>` : ''}
  <div style="margin-top:10px"><label for="a_notes">Notes</label><textarea id="a_notes" style="min-height:60px">${esc(d.notes || '')}</textarea></div>
  <label style="display:flex;gap:8px;align-items:center;margin-top:10px;color:inherit;font-weight:500"><input type="checkbox" id="a_billed" ${d.billed ? 'checked' : ''}> Billed</label>
  <div class="row" style="margin-top:14px"><button class="btn go" type="submit">Save</button><button class="btn" type="button" data-act="billing">Cancel</button>${view.id ? `<button class="btn warn" type="button" data-act="delAct" data-id="${esc(view.id)}" style="margin-left:auto">${armed === 'A' + view.id ? 'Tap again to delete' : 'Delete'}</button>` : ''}</div></form>`;
}
function readAct() {
  const d = adraft; if (!d) return; const g = id => document.getElementById(id)?.value.trim() ?? '';
  Object.assign(d, { date: g('a_date') || today(), type: g('a_type'), growerId: g('a_grower'), hours: g('a_hours'), acres: g('a_acres'), notes: g('a_notes'), billed: !!document.getElementById('a_billed')?.checked });
  if (document.querySelector('.a-f')) d.fieldIds = [...document.querySelectorAll('.a-f:checked')].map(c => c.value);
}
function saveAct() {
  readAct(); const o = { ...adraft, by: adraft.by || user?.email || '', updated: new Date().toISOString() }; delete o._for;
  if (!o.acres && o.fieldIds?.length) o.acres = fmtN(acresOf(o.fieldIds.map(id => fields.get(id)).filter(Boolean)));
  put('activities', o); adraft = null; toast('Activity saved'); go({ name: 'billing' });
}
function billCsv() {
  const q = x => `"${String(x ?? '').replace(/"/g, '""')}"`;
  const lines = [['Date', 'Grower', 'Activity', 'What', 'Acres', 'Hours', 'Billed'].join(','), ...billRows().map(r => [r.date, r.grower, r.type, r.what, r.acres || '', r.hours || '', r.billed ? 'yes' : 'no'].map(q).join(','))];
  shareFile(`Activity log ${bf.from || THIS_YEAR + '-01-01'} to ${bf.to || today()}.csv`, lines.join('\n'), 'text/csv');
}

/* ---------- NDSU pest guides (the publication pages always carry the current year's edition) ---------- */
const GUIDES = [
  ['Weed Control Guide (W253)', 'https://www.ndsu.edu/agriculture/extension/publications/north-dakota-weed-control-guide'],
  ['Insect Management Guide (E1143)', 'https://www.ndsu.edu/agriculture/extension/publications/north-dakota-field-crop-insect-management-guide'],
  ['Plant Disease Management Guide (PP622)', 'https://www.ndsu.edu/agriculture/extension/publications/north-dakota-field-crop-plant-disease-management-guide'],
  ['Herbicide Chart (W1947)', 'https://www.ndsu.edu/agriculture/extension/publications/north-dakota-herbicide-chart'],
  ['Crop & Pest Report', 'https://www.ndsu.edu/agriculture/ag-hub/ag-topics/crop-production/crop-pest-report'],
];
const guideLinks = (n = GUIDES.length) => GUIDES.slice(0, n).map(([l, u]) => `<a href="${u}" target="_blank" rel="noopener" class="btn sm">${esc(l)} ↗</a>`).join('');

/* ---------- Settings ---------- */
function settings() {
  after = async () => { const i = await M.cacheInfo(), el = document.getElementById('cinfo'); if (el) el.textContent = `${i.tiles.toLocaleString()} map tiles saved · ${(i.used / 1e6).toFixed(0)} MB used on this device${i.quota ? ` of ${(i.quota / 1e9).toFixed(1)} GB available` : ''}`; };
  const cloud = store.mode === 'cloud', mem = [...members.values()].sort((a, b) => a.id.localeCompare(b.id)), owner = me.role === 'owner';
  const roleLabel = m => m.role === 'grower' ? `Grower · ${esc(growerRecs.get(m.growerId)?.name || m.growerName || 'unknown')}` : 'Scout';
  if (!staff()) return `<div class="title"><h2>Settings</h2></div><div class="sec"><h2>My input prices</h2><p class="small" style="margin-top:0">Tell Hoversten Crop Consulting what you pay for products, so program cost estimates match your prices. ${gpRows(me.growerId).length ? `${gpRows(me.growerId).length} entered.` : ''}</p><button class="btn" data-act="gpEdit" data-id="${esc(me.growerId)}">${gpRows(me.growerId).length ? 'View and edit my prices' : '+ Enter my prices'}</button></div><div class="sec"><h2>Account</h2><p style="margin-top:0">Signed in to HCC Connect as <b>${esc(user?.email || '')}</b>.</p><button class="btn" data-act="signOut">Sign out</button></div>
  <div class="sec"><h2>On your phone or iPad</h2><p class="small" style="margin:0">In Safari tap Share → <b>Add to Home Screen</b> to open HCC Connect like an app.</p></div><p class="small muted">App version ${VERSION}</p>`;
  return `<div class="title"><h2>Settings</h2></div>
  <div class="sec"><h2>Account & sync</h2>${cloud ? `<p style="margin-top:0">Signed in as <b>${esc(user.email)}</b> (${owner ? 'owner' : 'scout'}). Your data syncs to every device you sign in on, and saves on this iPad when there's no signal — it catches up when you're back in range.</p>
    <p class="small" id="syncmsg">${pendingCols.size ? 'Some changes are waiting for signal to sync.' : navigator.onLine ? 'Everything is synced.' : 'Offline — changes are saved here and will sync later.'}</p>
    <div class="row"><button class="btn" data-act="syncNow">Check sync</button><button class="btn" data-act="signOut">Sign out</button></div>` :
    `<p style="margin-top:0"><b>This device only.</b> Data is saved on this device and doesn't sync. To sync between devices, add your Firebase settings to <code>config.js</code> (see the setup guide).</p>`}</div>
  <div class="sec"><h2>NDSU pest guides</h2><p class="small muted" style="margin-top:0">Each link opens NDSU's page for the guide, which always has the current year's edition. They're also on every scouting visit, under Observations.</p><div class="row">${guideLinks()}</div></div>
  ${cloud && owner && [...requests.values()].some(r => r.status === 'pending') ? `<div class="sec" style="border-color:var(--straw)"><h2>Access requests</h2><p class="small" style="margin-top:0">These people signed up and asked for access. Approve them as a scout or as one of your growers, or decline.</p>
    <div class="list">${[...requests.values()].filter(r => r.status === 'pending').sort((a, b) => (a.at || '').localeCompare(b.at || '')).map(r => `<div class="item" style="grid-template-columns:minmax(0,1fr)"><div><b>${esc(r.name || r.id)}</b> <span class="small muted">${esc(r.id)}${r.farm ? ' · ' + esc(r.farm) : ''} · says they're a ${r.kind === 'scout' ? 'scout / employee' : 'grower'} · ${fmt((r.at || '').slice(0, 10))}</span></div>
      <div class="row"><select class="rq-type" data-id="${esc(r.id)}" style="width:auto;flex:1 1 220px" aria-label="Approve as"><option value="scout" ${r.kind === 'scout' ? 'selected' : ''}>Approve as scout</option>${growerList().map(g => `<option value="g:${esc(g.id)}" ${r.kind !== 'scout' && (g.name || '').toLowerCase() === (r.farm || '').toLowerCase() ? 'selected' : ''}>Approve as grower: ${esc(g.name)}</option>`).join('')}</select>
      <button class="btn sm go" data-act="approveReq" data-id="${esc(r.id)}">Approve</button><button class="btn sm warn" data-act="declineReq" data-id="${esc(r.id)}">${armed === 'r' + r.id ? 'Tap again' : 'Decline'}</button></div></div>`).join('')}</div>
    ${!growerList().length ? '<p class="small muted">To approve a grower, add their grower record first (Growers tab).</p>' : ''}</div>` : ''}
  ${isBoss() && !DEMO ? `<div class="sec"><h2>Demo for prospects</h2><p class="small muted" style="margin-top:0">A made-up operation (Example Farm, Joe Farmer) on a plain map, kept only on the device showing it. Nothing in it touches your real data. Switch between the grower's view and yours.</p>
    <div class="row"><button class="btn go" data-act="openDemo">Open the demo</button><span class="small">Share link: <b>${esc(location.origin + location.pathname)}?demo</b></span></div>
    ${[...growerRecs.values()].some(g => /^Sample\b/i.test(g.name || '')) ? `<p class="small" style="margin:10px 0 4px">You also have the old sample fields in your real data.</p><button class="btn warn" data-act="rmSample">${armed === 'rmS' ? 'Tap again to remove them' : 'Remove sample data'}</button>` : ''}</div>` : ''}
  ${isBoss() ? `<div class="sec"><h2>Your name on reports</h2><p class="small muted" style="margin-top:0">Fills in "Scouted by" on your visits. Scouts' names come from their accounts (set them under Team below).</p><input id="set_myname" value="${esc(ownerName())}" placeholder="e.g. Jake Hoversten" style="max-width:360px"></div>` : ''}
  ${cloud && owner ? `<div class="sec"><h2>Team and grower access</h2><p class="small" style="margin-top:0"><b>Scouts</b> see and edit everything in HoverView. <b>Growers</b> sign in to HCC Connect and see only their own fields. Either one creates their own password on the sign-in screen with the email you add here.</p>
    <div class="list">${mem.map(m => `<div class="item"><div>${esc(m.id)}<div class="small muted">${roleLabel(m)}</div>${m.role !== 'grower' ? `<input class="m-name" data-id="${esc(m.id)}" value="${esc(m.name || '')}" placeholder="Name on reports" style="margin-top:4px;max-width:240px;padding:4px 8px" aria-label="Name for ${esc(m.id)}">` : ''}</div><div class="row"><select class="m-type" data-id="${esc(m.id)}" style="width:auto" aria-label="Account type for ${esc(m.id)}"><option value="scout" ${m.role !== 'grower' ? 'selected' : ''}>Scout</option>${growerList().map(g => `<option value="g:${esc(g.id)}" ${m.role === 'grower' && m.growerId === g.id ? 'selected' : ''}>Grower: ${esc(g.name)}</option>`).join('')}</select><button class="btn sm warn" data-act="rmMember" data-id="${esc(m.id)}">${armed === 'm' + m.id ? 'Tap again' : 'Remove'}</button></div></div>`).join('') || '<p class="small muted">Only you so far.</p>'}</div>
    <form id="mform" class="row" style="margin-top:10px"><input id="m_email" type="email" placeholder="name@example.com" style="flex:2 1 220px" aria-label="Email to add">
      <select id="m_role" style="flex:1 1 120px" aria-label="Account type"><option value="scout">Scout</option><option value="grower">Grower</option></select>
      <select id="m_gid" style="flex:1 1 180px" aria-label="Which grower" hidden>${growerList().map(g => `<option value="${esc(g.id)}">${esc(g.name)}</option>`).join('')}</select>
      <button class="btn go" type="submit">Add</button></form></div>` : ''}
  <div class="sec"><h2>Offline map imagery</h2><p class="small" id="cinfo">Checking…</p><p class="small muted">Save imagery from the Map tab with Save offline. Viewed tiles are also kept automatically.</p><button class="btn warn" data-act="clearTiles">${armed === 'tiles' ? 'Tap again to delete saved imagery' : 'Delete saved imagery'}</button></div>
  <div class="sec"><h2>Your data</h2><div class="row"><button class="btn" data-act="csv">Export visits (CSV)</button><button class="btn" data-act="backup">Back up everything (.json)</button>${fileBtn('impfile', busy || 'Import a backup')}</div>
    <p class="small" style="margin:8px 0 0">${lastBackup() ? `Last backup on this device: <b>${fmt(lastBackup())}</b>.` : '<b>No backup made on this device yet.</b>'} A backup holds everything: growers, fields, visits, photos, journal and scans, recommendations, products and mixes, varieties, retailers, crop notes, plans, prices, map layers and the activity log. Download one each month and keep it somewhere safe (a USB drive or your own cloud storage).</p>
    <p class="small muted">To restore, use Import a backup. Items with the same ID are updated, not duplicated.</p></div>
  <p class="small muted">App version ${VERSION}</p>
  <div class="sec"><h2>On the iPad</h2><p class="small" style="margin:0">Install: in Safari tap Share → <b>Add to Home Screen</b>. Location: allow it when asked; if you said no, go to Settings → Privacy & Security → Location Services → Safari Websites → While Using. Keep the app on screen while recording a drive — the iPad stops GPS for apps in the background.</p></div>`;
}
async function importBackup(file) {
  busy = 'Importing…'; render();
  try {
    const j = JSON.parse(await file.text());
    if (!Array.isArray(j.fields) || !Array.isArray(j.visits)) throw new Error('That is not a Field scout backup');
    const ph = Object.entries(j.photos || {});
    BACKUP_COLS.filter(c => c !== 'visits').forEach(c => (j[c] || []).forEach(o => o?.id && put(c, o)));
    for (const [id, data] of Object.entries(j.scans || {})) { try { await store.put('scans', { id, data, created: new Date().toISOString() }); scanCache.set(id, data); } catch {} }
    for (const [i, [id, data]] of ph.entries()) {
      busy = `Importing photos ${i + 1} of ${ph.length}…`; const el = document.querySelector('label[for=impfile]'); if (el) el.textContent = busy;
      try { const small = data.length < 850000 ? data : await shrink(await (await fetch(data)).blob()); await store.putPhoto({ id, data: small, created: new Date().toISOString() }); photoCache.set(id, small); } catch {}
    }
    j.visits.forEach(v => put('visits', v));
    migrated = false; migrate();
    busy = ''; toast(`Restored ${j.fields.length} fields, ${j.visits.length} visits, ${(j.recs || []).length} recommendations, ${ph.length} photos${j.scans ? `, ${Object.keys(j.scans).length} scanned pages` : ''}`); go({ name: 'map' });
  } catch (e) { busy = ''; render(); toast(e.message || 'Could not import that file'); }
}
async function csv() {
  const q = s => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const rows = [['Date', 'Grower', 'Farm', 'Field', 'Legal', 'Crop', 'Acres', 'Stage', 'Scout', 'Stand', 'Type', 'Issue', 'Severity', 'Measure', 'At threshold', 'Obs note', 'Status', 'Follow-up', 'Trouble spots', 'Surrounding', 'Recommendation']];
  [...visits.values()].sort((a, b) => (a.date || '').localeCompare(b.date || '')).forEach(v => {
    const f = fields.get(v.fieldId) || {}, base = [v.date, f.grower, f.farm, f.name, legalFull(f), cropLabel(cropOf(f, yearOf(v.date))), f.acres, v.stage, v.scout, v.stand];
    const tail = [ACT[v.action || 'none'], v.followUp, (v.pins || []).map(p => `${p.n}: ${p.label || ''} (${p.lat}, ${p.lng})`).join('; '), nbSorted(nbList(v).filter(x => x.crop)).map(x => `${x.dir}: ${x.crop}`).join('; '), v.rec];
    ((v.obs || []).length ? v.obs : [{}]).forEach(o => rows.push([...base, o.cat, o.issue, o.sev, o.meas, o.thr ? 'Yes' : '', o.note, ...tail]));
  });
  await shareFile(`Scouting visits ${today()}.csv`, rows.map(r => r.map(q).join(',')).join('\r\n'), 'text/csv');
}
// Everything you'd want back after a disaster (members and access requests are re-created by people signing in).
const lastBackup = () => { try { return localStorage.getItem('fs:lastBackup') || ''; } catch { return ''; } };
const backupDue = () => isBoss() && !DEMO && store?.mode === 'cloud' && (!lastBackup() || daysApart(lastBackup(), today()) > 30);
const BACKUP_COLS = ['growers', 'fields', 'visits', 'notes', 'recs', 'products', 'mixes', 'varieties', 'retailers', 'cropnotes', 'activities', 'plans', 'prices', 'gprices', 'layers'];
async function backup() {
  toast('Preparing backup…'); const photos = {};
  for (const id of new Set([...visits.values()].flatMap(v => v.photos || []))) { const d = await photoData(id); if (d) photos[id] = d; }
  // Scanned notebook pages
  const scans = {}; for (const id of new Set([...notes.values()].flatMap(n => n.scans || []))) { let d = scanCache.get(id); if (!d) { try { d = (await store.get('scans', id))?.data; } catch {} } if (d) scans[id] = d; }
  const all = Object.fromEntries(BACKUP_COLS.map(c => [c, [...MAPS[c].values()]]));
  const n = Object.values(all).reduce((t, l) => t + l.length, 0);
  await shareFile(`HoverView backup ${today()}.json`, JSON.stringify({ app: 'field-scout', version: 2, exported: new Date().toISOString(), ...all, photos, scans }), 'application/json');
  try { localStorage.setItem('fs:lastBackup', today()); } catch {}
  toast(`Backup ready: ${n} records, ${Object.keys(photos).length} photos, ${Object.keys(scans).length} scanned pages`); if (view.name === 'settings') render();
}

/* ---------- Sample data ---------- */
function sample() {
  const t = today(), box = (a, b, w, h) => [[[[a, b], [a, b + h], [a + w, b + h], [a + w, b], [a, b]]]];
  const gr = growerByName('Sample — Hansen Farms'); if (!(gr.farms || []).length) put('growers', { ...gr, farms: ['Home place'], phone: '701-555-0100', notes: 'Sample grower — delete when done.' });
  const mk = (name, crop, g, notes, planted) => { const c = Geo.centroid(g); return { id: uid(), created: today(), name, grower: gr.name, growerId: gr.id, farm: 'Home place', years: { [THIS_YEAR]: { crop, planted: addDays(t, planted) } }, acres: Geo.acres(g).toFixed(1), geom: JSON.stringify(g), lat: c[1].toFixed(6), lng: c[0].toFixed(6), notes }; };
  const A = mk('Section 12 NE', 'sugarbeet', box(-96.7420, 46.2950, 0.01047, 0.00728), 'Beets after wheat. Rhizoctonia history on the east side.', -70);
  const B = mk('Section 13 N½ of NE', 'sunflower', box(-96.7420, 46.2870, 0.01047, 0.00364), 'Sunflowers after soybeans.', -60);
  put('fields', A); put('fields', B);
  put('visits', { id: uid(), growerId: gr.id, fieldId: A.id, date: addDays(t, -8), stage: 'Row closure', scout: 'You', obs: [{ cat: 'Disease', issue: 'Cercospora leaf spot', sev: 'Low', meas: 'Few spots on older leaves', thr: false, note: 'East half' }], pins: [{ n: 1, lat: 46.2987, lng: -96.7326, label: 'Cercospora leaf spot' }], photos: [], action: 'monitor', followUp: addDays(t, -1), rec: 'Early Cercospora on the east side. Keep the fungicide program on schedule and re-scout in a week.' });
  put('visits', { id: uid(), growerId: gr.id, fieldId: B.id, date: addDays(t, -2), stage: 'R5.1', scout: 'You', obs: [{ cat: 'Insect', issue: 'Red sunflower seed weevil', sev: 'High', meas: 'Above threshold on edges', thr: true, note: 'North edge' }], pins: [{ n: 1, lat: 46.2904, lng: -96.7360, label: 'Heaviest weevil counts' }], photos: [], action: 'treat', followUp: addDays(t, 5), rec: 'Seed weevil above the economic threshold at early bloom. Recommend an insecticide application this week.' });
  M.setPref('view', JSON.stringify({ lat: 46.293, lng: -96.737, z: 15 }));
  toast('Sample fields added near Wahpeton — delete them when you’re done'); go({ name: 'map' });
}



/* ---------- Journal: field, farm, variety and general notes (staff only) ---------- */
const NOTE_KINDS = { field: 'Field journal', farm: 'Farm notes', variety: 'Variety notes', meeting: 'Meeting notes', general: 'General notes' };
const noteList = pred => [...notes.values()].filter(pred).sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.updated || '').localeCompare(a.updated || ''));
const watchOuts = fid => noteList(n => n.kind === 'field' && n.fieldId === fid && n.watch);
const varietyKey = (crop, v) => `${crop || ''}|${(v || '').trim().toLowerCase()}`;
function noteContext(n) {
  if (n.kind === 'field') { const f = fields.get(n.fieldId); return f ? `${f.name}${f.grower ? ' · ' + f.grower : ''}` : '(deleted field)'; }
  if (n.kind === 'farm') { const g = growerRecs.get(n.growerId); return `${g?.name || '(deleted grower)'} · ${n.farm || 'Whole operation'}`; }
  if (n.kind === 'variety') return `${cropLabel(n.crop) || 'Crop'} · ${n.variety || ''}${n.rating ? ' · ' + '★'.repeat(n.rating) + '☆'.repeat(5 - n.rating) : ''}`;
  if (n.kind === 'meeting') return [n.meetType, n.title, growerRecs.get(n.growerId)?.name].filter(Boolean).join(' · ') || 'Meeting';
  return n.title || 'General';
}
function noteCard(n, showCtx = true) {
  const long = (n.text || '').length > 420;
  return `<div class="item" style="grid-template-columns:minmax(0,1fr) auto;align-items:start">
    <div>${showCtx ? `<div class="small muted">${esc(NOTE_KINDS[n.kind] || '')} · ${esc(noteContext(n))}</div>` : ''}
      ${n.title && !['general', 'meeting'].includes(n.kind) ? `<b>${esc(n.title)}</b>` : ['general', 'meeting'].includes(n.kind) && showCtx ? '' : n.title ? `<b>${esc(n.title)}</b>` : ''}
      <div style="white-space:pre-wrap;margin-top:2px">${n.watch ? '<b style="color:var(--red)">⚠ Watch-out · </b>' : ''}${esc(long ? n.text.slice(0, 420) + '…' : n.text || '')}</div>
      ${(n.scans || []).length ? `<div class="scanrow">${scanThumbs(n.scans.slice(0, 4))}${n.scans.length > 4 ? `<span class="small muted">+${n.scans.length - 4} more</span>` : ''}</div>` : ''}
      ${(n.follow || []).length ? `<div class="small" style="margin-top:4px">${n.follow.map(u => `<div>${u.done ? '☑' : '☐'} ${esc(u.text)}${u.due ? ` <span class="muted">· ${fmt(u.due)}</span>` : ''}</div>`).join('')}</div>` : ''}
      <div class="small muted" style="margin-top:4px">${n.visitId && visits.has(n.visitId) ? `<a href="#" data-act="report" data-id="${esc(n.visitId)}">From scouting visit</a> · ` : ''}${fmt(n.date)}${n.season ? ' · ' + esc(n.season) + ' season' : ''}${n.by ? ' · ' + esc(n.by) : ''}${(n.tags || []).length ? ' · ' + n.tags.map(t => '#' + esc(t)).join(' ') : ''}</div></div>
    ${isBoss() ? `<button class="btn sm" data-act="editNote" data-id="${esc(n.id)}">Edit</button>` : ''}</div>`;
}
function fieldJournal(f) {
  if (!isBoss()) { const wo = watchOuts(f.id); return wo.length ? `<div class="sec"><h2>Watch-outs</h2><div class="list">${wo.map(n => noteCard(n, false)).join('')}</div></div>` : ''; }
  const all = noteList(n => (n.kind === 'field' && n.fieldId === f.id) || (n.kind === 'meeting' && (n.fieldIds || []).includes(f.id))), wo = all.filter(n => n.watch), rest = all.filter(n => !n.watch);
  const vars = Object.entries(f.years || {}).filter(([, v]) => v?.variety).map(([y, v]) => `${y}: ${cropLabel(v.crop)} ${v.variety}`);
  return `<div class="sec"><div class="row" style="justify-content:space-between;margin-bottom:8px"><h2 style="margin:0">Field journal</h2>${isBoss() ? `<button class="btn sm go" data-act="newNote" data-id="field:${esc(f.id)}">+ Add note</button>` : ''}</div>
    <p class="small muted" style="margin:0 0 8px">Long-term notes on this field across every season. Mark a note as a watch-out to keep it at the top and see it when you scout here.</p>
    <div class="list">${[...wo, ...rest].map(n => noteCard(n, false)).join('') || '<p class="small muted" style="margin:0">No notes yet.</p>'}</div>
    ${vars.length ? `<p class="small" style="margin:10px 0 0"><b>Varieties grown here:</b> ${esc(vars.join(' · '))}</p>` : ''}</div>`;
}
function farmNotesSec(g) {
  if (!isBoss()) return '';
  const ns = noteList(n => (n.kind === 'farm' || (n.kind === 'meeting' && !(n.fieldIds || []).length)) && n.growerId === g.id), farms = ['', ...(g.farms || [])];
  const groups = farms.map(fm => [fm, ns.filter(n => (n.farm || '') === fm)]).filter(([, l]) => l.length);
  return `<div class="sec"><div class="row" style="justify-content:space-between;margin-bottom:8px"><h2 style="margin:0">Farm notes</h2>${isBoss() ? `<button class="btn sm go" data-act="newNote" data-id="farm:${esc(g.id)}">+ Add farm note</button>` : ''}</div>
    <p class="small muted" style="margin:0 0 8px">Setup, monitor and equipment info, and practices specific to ${esc(g.name)}'s farms.</p>
    ${groups.map(([fm, l]) => `<h3 style="font-size:20px;margin:10px 0 6px">${esc(fm || 'Whole operation')}</h3><div class="list">${l.map(n => noteCard(n, false)).join('')}</div>`).join('') || '<p class="small muted" style="margin:0">No farm notes yet.</p>'}</div>`;
}
// Everything known about each variety: notes from every farm and season, plus the fields that grew it.
function varietySummary() {
  const V = new Map();
  const get = (crop, name) => { const k = varietyKey(crop, name); if (!V.has(k)) V.set(k, { crop, name: name.trim(), notes: [], grown: [] }); return V.get(k); };
  fields.forEach(f => Object.entries(f.years || {}).forEach(([y, v]) => { if (v?.variety) get(v.crop, v.variety).grown.push({ y, f }); }));
  notes.forEach(n => { if (n.kind === 'variety' && n.variety) get(n.crop, n.variety).notes.push(n); });
  return [...V.values()].filter(v => !jq || [v.name, cropLabel(v.crop), ...v.notes.map(n => n.text)].join(' ').toLowerCase().includes(jq.toLowerCase()))
    .sort((a, b) => (cropLabel(a.crop) + a.name).localeCompare(cropLabel(b.crop) + b.name));
}
let jtab = 'all', jq = '';
function journalView() {
  if (!isBoss()) { view = { name: 'home' }; return home(); }
  const tabs = [['all', 'All'], ['watch', 'Watch-outs'], ['field', 'Fields'], ['farm', 'Farms'], ['variety', 'Varieties'], ['meeting', 'Meetings'], ['general', 'General']];
  const match = n => !jq || [n.text, n.title, noteContext(n), ...(n.tags || [])].join(' ').toLowerCase().includes(jq.toLowerCase());
  let body;
  if (jtab === 'variety') {
    const vs = varietySummary();
    body = vs.map(v => { const rated = v.notes.filter(n => n.rating), avg = rated.length ? rated.reduce((t, n) => t + n.rating, 0) / rated.length : 0;
      const yrs = [...new Set(v.grown.map(g => g.y))].sort().reverse();
      return `<div class="sec" style="margin-bottom:10px"><div class="row" style="justify-content:space-between"><div><h3 style="font-size:22px">${esc(v.name)}</h3><div class="small muted">${esc(cropLabel(v.crop) || 'Crop not set')}${avg ? ` · ${avg.toFixed(1)} ★ from ${rated.length} rating${rated.length === 1 ? '' : 's'}` : ''}</div></div>
        ${isBoss() ? `<button class="btn sm" data-act="newNote" data-id="variety:${esc(v.crop || '')}:${esc(v.name)}">+ Note</button>` : ''}</div>
        ${yrs.length ? `<p class="small" style="margin:8px 0"><b>Grown:</b> ${yrs.map(y => `${y} — ${v.grown.filter(g => g.y === y).map(g => esc(g.f.name) + (g.f.grower ? ' (' + esc(g.f.grower) + ')' : '')).join(', ')}`).join('<br>')}</p>` : ''}
        <div class="list">${v.notes.map(n => noteCard(n, false)).join('') || '<p class="small muted" style="margin:0">No notes on this variety yet.</p>'}</div></div>`; }).join('')
      || '<div class="empty"><h2>No varieties yet</h2><p class="muted">Varieties show up here from your fields\' crop records and from variety notes.</p></div>';
  } else {
    const l = noteList(n => (jtab === 'all' || (jtab === 'watch' ? n.watch : n.kind === jtab)) && match(n));
    body = `<div class="list">${l.map(n => noteCard(n)).join('') || '<div class="empty"><h2>Nothing here yet</h2><p class="muted">Add a note with the buttons above, or from a field or grower page.</p></div>'}</div>`;
  }
  return `<div class="title"><h2>Journal</h2>${isBoss() ? `<div class="row"><button class="btn sm go" data-act="newNote" data-id="meeting:">+ Meeting notes</button><button class="btn sm go" data-act="newNote" data-id="field:">+ Field note</button><button class="btn sm go" data-act="newNote" data-id="farm:">+ Farm note</button><button class="btn sm go" data-act="newNote" data-id="variety::">+ Variety note</button><button class="btn sm go" data-act="newNote" data-id="general:">+ General note</button></div>` : '<p class="muted" style="margin:0">Read only</p>'}</div>
  <div class="row" style="margin-bottom:12px">${tabs.map(([k, l]) => `<button class="btn sm ${jtab === k ? 'on' : ''}" data-act="jTab" data-id="${k}">${l}</button>`).join('')}<input id="jq" type="search" placeholder="Search notes" value="${esc(jq)}" style="flex:1 1 200px" aria-label="Search notes"></div>
  ${body}`;
}
function noteForm() {
  const n = view.id ? notes.get(view.id) : { season, ...(view.pre || {}), kind: view.kind };
  if (!n || !isBoss()) return journalView();
  const fkey = view.id || 'new:' + (view.nid || (view.nid = uid()));
  if (!nform || nform.key !== fkey) nform = { key: fkey, id: view.id || view.nid, scans: [...(n.scans || [])], follow: JSON.parse(JSON.stringify(n.follow || [])) };
  queueMicrotask(fillScans);
  const k = n.kind, fl = [...fields.values()].filter(f => isCurrent(f) || f.id === n.fieldId).sort((a, b) => ((a.grower || '') + a.name).localeCompare((b.grower || '') + b.name));
  const gl = growerList(), gsel = growerRecs.get(n.growerId) || gl[0];
  const allVars = [...new Set([...fields.values()].flatMap(f => Object.values(f.years || {}).map(v => v?.variety)).concat([...notes.values()].map(x => x.variety)).filter(Boolean))].sort();
  const seasonOpts = [...new Set([...seasons(), ...(n.season ? [n.season] : [])])].sort().reverse();
  const row = (label, html) => `<div><label>${label}</label>${html}</div>`;
  let ctx = '';
  if (k === 'field') ctx = row('Field', `<select id="n_field">${fl.map(f => `<option value="${esc(f.id)}" ${f.id === n.fieldId ? 'selected' : ''}>${esc(f.name)}${f.grower ? ' — ' + esc(f.grower) : ''}</option>`).join('')}</select>`)
    + `<div><label>&nbsp;</label><label style="display:flex;gap:8px;align-items:center;min-height:44px;color:inherit;font-weight:500"><input type="checkbox" id="n_watch" ${n.watch ? 'checked' : ''}> Watch-out (keep at the top; shows when scouting this field)</label></div>`;
  if (k === 'farm') ctx = row('Grower', `<select id="n_grower">${gl.map(g => `<option value="${esc(g.id)}" ${g.id === gsel?.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select>`)
    + row('Farm', `<input id="n_farm" list="nfarms" value="${esc(n.farm || '')}" placeholder="Leave blank for the whole operation"><datalist id="nfarms">${(gsel?.farms || []).map(x => `<option value="${esc(x)}">`).join('')}</datalist>`)
    + row('Topic (optional)', `<input id="n_title" value="${esc(n.title || '')}" placeholder="e.g. Monitor setup, Tile, Tank mix practice">`);
  if (k === 'variety') ctx = row('Crop', `<select id="n_crop"><option value="">—</option>${Object.entries(CROPS).map(([c, x]) => `<option value="${c}" ${c === n.crop ? 'selected' : ''}>${x.label}</option>`).join('')}</select>`)
    + row('Variety / hybrid', `<input id="n_variety" list="nvars" value="${esc(n.variety || '')}" required><datalist id="nvars">${allVars.map(x => `<option value="${esc(x)}">`).join('')}</datalist>`)
    + row('Rating (optional)', `<select id="n_rating"><option value="">—</option>${[5, 4, 3, 2, 1].map(r => `<option value="${r}" ${+n.rating === r ? 'selected' : ''}>${'★'.repeat(r)}${'☆'.repeat(5 - r)}</option>`).join('')}</select>`);
  if (k === 'meeting') { const mg = growerRecs.get(n.growerId), mf = mg ? growerFields(mg.id).filter(isCurrent) : [];
    ctx = row('Kind of meeting', `<select id="n_meet">${MEET.map(m => `<option ${m === (n.meetType || '') ? 'selected' : ''}>${m}</option>`).join('')}</select>`)
    + row('Title', `<input id="n_title" value="${esc(n.title || '')}" placeholder="e.g. NDSU Crop Management Workshop, Olson planning meeting">`)
    + row('With / presenter', `<input id="n_with" value="${esc(n.with || '')}" placeholder="e.g. Mike Olsen (CHS), Dr. Ikley">`)
    + row('Grower (optional)', `<select id="n_mgrower"><option value="">— None —</option>${gl.map(g => `<option value="${esc(g.id)}" ${g.id === n.growerId ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select>`)
    + (mf.length ? `<div style="grid-column:1/-1"><label>Fields it's about (shows in their field journals)</label><div class="row">${mf.map(f => `<label class="chk" style="display:flex;gap:6px;align-items:center;margin:0 12px 0 0;color:inherit;font-weight:500"><input type="checkbox" class="n-mf" value="${esc(f.id)}" ${(n.fieldIds || []).includes(f.id) ? 'checked' : ''}> ${esc(f.name)}</label>`).join('')}</div></div>` : ''); }
  if (k === 'general') ctx = row('Title', `<input id="n_title" value="${esc(n.title || '')}" required placeholder="e.g. What I learned about late-season Cercospora">`)
    + row('Tags (separate with commas)', `<input id="n_tags" value="${esc((n.tags || []).join(', '))}" placeholder="e.g. fungicide, sugar beet">`);
  if (k === 'farm' && !gl.length) return `<div class="empty"><h2>Add a grower first</h2><p class="muted">Farm notes belong to a grower.</p><button class="btn go" data-act="newGrower">+ Add grower</button></div>`;
  if (k === 'field' && !fl.length) return `<div class="empty"><h2>Add a field first</h2></div>`;
  return `<div class="title"><h2>${view.id ? 'Edit' : 'New'} ${esc((NOTE_KINDS[k] || 'note').replace(/s$/, '').replace('journal', 'note').toLowerCase())}</h2></div>
  <form id="nform" class="sec"><div class="grid">${ctx}${row('Season', `<select id="n_season"><option value="">Not tied to a season</option>${seasonOpts.map(y => `<option ${y === n.season ? 'selected' : ''}>${y}</option>`).join('')}</select>`)}${row('Date', `<input id="n_date" type="date" value="${esc(n.date || today())}">`)}</div>
  <div style="margin-top:12px"><label for="n_text">Note</label><textarea id="n_text" style="min-height:160px">${esc(n.text || '')}</textarea>
    <p class="small muted" style="margin:4px 0 0">On iPad you can write here with Apple Pencil (Scribble turns it into text).</p></div>
  <div style="margin-top:12px"><label>Scanned pages</label><div id="scanThumbs" class="scanrow">${scanThumbs(nform.scans, true)}</div>
    <div class="row" style="margin-top:6px">${fileBtn('nscan', '📷 Scan pages', 'btn sm', 'multiple accept="image/*,application/pdf,.pdf"')}<span id="scanmsg" class="small muted"></span></div>
    <p class="small muted" style="margin:4px 0 0">Take a photo of the page, or in the picker choose <b>Choose Files → ⋯ → Scan Documents</b> for the iPad's own scanner (it crops and straightens; PDFs of several pages work). To copy the words into the note, press and hold the writing in a page and use Live Text: <b>Select All → Copy</b>, then paste above.</p></div>
  <div style="margin-top:12px"><label>Follow-ups</label><div id="fuList">${nform.follow.map(fuRow).join('')}</div><button type="button" class="btn sm" data-act="fuAdd">+ Follow up on something</button>
    <p class="small muted" style="margin:4px 0 0">Open follow-ups show on the Follow-ups page until you tick them done.</p></div>
  <div class="row" style="margin-top:14px"><button class="btn go" type="submit">Save note</button><button class="btn" type="button" data-act="noteBack">Cancel</button>
  ${view.id ? `<button class="btn warn" type="button" data-act="delNote" data-id="${esc(view.id)}" style="margin-left:auto">${armed === 'n' + view.id ? 'Tap again to delete' : 'Delete note'}</button>` : ''}</div></form>`;
}
function saveNote() {
  const v = id => document.getElementById(id)?.value.trim() ?? '';
  const base = view.id ? notes.get(view.id) : { id: nform?.id || uid(), kind: view.kind, ...(view.pre?.visitId ? { visitId: view.pre.visitId } : {}), created: new Date().toISOString(), by: localStorage.getItem('fs:scout') || user?.email || '' };
  const o = { ...base, text: v('n_text'), season: v('n_season'), date: v('n_date') || today(), updated: new Date().toISOString() };
  o.scans = [...(nform?.scans || [])]; o.follow = readFu();
  if (o.kind === 'meeting') { o.meetType = v('n_meet'); o.title = v('n_title'); o.with = v('n_with'); o.growerId = v('n_mgrower'); o.fieldIds = [...document.querySelectorAll('.n-mf:checked')].map(c => c.value); }
  if (!o.text && !o.scans.length && !o.follow.length) { toast('Write the note, scan a page or add a follow-up first'); return; }
  if (o.kind === 'field') { o.fieldId = v('n_field'); o.watch = !!document.getElementById('n_watch')?.checked; o.growerId = fields.get(o.fieldId)?.growerId || ''; }
  if (o.kind === 'farm') { o.growerId = v('n_grower'); o.farm = v('n_farm'); o.title = v('n_title'); const g = growerRecs.get(o.growerId); if (g && o.farm && !(g.farms || []).includes(o.farm)) put('growers', { ...g, farms: [...(g.farms || []), o.farm] }); }
  if (o.kind === 'variety') { o.crop = v('n_crop'); o.variety = v('n_variety'); o.rating = +v('n_rating') || 0; if (!o.variety) { toast('Name the variety'); return; } }
  if (o.kind === 'general') { o.title = v('n_title'); o.tags = v('n_tags').split(',').map(t => t.trim().replace(/^#/, '')).filter(Boolean); if (!o.title) { toast('Give the note a title'); return; } }
  put('notes', o); toast('Note saved'); go(view.from || { name: 'journal' });
}

/* ---------- Growers ---------- */
function growersView() {
  const all = growerList(), gl = all.filter(g => !g.inactive), past = all.filter(g => g.inactive);
  const sum = g => { const fs = growerFields(g.id); const ac = Math.round(fs.reduce((t, f) => t + (+f.acres || 0), 0)); const crops = {}; fs.forEach(f => { const c = cropLabel(cropOf(f)); if (c) crops[c] = (crops[c] || 0) + (+f.acres || 0); }); return { n: fs.length, ac, crops: Object.entries(crops).sort((a, b) => b[1] - a[1]).map(([c, a]) => `${c} ${Math.round(a)} ac`).join(' · ') }; };
  const portal = gid => [...members.values()].filter(m => m.role === 'grower' && m.growerId === gid).length;
  return `<div class="title"><h2>Growers</h2><div class="row">${seasonSel('fy')}${isBoss() ? '<button class="btn" data-act="billing">Activity log</button>' : ''}<button class="btn" data-act="retailersPage">Retailers</button><button class="btn go" data-act="newGrower">+ Add grower</button></div></div>
  <div class="list">${gl.map(g => { const x = sum(g), pa = portal(g.id); return `<button class="item" data-act="grower" data-id="${esc(g.id)}"><div><h3>${esc(g.name)}</h3>
    <div class="small muted">${x.n} field${x.n === 1 ? '' : 's'} · ${x.ac.toLocaleString()} ac${(g.farms || []).length ? ' · ' + esc(g.farms.join(', ')) : ''}</div>
    ${x.crops ? `<div class="small">${season}: ${esc(x.crops)}</div>` : ''}</div>${pa ? `<span class="pill p-none">HCC Connect · ${pa}</span>` : ''}</button>`; }).join('') || '<div class="empty"><h2>No current growers</h2><p class="muted">Add a grower, or give a field a grower name and a record is made for you.</p></div>'}</div>
  ${past.length ? `<h2 style="font-size:26px;margin:24px 0 10px">Past growers · ${past.length}</h2><p class="small muted" style="margin-top:0">Kept on file with all their fields and visits, but off the map and field lists.</p><div class="list">${past.map(g => `<button class="item" data-act="grower" data-id="${esc(g.id)}"><div><h3>${esc(g.name)}</h3><div class="small muted">${growerFields(g.id).length} fields${g.lastSeason ? ' · last season ' + esc(g.lastSeason) : ''}</div></div><span class="pill p-new">Past</span></button>`).join('')}</div>` : ''}`;
}
function growerView() {
  const g = growerRecs.get(view.id); if (!g) return growersView();
  const fs = growerFields(g.id).filter(f => activeIn(f)), ac = Math.round(fs.reduce((t, f) => t + (+f.acres || 0), 0));
  const acc = [...members.values()].filter(m => m.role === 'grower' && m.growerId === g.id);
  after = () => {
    const el = document.getElementById('gmap'); if (!el) return;
    const m = M.makeMap(el); maps.push(m); const b = [];
    fs.forEach(f => { const p = geomOf(f), col = ACOL[statusOf(f.id)]; let sh;
      if (p.length) { sh = L.polygon(M.toLL(p), { color: col === ACOL.new ? '#fff' : col, weight: 3, fillColor: col, fillOpacity: .18 }); b.push(...M.toLL(p).flat(2)); }
      else { const c = locOf(f); if (!c) return; sh = L.circleMarker([c.lat, c.lng], { radius: 9, color: '#fff', weight: 3, fillColor: col, fillOpacity: 1 }); b.push([c.lat, c.lng]); }
      sh.bindTooltip(esc(f.name), { permanent: true, direction: 'center', className: 'flabel' }).on('click', () => go({ name: 'field', id: f.id })).addTo(m); });
    b.length > 1 ? m.fitBounds(b, { padding: [24, 24], maxZoom: 17 }) : m.setView(b[0] || [CFG.startView.lat, CFG.startView.lng], b.length ? 15 : CFG.startView.zoom);
  };
  const tel = (g.phone || '').replace(/[^\d+]/g, '');
  return `<div class="row" style="margin-bottom:10px"><button class="btn sm" data-act="growers">← Growers</button></div>
  ${g.inactive ? `<div class="banner">Past grower${g.lastSeason ? ' (last season ' + esc(g.lastSeason) + ')' : ''}: kept on file, but off the map and field lists. ${[...members.values()].some(m => m.role === 'grower' && m.growerId === g.id) ? 'They can still sign in to HCC Connect; remove their access below if you want that to stop.' : ''} Edit the grower to bring them back.</div>` : ''}
  <div class="title"><div><h2>${esc(g.name)}</h2><p class="muted" style="margin:4px 0 0">${fs.length} field${fs.length === 1 ? '' : 's'} · ${ac.toLocaleString()} ac${(g.farms || []).length ? ' · ' + esc(g.farms.join(', ')) : ''}</p></div>
    <div class="row">${seasonSel('fy')}<button class="btn" data-act="editGrower" data-id="${esc(g.id)}">Edit grower</button></div></div>
  <div class="sec"><dl class="facts">
    <div><dt>Phone</dt><dd>${g.phone ? `<a href="tel:${esc(tel)}">${esc(g.phone)}</a>` : '—'}</dd></div>
    <div><dt>Email</dt><dd>${g.email ? `<a href="mailto:${esc(g.email)}">${esc(g.email)}</a>` : '—'}</dd></div>
    <div><dt>Address</dt><dd>${addrHtml(addrOf(g)) || '—'}</dd></div>
  </dl>${g.notes ? `<p style="margin:12px 0 0;white-space:pre-wrap">${esc(g.notes)}</p>` : ''}</div>
  ${fs.length ? '<div class="sec"><div class="row" style="justify-content:space-between"><h2>Fields</h2>' + (isBoss() && fs.length > 1 ? `<button class="btn sm" data-act="combine" data-id="${esc(g.id)}">Combine fields…</button>` : '') + '</div><div id="gmap" class="lmap" style="margin-bottom:12px"></div><div class="list">' + fs.map(fieldRow).join('') + '</div></div>' : `<div class="sec"><h2>Fields</h2><p class="muted" style="margin:0">No fields yet. Pick ${esc(g.name)} as the grower when you add or edit a field.</p></div>`}
  ${farmDetailsSec(g)}
  ${gpSec(g)}
  ${farmNotesSec(g)}
  ${me.role === 'owner' && store.mode === 'cloud' ? `<div class="sec"><h2>HCC Connect access</h2><p class="small" style="margin-top:0">People added here sign in to HCC Connect and see ${esc(g.name)}'s fields only.</p>
    <div class="list">${acc.map(m => `<div class="item"><div>${esc(m.id)}</div><button class="btn sm warn" data-act="rmMember" data-id="${esc(m.id)}">${armed === 'm' + m.id ? 'Tap again' : 'Remove'}</button></div>`).join('') || '<p class="small muted">No one yet.</p>'}</div>
    <form id="mform" class="row" style="margin-top:10px"><input id="m_email" type="email" placeholder="${esc(g.email || 'grower@example.com')}" value="${esc(acc.length ? '' : g.email || '')}" style="flex:1 1 240px" aria-label="Email to give access"><input type="hidden" id="m_role" value="grower"><input type="hidden" id="m_gid" value="${esc(g.id)}"><button class="btn go" type="submit">Give access</button></form></div>` : ''}`;
}
function growerForm() {
  const g = view.id ? growerRecs.get(view.id) : {};
  const inp = (k, l, t = 'text', x = '') => `<div><label for="g_${k}">${l}</label><input id="g_${k}" type="${t}" value="${esc(k === 'farms' ? (g.farms || []).join(', ') : g[k] || '')}" ${x}></div>`;
  const nf = view.id ? growerFields(view.id).length : 0;
  return `<div class="title"><h2>${view.id ? 'Edit grower' : 'New grower'}</h2></div>
  <form id="gform" class="sec"><div class="grid">
    ${inp('name', 'Grower or operation name', 'text', 'required')}${inp('phone', 'Phone', 'tel')}${inp('email', 'Email', 'email')}${inp('farms', 'Farms (separate with commas)')}
    ${addrInputs(addrOf(g), 'g_a_')}
  </div>
  <label style="display:flex;gap:8px;align-items:center;margin-top:12px;color:inherit;font-weight:500"><input type="checkbox" id="g_current" ${g.inactive ? '' : 'checked'}> Current client (untick for a past grower: everything stays on file, but their fields leave the map and lists)</label>
  <div style="margin-top:12px"><label for="g_notes">Notes</label><textarea id="g_notes">${esc(g.notes || '')}</textarea></div>
  <div class="row" style="margin-top:14px"><button class="btn go" type="submit">Save grower</button><button class="btn" type="button" data-act="${view.id ? 'grower' : 'growers'}" data-id="${esc(view.id || '')}">Cancel</button>
  ${view.id ? (nf ? `<span class="small muted" style="margin-left:auto">${nf} field${nf === 1 ? '' : 's'} still belong to this grower, so it can't be deleted.</span>` : `<button class="btn warn" type="button" data-act="delGrower" data-id="${esc(view.id)}" style="margin-left:auto">${armed === 'g' + view.id ? 'Tap again to delete' : 'Delete grower'}</button>`) : ''}</div></form>`;
}
function saveGrower() {
  const v = k => document.getElementById('g_' + k).value.trim();
  const base = view.id ? growerRecs.get(view.id) : { id: uid(), created: today() };
  const o = { ...base, name: v('name'), phone: v('phone'), email: v('email').toLowerCase(), address: readAddr(k => v('a_' + k)) || '', farms: v('farms').split(',').map(x => x.trim()).filter(Boolean), notes: v('notes') };
  if (!o.name) { toast('Give the grower a name'); return; }
  if (!document.getElementById('g_current').checked) { if (!o.inactive) o.lastSeason = season; o.inactive = true; } else { delete o.inactive; delete o.lastSeason; }
  const clash = [...growerRecs.values()].find(x => x.id !== o.id && (x.name || '').toLowerCase() === o.name.toLowerCase());
  if (clash) { toast('There is already a grower with that name'); return; }
  put('growers', o);
  if (base.name && base.name !== o.name) growerFields(o.id).forEach(f => put('fields', { ...f, grower: o.name }));
  toast('Grower saved'); go({ name: 'grower', id: o.id });
}

/* ---------- one-time tidy-up of older records ----------
   Gives every field a grower record and a crop-year entry, and every visit its grower,
   so growers' HCC Connect access works. Runs once the server copy has loaded. */
let migrated = false;
function migrate() {
  if (migrated || !isBoss() || !['fields', 'visits', 'growers'].every(c => loaded[c] && fromServer[c])) return;
  migrated = true;
  setTimeout(fillLegal, 3000);
  fields.forEach(f => {
    const o = { ...f }; let ch = false;
    if (!o.growerId && o.grower) { const g = growerByName(o.grower); o.growerId = g.id; o.grower = g.name; ch = true; }
    if (!o.years && (o.crop || o.variety || o.planted)) { o.years = { [legacyYear(o)]: { crop: o.crop || '', variety: o.variety || '', planted: o.planted || '' } }; ch = true; }
    if (o.years && ('crop' in o || 'variety' in o || 'planted' in o)) { delete o.crop; delete o.variety; delete o.planted; ch = true; }
    if (ch) put('fields', o);
  });
  if (isBoss()) visits.forEach(v => { const gid = fields.get(v.fieldId)?.growerId || ''; if ((v.growerId || '') !== gid) put('visits', { ...v, growerId: gid }); });
}

/* ---------- events ---------- */
const acts = {
  map: () => go({ name: 'map' }), home: () => go({ name: 'home' }), follow: () => go({ name: 'follow' }), settings: () => go({ name: 'settings' }), bulk: () => go({ name: 'bulk' }),
  field: id => go({ name: 'field', id }), newField: () => go({ name: 'fieldForm' }), editField: id => go({ name: 'fieldForm', id }),
  newVisit: id => go({ name: 'visitForm', id: id || (view.name === 'field' ? view.id : '') }),
  editVisit: id => go({ name: 'visitForm', vid: id }), report: id => go({ name: 'report', id }),
  back: () => go(view.id ? { name: 'field', id: view.id } : { name: 'map' }),
  authMode: m => { view.auth = m; render(); },
  verified: async () => { const ok = await store.refresh().catch(() => false); if (!ok) { toast('Not verified yet — open the link in the email first'); return; } user = { ...user, verified: true }; await whoAmI(); subscribeAll(); render(); },
  resend: async () => { try { await store.resend(); toast('Verification email sent'); } catch { toast('Wait a minute before sending another'); } },
  signOut: async () => { await store.signOut(); location.reload(); },
  retry: () => location.reload(),
  syncNow: async (_, b) => { b.textContent = 'Checking…'; const t = new Promise(r => setTimeout(() => r('timeout'), 8000)); const r = await Promise.race([store.pending().then(() => 'ok'), t]); b.textContent = 'Check sync'; toast(r === 'ok' ? 'Everything is synced' : 'Still waiting for signal — your changes are safe on this device'); },
  /* map */
  mRecolor: key => {
    const f = [...fields.values()].find(x => fieldColor(x).key === key), g = f && growerRecs.get(f.growerId); if (!g || !isBoss()) return;
    // Next palette color that no other farm (or grower) is using, if there is one.
    const cur = fieldColor(f).col, taken = new Set([...fields.values()].filter(x => isCurrent(x) && fieldColor(x).key !== key).map(x => fieldColor(x).col));
    const order = PALETTE.map((_, i) => PALETTE[(PALETTE.indexOf(cur) + 1 + i) % PALETTE.length]), next = order.find(c => !taken.has(c) && c !== cur) || order[0];
    if (key.startsWith('f:')) put('growers', { ...g, farmColors: { ...(g.farmColors || {}), [f.farm || '']: next } }); else put('growers', { ...g, color: next });
    drawFieldLayer();
  },
  mSpots: () => { mapState.spots = !mapState.spots; document.querySelector('[data-act=mSpots]')?.classList.toggle('on', mapState.spots); drawFieldLayer(); },
  mPlss: () => { M.setPlss(!M.plssOn()); maps.forEach(m => M.setLayer(m, m._fsKind)); document.querySelector('[data-act=mPlss]')?.classList.toggle('on', M.plssOn()); if (M.plssOn()) toast('Counties show when zoomed out, townships as you zoom in, and section numbers up close'); },
  mFit: () => { const b = fitBounds(); if (b && big) big.fitBounds(b, { padding: [30, 30] }); },
  mLocate: async () => {
    if (M.gps.id != null) { M.gps.stop(); mapState.locate = false; document.getElementById('m_loc')?.classList.remove('on'); return; }
    M.gps.start(); mapState.locate = true; document.getElementById('m_loc')?.classList.add('on');
    try { const p = await M.gps.once(); big?.setView([p.lat, p.lng], Math.max(big.getZoom(), 16)); } catch (e) { toast(M.gpsError(e)); }
  },
  splitField: id => { const f = fields.get(id); if (!f) return; mapState.split = { parent: id, year: season }; mapState.drove = false; mapState.draw = 'new'; mapState.panel = null; const c = locOf(f); if (c) M.setPref('view', JSON.stringify({ lat: c.lat, lng: c.lng, z: 16 })); toast(`Trace one part of ${f.name}, then Save`); go({ name: 'map' }); },
  unsplit: id => { if (armed !== 'us' + id) { armed = 'us' + id; render(); return; } armed = null; const f = fields.get(id), parts = partsOf(f), used = parts.filter(p => [...visits.values()].some(v => v.fieldId === p.id) || [...recs.values()].some(r => (r.fieldIds || []).includes(p.id)));
    if (used.length) { toast(`${used.map(p => p.name).join(', ')} already ${used.length === 1 ? 'has' : 'have'} reports. Remove those first, or keep the split.`); render(); return; }
    parts.forEach(p => del('fields', p.id)); const years = { ...f.years, [season]: { ...(f.years?.[season] || {}) } }; delete years[season].split; put('fields', { ...f, years }); toast('Split removed'); render(); },
  combine: gid => go({ name: 'combineForm', gid }),
  endCombine: id => { if (armed !== 'ec' + id) { armed = 'ec' + id; render(); return; } armed = null; const c = fields.get(id); put('fields', { ...c, untilYear: season }); (c.memberIds || []).forEach(m => { const f = fields.get(m); if (f?.mergedInto?.id === id) put('fields', { ...f, mergedInto: { ...f.mergedInto, until: season } }); }); toast(`Combined through ${season}; the fields go back to separate after that`); render(); },
  mNewField: () => { mapState.split = null; mapState.drove = false; mapState.draw = 'new'; mapState.panel = null; if (view.name === 'map') render(); else go({ name: 'map' }); },
  drawField: id => { mapState.drove = false; mapState.draw = id; view = { name: 'map' }; render(); },
  mOffline: () => { if (!big) return; mapState.saving = { opts: offlineOptions() }; drawPanel(); },
  offGo: async i => {
    const s = mapState.saving, o = s.opts[+i]; if (!o.urls.length) { toast('Zoom in closer first'); return; }
    if (o.urls.length > 60000) { toast('That is too much imagery at once — filter to one grower or zoom in'); return; }
    s.total = o.urls.length; s.n = 0; s.fail = 0; s.running = true; s.ctl = new AbortController(); drawPanel();
    let last = 0;
    try { await M.prefetch(o.urls, (n, fail) => { s.n = n; s.fail = fail; if (Date.now() - last > 300) { last = Date.now(); drawPanel(); } }, s.ctl.signal); } catch (e) { toast(e.message); }
    s.running = false; s.done = true; drawPanel(); toast('Imagery saved for offline use');
  },
  offStop: () => mapState.saving?.ctl?.abort(),
  offClose: () => { mapState.saving?.ctl?.abort(); mapState.saving = null; drawPanel(); },
  dUndo: () => { tool.undo(); drawPanel(); }, dClear: () => { tool.clear(); drawPanel(); },
  dPart: () => { tool.newRing('part'); toast('New part — tap its corners on the map'); }, dHole: () => { tool.newRing('hole'); toast('Cut-out — tap around the area that isn\'t farmed'); },
  dRing: i => tool.select(+i), dRingDel: i => { if (armed !== 'R' + i) { armed = 'R' + i; const b = document.querySelector(`[data-act=dRingDel][data-id="${i}"]`); if (b) b.textContent = 'Tap again'; return; } armed = null; tool.remove(+i); },
  dGps: async () => { M.gps.start(); mapState.locate = true; document.getElementById('m_loc')?.classList.add('on'); try { const p = await M.gps.once(); tool.addPoint([p.lng, p.lat]); drawPanel(); big.panTo([p.lat, p.lng]); toast(`Point added (±${Math.round(p.acc)} m)`); } catch (e) { toast(M.gpsError(e)); } },
  dRec: async () => { M.gps.start(); mapState.locate = true; document.getElementById('m_loc')?.classList.add('on'); try { await M.gps.once(); tool.startRec(); mapState.drove = true; drawPanel(); toast('Recording — drive the field edge. Keep this screen open.'); } catch (e) { toast(M.gpsError(e)); } },
  dRecStop: () => { tool.stopRec(); drawPanel(); },
  dCancel: () => { const d = mapState.draw; mapState.draw = null; if (d && d !== 'new' && fields.has(d)) go({ name: 'field', id: d }); else render(); },
  dSave: () => {
    const { polys, orphans } = tool.build(); if (!polys.length) { toast('Add at least 3 corners'); return; }
    if (orphans) toast(`${orphans} cut-out${orphans > 1 ? 's were' : ' was'} outside the field and left off`);
    const d = mapState.draw, drove = mapState.drove; mapState.draw = null; mapState.drove = false;
    if (d === 'new' && mapState.split) { const sp = mapState.split, p = fields.get(sp.parent); mapState.split = null;
      if (p) { const ce = Geo.centroid(polys), n = partsOf(p, sp.year).length + 1, ch = { id: uid(), created: today(), name: `${p.name} – part ${n}`, grower: p.grower, growerId: p.growerId, farm: p.farm || '', parentId: p.id, onlyYear: sp.year,
          ...(p.legal ? { legal: p.legal } : {}), ...(p.legalText ? { legalText: p.legalText } : {}), ...(p.details ? { details: p.details } : {}), geom: JSON.stringify(polys), acres: Geo.acres(polys).toFixed(1), lat: ce[1].toFixed(6), lng: ce[0].toFixed(6), years: { [sp.year]: { crop: '' } } };
        put('fields', ch); put('fields', { ...p, years: { ...(p.years || {}), [sp.year]: { ...(p.years?.[sp.year] || {}), split: [...(p.years?.[sp.year]?.split || []), ch.id] } } });
        toast('Part saved. Name it and set its crop.'); go({ name: 'fieldForm', id: ch.id }); return; } }
    if (d === 'new') go({ name: 'fieldForm', geom: polys, drove });
    else { setBoundary(d, polys); if (drove) markDriven(d); go({ name: 'field', id: d }); }
  },
  /* visit */
  addObs: () => { readVisit(); draft.obs.push({ cat: 'Insect', sev: 'None' }); const crop = (cropOf(fields.get(draft.fieldId), yearOf(draft.date)) || 'other'); document.getElementById('obsList').insertAdjacentHTML('beforeend', obsRow(draft.obs.at(-1), draft.obs.length - 1, crop)); },
  rmObs: i => { readVisit(); draft.obs.splice(+i, 1); render(); },
  nbAdd: k => addNb(k), nbDel: id => { readNb(); draft.nb = draft.nb.filter(x => x.id !== id); drawNbMarkers(); nbRows(); },
  rmPin: n => { readPins(); draft.pins = draft.pins.filter(p => p.n !== +n); drawPins(); },
  pinHere: async (_, b) => { b.textContent = 'Getting GPS fix…'; try { const p = await M.gps.once(); addPin(p.lat, p.lng, '', p.acc); vmap?.setView([p.lat, p.lng], Math.max(vmap.getZoom(), 17)); toast(`Spot pinned (±${Math.round(p.acc)} m)`); } catch (e) { toast(M.gpsError(e)); } b.textContent = "📍 Pin where I'm standing"; },
  rmPhoto: (id, b) => { draft.photos = draft.photos.filter(p => p !== id); b.closest('figure').remove(); store.delPhoto(id); },
  fu: n => { const d = document.getElementById('v_date').value || today(); document.getElementById('v_follow').value = addDays(d, +n); },
  /* field */
  pickBoundary: i => { setBoundary(view.id, pending.filter(f => f.area)[+i].area); render(); },
  cancelPick: () => { pending = null; render(); },
  rmBoundary: id => { if (armed !== 'b' + id) { armed = 'b' + id; render(); return; } const f = { ...fields.get(id) }; delete f.geom; put('fields', f); armed = null; render(); toast('Boundary removed'); },
  dlBoundary: id => { const f = fields.get(id); shareFile(`${safe(f.name)} boundary.geojson`, JSON.stringify(Geo.toGeoJSON(geomOf(f), { name: f.name, grower: f.grower || '', farm: f.farm || '', acres: f.acres || '' })), 'application/geo+json'); },
  delField: id => { if (armed !== 'f' + id) { armed = 'f' + id; render(); return; } fieldVisits(id).forEach(v => { (v.photos || []).forEach(p => store.delPhoto(p)); del('visits', v.id); }); del('fields', id); toast('Field deleted'); go({ name: 'home' }); },
  delVisit: id => { if (!isBoss() && visits.get(id)?.shared) { toast('Only the owner can delete a report that was sent to the grower'); return; } if (armed !== 'v' + id) { armed = 'v' + id; render(); return; } const v = visits.get(id); (v?.photos || []).forEach(p => store.delPhoto(p)); del('visits', id); toast('Visit deleted'); go(fields.has(v?.fieldId) ? { name: 'field', id: v.fieldId } : { name: 'home' }); },
  done: id => { put('visits', { ...visits.get(id), followDone: true }); toast('Follow-up cleared'); render(); },
  copy: async id => { try { await navigator.clipboard.writeText(reportText(visits.get(id))); toast('Report copied — paste into a text or email'); } catch { toast('Copy was blocked'); } },
  shareRep: id => shareReport(id),
  sendRep: id => { const v = visits.get(id); if (!v || !isBoss()) return; const o = sentVersion(v); put('visits', o); toast(`Sent to ${growerRecs.get(o.growerId)?.name || 'the grower'}`); render(); },
  batchStart: () => { batch = new Set(); render(); },
  batchStop: () => { batch = null; render(); },
  batchNone: () => { batch = new Set(); render(); },
  batchAll: () => { document.querySelectorAll('.bpick').forEach(c => batch.add(c.dataset.id)); render(); },
  batchSend: () => { if (!batch?.size || !isBoss()) return; const gs = new Set(); let n = 0;
    batch.forEach(id => { const v = visits.get(id); if (!v || !canSend(v)) return; const o = sentVersion(v); put('visits', o); gs.add(o.growerId); n++; });
    batch = null; render(); toast(`Sent ${n} report${n === 1 ? '' : 's'} to ${gs.size} grower${gs.size === 1 ? '' : 's'}`); },
  approveOnly: id => { const v = visits.get(id); if (!v) return; put('visits', { ...v, review: 'approved', approvedAt: new Date().toISOString() }); toast('Approved — not sent to the grower'); render(); },
  unshareRep: id => { if (armed !== 'u' + id) { armed = 'u' + id; render(); return; } armed = null; const v = visits.get(id); put('visits', { ...v, shared: false }); toast('The grower no longer sees this report'); render(); },
  rmMember: id => { if (armed !== 'm' + id) { armed = 'm' + id; render(); return; } del('members', id); armed = null; render(); },
  clearTiles: async () => { if (armed !== 'tiles') { armed = 'tiles'; render(); return; } await M.clearTiles(); armed = null; render(); toast('Saved imagery deleted'); },
  printRep: async () => { await Promise.all([...document.querySelectorAll('.rep img[data-photo]')].map(async i => { if (!i.src) { const d = await photoData(i.dataset.photo); if (d) i.src = d; } }));
    // Wait (up to 8 s) for the aerial picture behind the printed map.
    const aerial = [...document.querySelectorAll('.rep .mapimg img')].filter(i => !i.complete); if (aerial.length) { toast('Getting the aerial map…'); await Promise.race([Promise.all(aerial.map(i => new Promise(r => { i.addEventListener('load', r, { once: true }); i.addEventListener('error', () => setTimeout(r, 2500), { once: true }); }))), new Promise(r => setTimeout(r, 8000))]); }
    window.print(); },
  approveReq: id => { const r = requests.get(id), sel = document.querySelector(`.rq-type[data-id="${CSS.escape(id)}"]`); if (!r || !sel) return;
    const m = memberFrom(id, sel.value, { added: today(), by: user.email, name: r.name || '' }); put('members', m); del('requests', id); render();
    toast(`${r.name || id} approved as ${m.role === 'grower' ? 'grower (' + m.growerName + ')' : 'scout'} — they can tap Check again`); },
  declineReq: id => { if (armed !== 'r' + id) { armed = 'r' + id; render(); return; } const r = requests.get(id); put('requests', { ...r, status: 'declined', decidedAt: new Date().toISOString() }); armed = null; render(); toast('Request declined'); },
  // NDSU guides menu on the top bar.
  guides: () => {
    const pop = document.getElementById('guidePop'), b = document.getElementById('n-guides'), open = pop.hidden;
    if (open) { pop.innerHTML = GUIDES.map(([l, u]) => `<a role="menuitem" href="${u}" target="_blank" rel="noopener">${esc(l)} ↗</a>`).join(''); pop.style.top = (document.querySelector('header').getBoundingClientRect().bottom + 6) + 'px'; }
    pop.hidden = !open; b.setAttribute('aria-expanded', String(open)); if (open) pop.querySelector('a')?.focus();
  },
  epaFill: () => epaFill(), epaSearch: () => epaSearch(), epaPick: reg => { document.getElementById('p_epa').value = reg; document.getElementById('epaRes').innerHTML = ''; epaFill(reg); },
  dupProduct: id => go({ name: 'productForm', copy: id }),
  products: () => go({ name: 'products' }), pTab: t => { ptab = t; render(); },
  addWeedRate: () => { const i = document.getElementById('p_newweed'), w = i?.value.trim(); if (!w) return; document.getElementById('ratingList').insertAdjacentHTML('beforeend', `<label class="dsite"><span>${esc(w)}</span><input class="p-rate" data-weed="${esc(w)}" style="width:70px"></label>`); i.value = ''; },
  newPlan: () => { pldraft = null; go({ name: 'planForm' }); }, editPlan: id => { pldraft = null; go({ name: 'planForm', id }); }, plansTab: () => { pldraft = null; ptab = 'plans'; go({ name: 'products' }); },
  delPlan: id => { if (armed !== 'PL' + id) { armed = 'PL' + id; render(); return; } del('plans', id); pldraft = null; toast('Plan deleted'); ptab = 'plans'; go({ name: 'products' }); },
  plAddPass: () => { readPlan(); const used = pldraft.passes.map(p => p.name); pldraft.passes.push({ id: uid(), name: PASSES.find(n => !used.includes(n)) || 'Pass', items: [] }); render(); },
  plDelPass: k => { readPlan(); pldraft.passes.splice(+k, 1); render(); },
  plDelItem: kj => { readPlan(); const [k, j] = kj.split(':').map(Number); pldraft.passes[k].items.splice(j, 1); render(); },
  plPickCrop: () => { readPlan(); const d = pldraft; d.fieldIds = growerFields(d.growerId).filter(f => activeIn(f, d.year) && !f.inactive && cropOf(f, d.year) === d.crop).map(f => f.id); if (!d.fieldIds.length) toast(`No fields have ${cropLabel(d.crop)} set for ${d.year} yet — tick them by hand`); render(); },
  plPickNone: () => { readPlan(); pldraft.fieldIds = []; render(); },
  plWeedsSeen: () => { readPlan(); const d = pldraft, fl = d.fieldIds.map(id => fields.get(id)).filter(Boolean); d.weeds = weedsSeen(fl.length ? fl : growerFields(d.growerId), d.year).map(s => s.weed); render(); },
  printPlan: () => { readPlan(); document.body.classList.toggle('hidecost', !confirm('Show costs on the printout? (OK = show, Cancel = hide)')); setTimeout(() => { print(); document.body.classList.remove('hidecost'); }, 50); },
  plToRec: k => { const d = readPlan(), ps = d.passes[+k]; rdraft = { id: uid(), kind: 'rec', _for: 'new', date: today(), growerId: d.growerId, fieldIds: [...d.fieldIds], title: `${ps.name}: ${d.name}`, mix: { name: `${d.name} · ${ps.name}`, carrier: '', items: ps.items.map(i => ({ ...i })), crop: d.crop } }; rdraft.rec = mixWording(rdraft.mix); go({ name: 'recForm' }); },
  eqAdd: () => document.getElementById('eqList').insertAdjacentHTML('beforeend', eqRow({})),
  eqDel: (_, b) => b.closest('.eqrow').remove(),
  buyAdd: () => document.getElementById('buyList').insertAdjacentHTML('beforeend', buyRow({})),
  buyDel: (_, b) => b.closest('.buyrow').remove(),
  retailersPage: () => go({ name: 'retailers' }), growersPage: () => go({ name: 'growers' }),
  newRetailer: () => go({ name: 'retailerForm' }), editRetailer: id => go({ name: 'retailerForm', id }),
  locAdd: () => document.getElementById('locList').insertAdjacentHTML('beforeend', locRow({}, !document.querySelector('.lc-main:checked'))), locDel: (_, b) => b.closest('.locrow').remove(),
  repAdd: () => document.getElementById('repList').insertAdjacentHTML('beforeend', repRow({})), repDel: (_, b) => b.closest('.reprow').remove(),
  delRetailer: id => { if (armed !== 'RT' + id) { armed = 'RT' + id; render(); return; } del('retailers', id); toast('Retailer deleted'); go({ name: 'retailers' }); },
  demoView: v => { try { localStorage.setItem('fs:demoview', v); } catch {} location.reload(); },
  demoReset: async () => { if (!confirm('Start the demo over with fresh example data?')) return; await store.wipeAll?.(); location.reload(); },
  demoExit: () => { location.href = location.pathname; },
  openDemo: () => { window.open(location.pathname + '?demo', '_blank'); },
  rmSample: () => { const gs = [...growerRecs.values()].filter(g => /^Sample\b/i.test(g.name || '')), ids = new Set(gs.map(g => g.id)); if (!gs.length) { toast('No sample data found'); return; }
    if (armed !== 'rmS') { armed = 'rmS'; render(); return; } armed = null;
    [...visits.values()].filter(v => ids.has(v.growerId)).forEach(v => del('visits', v.id)); [...fields.values()].filter(f => ids.has(f.growerId)).forEach(f => del('fields', f.id)); gs.forEach(g => del('growers', g.id)); toast('Sample data removed'); render(); },
  fvAdd: () => fvAddTyped(), fvQuick: id => fvAddVar(varieties.get(id)), fvDel: id => { document.querySelector(`#fvChips .vchip[data-id="${id}"]`)?.remove(); fvRefresh(); },
  fvManual: () => { const t = document.getElementById('fvTraits'); t.dataset.manual = '1'; t.innerHTML = fvTraitsHtml(t.dataset.crop, fvSel(), autoTraits(fvSel()), true); },
  fvAuto: () => { const t = document.getElementById('fvTraits'); t.dataset.manual = ''; fvRefresh(); },
  vtClear: k => document.querySelectorAll(`.vt-o[data-k="${k}"]`).forEach(c => c.checked = false),
  fuAdd: () => { document.getElementById('fuList').insertAdjacentHTML('beforeend', fuRow({})); [...document.querySelectorAll('.fu-text')].pop()?.focus(); },
  fuDel: (_, b) => b.closest('.furow').remove(),
  fuDone: k => { const [nid, uidd] = k.split('|'), n = notes.get(nid); if (!n) return; put('notes', { ...n, follow: (n.follow || []).map(u => u.id === uidd ? { ...u, done: true, doneAt: today() } : u) }); toast('Done'); render(); },
  scanDel: id => { if (!nform) return; nform.scans = nform.scans.filter(x => x !== id); store.del('scans', id); document.getElementById('scanThumbs').innerHTML = scanThumbs(nform.scans, true); fillScans(); },
  scanView: id => { const d = scanCache.get(id); if (!d) return; const o = document.createElement('div'); o.className = 'scanview'; o.innerHTML = `<img src="${d}" alt="Scanned page"><button class="btn" type="button">Close</button>`; o.addEventListener('click', () => o.remove()); document.body.appendChild(o); },
  getSoils: id => ensureSoils(fields.get(id), true),
  gpEdit: gid => go({ name: 'gpForm', gid }),
  gpAdd: () => { const gid = staff() ? view.gid : me.growerId; document.getElementById('gpList').insertAdjacentHTML('beforeend', gpRow({}, growerRecs.get(gid))); },
  gpDel: (_, b) => b.closest('.gprow').remove(),
  pfAdd: id => document.getElementById('pfList').insertAdjacentHTML('beforeend', priceRow({}, products.get(id) || {})),
  pfDel: (_, b) => b.closest('.pfrow').remove(),
  editLayer: id => go({ name: 'layerForm', id }),
  delLayer: id => { if (armed !== 'L' + id) { armed = 'L' + id; render(); return; } const l = layers.get(id); del('layers', id); layerOn.delete(id); if (aligning?.id === id) aligning = null; toast('Map deleted'); go({ name: 'field', id: l?.fieldId }); },
  alStart: id => { if (view.name === 'layerForm' && document.getElementById('lform')) saveLayerQuiet(); const l = layers.get(id); if (!l) return; aligning = { id, b: bOf(l) || fieldBounds(fields.get(l.fieldId) || {}), op: l.op }; layerOn.add(id); go({ name: 'field', id: l.fieldId }); },
  alFit: () => { const l = layers.get(aligning?.id); if (!l) return; const im = new Image(); im.onload = () => { aligning.b = fieldBounds(fields.get(l.fieldId), im.width / im.height); render(); }; im.src = l.img; },
  alCancel: () => { aligning = null; render(); },
  alSave: () => { const l = layers.get(aligning?.id); if (!l) return; put('layers', { ...l, b: aligning.b, op: aligning.op ?? l.op }); aligning = null; toast('Position saved'); render(); },
  editFieldDetails: id => go({ name: 'farmForm', fid: id }),
  editFarm: k => { const [gid, ...r] = k.split('|'); go({ name: 'farmForm', gid, farm: r.join('|') }); },
  stAdd: () => { const m = document.getElementById('st_method')?.value || 'row', n = document.querySelectorAll('.strow').length, last = [...document.querySelectorAll('.st-zone')].pop()?.value || ''; document.getElementById('stRows').insertAdjacentHTML('beforeend', standRow({ zone: last }, n, m)); document.querySelectorAll('.st-n')[n]?.focus(); },
  stDel: (_, b) => { b.closest('.strow').remove(); document.getElementById('standOut').innerHTML = standOut(readStand()); },
  wxFill: async () => { readVisit(); const f = fields.get(draft.fieldId); let c = f && locOf(f);
    busy = 'wx'; render();
    try { if (!c) { M.gps.start(); const p = await M.gps.once(); c = { lat: p.lat, lng: p.lng }; } draft.cond = await nwsWeather(c.lat, c.lng); toast('Weather filled in — check it'); }
    catch (e) { toast('Could not get weather: ' + (e.message || e)); } busy = ''; if (view.name === 'visitForm') render(); },
  newVariety: () => go({ name: 'varietyForm' }), editVariety: id => go({ name: 'varietyForm', id }),
  delVariety: id => { if (armed !== 'y' + id) { armed = 'y' + id; render(); return; } del('varieties', id); toast('Variety deleted'); ptab = 'varieties'; go({ name: 'products' }); },
  newProduct: () => go({ name: 'productForm' }), editProduct: id => go({ name: 'productForm', id }),
  delProduct: id => { if (armed !== 'P' + id) { armed = 'P' + id; render(); return; } if ([...mixes.values()].some(m => (m.items || []).some(i => i.productId === id))) { toast('A tank mix still uses this product — take it out of the mix first'); armed = null; render(); return; } del('products', id); toast('Product deleted'); go({ name: 'products' }); },
  newMix: () => { xdraft = null; go({ name: 'mixForm' }); }, editMix: id => { xdraft = null; go({ name: 'mixForm', id }); },
  delMix: id => { if (armed !== 'X' + id) { armed = 'X' + id; render(); return; } del('mixes', id); toast('Tank mix deleted'); ptab = 'mixes'; go({ name: 'products' }); },
  xAdd: () => { readMix(); xdraft.items.push({ productId: '', rate: '', unit: '' }); render(); },
  xAdj: k => { readMix(); const [pid, rate, unit] = k.split('|'); xdraft.items = xdraft.items.filter(x => x.productId); xdraft.items.push({ productId: pid, rate, unit: unit || products.get(pid)?.unit || '' }); render(); },
  vAdj: k => {
    const rf2 = view.name === 'recForm'; if (rf2) readRec(); else readVisit();
    const d = rf2 ? rdraft : draft, [pid, rate, unit] = k.split('|'), before = mixWording(d.mix);
    d.mix.items = applesSort([...d.mix.items, snapItem({ productId: pid, rate, unit: unit || products.get(pid)?.unit || '' }, d.mix.crop)]);
    if ((d.rec || '').trim() === before) d.rec = mixWording(d.mix);
    render(); toast(`${products.get(pid)?.name || 'Adjuvant'} added`);
  },
  useAdd: () => { document.getElementById('useList')?.insertAdjacentHTML('beforeend', useRow({})); },
  useDel: (_, b) => { const r = b.closest('.userow'); if (document.querySelectorAll('.userow').length > 1) r.remove(); else r.querySelectorAll('input').forEach(x => x.value = ''); },
  xWater: w => { readMix(); xdraft.carrier = w; render(); }, xNozzle: () => { readMix(); xdraft.nozzle = nozzleHint(xdraft.items); render(); },
  vWater: w => { const rf2 = view.name === 'recForm'; if (rf2) readRec(); else readVisit(); const d = rf2 ? rdraft : draft, before = mixWording(d.mix); d.mix.carrier = w; if ((d.rec || '').trim() === before) d.rec = mixWording(d.mix); render(); },
  vNozzle: () => { const rf2 = view.name === 'recForm'; if (rf2) readRec(); else readVisit(); const d = rf2 ? rdraft : draft; d.mix.nozzle = nozzleHint(d.mix.items); render(); },
  bdDone: id => { markDriven(id); toast('Marked driven today'); render(); },
  xDel: i => { readMix(); xdraft.items.splice(+i, 1); render(); },
  vMixDel: i => { if (view.name === 'recForm') { readRec(); rdraft.mix.items.splice(+i, 1); if (!rdraft.mix.items.length) delete rdraft.mix; render(); return; } readVisit(); const before = mixWording(draft.mix); draft.mix.items.splice(+i, 1); if (!draft.mix.items.length) { if ((draft.rec || '').trim() === before) draft.rec = ''; delete draft.mix; } else if ((draft.rec || '').trim() === before) draft.rec = mixWording(draft.mix); render(); },
  vMixClear: () => { if (view.name === 'recForm') { readRec(); if (rdraft.mix && (rdraft.rec || '').trim() === mixWording(rdraft.mix)) rdraft.rec = ''; delete rdraft.mix; render(); return; } readVisit(); if (draft.mix && (draft.rec || '').trim() === mixWording(draft.mix)) draft.rec = ''; delete draft.mix; render(); },
  newHist: id => go({ name: 'histForm', fid: id }), editHist: k => { const [fid, hid] = k.split('|'); go({ name: 'histForm', fid, hid }); },
  delHist: k => { const [fid, hid] = k.split('|'); if (armed !== 'H' + hid) { armed = 'H' + hid; render(); return; } const f = fields.get(fid); put('fields', { ...f, history: (f.history || []).filter(x => x.id !== hid) }); toast('Deleted'); go({ name: 'field', id: fid }); },
  cropPlan: () => go({ name: 'cropPlan' }),
  totals: () => go({ name: 'totals' }), copyTotals: async () => { try { await navigator.clipboard.writeText(totalsText()); toast('Copied — paste into an email or order'); } catch { toast('Copy was blocked'); } },
  newCnote: () => { cdraft = null; go({ name: 'cnoteForm' }); }, editCnote: id => { cdraft = null; go({ name: 'cnoteForm', id }); }, cnote: id => go({ name: 'cnote', id }), cnList: () => { rtab = 'cnotes'; go({ name: 'reports' }); },
  sendCnote: id => { const n = cnotes.get(id); if (!n || !isBoss()) return; put('cropnotes', { ...n, shared: true, sharedAt: new Date().toISOString() }); toast(`Sent to ${(n.growerIds || []).length} grower${(n.growerIds || []).length === 1 ? '' : 's'}`); render(); },
  unshareCnote: id => { if (armed !== 'N' + id) { armed = 'N' + id; render(); return; } armed = null; put('cropnotes', { ...cnotes.get(id), shared: false }); toast('Growers no longer see these notes'); render(); },
  delCnote: id => { if (armed !== 'C' + id) { armed = 'C' + id; render(); return; } del('cropnotes', id); toast('Crop notes deleted'); rtab = 'cnotes'; go({ name: 'reports' }); },
  billing: () => go({ name: 'billing' }), newAct: () => { adraft = null; go({ name: 'actForm' }); }, editAct: id => { adraft = null; go({ name: 'actForm', id }); }, billCsv: () => billCsv(),
  delAct: id => { if (armed !== 'A' + id) { armed = 'A' + id; render(); return; } del('activities', id); toast('Deleted'); go({ name: 'billing' }); },
  rTab: t => { rtab = t; batch = null; render(); }, recsList: () => { rtab = 'recs'; go({ name: 'reports' }); }, rec: id => go({ name: 'rec', id }),
  newRec: id => { rdraft = null; const f = id && fields.get(id); go({ name: 'recForm', pre: f ? { growerId: f.growerId, fieldIds: [f.id] } : null }); },
  editRec: id => { rdraft = null; go({ name: 'recForm', id }); }, recForVisit: id => { rdraft = null; go({ name: 'recForm', vid: id }); },
  delRec: id => { if (armed !== 'Q' + id) { armed = 'Q' + id; render(); return; } del('recs', id); toast('Recommendation deleted'); rtab = 'recs'; go({ name: 'reports' }); },
  sendRec: id => { const r = recs.get(id); if (!r || !isBoss()) return; put('recs', { ...r, shared: true, sharedAt: new Date().toISOString(), sharedBy: user?.email || '' }); toast(`Sent to ${growerRecs.get(r.growerId)?.name || 'the grower'}`); render(); },
  unshareRec: id => { if (armed !== 'U' + id) { armed = 'U' + id; render(); return; } armed = null; put('recs', { ...recs.get(id), shared: false }); toast('The grower no longer sees this recommendation'); render(); },
  copyRec: async id => { try { await navigator.clipboard.writeText(recText(recs.get(id))); toast('Copied — paste into a text or email'); } catch { toast('Copy was blocked'); } },
  showPending: () => { rf.status = 'r:pending'; rf.year = 'all'; render(); },
  journal: () => go({ name: 'journal' }), reports: () => { batch = null; go({ name: 'reports' }); },
  obsToJournal: () => { readVisit(); const t = [fmt(draft.date) + (draft.stage ? ' (' + draft.stage + ')' : '') + ':', ...draft.obs.filter(o => o.issue).map(o => `- ${o.issue} — ${o.sev}${o.meas ? ', ' + o.meas : ''}${o.note ? ' — ' + o.note : ''}`), ...draft.pins.filter(p => p.label).map(p => `- Spot ${p.n}: ${p.label}`)].join('\n');
    const el = document.getElementById('v_journal'); if (el) { el.value = (el.value ? el.value + '\n' : '') + t; el.focus(); } },
  repToJournal: id => { const v = visits.get(id); if (!v || !isBoss()) return;
    const text = [`${fmt(v.date)}${v.stage ? ' (' + v.stage + ')' : ''}:`, ...(v.obs || []).filter(o => o.issue).map(o => `- ${o.issue} — ${o.sev}${o.meas ? ', ' + o.meas : ''}${o.note ? ' — ' + o.note : ''}`), ...(v.rec ? ['Recommended: ' + v.rec] : [])].join('\n');
    go({ name: 'noteForm', kind: 'field', pre: { fieldId: v.fieldId, text, date: v.date, season: yearOf(v.date), visitId: v.id }, from: { name: 'report', id: v.id } }); },
  jTab: k => { jtab = k; render(); },
  newNote: spec => { const [kind, a = '', b = ''] = spec.split(':'); const pre = kind === 'field' ? { fieldId: a || filter.lastField } : kind === 'farm' ? { growerId: a } : kind === 'variety' ? { crop: a, variety: b } : {};
    const from = ['field', 'grower'].includes(view.name) ? { name: view.name, id: view.id } : { name: 'journal' }; go({ name: 'noteForm', kind, pre, from }); },
  editNote: id => { const from = ['field', 'grower'].includes(view.name) ? { name: view.name, id: view.id } : { name: 'journal' }; go({ name: 'noteForm', id, from }); },
  noteBack: () => go(view.from || { name: 'journal' }),
  delNote: id => { if (armed !== 'n' + id) { armed = 'n' + id; render(); return; } const from = view.from; del('notes', id); toast('Note deleted'); go(from || { name: 'journal' }); },
  growers: () => go({ name: 'growers' }), grower: id => go({ name: 'grower', id }), newGrower: () => go({ name: 'growerForm' }), editGrower: id => go({ name: 'growerForm', id }),
  delGrower: id => { if (armed !== 'g' + id) { armed = 'g' + id; render(); return; } if (growerFields(id).length) { toast('Move or delete its fields first'); return; } del('growers', id); toast('Grower deleted'); go({ name: 'growers' }); },
  csv, backup, sample
};
const closeGuides = () => { const gp = document.getElementById('guidePop'); if (gp && !gp.hidden) { gp.hidden = true; document.getElementById('n-guides')?.setAttribute('aria-expanded', 'false'); } };
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeGuides(); if (e.key === 'Enter' && e.target.id === 'fv_q') { e.preventDefault(); fvAddTyped(); } });
document.addEventListener('click', e => { if (e.target.closest('#guidePop a')) setTimeout(closeGuides, 0); const gp = document.getElementById('guidePop'); if (gp && !gp.hidden && !e.target.closest('#guidePop, #n-guides')) { gp.hidden = true; document.getElementById('n-guides')?.setAttribute('aria-expanded', 'false'); } const b = e.target.closest('[data-act]'); if (!b || b.disabled) return; e.preventDefault(); if (!isBoss() && BOSS_ONLY.has(b.dataset.act)) { toast('Only Hoversten Crop Consulting can add or change fields and growers'); return; } acts[b.dataset.act]?.(b.dataset.id, b); });
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('label[for][role=button]')) { e.preventDefault(); document.getElementById(e.target.htmlFor)?.click(); } });
document.addEventListener('submit', e => {
  e.preventDefault();
  const id = e.target.id;
  if (id === 'fform') saveField(); else if (id === 'vform') saveVisit(); else if (id === 'bform') saveBulk(); else if (id === 'authform') submitAuth();
  else if (id === 'gform') saveGrower();
  else if (id === 'nform') saveNote();
  else if (id === 'pform') { if (document.activeElement?.id === 'epaQ') epaSearch(); else if (document.activeElement?.id === 'p_epa' && !products.get(view.id)) epaFill(); else saveProduct(); }
  else if (id === 'varform') saveVariety();
  else if (id === 'fdform') saveFarm();
  else if (id === 'lform') saveLayer();
  else if (id === 'plform') savePlan();
  else if (id === 'rtform') saveRetailer();
  else if (id === 'cbform') saveCombine();
  else if (id === 'gpform') saveGp();
  else if (id === 'xform') saveMix();
  else if (id === 'rform') saveRec();
  else if (id === 'cform') saveCnote();
  else if (id === 'aform') saveAct();
  else if (id === 'hform') saveHist(e.submitter?.dataset.again === '1');
  else if (id === 'rform') sendRequest();
  else if (id === 'mform') {
    const em = document.getElementById('m_email').value.trim().toLowerCase(), role = document.getElementById('m_role')?.value || 'scout', gid = document.getElementById('m_gid')?.value || '';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { toast('Enter an email address'); return; }
    if (role === 'grower' && !growerRecs.has(gid)) { toast('Pick which grower this person belongs to'); return; }
    put('members', { id: em, role, ...(role === 'grower' ? { growerId: gid, growerName: growerRecs.get(gid).name } : {}), added: today(), by: user.email });
    render(); toast(`${em} added — they can now create an account with that email${role === 'grower' ? ' and sign in to HCC Connect' : ''}`);
  }
});
app.addEventListener('input', e => {
  if (e.target.classList.contains('l-op')) { const id = e.target.dataset.id, v = +e.target.value; layerOp.set(id, v); (layerRefs.get(id) || []).forEach(r => r.setOpacity ? r.setOpacity(v) : r.setStyle?.({ opacity: v, fillOpacity: v })); return; }
  if (e.target.closest?.('#standSec')) { const o = document.getElementById('standOut'); if (o) o.innerHTML = standOut(readStand()); }
  // Rate by active ingredient: typing lb a.i./ac fills the product rate, and the other way round.
  const t = e.target, cl = t.classList;
  if (cl.contains('x-ai') || cl.contains('x-rate')) { const row = t.closest('.mixrow'), pr = products.get(row?.querySelector('.x-prod')?.value), unit = row?.querySelector('.x-unit')?.value; if (pr && unit) { if (cl.contains('x-ai')) { const r = rateFromAi(pr, t.value, unit); if (r != null) row.querySelector('.x-rate').value = r3(r); } else { const ai = row.querySelector('.x-ai'); const a = aiOf(pr, t.value, unit); if (ai) ai.value = a != null ? r3(a) : ''; } } return; }
  if (cl.contains('vm-ai') || cl.contains('vm-rate')) { const d = view.name === 'recForm' ? rdraft : draft, it = d?.mix?.items[+t.dataset.i], cell = t.closest('td'); if (it && cell) { const pr = prodOf(it); if (cl.contains('vm-ai')) { const r = rateFromAi(pr, t.value, it.unit); if (r != null) cell.querySelector('.vm-rate').value = r3(r); } else { const ai = cell.querySelector('.vm-ai'), a = aiOf(pr, t.value, it.unit); if (ai) ai.value = a != null ? r3(a) : ''; } } return; }
  if (e.target.id === 'pq') { pq = e.target.value; render(); const q = document.getElementById('pq'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); return; } if (e.target.id === 'rq') { rf.q = e.target.value; render(); const q = document.getElementById('rq'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); return; } if (e.target.id === 'jq') { jq = e.target.value; render(); const q = document.getElementById('jq'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); return; } if (e.target.id === 'q') { filter.q = e.target.value; render(); const q = document.getElementById('q'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); } });
function driftAutoLabels() {
  const tolAI = [...document.querySelectorAll('.p-tolai:checked')].map(c => c.value), drift = Object.fromEntries([...document.querySelectorAll('.p-drift')].filter(x => x.value).map(x => [x.dataset.site, x.value]));
  const tp = { ...(products.get(view.id || view.copy) || {}), tolAI, drift, driftT: {} };
  document.querySelectorAll('.p-driftT').forEach(sel => { const r = driftTraitOf(tp, sel.dataset.site, sel.dataset.trait); sel.options[0].textContent = `Auto: ${r ? DWORD[LV[r.v]] + (r.tol ? ' (tolerant)' : '') : 'not rated'}`; });
}
app.addEventListener('change', async e => {
  if (e.target.matches?.('.gf-g, .gf-f')) { gfChange(e.target); return; }
  if (e.target.matches?.('.p-drift, .p-tolai')) driftAutoLabels();
  const id = e.target.id;
  if (e.target.classList.contains('bpick') && batch) { e.target.checked ? batch.add(e.target.dataset.id) : batch.delete(e.target.dataset.id); const b = document.getElementById('bsend'); if (b) { b.disabled = !batch.size; b.textContent = `Send ${batch.size} report${batch.size === 1 ? '' : 's'}`; } return; }
  if (id === 'fg') { filter.grower = e.target.value; render(); }
  if (id === 'fs') { filter.status = e.target.value; render(); }
  if (id === 'fpast') { filter.past = e.target.checked; render(); }
  if (e.target.classList.contains('m-type')) { const em = e.target.dataset.id, old = members.get(em); if (old) { const m = memberFrom(em, e.target.value, old); put('members', m); toast(`${em} is now ${m.role === 'grower' ? 'a grower account for ' + m.growerName : 'a scout'}`); render(); } }
  if (e.target.classList.contains('x-prod')) { readMix(); const it = xdraft.items[+e.target.dataset.i], pr = products.get(it.productId); if (pr) { it.unit = pr.unit || it.unit; if (!it.rate) it.rate = rateFor(pr, (xdraft.crops || [])[0]).rate || ''; } render(); return; }
  if (e.target.classList.contains('vm-use')) { const rf2 = view.name === 'recForm'; if (rf2) readRec(); else readVisit(); const d = rf2 ? rdraft : draft, it = d?.mix?.items[+e.target.dataset.i], pr = products.get(it?.productId); if (it && pr) { const old = rateFor(pr, d.mix.crop, it.useId), R = rateFor(pr, d.mix.crop, e.target.value), before = mixWording(d.mix); Object.assign(it, useBits(R)); if (R.rate && (!it.rate || it.rate === old.rate)) it.rate = R.rate; if ((d.rec || '').trim() === before) d.rec = mixWording(d.mix); } render(); return; }
  if (e.target.classList.contains('bd-every')) { if (!isBoss()) return; const f = fields.get(e.target.dataset.id); put('fields', { ...f, bdrv: { ...(f.bdrv || {}), every: e.target.value } }); toast(`Redrive every ${e.target.value} years`); render(); return; }
  if (document.getElementById('plform') && e.target.closest?.('#plform')) {
    const t = e.target, d = readPlan();
    if (t.classList.contains('pl-add') && t.value) { d.passes[+t.dataset.k].items.push(planSnap({ productId: t.value, rate: rateFor(products.get(t.value), d.crop).rate || '' }, d)); d.passes[+t.dataset.k].items = applesSort(d.passes[+t.dataset.k].items); }
    else if (t.classList.contains('pl-mix') && t.value) { const m = mixes.get(t.value); if (m) { d.passes[+t.dataset.k].items = applesSort((m.items || []).filter(i => i.productId).map(i => planSnap(i, d))); } }
    else if (t.classList.contains('pl-pname')) d.passes[+t.dataset.k].name = t.value;
    else if (t.id === 'pl_grower') d.fieldIds = [];
    else if (t.id === 'pl_copy' && t.value) { const g = growerRecs.get(t.value); pldraft = { ...JSON.parse(JSON.stringify(d)), id: uid(), _for: 'new', growerId: g.id, name: `${d.name || 'Plan'} (${g.name})`, fieldIds: growerFields(g.id).filter(f => isCurrent(f) && cropOf(f, d.year) === d.crop).map(f => f.id) }; view = { name: 'planForm' }; toast(`Showing this plan on ${g.name}'s fields — check the results below, then Save to keep it`); }
    else if (t.classList.contains('pl-rate') || t.id === 'pl_notes' || t.id === 'pl_name') return;
    else if (t.id === 'pl_crop') d.passes.forEach(ps => ps.items = ps.items.map(i => ({ ...planSnap(i, d), rate: i.rate })));
    render(); return;
  }
  if (e.target.classList.contains('by-ret')) { const r = e.target.closest('.buyrow'), b = { id: r.dataset.id, retailerId: e.target.value, locId: '', rep: r.querySelector('.by-rep').value, what: [...r.querySelectorAll('.by-what:checked')].map(c => c.value) }; r.outerHTML = buyRow(b); return; }
  if (id === 'n_mgrower') { const box = document.querySelector('.n-mf')?.closest('div[style*="grid-column"]'); const mf = e.target.value ? growerFields(e.target.value).filter(isCurrent) : []; const html = mf.length ? `<div style="grid-column:1/-1"><label>Fields it's about (shows in their field journals)</label><div class="row">${mf.map(f => `<label class="chk" style="display:flex;gap:6px;align-items:center;margin:0 12px 0 0;color:inherit;font-weight:500"><input type="checkbox" class="n-mf" value="${esc(f.id)}"> ${esc(f.name)}</label>`).join('')}</div></div>` : ''; if (box) box.outerHTML = html || '<div></div>'; else e.target.closest('div').insertAdjacentHTML('afterend', html); return; }
  if (e.target.classList.contains('pf-g')) { const r = e.target.closest('.pfrow'); r.outerHTML = priceRow({ gid: e.target.value, farm: '*', price: r.querySelector('.pf-p').value, per: r.querySelector('.pf-u').value }, products.get(view.id) || {}); return; }
  if (id === 'set_myname') { try { localStorage.setItem('fs:myname', e.target.value.trim()); } catch {} toast('Saved'); return; }
  if (e.target.classList.contains('m-name')) { const old = members.get(e.target.dataset.id); if (old) { put('members', { ...old, name: e.target.value.trim() }); toast('Name saved'); } return; }
  if (id === 'st_method') { readVisit(); draft.stands = { ...(readStand() || {}), method: e.target.value }; if (!draft.stands.counts?.length) draft.stands.counts = [{ zone: '', n: '' }]; render(); return; }
  if (id === 'f_crop') { const b = document.getElementById('fVarBox'); if (b) { const have = [...document.querySelectorAll('.f-trait:checked')].map(c => c.value); b.innerHTML = fieldVarBox(e.target.value, { traits: have, varieties: fvSel(), traitsManual: document.getElementById('fvTraits')?.dataset.manual === '1' }); } return; }
  if (id === 'fv_q') { const v = e.target.value.trim().toLowerCase(), x = v && [...varieties.values()].find(y => varName(y).toLowerCase() === v); if (x) { e.target.value = ''; fvAddVar(x); } return; }
  if (id === 'y_crop') { const b = document.getElementById('yTraits'); if (b) { const have = [...document.querySelectorAll('.y-trait:checked')].map(c => c.value); b.innerHTML = traitBoxes('y-trait', traitsForCrop(e.target.value, have), have); } const mb = document.getElementById('yMore'); if (mb) mb.innerHTML = varTraitsBox(e.target.value, {}); return; }
  if (e.target.classList.contains('u-crop')) { const r = e.target.closest('.userow'); if (r) { const u = readUseRow(r); u.crop = e.target.value; r.outerHTML = useRow(u); } return; }
  if (id === 'p_type') { document.getElementById('pform')?.classList.toggle('adj', e.target.value === 'Adjuvant'); return; }
  if (id === 'v_addprod' && e.target.value) {
    if (view.name === 'recForm') { readRec(); const v = rdraft.kind === 'visit' ? visits.get(view.vid) : null, f = fields.get(v ? v.fieldId : rdraft.fieldIds?.[0]), y = yearOf(v ? v.date : rdraft.date || today()); addProduct(rdraft, e.target.value, cropOf(f, y) || '', traitsOf(f, y)); }
    else { readVisit(); const ff = fields.get(draft.fieldId), y = yearOf(draft.date); addProduct(draft, e.target.value, cropOf(ff, y) || '', traitsOf(ff, y)); }
    render(); return;
  }
  if (id === 'v_mix' && e.target.value) { if (view.name === 'recForm') { readRec(); const v = rdraft.kind === 'visit' ? visits.get(view.vid) : null, f = fields.get(v ? v.fieldId : rdraft.fieldIds?.[0]); const y = yearOf(v ? v.date : rdraft.date || today()); useMix(e.target.value, rdraft, cropOf(f, y) || '', traitsOf(f, y)); } else { readVisit(); const ff = fields.get(draft.fieldId), y = yearOf(draft.date); useMix(e.target.value, null, cropOf(ff, y) || '', traitsOf(ff, y)); } render(); return; }
  if (view.name === 'recForm' && (id === 'r_grower' || e.target.classList.contains('r-f'))) { readRec(); if (id === 'r_grower') rdraft.fieldIds = []; render(); return; }
  if (id === 'h_type') { const keep = ['year', 'date', 'details'].map(k => [k, document.getElementById('h_' + k)?.value || '']); view.htype = e.target.value; render(); keep.forEach(([k, val]) => { const x = document.getElementById('h_' + k); if (x) x.value = val; }); return; }
  if (e.target.classList.contains('ap-st') || e.target.classList.contains('ap-dt')) { if (!isBoss()) return; const k = e.target.dataset.k, isSt = e.target.classList.contains('ap-st'); setApp(k, isSt ? { status: e.target.value, ...(e.target.value && e.target.value !== 'not' && !appOf(k).date ? { date: today() } : {}) } : { date: e.target.value }); toast(isSt ? `Marked ${APST[e.target.value].toLowerCase()}` : 'Date saved'); render(); return; }
  if (id === 'cp_year') { cp.year = e.target.value; render(); return; } if (id === 'cp_grower') { cp.grower = e.target.value; render(); return; } if (id === 'cp_plant') { cp.plant = e.target.value; render(); return; }
  if (e.target.classList.contains('cp-crop')) { if (!isBoss()) return; const f = fields.get(e.target.dataset.id), y = cpYear(); put('fields', { ...f, years: { ...(f.years || {}), [y]: { ...((f.years || {})[y] || {}), crop: e.target.value } } }); render(); return; }
  if (e.target.classList.contains('bill-x')) { if (!isBoss()) return; const [k, i] = [e.target.dataset.k.slice(0, 1), e.target.dataset.k.slice(2)], b = e.target.checked; if (k === 'v') put('visits', { ...visits.get(i), billed: b }); else if (k === 'r') put('recs', { ...recs.get(i), billed: b }); else put('activities', { ...activities.get(i), billed: b }); toast(b ? 'Marked billed' : 'Marked not billed'); return; }
  if (['b_from', 'b_to', 'b_grower', 'b_show'].includes(id)) { bf[id.slice(2)] = e.target.value; render(); return; }
  if (id === 'cn_crop' && view.name === 'cnoteForm') { readCnote(); cdraft._touched = false; cdraft.growerIds = []; render(); return; }
  if (id === 'a_grower' && view.name === 'actForm') { readAct(); adraft.fieldIds = []; render(); return; }
  if (id === 't_year') { tf.year = e.target.value; render(); return; } if (id === 't_grower') { tf.grower = e.target.value; render(); return; } if (id === 't_sent') { tf.sent = e.target.value; render(); return; }
  if (id === 'ry') { rf.year = e.target.value; render(); } if (id === 'rg') { rf.grower = e.target.value; render(); } if (id === 'rs') { rf.status = e.target.value; render(); }
  if (id === 'n_grower') { const g = growerRecs.get(e.target.value); const dl = document.getElementById('nfarms'); if (dl) dl.innerHTML = (g?.farms || []).map(x => `<option value="${esc(x)}">`).join(''); }
  if (id === 'fy' || id === 'm_season') { season = e.target.value; M.setPref('season', season + '|' + THIS_YEAR); if (id === 'm_season') { mapState.panel = null; drawFieldLayer(); drawPanel(); } else render(); }
  if (id === 'm_role') { const g = document.getElementById('m_gid'); if (g && g.tagName === 'SELECT') g.hidden = e.target.value !== 'grower'; }
  if (id === 'm_grower') { filter.grower = e.target.value; mapState.panel = null; drawPanel(); drawFieldLayer(); acts.mFit(); }
  if (id === 'm_color') { const was = colorBy(); localStorage.setItem('fs:colorby', e.target.value); if (was === 'drift' || e.target.value === 'drift') render(); else drawFieldLayer(); }
  if (id === 'm_drift') { try { localStorage.setItem('fs:driftby', e.target.value); } catch {} drawFieldLayer(); }
  if (e.target.classList.contains('l-op')) { const l = layers.get(e.target.dataset.id); if (l && isBoss()) put('layers', { ...l, op: +e.target.value }); return; }
  if (e.target.classList.contains('l-on')) { e.target.checked ? layerOn.add(e.target.dataset.id) : layerOn.delete(e.target.dataset.id); render(); }
  if (id === 'al_op' && aligning) { aligning.op = +e.target.value; render(); }
  if (id === 'm_layer') { M.setPref('layer', e.target.value); maps.forEach(m => M.setLayer(m, e.target.value)); }
  if (e.target.type !== 'file') return;
  const files = [...e.target.files]; e.target.value = ''; if (!files.length) return;
  if (id === 'v_photo') return addPhotos(files);
  if (id === 'impfile') return importBackup(files[0]);
  if (id === 'nscan') return addScans(files);
  if (id === 'lfile') { const f = fields.get(view.id); if (f) addLayerFiles(files, f); return; }
  if (id === 'wfile') {
    readVisit(); let feats; try { feats = await Geo.read(files); } catch (err) { toast(err.message || 'Could not read that file'); return; }
    const pts = feats.filter(f => f.pt); if (!pts.length) { toast('No GPS points (waypoints) in that file'); return; }
    pts.forEach(p => { const n = draft.pins.reduce((m, x) => Math.max(m, x.n), 0) + 1; draft.pins.push({ n, lat: +p.pt[1].toFixed(6), lng: +p.pt[0].toFixed(6), label: /^(point|shape|waypoint|wpt)\s*\d*$/i.test(p.name) ? '' : p.name }); });
    drawPins(); toast(`${pts.length} spot${pts.length === 1 ? '' : 's'} added`); return;
  }
  const feats = await readFiles(files); if (!feats) return;
  const areas = feats.filter(f => f.area);
  if (!areas.length) { render(); toast(feats.length ? 'That file has only points — no boundary or track.' : 'No shapes found in that file'); return; }
  if (id === 'bulkfile') { pending = feats; render(); return; }
  if (id === 'bfile') { if (areas.length === 1) { setBoundary(view.id, areas[0].area, areas[0].line ? 'from your GPS track' : ''); render(); return; } pending = feats; render(); }
});

/* ---------- data + startup ---------- */
const editing = () => ['visitForm', 'fieldForm', 'bulk', 'growerForm', 'noteForm'].includes(view.name) || /Form$/.test(view.name) || !!document.querySelector('main form:focus-within') || !!pending || !!busy;
function setSync() {
  const el = document.getElementById('sync'); if (!el) return;
  const off = !navigator.onLine || pendingCols.size;
  el.className = 'sync' + (store?.mode === 'local' ? '' : off ? ' off' : '');
  el.title = store?.mode === 'local' ? 'Saved on this device' : !navigator.onLine ? 'Offline — changes saved on this device' : pendingCols.size ? 'Syncing…' : 'Synced';
}
addEventListener('online', setSync); addEventListener('offline', setSync);
function onData(col, map) {
  let last = '';
  return (rows, meta) => {
    meta?.hasPendingWrites ? pendingCols.add(col) : pendingCols.delete(col); setSync();
    if (meta && meta.fromCache === false && !fromServer[col]) { fromServer[col] = true; migrate(); }
    const sig = JSON.stringify(rows); if (sig === last && loaded[col]) return; last = sig;
    if (meta && meta.fromCache === false) fromServer[col] = true;
    map.clear(); rows.forEach(r => map.set(r.id, r)); loaded[col] = true; denied = false; migrate();
    if (view.name === 'map' && big && !gateView()) { drawFieldLayer(); if (!mapState.draw && !mapState.saving) drawPanel(); return; }
    if (!editing()) render();
  };
}
let subs = [];
const memberFrom = (email, val, extra = {}) => { const gid = val.startsWith('g:') ? val.slice(2) : ''; return { ...extra, id: email, role: gid ? 'grower' : 'scout', ...(gid ? { growerId: gid, growerName: growerRecs.get(gid)?.name || '' } : { growerId: '', growerName: '' }) }; };
// A dot on the Settings button while access requests are waiting.
function badge() { const r = document.getElementById('n-reports'), w = isBoss() ? [...visits.values()].filter(v => v.review === 'pending').length : 0; if (r) { r.textContent = w ? `Reports · ${w}` : 'Reports'; r.title = w ? `${w} report${w === 1 ? '' : 's'} waiting for your approval` : ''; }
  const b = document.getElementById('n-settings'), n = [...requests.values()].filter(r => r.status === 'pending').length; if (b) { b.textContent = n ? `⚙ ${n}` : '⚙'; b.title = n ? `${n} access request${n === 1 ? '' : 's'} waiting` : 'Settings'; } }
// Owner has no team entry; scouts and growers do. Remembered on the device so it works offline.
async function whoAmI() {
  if (DEMO) { const dg = await store.get('growers', DEMO_G); if (dg && dg.seedVer !== 3) { await store.wipeAll(); location.reload(); return; } if (!dg) await seedDemo(); me = demoView() === 'grower' ? { role: 'grower', growerId: DEMO_G, name: '' } : { role: 'owner' }; return; }
  if (store.mode !== 'cloud') { me = { role: 'owner' }; return; }
  const key = 'fs:me:' + (user.email || '').toLowerCase();
  try { const m = await store.get('members', (user.email || '').toLowerCase()); me = m ? { role: m.role || 'scout', growerId: m.growerId || '', name: m.name || '' } : { role: 'owner' }; try { localStorage.setItem(key, JSON.stringify(me)); } catch {} }
  catch { try { me = JSON.parse(localStorage.getItem(key)) || { role: 'owner' }; } catch { me = { role: 'owner' }; } }
  if (me.role === 'grower' && !me.growerId) denied = true;
}
function subscribeAll() {
  subs.forEach(u => u?.()); subs = [];
  const err = e => {
    if (e?.code === 'permission-denied') {
      // Access was removed (or never given): erase the offline copy on this device, unless unsynced changes are waiting.
      if (!pendingCols.size && store.wipe && (fields.size || visits.size)) { fields.clear(); visits.clear(); growerRecs.clear(); notes.clear(); store.wipe(); }
      denied = true; render();
    } else toast('Sync problem: ' + (e?.message || e));
  };
  if (!staff()) {
    // Growers: only their own fields, and only the reports shared with them.
    subs.push(store.subscribe('fields', onData('fields', fields), err, [['growerId', '==', me.growerId]]),
      store.subscribe('visits', onData('visits', visits), err, [['growerId', '==', me.growerId], ['shared', '==', true]]),
      store.subscribe('recs', onData('recs', recs), () => {}, [['growerId', '==', me.growerId], ['shared', '==', true]]),
      store.subscribe('layers', onData('layers', layers), () => {}, [['growerId', '==', me.growerId]]),
      store.subscribe('gprices', onData('gprices', gprices), () => {}, [['growerId', '==', me.growerId]]),
      store.subscribe('products', onData('products', products), () => {}), store.subscribe('mixes', onData('mixes', mixes), () => {}),
      store.subscribe('cropnotes', onData('cropnotes', cnotes), () => {}, [['growerIds', 'array-contains', me.growerId], ['shared', '==', true]]));
    store.get('growers', me.growerId).then(g => { if (g) { growerRecs.set(g.id, g); render(); } }).catch(() => {});
    return;
  }
  subs.push(store.subscribe('fields', onData('fields', fields), err), store.subscribe('visits', onData('visits', visits), err), store.subscribe('growers', onData('growers', growerRecs), e => { loaded.growers = true; fromServer.growers = false; if (e?.code === 'permission-denied' && loaded.fields && !denied) toast('Grower records need the new Firebase rules — see the update steps'); }));
  // Products and tank mixes: everyone on the team uses them; only you change them.
  subs.push(store.subscribe('retailers', onData('retailers', retailers), () => {}), store.subscribe('layers', onData('layers', layers), () => {}), store.subscribe('products', onData('products', products), () => {}), store.subscribe('varieties', onData('varieties', varieties), () => {}), store.subscribe('mixes', onData('mixes', mixes), () => {}), store.subscribe('recs', onData('recs', recs), () => {}), store.subscribe('cropnotes', onData('cropnotes', cnotes), () => {}));
  if (store.mode === 'cloud' ? me.role === 'owner' : true) subs.push(store.subscribe('activities', onData('activities', activities), () => {}), store.subscribe('plans', onData('plans', plans), () => {}), store.subscribe('prices', onData('prices', prices), () => {}), store.subscribe('gprices', onData('gprices', gprices), () => {}));
  // Scouts only get the watch-outs; the rest of the journal is yours alone.
  subs.push(store.subscribe('notes', onData('notes', notes), e => { if (e?.code === 'permission-denied' && loaded.fields && !denied) toast('The journal needs the updated Firebase rules — see the update steps'); }, me.role === 'owner' ? [] : [['watch', '==', true]]));
  if (store.mode === 'cloud' && me.role === 'owner') subs.push(store.subscribe('requests', rows => { requests.clear(); rows.forEach(r => requests.set(r.id, r)); badge(); if (view.name === 'settings') render(); }, () => {}));
  if (store.mode === 'cloud' && me.role === 'owner') subs.push(store.subscribe('members', rows => { members.clear(); rows.forEach(r => members.set(r.id, r)); if (['settings', 'grower', 'growers'].includes(view.name)) render(); }, () => {}));
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
(async () => {
  try { store = await createStore(CFG, { demo: DEMO }); }
  catch (e) { app.innerHTML = `<div class="auth sec"><h2>Can't start</h2><p>${esc(e.message || e)}</p><p class="small muted">The first launch needs an internet connection to load the map and sync tools.</p><button class="btn go" data-act="retry">Try again</button></div>`; return; }
  store.onError = (e, c) => { if (c === 'notes') { toast('Could not save the note — the updated Firebase rules may not be published yet'); return; } if (c === 'growers') { toast('Could not save the grower — the new Firebase rules may not be published yet'); return; } if (c === 'members') { members.clear(); toast('Only the account owner can change the team'); render(); return; } if (e?.code === 'permission-denied') { denied = true; render(); } else toast('Could not save: ' + (e?.message || e)); };
  user = undefined; render();
  store.start(async u => {
    user = u; denied = false;
    if (u && (u.verified || store.mode === 'local')) { await whoAmI(); subscribeAll(); }
    render(); setSync();
  });
})();
// Close the "+ New field" menu when tapping anywhere else.
document.addEventListener('click', e => document.querySelectorAll('details.nfmenu[open]').forEach(d => { if (!d.contains(e.target)) d.open = false; }));
