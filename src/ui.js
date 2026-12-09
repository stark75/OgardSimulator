/* Ogard Simulator — interface */
(async function () {
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nf = n => Math.round(n).toLocaleString('en-US');
const fmtPop = n => n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace('.', ',') + ' M' : n >= 1e3 ? (n / 1e3).toFixed(n >= 1e4 ? 0 : 1).replace('.', ',') + ' mil' : nf(n);
const rgb = c => `rgb(${c[0]},${c[1]},${c[2]})`;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

// ------------------------------------------------------------------ data
const DATA = JSON.parse(document.getElementById('og-data').textContent);
async function gunzipB64(b64) {
  const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  if (typeof DecompressionStream === 'undefined') throw new Error('This browser does not support DecompressionStream. Use a recent browser (Chrome, Edge, Firefox, Safari 16.4+).');
  const stream = new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint16Array(await new Response(stream).arrayBuffer());
}
const W = DATA.raster.w, H = DATA.raster.h, N = W * H;
const RAST = await gunzipB64(document.getElementById('og-map').textContent.trim());
const REL = new Uint8Array(N).fill(220);
try {
  const img = new Image();
  img.src = 'data:image/jpeg;base64,' + document.getElementById('og-relief').textContent.trim();
  await img.decode();
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0, W, H);
  const d = cx.getImageData(0, 0, W, H).data;
  for (let i = 0; i < N; i++) REL[i] = d[i * 4];
} catch (e) { console.warn('relief', e); }
const NC = DATA.counties.length, WASTE = DATA.raster.waste, LAKE = DATA.raster.lake;
// rivers (tools/rivers.json), drawn over the map as lines in map coordinates
// rivers: a layer of the map, pixel by pixel like the terrain (tools/rivers.png): 1 stream, 2 river, 3 great river
const RIVPX = new Uint8Array(W * H);
let RIVERS_N = 0;
{ const a = (DATA.rivers && DATA.rivers.rle) || []; let p = 0; for (let i = 0; i + 2 < a.length; i += 3) { p += a[i]; RIVPX.fill(a[i + 2], p, p + a[i + 1]); p += a[i + 1]; RIVERS_N += a[i + 1]; } }
const RIV_COL = [null, [118, 172, 218], [74, 138, 206], [44, 104, 184]];
// value 4, the sea as drawn (a mouth or a delta where the drawn coast lies inland of the map's): it takes the colour of
// the nearest water of the map, whatever the mode shows there
const SEA4 = new Int32Array(0); let SEA4P = null;
{
  const list = []; for (let p = 0; p < W * H; p++) if (RIVPX[p] === 4) list.push(p);
  if (list.length) {
    const src = new Int32Array(W * H).fill(-1), set = new Uint8Array(W * H); for (const p of list) set[p] = 1;
    let front = [];
    for (const p of list) { const x = p % W, y = (p / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const q = yy * W + xx; if (!set[q] && RIVPX[q] !== 4 && ((RAST[q] > 0 && RAST[q] <= NC && DATA.counties[RAST[q] - 1].under) || RAST[q] === DATA.raster.lake)) { src[p] = q; front.push(p); break; } } }
    while (front.length) { const nx = []; for (const p of front) { const x = p % W, y = (p / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const q = yy * W + xx; if (set[q] && src[q] < 0) { src[q] = src[p]; nx.push(q); } } } front = nx; }
    SEA4P = { list, src };
  }
}
let showRivers = true;
const RIVER_PT = ['', 'stream', 'river', 'great river'];

// edges between different raster ids (computed once)
let EP, EA, EB;
{
  const p = [], a = [], b = [];
  for (let y = 0; y < H; y++) {
    const row = y * W;
    for (let x = 0; x < W; x++) {
      const i = row + x, c = RAST[i];
      if (x < W - 1) { const d = RAST[i + 1]; if (d !== c) { p.push(c === 0 ? i + 1 : i); a.push(c); b.push(d); } }
      if (y < H - 1) { const d = RAST[i + W]; if (d !== c) { p.push(c === 0 ? i + W : i); a.push(c); b.push(d); } }
    }
  }
  EP = Int32Array.from(p); EA = Uint16Array.from(a); EB = Uint16Array.from(b);
}
// pixel area per county in raster units
const CAREA = new Float64Array(NC + 3);
for (let i = 0; i < N; i++) CAREA[RAST[i]]++;

// ------------------------------------------------------------------ simulation
const LS_SETTINGS = 'ogsim-settings';
let saved = {};
try { saved = JSON.parse(localStorage.getItem(LS_SETTINGS) || '{}'); } catch (e) { saved = {}; }
let sim = null, H_ = null, C_ = null;
function newSim(opts) {
  sim = OgardEngine.create(DATA, opts);
  H_ = sim.helpers; C_ = sim.consts;
  sel = null; history = [];
  dirtyBase = true; lastChronLen = -1;
}

// ------------------------------------------------------------------ colours
const RACE_COL = {
  human: [214, 168, 112], half_elf: [205, 150, 190], high_elf: [120, 170, 235], wood_elf: [92, 170, 88], dark_elf: [120, 72, 150],
  sea_elf: [60, 175, 190], fhuartyrian_elf: [180, 220, 240], shadow_elf: [70, 70, 105], dwarf: [175, 108, 64], fhuarve: [140, 140, 185],
  orc: [104, 140, 60], goblin: [150, 170, 70], hobgoblin: [180, 120, 60], bugbear: [130, 95, 60], faerie: [240, 140, 210], gnome: [235, 205, 90],
  dryad: [70, 130, 70], nymph: [110, 200, 210], centaur: [170, 120, 90], wolfkin: [150, 150, 150], minotaur: [150, 70, 50], lynxkin: [210, 170, 110],
  leonin: [225, 180, 60], scorpionfolk: [190, 140, 60], serpentfolk: [80, 140, 100], morphiccan: [160, 110, 200], merfolk: [40, 130, 170],
  wingedfolk: [230, 230, 240], grey_heraclid: [140, 150, 160], atlantean: [40, 200, 160], halfling: [200, 150, 100], giant: [110, 90, 80],
  half_giant: [150, 120, 100], lizardfolk: [90, 160, 70], mudglider: [130, 110, 70], treefolk: [60, 100, 50], vampire: [160, 20, 40],
};
const TERR_COL = { farmlands: [196, 186, 96], plains: [160, 178, 92], oasis: [80, 190, 150], floodplains: [130, 170, 90], hills: [150, 140, 90],
  forest: [60, 120, 60], jungle: [40, 110, 50], wetlands: [80, 120, 100], taiga: [70, 100, 80], steppe: [190, 180, 110], drylands: [200, 170, 110],
  mountains: [130, 120, 115], desert_mountains: [170, 140, 110], desert: [225, 200, 140],
  reef: [62, 150, 158], kelp: [44, 110, 96], deep: [30, 62, 104] };
// underwater lands keep the look of the sea
const WATER = { reef: [40, 84, 104], kelp: [34, 70, 80], deep: [28, 46, 72] };
// altitude: low green lands, brown hills, white peaks; the floating islands in the sky
const ALT_STOPS = [[0, [70, 120, 70]], [0.25, [150, 160, 90]], [0.5, [160, 120, 80]], [0.75, [125, 100, 90]], [0.95, [235, 235, 240]]];
function altCol(c) {
  if (c.under) return WATER[c.terr] || [28, 46, 72];
  if (c.sky) return [170, 160, 230];
  const a = c.alt || 0;
  for (let i = 1; i < ALT_STOPS.length; i++) if (a <= ALT_STOPS[i][0]) { const [a0, c0] = ALT_STOPS[i - 1], [a1, c1] = ALT_STOPS[i]; const t = (a - a0) / (a1 - a0); return c0.map((v, k) => Math.round(v + (c1[k] - v) * t)); }
  return ALT_STOPS[ALT_STOPS.length - 1][1];
}
const ALT_PT = c => c.under ? 'underwater' : c.sky ? 'in the clouds (floating island)' : c.alt >= 0.75 ? 'very high' : c.alt >= 0.5 ? 'high' : c.alt >= 0.25 ? 'medium' : 'low';
const blend = (a, b, t) => [0, 1, 2].map(k => Math.round(a[k] * (1 - t) + b[k] * t));
function hashCol(str) { let h = 0; for (const ch of str) h = (h * 31 + ch.charCodeAt(0)) | 0; const hue = ((h >>> 0) % 360) / 360; return hsl(hue, 0.45, 0.55); }
function hsl(h, s, l) {
  const f = n => { const k = (n + h * 12) % 12; const a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
  return [f(0), f(8), f(4)];
}
const raceCol = r => RACE_COL[r] || hashCol(r || '?');
const raceName = r => (DATA.races[r] && DATA.races[r].name) || r;
const cultureCol = c => (sim.w.cultures[c] && sim.w.cultures[c].color) || [120, 120, 120];
const cultureName = c => (sim.w.cultures[c] && sim.w.cultures[c].name) || c;
const faithCol = f => (DATA.faiths[f] && DATA.faiths[f].color) || [150, 150, 150];
const faithName = f => (DATA.faiths[f] && DATA.faiths[f].name) || f;
// the regions of the continent (in CK3 they were de jure empires)
const regionName = rg => !rg ? '' : (DATA.regions && (typeof DATA.regions[rg] === 'string' ? DATA.regions[rg] : DATA.regions[rg] && DATA.regions[rg].name)) || rg.replace('og_region_', '').replace(/_/g, ' ').replace(/\b\w/g, m => m.toUpperCase());
const REGION_COLS = [[176, 150, 98], [98, 140, 170], [150, 110, 160], [110, 160, 110], [190, 120, 90], [120, 120, 175], [170, 160, 90], [90, 150, 140], [170, 100, 110], [140, 140, 140], [100, 120, 90]];
const REGION_LIST = [...new Set(DATA.counties.map(c => c.region).filter(Boolean))].sort();
const regionCol = rg => { const i = REGION_LIST.indexOf(rg); return i < 0 ? [100, 100, 100] : REGION_COLS[i % REGION_COLS.length]; };
const ramp = (t, stops) => { t = clamp(t, 0, 1) * (stops.length - 1); const i = Math.min(stops.length - 2, Math.floor(t)); const f = t - i; return stops[i].map((v, k) => Math.round(v + (stops[i + 1][k] - v) * f)); };
const RAMP_POP = [[40, 52, 70], [62, 110, 120], [140, 170, 90], [230, 200, 90], [240, 120, 70]];
const RAMP_DEV = [[50, 45, 60], [90, 80, 140], [80, 150, 170], [150, 210, 140], [240, 235, 160]];
const WILD = [76, 96, 70];
const UNOWNED = [132, 124, 104];
const SEA = [27, 39, 56];
const SERIF = getComputedStyle(document.documentElement).getPropertyValue('--serif').trim() || 'Georgia, serif';

// ------------------------------------------------------------------ map state
const cv = $('#map'), ctx = cv.getContext('2d');
const base = document.createElement('canvas'); base.width = W; base.height = H;
const bctx = base.getContext('2d');
const bimg = bctx.createImageData(W, H);
const MODES = [
  ['political', 'Political'], ['gov', 'Governments'], ['vassals', 'Vassals'], ['diplo', 'Diplomacy'], ['culture', 'Cultures'], ['race', 'Races'], ['diversity', 'Diversity'],
  ['faith', 'Faiths'], ['pop', 'Population'], ['dev', 'Development'], ['terrain', 'Terrain'], ['altitude', 'Altitude'], ['regions', 'Regions'], ['wars', 'Wars'],
];
const GOV_COL = { tribal: [150, 130, 90], feudal: [70, 110, 170], imperial: [150, 50, 60], autocracy: [90, 40, 110], sanctuary: [120, 160, 120],
  queendom: [200, 120, 170], jarldom: [60, 140, 150], clan: [150, 90, 50], khanate: [200, 150, 60], nomadic: [170, 160, 120], confederacy: [110, 170, 80],
  republic: [230, 200, 90], league: [240, 170, 80], council: [150, 190, 200], theocracy: [245, 240, 220], sultanate: [190, 110, 60], emirate: [200, 130, 80],
  vampiric: [140, 20, 40], warlords: [100, 90, 90] };
const DIP_COL = { self: [240, 210, 110], league: [80, 180, 110], alliance: [90, 170, 220], nap: [150, 200, 180], coalition: [170, 140, 220], 'enemy-coal': [200, 90, 160], war: [210, 70, 60], friend: [130, 160, 140], hostile: [150, 100, 90], neutral: [105, 108, 115] };
const govName = g => (sim.GOV[g] && sim.GOV[g].name) || g;
let mode = 'political';
let view = { s: 1, ox: 0, oy: 0 };
let dirtyBase = true, dirtyView = true, lastBaseVer = -1, lastBaseYear = -1;
let labels = [];
let sel = null, history = [];
let hoverC = 0;

function countyColors() {
  const w = sim.w;
  const cols = new Array(NC + 3);
  const selRealm = sel && (sel.t === 'realm' ? sel.id : sel.t === 'char' ? (() => { const c = H_.getC(sel.id); return c && c.titles.length ? H_.topLiege(c).id : null; })() : null);
  const warSides = new Map();
  if (mode === 'wars') for (const war of w.wars) {
    warSides.set(war.att, 'a'); warSides.set(war.def, 'd');
    for (const a of war.aAll) warSides.set(a, 'a'); for (const d of war.dAll) warSides.set(d, 'd');
  }
  let maxDens = 1;
  if (mode === 'pop') for (let i = 1; i <= NC; i++) { const c = w.counties[i]; const d = c.pop / Math.max(1, CAREA[i]); if (d > maxDens) maxDens = d; }
  const selTop = selRealm || (sel && sel.t === 'county' ? w.realmOf[sel.id] : null);
  const dip = new Map();
  if (mode === 'diplo' && selTop) {
    const me = H_.getC(selTop);
    for (const p of w.pacts) if (p.members.includes(selTop)) for (const m of p.members) if (m !== selTop) dip.set(m, p.type);
    for (const p of w.pacts) if (p.type === 'coalition' && p.target === selTop) for (const m of p.members) dip.set(m, 'enemy-coal');
    for (const x of w.wars) { if (x.att === selTop || x.aAll.includes(selTop)) { dip.set(x.def, 'war'); for (const d of x.dAll) dip.set(d, 'war'); } if (x.def === selTop || x.dAll.includes(selTop)) { dip.set(x.att, 'war'); for (const a of x.aAll) dip.set(a, 'war'); } }
    dip.set(selTop, 'self');
    for (const [rid] of w.realms) if (!dip.has(rid)) { const o = H_.getC(rid); if (o && me) { const r = H_.relation(me, o); dip.set(rid, r > 30 ? 'friend' : r < -30 ? 'hostile' : 'neutral'); } }
  }
  for (let i = 1; i <= NC; i++) {
    const c = w.counties[i];
    const rid = w.realmOf[i];
    const realm = rid ? w.realms.get(rid) : null;
    let col;
    if (c.hidden) { cols[i] = SEA; continue; }
    const empty = !c.holder;
    if (c.under && mode !== 'terrain') {
      const water = WATER[c.terr] || SEA;
      let col2 = null;
      if (!realm && ['political', 'gov', 'diplo', 'vassals'].includes(mode)) col2 = water;
      else if (!c.pop && ['culture', 'faith', 'race', 'diversity'].includes(mode)) col2 = water;
      if (col2) { cols[i] = col2; continue; }
    }
    switch (mode) {
      case 'political': col = c.wild ? WILD : realm ? realm.color : UNOWNED; break;
      case 'gov': col = c.wild ? WILD : realm ? (GOV_COL[realm.gov] || [120, 120, 120]) : UNOWNED; break;
      case 'diplo': col = c.wild ? WILD : !realm ? UNOWNED : selTop ? (DIP_COL[dip.get(rid)] || DIP_COL.neutral) : realm.color.map(v => Math.round(v * 0.5 + 50)); break;
      case 'diversity': {
        if (c.wild || !c.pop) { col = c.wild ? WILD : UNOWNED; break; }
        let hh = 0; const byR = {}; for (const g of c.pops) byR[g.r] = (byR[g.r] || 0) + g.n; for (const k in byR) { const q = byR[k] / c.pop; hh += q * q; }
        col = ramp((1 - hh) / 0.65, [[60, 60, 80], [70, 120, 150], [150, 190, 120], [240, 210, 110], [240, 120, 90]]); break;
      }
      case 'vassals': {
        if (c.wild) { col = WILD; break; }
        let h = H_.getC(c.holder);
        if (!h) { col = [90, 90, 90]; break; }
        if (h.id === rid) { col = realm.color.map(v => Math.min(255, v + 25)); break; }
        let x = h, n = 0; while (x.liege && x.liege !== rid && n < 10) { const l = H_.getC(x.liege); if (!l) break; x = l; n++; }
        const p = H_.primaryTitle(x); col = p ? p.c : [120, 120, 120]; break;
      }
      case 'regions': col = regionCol(c.region); break;
      case 'culture': col = c.wild || !c.pop ? WILD : cultureCol(c.cul); break;
      case 'faith': col = c.wild || !c.pop ? WILD : faithCol(c.fai); break;
      case 'race': col = c.wild || !c.pop ? WILD : raceCol(c.race); break;
      case 'pop': col = c.wild ? WILD : ramp(Math.sqrt((c.pop / Math.max(1, CAREA[i])) / maxDens), RAMP_POP); break;
      case 'dev': col = c.wild ? WILD : ramp(c.dev / 70, RAMP_DEV); break;
      case 'terrain': col = c.tmix ? Object.entries(c.tmix).reduce((a, [t, f]) => { const tc = TERR_COL[t] || [140, 140, 140]; return a.map((v, k) => v + tc[k] * f); }, [0, 0, 0]).map(Math.round) : (TERR_COL[c.terr] || [140, 140, 140]); break;
      case 'altitude': col = altCol(c); break;
      case 'wars': {
        const s = warSides.get(rid);
        col = c.occ ? [240, 160, 60] : s === 'a' ? [200, 80, 70] : s === 'd' ? [80, 120, 200] : [88, 92, 100];
        break;
      }
    }
    if (empty && !c.wild && (mode === 'culture' || mode === 'race' || mode === 'faith' || mode === 'diversity')) col = col.map(v => Math.round(v * 0.75 + 30));
    if (selRealm && rid !== selRealm && (mode === 'political' || mode === 'vassals' || mode === 'gov')) col = col.map(v => Math.round(v * 0.45 + 40 * 0.55));
    if (c.under && mode !== 'terrain') col = blend(col, WATER[c.terr] || SEA, 0.45);
    cols[i] = col;
  }
  cols[WASTE] = [96, 92, 86];
  cols[LAKE] = [44, 70, 96];
  return cols;
}

function renderBase() {
  sim.refresh();
  const w = sim.w;
  const cols = countyColors();
  const d = bimg.data;
  const R = new Uint8Array(NC + 3), G = new Uint8Array(NC + 3), B = new Uint8Array(NC + 3);
  for (let i = 1; i < NC + 3; i++) { const c = cols[i] || [0, 0, 0]; R[i] = c[0]; G[i] = c[1]; B[i] = c[2]; }
  const HID = new Uint8Array(NC + 3), UND = new Uint8Array(NC + 3);
  for (let i = 1; i <= NC; i++) { if (w.counties[i].hidden) HID[i] = 1; if (w.counties[i].under) UND[i] = 1; }
  for (let p = 0, q = 0; p < N; p++, q += 4) {
    const c = RAST[p];
    if (c === 0 || HID[c]) { d[q] = SEA[0]; d[q + 1] = SEA[1]; d[q + 2] = SEA[2]; d[q + 3] = 255; continue; }
    const f = UND[c] ? 1 : REL[p] / 232;
    const rv = showRivers ? RIVPX[p] : 0;
    if (rv === 4) continue;                                                // painted below, from the water next to it
    if (rv && !UND[c] && c <= NC) { const k = RIV_COL[rv], g = 0.82 + 0.18 * f; d[q] = k[0] * g; d[q + 1] = k[1] * g; d[q + 2] = k[2] * g; d[q + 3] = 255; continue; }
    d[q] = R[c] * f; d[q + 1] = G[c] * f; d[q + 2] = B[c] * f; d[q + 3] = 255;
  }
  if (showRivers && SEA4P) for (const p of SEA4P.list) {
    const c = RAST[p]; if (!c || HID[c]) continue;
    const s = SEA4P.src[p], q = p * 4;
    d[q + 3] = 255;
    if (s < 0) { d[q] = SEA[0]; d[q + 1] = SEA[1]; d[q + 2] = SEA[2]; continue; }
    d[q] = d[s * 4]; d[q + 1] = d[s * 4 + 1]; d[q + 2] = d[s * 4 + 2];
  }
  const ro = w.realmOf;
  const showCounty = view.s * devicePixelRatio > 2.2 || mode === 'culture' || mode === 'faith' || mode === 'race' || mode === 'pop' || mode === 'dev' || mode === 'terrain' || mode === 'altitude';
  const selC = sel && sel.t === 'county' ? sel.id : 0;
  for (let e = 0; e < EP.length; e++) {
    let a = EA[e], b = EB[e]; const q = EP[e] * 4;
    if (showRivers && RIVPX[EP[e]] === 4) continue;
    if (HID[a]) a = 0; if (HID[b]) b = 0;
    if (a === 0 && b === 0) continue;
    let f;
    if (a === 0 || b === 0) f = 0.55;
    else if (a > NC || b > NC) f = 0.7;
    else if (ro[a] !== ro[b]) f = (ro[a] && ro[b]) || mode === 'political' || mode === 'gov' ? 0.42 : 0.6;
    else if (mode === 'vassals' || mode === 'regions') {
      const ca = w.counties[a], cb = w.counties[b];
      f = (mode === 'vassals' ? ca.holder !== cb.holder : ca.region !== cb.region) ? 0.7 : showCounty ? 0.88 : 1;
    } else f = showCounty ? 0.84 : 1;
    if (selC && (a === selC || b === selC)) { d[q] = 255; d[q + 1] = 240; d[q + 2] = 190; continue; }
    if (f < 1) { d[q] *= f; d[q + 1] *= f; d[q + 2] *= f; }
  }
  bctx.putImageData(bimg, 0, 0);
  computeLabels();
  lastBaseVer = w.version; lastBaseYear = w.year * 7 + w.month;
  dirtyBase = false; dirtyView = true;
  renderLegend();
}

// a coarse grid of the map for placing realm names: the name of a realm goes where its land is widest
const LG = 4, LGW = Math.ceil(W / LG), LGH = Math.ceil(H / LG);
const LGRID = new Uint16Array(LGW * LGH);
for (let y = 0; y < LGH; y++) for (let x = 0; x < LGW; x++) LGRID[y * LGW + x] = RAST[Math.min(H - 1, y * LG + 2) * W + Math.min(W - 1, x * LG + 2)];
function computeLabels() {
  const w = sim.w;
  labels = [];
  if (!['political', 'vassals', 'wars', 'gov', 'diplo'].includes(mode)) return;
  // realm of every cell of land (the seas of amphibious realms do not carry their names)
  const idx = new Map(), rids = [0];
  const lab = new Int32Array(LGW * LGH);
  // realms that are mostly sea (Atlantis among its isles) are named over their waters too
  const landN = new Map(), seaN = new Map();
  for (let i = 0; i < LGRID.length; i++) {
    const ci = LGRID[i]; if (!ci || ci > NC) continue;
    const c = w.counties[ci], rid = w.realmOf[ci]; if (!rid || c.hidden) continue;
    const m = c.under ? seaN : landN; m.set(rid, (m.get(rid) || 0) + 1);
  }
  for (let i = 0; i < lab.length; i++) {
    const ci = LGRID[i]; if (!ci || ci > NC) continue;
    const c = w.counties[ci]; if (c.hidden) continue;
    const rid = w.realmOf[ci]; if (!rid) continue;
    if (c.under && (landN.get(rid) || 0) > (seaN.get(rid) || 0) * 0.25) continue;
    let k = idx.get(rid); if (k == null) { k = rids.length; idx.set(rid, k); rids.push(rid); }
    lab[i] = k;
  }
  // distance (in cells) to the edge of the realm: two-pass chamfer
  const D = new Float32Array(lab.length);
  for (let y = 0; y < LGH; y++) for (let x = 0; x < LGW; x++) {
    const i = y * LGW + x, k = lab[i];
    if (!k) { D[i] = 0; continue; }
    const edge = x === 0 || y === 0 || x === LGW - 1 || y === LGH - 1 || lab[i - 1] !== k || lab[i + 1] !== k || lab[i - LGW] !== k || lab[i + LGW] !== k;
    D[i] = edge ? 1 : 1e9;
  }
  for (let y = 1; y < LGH; y++) for (let x = 1; x < LGW - 1; x++) { const i = y * LGW + x; if (D[i] > 1) D[i] = Math.min(D[i], D[i - 1] + 1, D[i - LGW] + 1, D[i - LGW - 1] + 1.414, D[i - LGW + 1] + 1.414); }
  for (let y = LGH - 2; y >= 0; y--) for (let x = LGW - 2; x >= 1; x--) { const i = y * LGW + x; if (D[i] > 1) D[i] = Math.min(D[i], D[i + 1] + 1, D[i + LGW] + 1, D[i + LGW + 1] + 1.414, D[i + LGW - 1] + 1.414); }
  // the widest point of each realm (ties: towards its centre), and its land area
  const best = new Int32Array(rids.length).fill(-1), area = new Float64Array(rids.length), sx = new Float64Array(rids.length), sy = new Float64Array(rids.length);
  for (let i = 0; i < lab.length; i++) { const k = lab[i]; if (!k) continue; area[k]++; sx[k] += i % LGW; sy[k] += (i / LGW) | 0; }
  for (let i = 0; i < lab.length; i++) {
    const k = lab[i]; if (!k) continue;
    const b = best[k];
    if (b < 0 || D[i] > D[b] + 0.01) { best[k] = i; continue; }
    if (Math.abs(D[i] - D[b]) <= 0.01) {
      const cx = sx[k] / area[k], cy = sy[k] / area[k];
      const di = (i % LGW - cx) ** 2 + (((i / LGW) | 0) - cy) ** 2, db = (b % LGW - cx) ** 2 + (((b / LGW) | 0) - cy) ** 2;
      if (di < db) best[k] = i;
    }
  }
  // a few places for each name: the widest point, then the widest points away from it
  const cand = Array.from({ length: rids.length }, () => []);
  for (let k = 1; k < rids.length; k++) if (best[k] >= 0) cand[k].push(best[k]);
  for (let pass = 0; pass < 4; pass++) {
    const nb = new Int32Array(rids.length).fill(-1);
    for (let i = 0; i < lab.length; i++) {
      const k = lab[i]; if (!k || !cand[k].length || D[i] < 3) continue;
      const x = i % LGW, y = (i / LGW) | 0;
      if (cand[k].some(j => Math.abs(j % LGW - x) + Math.abs(((j / LGW) | 0) - y) < 14)) continue;
      if (nb[k] < 0 || D[i] > D[nb[k]]) nb[k] = i;
    }
    for (let k = 1; k < rids.length; k++) if (nb[k] >= 0 && D[nb[k]] >= D[cand[k][0]] * 0.4) cand[k].push(nb[k]);
  }
  for (let k = 1; k < rids.length; k++) {
    const rid = rids[k], top = H_.getC(rid), r = w.realms.get(rid);
    if (!top || !r || !cand[k].length) continue;
    const a = area[k] * LG * LG; if (a < 600 && r.counties.length < 2) continue;
    const p = H_.primaryTitle(top);
    const name = (p ? H_.titleName(p) : H_.fullName(top)).toUpperCase();
    const spots = cand[k].map(i => {
      const gx = i % LGW, gy = (i / LGW) | 0;
      // room for the name: the run of the realm's land along that row, and the height around the point
      let x0 = gx, x1 = gx; while (x0 > 0 && lab[gy * LGW + x0 - 1] === k) x0--; while (x1 < LGW - 1 && lab[gy * LGW + x1 + 1] === k) x1++;
      const runW = (x1 - x0 + 1) * LG, hgt = D[i] * 2 * LG;
      const fs = clamp(Math.min(Math.max(runW * 0.9, Math.sqrt(a) * 1.5) / (name.length * 0.85), hgt * 0.9, Math.sqrt(a) * 0.4), 4, 46);
      return { x: (x0 + x1 + 1) / 2 * LG, y: (gy + 0.5) * LG, fs, run: runW };
    });
    labels.push({ x: spots[0].x, y: spots[0].y, fs: spots[0].fs, spots, name, a, rid });
  }
  labels.sort((a, b) => b.a - a.a);
}

function fitView() {
  const cw = cv.clientWidth, ch = cv.clientHeight;
  const s = Math.min(cw / W, ch / H) * 0.98;
  view = { s, ox: (cw - W * s) / 2, oy: (ch - H * s) / 2 };
  dirtyView = true;
}
function resize() {
  const dpr = devicePixelRatio || 1;
  cv.width = Math.round(cv.clientWidth * dpr); cv.height = Math.round(cv.clientHeight * dpr);
  dirtyView = true;
}
function drawView() {
  const dpr = devicePixelRatio || 1;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = rgb(SEA); ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.setTransform(view.s * dpr, 0, 0, view.s * dpr, view.ox * dpr, view.oy * dpr);
  ctx.imageSmoothingEnabled = view.s * dpr < 2;
  ctx.drawImage(base, 0, 0);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // labels
  const placed = [];
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const L of labels) {
    let f = 0, box = null, x = 0, y = 0;
    const spots = L.spots || [L];
    for (let si = 0; si < spots.length && !box; si++) {         // a smaller name, or another place inside the realm, rather than no name
      const sp = spots[si];
      for (const m of [1, 0.8, 0.65]) {
        const ff = Math.min(sp.fs * view.s * m, 38); if (ff < 7) continue;
        const sx = sp.x * view.s + view.ox, sy = sp.y * view.s + view.oy;
        ctx.font = `600 ${ff}px ${SERIF}`;
        const tw = ctx.measureText(L.name).width + ff * 0.12 * L.name.length + 6;
        if (si > 0 && tw > sp.run * view.s * 1.8) continue;     // elsewhere, only where the name fits in the land
        const bx = [sx - tw / 2, sy - ff / 2, sx + tw / 2, sy + ff / 2];
        if (bx[2] < 0 || bx[0] > cv.clientWidth || bx[3] < 0 || bx[1] > cv.clientHeight) continue;
        if (placed.some(b => !(bx[2] < b[0] || bx[0] > b[2] || bx[3] < b[1] || bx[1] > b[3]))) continue;
        f = ff; box = bx; x = sx; y = sy; break;
      }
    }
    if (!box) continue;
    ctx.font = `600 ${f}px ${SERIF}`;
    placed.push(box);
    ctx.save();
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${(f * 0.12).toFixed(1)}px`;
    ctx.lineWidth = Math.max(2, f / 6); ctx.strokeStyle = 'rgba(10,12,16,.75)'; ctx.lineJoin = 'round';
    ctx.strokeText(L.name, x, y);
    ctx.fillStyle = sel && sel.t === 'realm' && sel.id === L.rid ? '#ffe9a8' : 'rgba(250,246,236,.95)';
    ctx.fillText(L.name, x, y);
    ctx.restore();
  }
  dirtyView = false;
}

// ------------------------------------------------------------------ interaction
function screenToRaster(x, y) { return [(x - view.ox) / view.s, (y - view.oy) / view.s]; }
function countyAt(x, y) {
  const [rx, ry] = screenToRaster(x, y);
  const ix = Math.floor(rx), iy = Math.floor(ry);
  if (ix < 0 || iy < 0 || ix >= W || iy >= H) return 0;
  const c = RAST[iy * W + ix];
  return c >= 1 && c <= NC && !sim.w.counties[c].hidden ? c : 0;
}
function zoomAt(f, x, y) {
  const ns = clamp(view.s * f, fitScale() * 0.7, 14);
  const k = ns / view.s;
  view.ox = x - (x - view.ox) * k; view.oy = y - (y - view.oy) * k; view.s = ns;
  dirtyView = true;
  maybeCountyBorders();
}
function fitScale() { return Math.min(cv.clientWidth / W, cv.clientHeight / H) * 0.98; }
let lastShowCounty = null;
function maybeCountyBorders() { const s = view.s * devicePixelRatio > 2.2; if (s !== lastShowCounty) { lastShowCounty = s; dirtyBase = true; } }
function centerOn(x, y, s) {
  if (s) view.s = Math.max(view.s, s);
  view.ox = cv.clientWidth / 2 - x * view.s; view.oy = cv.clientHeight / 2 - y * view.s; dirtyView = true; maybeCountyBorders();
}

const pointers = new Map();
let dragStart = null, pinch = null, moved = false;
cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
  if (pointers.size === 1) { dragStart = { x: e.offsetX, y: e.offsetY, ox: view.ox, oy: view.oy }; moved = false; cv.classList.add('drag'); }
  if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s: view.s }; }
});
cv.addEventListener('pointermove', e => {
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
  if (pointers.size === 2 && pinch) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    zoomAt((pinch.s * d / pinch.d) / view.s, mx, my); moved = true; return;
  }
  if (dragStart && pointers.size === 1) {
    const dx = e.offsetX - dragStart.x, dy = e.offsetY - dragStart.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
    if (moved) { view.ox = dragStart.ox + dx; view.oy = dragStart.oy + dy; dirtyView = true; }
    hideTip(); return;
  }
  if (e.pointerType === 'mouse') showTip(e.offsetX, e.offsetY);
});
const endPointer = e => {
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinch = null;
  if (pointers.size === 0) {
    cv.classList.remove('drag');
    if (dragStart && !moved) { const c = countyAt(e.offsetX, e.offsetY); if (c) select({ t: 'county', id: c }); }
    dragStart = null;
  }
};
cv.addEventListener('pointerup', endPointer);
cv.addEventListener('pointercancel', endPointer);
cv.addEventListener('pointerleave', hideTip);
cv.addEventListener('wheel', e => { e.preventDefault(); zoomAt(Math.exp(-e.deltaY * 0.0015), e.offsetX, e.offsetY); }, { passive: false });
cv.addEventListener('dblclick', e => { const c = countyAt(e.offsetX, e.offsetY); if (c && sim.w.realmOf[c]) select({ t: 'realm', id: sim.w.realmOf[c] }); });
$('#zin').onclick = () => zoomAt(1.4, cv.clientWidth / 2, cv.clientHeight / 2);
$('#zout').onclick = () => zoomAt(1 / 1.4, cv.clientWidth / 2, cv.clientHeight / 2);
$('#zfit').onclick = () => { fitView(); maybeCountyBorders(); };

const tip = $('#tooltip');
function hideTip() { tip.classList.add('hidden'); hoverC = 0; }
function showTip(x, y) {
  const c = countyAt(x, y);
  if (!c) { hideTip(); return; }
  hoverC = c;
  const w = sim.w, cty = w.counties[c];
  const h = H_.getC(cty.holder);
  const top = w.realmOf[c] ? H_.getC(w.realmOf[c]) : null;
  let extra = '';
  const mix = cty.pops.slice().sort((a, b) => b.n - a.n).slice(0, 3).map(g => `${raceName(g.r)} ${Math.round(g.n / Math.max(1, cty.pop) * 100)}%`).join(' · ');
  if (mode === 'culture') extra = cultureName(cty.cul);
  else if (mode === 'faith') extra = faithName(cty.fai);
  else if (mode === 'race' || mode === 'diversity') extra = mix;
  else if (mode === 'gov') extra = top ? govName(H_.govKey(top)) : '';
  else if (mode === 'diplo' && top && sel) { const meId = sel.t === 'realm' ? sel.id : sel.t === 'county' ? sim.w.realmOf[sel.id] : null; const me = H_.getC(meId); if (me && me !== top) extra = 'Relation: ' + Math.round(H_.relation(me, top)); }
  else if (mode === 'pop') extra = fmtPop(cty.pop) + ' inhabitants';
  else if (mode === 'dev') extra = 'Development ' + Math.round(cty.dev);
  else if (mode === 'terrain') extra = C_.TERRAIN_PT[cty.terr] || cty.terr;
  else if (mode === 'altitude') extra = 'altitude ' + ALT_PT(cty);
  else if (mode === 'regions') extra = regionName(cty.region);
  tip.innerHTML = `<div class="tt">${esc(cty.n)}</div>${cty.wild ? '<div>Untamed land</div>' : cty.free ? '<div>Neutral island — it belongs to no one</div>' : !cty.holder ? '<div>Unowned land</div>' : ''}<div>${esc(top ? H_.realmName(top) : '')}</div>${h && !h.ph && h !== top ? `<div style="color:var(--ink3)">${esc(H_.styledName(h))}</div>` : ''}${extra ? `<div style="color:var(--ink2)">${esc(extra)}</div>` : ''}`;
  tip.classList.remove('hidden');
  const r = $('#mapwrap').getBoundingClientRect();
  tip.style.left = Math.min(x + 14, r.width - 290) + 'px'; tip.style.top = Math.min(y + 14, r.height - 90) + 'px';
}

// modes
$('#modes').innerHTML = MODES.map(([k, l]) => `<button data-mode="${k}" class="${k === mode ? 'on' : ''}">${l}</button>`).join('') + (RIVERS_N ? `<button data-rivers="1" class="on" title="Show or hide the rivers">≈ Rivers</button>` : '');
$('#modes').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.rivers) { showRivers = !showRivers; b.classList.toggle('on', showRivers); dirtyBase = true; return; }
  mode = b.dataset.mode;
  document.querySelectorAll('#modes button[data-mode]').forEach(x => x.classList.toggle('on', x === b));
  dirtyBase = true;
};

function renderLegend() {
  const lg = $('#legend');
  const w = sim.w;
  const count = (fn) => { const m = new Map(); for (let i = 1; i <= NC; i++) { const c = w.counties[i]; if (c.wild || c.hidden || !c.pop) continue; const k = fn(c); m.set(k, (m.get(k) || 0) + 1); } return [...m].sort((a, b) => b[1] - a[1]); };
  const popBy = (fn) => { const m = new Map(); let t = 0; for (let i = 1; i <= NC; i++) { const c = w.counties[i]; if (c.hidden) continue; for (const g of c.pops) { const k = fn(g, c); m.set(k, (m.get(k) || 0) + g.n); t += g.n; } } return [...m].sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, v / Math.max(1, t)]); };
  let html = '';
  if (mode === 'culture') html = `<div class="lt">Majority culture (territories)</div>` + count(c => c.cul).slice(0, 14).map(([k, n]) => `<div class="row"><span class="sw" style="background:${rgb(cultureCol(k))}"></span>${esc(cultureName(k))} <span style="color:var(--ink3)">${n}</span></div>`).join('');
  else if (mode === 'faith') html = `<div class="lt">Faiths</div>` + count(c => c.fai).slice(0, 14).map(([k, n]) => `<div class="row"><span class="sw" style="background:${rgb(faithCol(k))}"></span>${esc(faithName(k))} <span style="color:var(--ink3)">${n}</span></div>`).join('');
  else if (mode === 'race') html = `<div class="lt">Majority race · % of world population</div>` + popBy(g => g.r).slice(0, 16).map(([k, f]) => `<div class="row"><span class="sw" style="background:${rgb(raceCol(k))}"></span>${esc(raceName(k))} <span style="color:var(--ink3)">${(f * 100).toFixed(1)}%</span></div>`).join('');
  else if (mode === 'diversity') html = `<div class="lt">Diversity of peoples</div><div class="grad" style="background:linear-gradient(90deg,rgb(60,60,80),rgb(70,120,150),rgb(150,190,120),rgb(240,210,110),rgb(240,120,90))"></div><div style="display:flex;justify-content:space-between;color:var(--ink3)"><span>a single people</span><span>very mixed</span></div>`;
  else if (mode === 'regions') { const m = new Map(); for (let i = 1; i < w.counties.length; i++) { const c = w.counties[i]; if (c && c.region && !c.under) m.set(c.region, (m.get(c.region) || 0) + 1); } html = `<div class="lt">Regions of the continent</div>` + [...m].sort((a, b) => b[1] - a[1]).map(([k, n]) => `<div class="row"><span class="sw" style="background:${rgb(regionCol(k))}"></span>${esc(regionName(k))} <span style="color:var(--ink3)">${n}</span></div>`).join(''); }
  else if (mode === 'gov') { const m = new Map(); for (const r of w.realms.values()) m.set(r.gov, (m.get(r.gov) || 0) + r.counties.length); html = `<div class="lt">Forms of government (territories)</div>` + [...m].sort((a, b) => b[1] - a[1]).map(([k, n]) => `<div class="row"><span class="sw" style="background:${rgb(GOV_COL[k] || [120, 120, 120])}"></span>${esc(govName(k))} <span style="color:var(--ink3)">${n}</span></div>`).join('') + `<div class="row"><span class="sw" style="background:${rgb(UNOWNED)}"></span>Unowned</div><div class="row"><span class="sw" style="background:${rgb(WATER.reef)}"></span>Unowned sea (underwater)</div>`; }
  else if (mode === 'diplo') html = `<div class="lt">Diplomacy${sel ? '' : ' — select a realm'}</div>` + [['self', 'Selected'], ['league', 'League / confederation'], ['alliance', 'Alliance'], ['nap', 'Non-aggression'], ['coalition', 'Coalition (member)'], ['enemy-coal', 'Coalition against it'], ['war', 'At war'], ['friend', 'Good relation'], ['hostile', 'Bad relation'], ['neutral', 'Neutral']].map(([k, l]) => `<div class="row"><span class="sw" style="background:${rgb(DIP_COL[k])}"></span>${l}</div>`).join('');
  else if (mode === 'pop') html = `<div class="lt">Population density</div><div class="grad" style="background:linear-gradient(90deg,${RAMP_POP.map(rgb).join(',')})"></div><div style="display:flex;justify-content:space-between;color:var(--ink3)"><span>low</span><span>high</span></div>`;
  else if (mode === 'dev') html = `<div class="lt">Development</div><div class="grad" style="background:linear-gradient(90deg,${RAMP_DEV.map(rgb).join(',')})"></div><div style="display:flex;justify-content:space-between;color:var(--ink3)"><span>0</span><span>70+</span></div>`;
  else if (mode === 'altitude') html = `<div class="lt">Altitude</div>` + [['low', altCol({ alt: 0.05 })], ['medium', altCol({ alt: 0.35 })], ['high', altCol({ alt: 0.6 })], ['very high', altCol({ alt: 0.85 })], ['peaks', altCol({ alt: 1 })], ['in the clouds', altCol({ sky: 1 })]].map(([k, c]) => `<div class="row"><span class="sw" style="background:${rgb(c)}"></span>${k}</div>`).join('');
  else if (mode === 'terrain') html = `<div class="lt">Terrain</div>` + Object.entries(TERR_COL).map(([k, c]) => `<div class="row"><span class="sw" style="background:${rgb(c)}"></span>${esc(C_.TERRAIN_PT[k] || k)}</div>`).join('');
  else if (mode === 'wars') html = `<div class="lt">Wars</div><div class="row"><span class="sw" style="background:rgb(200,80,70)"></span>Attackers</div><div class="row"><span class="sw" style="background:rgb(80,120,200)"></span>Defenders</div><div class="row"><span class="sw" style="background:rgb(240,160,60)"></span>Occupied</div><div style="color:var(--ink3);margin-top:4px">${w.wars.length} active war(s)</div>`;
  else if (mode === 'vassals') html = `<div class="lt">Vassals</div><div style="color:var(--ink3);max-width:200px">Each colour is a direct vassal of the sovereign; the lightest shade is the personal demesne.</div>`;
  lg.innerHTML = html;
  lg.classList.toggle('hidden', !html);
}

// ------------------------------------------------------------------ time controls
const SPEEDS = [['1 month/s', 1], ['1 year/s', 7], ['10 years/s', 70], ['50 years/s', 350], ['Max.', 1e9]];
let speed = saved.speed != null ? saved.speed : 2;
let lastHdrVer = -1;
let running = false, acc = 0, lastTs = 0, gotoTarget = null, lastPanel = 0, lastBaseT = 0;
$('#speeds').innerHTML = SPEEDS.map(([l], i) => `<button data-i="${i}" class="${i === speed ? 'on' : ''}">${l}</button>`).join('');
$('#speeds').onclick = e => { const b = e.target.closest('button'); if (!b) return; speed = +b.dataset.i; document.querySelectorAll('#speeds button').forEach(x => x.classList.toggle('on', x === b)); persist(); };
function setRunning(r) {
  if (r && sim.ended()) { toast('The simulation has ended: the Age of Renewal began (5001 AGT).'); r = false; }
  running = r; $('#play').textContent = r ? '❚❚' : '▶'; if (!r) { gotoTarget = null; $('#progress').classList.add('hidden'); dirtyBase = true; renderPanel(true); } lastTs = performance.now(); acc = 0; }
$('#play').onclick = () => setRunning(!running);
document.addEventListener('keydown', e => { if (e.code === 'Space' && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); setRunning(!running); } });
function startGoto() {
  let y = parseInt($('#gotoYear').value, 10);
  if (y > sim.END_YEAR) y = sim.END_YEAR;
  if (!y || y <= sim.w.year) return;
  gotoTarget = { y, from: sim.w.year };
  $('#progress').classList.remove('hidden');
  if (!running) setRunning(true);
  gotoTarget = { y, from: sim.w.year };
  $('#progress').classList.remove('hidden');
}
$('#gotoBtn').onclick = startGoto;
$('#gotoYear').addEventListener('keydown', e => { if (e.key === 'Enter') startGoto(); });

function frame(ts) {
  if (running) {
    const w = sim.w;
    const dt = Math.min(250, ts - lastTs); lastTs = ts;
    const mps = gotoTarget ? 1e9 : SPEEDS[speed][1];
    acc += mps * dt / 1000;
    const t0 = performance.now();
    const budget = mps > 1000 ? 30 : 22;
    while (acc >= 1 && performance.now() - t0 < budget) {
      sim.step(1); acc--;
      if (gotoTarget && w.year >= gotoTarget.y) { setRunning(false); break; }
      if (sim.ended()) { setRunning(false); toast('End of the simulation: the Age of Renewal began (5001 AGT).'); break; }
    }
    if (mps > 1000) acc = Math.min(acc, 50);
    if (gotoTarget) {
      const f = (w.year - gotoTarget.from) / Math.max(1, gotoTarget.y - gotoTarget.from);
      $('#progressbar').style.width = (f * 100).toFixed(1) + '%';
      $('#progresstxt').textContent = `Simulating up to ${gotoTarget.y} AGT… ${w.year} AGT`;
    }
    const interval = mps >= 350 ? 260 : mps >= 70 ? 160 : 90;
    if (ts - lastBaseT > interval && (sim.w.version !== lastBaseVer || mode === 'pop' || mode === 'dev' || mode === 'wars')) { dirtyBase = true; }
    if (ts - lastPanel > (mps >= 70 ? 700 : 400)) { renderHeader(); renderPanel(false); lastPanel = ts; }
  } else if (sim.w.version !== lastHdrVer) { lastHdrVer = sim.w.version; renderHeader(); }
  if (dirtyBase) { renderBase(); lastBaseT = ts; }
  if (dirtyView) drawView();
  requestAnimationFrame(frame);
}

function renderHeader() {
  const w = sim.w;
  $('#date').textContent = H_.dateStr();
  $('#era').textContent = `${H_.ageName()} · year ${nf(H_.ageYear())} of the age`;
  let pop = 0, vis = 0, own = 0; for (let i = 1; i <= NC; i++) { const c = w.counties[i]; if (c.hidden) continue; pop += c.pop; if (c.under) continue; vis++; if (c.holder) own++; }
  const realms = w.realms.size;
  $('#counters').innerHTML = `<span>⚔ <b>${w.wars.length}</b> wars</span><span>♜ <b>${realms}</b> independent realms</span><span>☗ <b>${fmtPop(pop)}</b> inhabitants</span><span>◌ <b>${Math.round((1 - own / Math.max(1, vis)) * 100)}%</b> unowned land</span><span>☺ <b>${nf(w.living.length)}</b> characters</span><span>⌛ <b>${nf(w.year - (sim.S.start === 11 ? 11 : 1))}</b> years simulated</span>`;
}

// ------------------------------------------------------------------ panel
const TABS = [['sel', 'Selection'], ['realms', 'Realms'], ['chron', 'Chronicle'], ['stats', 'Statistics'], ['races', 'Races'], ['settings', 'World'], ['about', 'About']];
let tab = 'sel';
$('#tabs').innerHTML = TABS.map(([k, l]) => `<button data-tab="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('');
$('#tabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; setTab(b.dataset.tab); };
function setTab(t) { tab = t; document.querySelectorAll('#tabs button').forEach(x => x.classList.toggle('on', x.dataset.tab === t)); renderPanel(true); }

function select(s, noPush) {
  if (sel && !noPush) history.push(sel);
  if (history.length > 50) history.shift();
  sel = s;
  setTab('sel');
  dirtyBase = true;
}
document.addEventListener('click', e => {
  const a = e.target.closest('[data-sel]');
  if (!a) return;
  e.preventDefault();
  const [t, ...rest] = a.dataset.sel.split(':');
  const id = rest.join(':');
  select({ t, id: t === 'county' ? +id : t === 'war' ? +id : id });
  if (a.dataset.center) centerSel();
});
function centerSel() {
  if (!sel) return;
  const w = sim.w;
  let cs = [];
  if (sel.t === 'county') cs = [sel.id];
  else if (sel.t === 'realm') cs = (w.realms.get(sel.id) || { counties: [] }).counties;
  else if (sel.t === 'title') { const t = H_.T(sel.id); cs = t ? (t.ci ? [t.ci] : t.dj) : []; }
  else if (sel.t === 'char') { const c = H_.getC(sel.id); if (c) cs = c.titles.map(k => H_.T(k).ci).filter(Boolean); }
  if (!cs.length) return;
  let sx = 0, sy = 0, a = 0, minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
  for (const ci of cs) { const c = w.counties[ci]; sx += c.x * CAREA[ci]; sy += c.y * CAREA[ci]; a += CAREA[ci]; minx = Math.min(minx, c.x); maxx = Math.max(maxx, c.x); miny = Math.min(miny, c.y); maxy = Math.max(maxy, c.y); }
  const span = Math.max(maxx - minx, maxy - miny, 60) * 1.5;
  const s = clamp(Math.min(cv.clientWidth, cv.clientHeight) / span, fitScale(), 8);
  view.s = s;
  centerOn(sx / a, sy / a);
}

const L = (t, id, text, center) => `<span class="lk" data-sel="${t}:${esc(id)}"${center ? ' data-center="1"' : ''}>${esc(text)}</span>`;
const charL = ch => ch ? L('char', ch.id, H_.fullName(ch)) + (ch.dead != null ? ' †' : '') : '—';
const titleL = t => t ? L('title', t.k, `${H_.titleRank(t)} of ${H_.deN(t.n)}${t.alias ? ` (${t.alias})` : ''}`) : '—';
const realmL = top => top ? L('realm', top.id, H_.realmName(top)) : '—';
const countyL = ci => L('county', ci, sim.w.counties[ci].n);
const swatch = c => `<span class="sw" style="background:${rgb(c)}"></span>`;
const fmtYear = y => `${Math.floor(y)} AGT`;

let lastChronLen = -1, chronLimit = 300;
function renderPanel(force) {
  const body = $('#tabbody');
  if (!force && (tab === 'races' || tab === 'settings' || tab === 'about')) return;
  if (!force && tab === 'chron' && sim.w.chron.length === lastChronLen) return;
  const st = body.scrollTop;
  let html = '';
  try {
    if (tab === 'sel') html = renderSel();
    else if (tab === 'realms') html = renderRealms();
    else if (tab === 'chron') html = renderChron();
    else if (tab === 'stats') html = renderStats();
    else if (tab === 'races') html = renderRaces();
    else if (tab === 'settings') html = renderSettings();
    else if (tab === 'about') html = renderAbout();
  } catch (e) { console.error(e); html = `<div class="empty">Error showing: ${esc(e.message)}</div>`; }
  body.innerHTML = html;
  if (!force) body.scrollTop = st;
  if (tab === 'stats') drawCharts();
  if (tab === 'chron') bindChron();
  if (tab === 'races') bindRaces();
  if (tab === 'settings') bindSettings();
}

function backLink() { return history.length ? `<span class="lk back" id="backBtn">← back</span>` : ''; }
document.addEventListener('click', e => { if (e.target.id === 'backBtn') { sel = history.pop() || null; dirtyBase = true; renderPanel(true); } });

function renderSel() {
  if (!sel) return `<div class="empty"><div class="sigil big" style="margin:0 auto 14px;animation:none">✦</div>Tap or click a territory on the map to see who rules it, and its culture, faith and race.<br><br>Double-click selects the whole realm.<br><br>Use <b>▶</b> to set history in motion.</div>`;
  if (sel.t === 'county') return backLink() + renderCounty(sel.id);
  if (sel.t === 'char') return backLink() + renderChar(sel.id);
  if (sel.t === 'realm') return backLink() + renderRealm(sel.id);
  if (sel.t === 'title') return backLink() + renderTitle(sel.id);
  if (sel.t === 'war') return backLink() + renderWar(sel.id);
  return '';
}

function renderCounty(ci) {
  const w = sim.w, c = w.counties[ci];
  const h = H_.getC(c.holder), top = w.realmOf[ci] ? H_.getC(w.realmOf[ci]) : null;
  const d = H_.T(c.d), k = d && H_.T(d.p), e = k && H_.T(k.p);
  const chain = [];
  let x = h, n = 0; while (x && n < 8) { chain.push(x); x = x.liege ? H_.getC(x.liege) : null; n++; }
  const war = c.occ ? w.wars.find(q => q.id === c.occ) : null;
  const claims = [];
  for (const [dyn, m] of w.claims) { const exp = m.get(ci); if (exp && exp > w.year) { const dn = w.dyns.get(dyn); claims.push(dn ? dn.name : dyn); } }
  const groups = c.pops.slice().sort((a, b) => b.n - a.n);
  const popRows = groups.map(g => { const f = g.n / Math.max(1, c.pop); return `<div class="barrow"><div class="lbl" title="${esc(raceName(g.r))} · culture ${esc(cultureName(g.c))} · faith ${esc(faithName(g.f))}">${swatch(raceCol(g.r))}${esc(raceName(g.r))} <span style="color:var(--ink3)">· ${esc(cultureName(g.c))} · ${esc(faithName(g.f))}</span></div><div class="bar"><div style="width:${(f * 100).toFixed(1)}%;background:${rgb(raceCol(g.r))}"></div></div><div class="pc">${f < 0.01 ? '<1' : Math.round(f * 100)}%</div></div>`; }).join('');
  return `<h2>${esc(c.n)}</h2><div class="sub">Territory${c.wild ? ' · <b style="color:var(--green)">untamed land</b>' : c.free ? ' · <b style="color:#c9b98a">free land, without government</b>' : !c.holder ? ' · <b style="color:#c9b98a">unowned land</b>' : ''}${c.mod ? ' · ' + esc(c.mod) : ''}</div>
  <div class="btnrow"><button class="btn small" data-sel="county:${ci}" data-center="1">Centre on map</button>${top && !top.ph ? `<button class="btn small" data-sel="realm:${top.id}">View realm</button>` : ''}</div>
  <div class="kv">
    <div>Lord</div><div>${h ? charL(h) + ` <span style="color:var(--ink3)">(${esc(H_.rulerTitle(h))}, ${esc(raceName(h.race))})</span>` : 'nobody'}</div>
    <div>Realm</div><div>${top ? realmL(top) + ` <span style="color:var(--ink3)">· ${esc(govName(H_.govKey(top)))}</span>` : '—'}</div>
    ${chain.length > 2 ? `<div>Hierarchy</div><div>${chain.slice(1).map(charL).join(' › ')}</div>` : ''}
    <div>Region</div><div>${esc(regionName(c.region) || '—')}</div>
    ${c.under ? '<div>World</div><div>Underwater — only merfolk, sea elves and Atlanteans can live and rule here</div>' : ''}
    <div>Altitude</div><div>${ALT_PT(c)}</div>
    <div>Terrain</div><div>${c.tmix ? Object.entries(c.tmix).map(([t, f]) => `${esc(C_.TERRAIN_PT[t] || t)} ${Math.round(f * 100)}%`).join(', ') : esc(C_.TERRAIN_PT[c.terr] || c.terr)}</div>
    <div>Population</div><div>${c.wild ? '—' : fmtPop(c.pop)} <span style="color:var(--ink3)">/ capacity ${fmtPop(H_.capacity(c))}</span></div>
    <div>Coast</div><div>${c.coast ? 'yes' : 'no'}</div>
    ${c.river ? `<div>River</div><div>${RIVER_PT[c.river]}${c.rx.length ? ` <span style="color:var(--ink3)">· river border with ${c.rx.map(j => esc(w.counties[j].n)).join(', ')}</span>` : ''}</div>` : c.rx.length ? `<div>River</div><div><span style="color:var(--ink3)">river border with ${c.rx.map(j => esc(w.counties[j].n)).join(', ')}</span></div>` : ''}
    <div>Development</div><div>${Math.round(c.dev)}</div>
    <div>Faith</div><div>${swatch(faithCol(c.fai))} ${esc(faithName(c.fai))}</div>
    ${c.holy.length ? `<div>Holy site</div><div>${c.holy.map(f => esc(faithName(f))).join(', ')}</div>` : ''}
    ${war ? `<div>Occupied</div><div>${L('war', war.id, war.name)}</div>` : ''}
    ${claims.length ? `<div>Claims</div><div>${claims.slice(0, 6).map(esc).join(', ')}</div>` : ''}
    <div>In the realm since</div><div>${c.realmSince} AGT</div>
  </div>
  ${groups.length ? `<h3>Who lives there (race · culture · faith)</h3>${popRows}<div class="note">Each culture belongs to certain peoples (Werdmagi is the minotaurs'; Grianua, Rixlan, Shalendra or the Wildlands gather several). A group only adopts its ruler's culture if it can be theirs, and with the culture comes the faith.</div>` : ''}`;
}

function portrait(ch) {
  const col = raceCol(ch.race);
  const ini = (ch.name || '?').slice(0, 1) + ((H_.fullName(ch).split(' ')[1] || '').slice(0, 1));
  return `<div class="portrait${ch.dead != null || ch.gone ? ' dead' : ''}" style="background:radial-gradient(circle at 35% 30%, ${rgb(col.map(v => Math.min(255, v + 50)))}, ${rgb(col)})">${ch.titles.length ? '<span class="crown">♛</span>' : ''}${esc(ini)}</div>`;
}
function renderChar(id) {
  const w = sim.w, ch = H_.getC(id);
  if (!ch) return `<div class="empty">This character is lost to history.</div>`;
  const d = sim.demo[ch.race] || {};
  const age = H_.ageOf(ch);
  const dyn = w.dyns.get(ch.dyn);
  const p = H_.primaryTitle(ch);
  const liege = H_.getC(ch.liege);
  const sp = H_.getC(ch.spouse);
  const kids = ch.kids.map(H_.getC).filter(Boolean).sort((a, b) => a.born - b.born);
  const parents = [H_.getC(ch.father), H_.getC(ch.mother)].filter(Boolean);
  const sibs = []; const fa = H_.getC(ch.father) || H_.getC(ch.mother);
  if (fa) for (const k of fa.kids) { const s = H_.getC(k); if (s && s !== ch) sibs.push(s); }
  const status = ch.dead != null ? `Died in ${fmtYear(ch.dead)} (${esc(H_.causePT(ch.cause))})` : ch.gone ? `Left history in ${ch.gone} AGT` : 'Alive';
  const life = ch.life < 0 ? 'immortal' : H_.fmtAge(ch.life);
  const heirs = ch.titles.length && ch.dead == null ? H_.heirsOf(ch).slice(0, 3) : [];
  const isTop = ch.titles.length && !ch.liege;
  return `<div class="head">${portrait(ch)}<div><h2>${esc(H_.fullName(ch))}</h2><div class="sub" style="margin:0">${p ? esc(H_.rulerTitle(ch)) + ' of ' + esc(H_.deN(p.n)) : 'Noble'} · ${esc(raceName(ch.race))}</div></div></div>
  <div class="btnrow">${ch.titles.length ? `<button class="btn small" data-sel="char:${ch.id}" data-center="1">Centre on map</button>` : ''}${isTop ? `<button class="btn small" data-sel="realm:${ch.id}">View realm</button>` : ''}</div>
  <div class="kv">
    <div>Status</div><div>${status}</div>
    <div>Age</div><div>${H_.fmtAge(age)} <span style="color:var(--ink3)">(born in ${fmtYear(ch.born)})</span></div>
    <div>Natural lifespan</div><div>${life}${d.canon ? ' <span class="badge">canon</span>' : ''}</div>
    <div>Dynasty</div><div>${dyn ? esc(dyn.name) : '—'}</div>
    <div>Culture</div><div>${swatch(cultureCol(ch.cul))} ${esc(cultureName(ch.cul))}</div>
    <div>Faith</div><div>${swatch(faithCol(ch.fai))} ${esc(faithName(ch.fai))}</div>
    ${liege ? `<div>Liege</div><div>${charL(liege)}</div>` : ''}
    ${ch.titles.length && liege ? `<div>Liege's opinion</div><div>${Math.round(H_.opinion(ch, liege))}</div>` : ''}
    ${ch.dead == null ? `<div>Honour</div><div>${Math.round(H_.honor(ch))} <span style="color:var(--ink3)">· patience ×${H_.patience(ch).toFixed(1)}</span></div>` : ''}
    <div>Spouse</div><div>${sp ? charL(sp) + ` (${esc(raceName(sp.race))})` : ch.sp.length ? 'widowed' : '—'}</div>
    ${parents.length ? `<div>Parents</div><div>${parents.map(charL).join(', ')}</div>` : ''}
    ${ch.titles.length ? `<div>Gold</div><div>${nf(ch.gold)}</div>` : ''}
  </div>
  <h3>Attributes</h3>
  <div class="stats6">${ch.st.map((v, i) => `<div class="stat"><div class="n">${v}</div><div class="l">${C_.STAT_PT[i]}</div></div>`).join('')}</div>
  ${ch.tr.length ? `<h3>Traits</h3><div class="chips">${ch.tr.map(t => `<span class="chip">${esc(C_.TRAIT_PT[t] || t)}</span>`).join('')}${ch.edu ? `<span class="chip">${esc(ch.edu.replace('education_', 'education: ').replace(/_(\d)$/, ' $1'))}</span>` : ''}</div>` : ''}
  ${ch.titles.length ? `<h3>Titles</h3><div>${ch.titles.map(H_.T).sort((a, b) => C_.TIER[b.t] - C_.TIER[a.t]).slice(0, 30).map(titleL).join(', ')}${ch.titles.length > 30 ? '…' : ''}</div>` : ''}
  ${heirs.length ? `<h3>Line of succession (${({ partition: 'partition', primo: 'primogeniture', strongest: 'strongest', elective: 'elective within the dynasty', sire: 'by blood' })[H_.successionLaw(ch)] || H_.successionLaw(ch)})</h3><div>${heirs.map((h, i) => `${i + 1}. ${charL(h)} <span style="color:var(--ink3)">(${H_.fmtAge(H_.ageOf(h))})</span>`).join('<br>')}</div>` : ''}
  ${kids.length ? `<h3>Children (${kids.length})</h3><div class="list">${kids.map(k => `<div class="li" data-sel="char:${k.id}"><div class="grow"><div class="t1">${esc(H_.fullName(k))}${k.dead != null ? ' †' : ''}${k.secretFather ? ' <span title="secret child">🤫</span>' : ''}</div><div class="t2">${esc(raceName(k.race))} · ${k.dead != null ? 'died at ' + H_.fmtAge(H_.ageOf(k)) : H_.fmtAge(H_.ageOf(k))}${k.titles.length ? ' · ' + esc(H_.rulerTitle(k)) : ''}</div></div></div>`).join('')}</div>` : ''}
  ${sibs.length ? `<h3>Siblings</h3><div>${sibs.slice(0, 12).map(charL).join(', ')}</div>` : ''}`;
}

function realmBreakdown(counties, key, nameFn, colFn) {
  const m = new Map(); let tot = 0;
  for (const ci of counties) {
    const c = sim.w.counties[ci];
    for (const g of c.pops) { const k = key === 'race' ? g.r : key === 'fai' ? g.f : g.c; m.set(k, (m.get(k) || 0) + g.n); tot += g.n; }
  }
  return [...m].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `<div class="barrow"><div class="lbl">${swatch(colFn(k))}${esc(nameFn(k))}</div><div class="bar"><div style="width:${(v / tot * 100).toFixed(1)}%;background:${rgb(colFn(k))}"></div></div><div class="pc">${Math.round(v / tot * 100)}%</div></div>`).join('');
}
function renderRealm(id) {
  const w = sim.w;
  sim.refresh();
  const r = w.realms.get(id), top = H_.getC(id);
  if (!r || !top) return `<div class="empty">This realm no longer exists.${top ? '<br><br>' + charL(top) : ''}</div>`;
  const p = H_.primaryTitle(top);
  const vassals = H_.vassalsOf(top).map(v => [v, H_.subRealmSize(v)]).sort((a, b) => b[1] - a[1]);
  const demesne = top.titles.filter(k => H_.T(k).t === 'c').length;
  const wars = w.wars.filter(x => x.att === id || x.def === id || x.aAll.includes(id) || x.dAll.includes(id));
  const allies = H_.allies(top).map(H_.getC).filter(Boolean);
  const gk = H_.govKey(top), g = sim.GOV[gk] || {};
  const pacts = w.pacts.filter(q => q.members.includes(id));
  const against = w.pacts.filter(q => q.type === 'coalition' && q.target === id);
  const PT = { league: 'League', alliance: 'Alliance', nap: 'Non-aggression', coalition: 'Coalition' };
  const SUCC = { law: 'by culture', primo: 'primogeniture', partition: 'split among the children', strongest: 'the strongest of the family', elective: 'elective within the dynasty', election: `election every ${g.term || '?'} years`, elder: 'chosen by the elders', sire: 'passed on by blood' };
  return `<div class="head"><div class="portrait" style="border-radius:10px;background:${rgb(r.color)}">${p ? esc(p.n.replace(/^the /i, '').slice(0, 2)) : ''}</div><div><h2>${esc(H_.realmName(top))}</h2><div class="sub" style="margin:0">Ruled by ${charL(top)}</div></div></div>
  <div class="btnrow"><button class="btn small" data-sel="realm:${id}" data-center="1">Centre on map</button><button class="btn small" data-sel="char:${id}">View sovereign</button></div>
  <div class="stats6">
    <div class="stat"><div class="n">${r.counties.length}</div><div class="l">Territories</div></div>
    <div class="stat"><div class="n">${fmtPop(r.pop)}</div><div class="l">Inhabitants</div></div>
    <div class="stat"><div class="n">${fmtPop(H_.realmStrength(id))}</div><div class="l">Military strength</div></div>
    <div class="stat"><div class="n">${demesne}</div><div class="l">Personal demesne</div></div>
    <div class="stat"><div class="n">${vassals.length}</div><div class="l">Direct vassals</div></div>
    <div class="stat"><div class="n">${Math.round((top.exh || 0) * 100)}%</div><div class="l">Exhaustion</div></div>
  </div>
  <h3>Government</h3><div><span class="chip">${swatch(GOV_COL[gk] || [120, 120, 120])}${esc(g.name || gk)}</span> <span style="color:var(--ink3)">${esc(g.desc || '')}</span></div>
  <div class="kv" style="margin-top:6px"><div>Succession</div><div>${esc(SUCC[g.succ] || g.succ || '—')}</div><div>Sovereign's honour</div><div>${Math.round(H_.honor(top))}${top.tr.includes('perjurer') ? ' · <b style="color:var(--red)">oathbreaker</b>' : ''}</div><div>Infamy</div><div>${Math.round(top.infamy || 0)}</div></div>
  ${pacts.length || against.length ? `<h3>Diplomacy</h3><div class="list">${pacts.map(q => `<div class="li"><div class="grow"><div class="t1">${esc(PT[q.type] || q.type)}: ${esc(q.name)}</div><div class="t2">${q.members.filter(m => m !== id).slice(0, 8).map(m => realmL(H_.getC(m))).join(', ')}${q.until ? ` · until ${q.until} AGT` : ''}</div></div></div>`).join('')}${against.map(q => `<div class="li"><div class="grow"><div class="t1" style="color:#e08aa8">${esc(q.name)}</div><div class="t2">${q.members.slice(0, 8).map(m => realmL(H_.getC(m))).join(', ')}</div></div></div>`).join('')}</div>` : ''}
  <h3>Sovereign's titles</h3><div>${top.titles.map(H_.T).filter(t => t.t !== 'c').sort((a, b) => C_.TIER[b.t] - C_.TIER[a.t]).map(titleL).join(', ') || '—'}</div>
  ${wars.length ? `<h3>Wars</h3>${wars.map(x => `<div>${L('war', x.id, x.name)}</div>`).join('')}` : ''}
  ${allies.length ? `<h3>Allies</h3><div>${allies.map(a => realmL(a)).join(', ')}</div>` : ''}
  <h3>Peoples</h3>${realmBreakdown(r.counties, 'race', raceName, raceCol)}
  <h3>Cultures</h3>${realmBreakdown(r.counties, 'cul', cultureName, cultureCol)}
  <h3>Faiths</h3>${realmBreakdown(r.counties, 'fai', faithName, faithCol)}
  ${vassals.length ? `<h3>Vassals</h3><div class="list">${vassals.slice(0, 25).map(([v, n]) => `<div class="li" data-sel="char:${v.id}"><div class="grow"><div class="t1">${esc(H_.styledName(v))}</div><div class="t2">${esc(raceName(v.race))} · ${esc(cultureName(v.cul))} · opinion ${Math.round(H_.opinion(v, top))}</div></div><div class="num">${n} terr.</div></div>`).join('')}</div>` : ''}`;
}
function renderTitle(k) {
  const t = H_.T(k);
  if (!t) return '';
  const h = H_.getC(t.holder);
  const parent = t.p ? H_.T(t.p) : null;
  const kids = t.kids.map(H_.T).filter(x => x && x.t !== 'b');
  let ctrl = '';
  if (t.dj.length && h) { const top = H_.topLiege(h); const n = t.dj.filter(ci => sim.w.realmOf[ci] === top.id).length; ctrl = `${n} of ${t.dj.length} territories of the title in the holder's realm`; }
  return `<h2>${esc(H_.titleRank(t))} of ${esc(H_.deN(t.n))}</h2>${t.alias ? `<div class="sub">Used by the realm of ${esc(t.alias)}, which keeps its own name</div>` : ''}<div class="sub">${swatch(t.c)} ${t.created != null ? (t.created <= 1 ? 'Exists from the start' : 'Created in ' + t.created + ' AGT') : 'Title not yet created'}</div>
  <div class="btnrow"><button class="btn small" data-sel="title:${k}" data-center="1">Centre on map</button>${t.ci ? `<button class="btn small" data-sel="county:${t.ci}">View territory</button>` : ''}</div>
  <div class="kv"><div>Holder</div><div>${h && !h.ph ? charL(h) : 'nobody'}</div>
  ${parent && parent.t === 'd' ? `<div>Duchy</div><div>${titleL(parent)}</div>` : ''}
  ${ctrl ? `<div>Control</div><div>${ctrl}</div>` : ''}
  ${t.cap ? `<div>Capital</div><div>${H_.T(t.cap) && H_.T(t.cap).ci ? countyL(H_.T(t.cap).ci) : esc(t.cap)}</div>` : ''}</div>
  ${kids.length ? `<h3>Titles</h3><div class="list">${kids.map(x => { const xh = H_.getC(x.holder); return `<div class="li" data-sel="title:${x.k}"><span class="sw" style="background:${rgb(x.c)}"></span><div class="grow"><div class="t1">${esc(H_.titleRank(x))} of ${esc(H_.deN(x.n))}</div><div class="t2">${xh && !xh.ph ? esc(H_.fullName(xh)) : '—'}</div></div></div>`; }).join('')}</div>` : ''}`;
}
function renderWar(id) {
  const w = sim.w;
  const war = w.wars.find(x => x.id === id);
  if (!war) {
    const e = [...w.chron].reverse().find(x => x.refs.w && x.refs.w.includes(id));
    return `<div class="empty">This war has ended.${e ? '<br><br>' + esc(e.text) : ''}</div>`;
  }
  const A = H_.getC(war.att), D = H_.getC(war.def);
  const pos = 50 + war.score / 2;
  return `<h2>${esc(war.name)}</h2><div class="sub">${esc(C_.CB_PT[war.cb])} · since ${H_.shortDate(war.startY, 0)}${war.naval ? ' · naval invasion' : ''}</div>
  <div class="kv"><div>Attacker</div><div>${realmL(A)}${war.aAll.length ? '<br>+ ' + war.aAll.map(x => realmL(H_.getC(x))).join(', ') : ''}${war.rebels && war.rebels.length > 1 ? '<br>Rebels: ' + war.rebels.map(x => charL(H_.getC(x))).join(', ') : ''}</div>
  <div>Defender</div><div>${realmL(D)}${war.dAll.length ? '<br>+ ' + war.dAll.map(x => realmL(H_.getC(x))).join(', ') : ''}</div>
  <div>Battles</div><div>${war.battles || 0}</div></div>
  <h3>War score: ${Math.round(war.score)}</h3><div class="score"><i style="left:calc(${pos}% - 2px)"></i></div>
  <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--ink3);margin-top:3px"><span>defender's advantage</span><span>attacker's advantage</span></div>
  ${war.targets.length ? `<h3>Targets</h3><div>${war.targets.map(ci => countyL(ci) + (war.occ.includes(ci) ? ' <span style="color:#f0a050">(occupied)</span>' : '')).join(', ')}</div>` : ''}`;
}

let realmSort = 'counties', realmQ = '';
function renderRealms() {
  const w = sim.w;
  sim.refresh();
  let rs = [...w.realms.values()].filter(r => { const t = H_.getC(r.top); return t && !t.ph; });
  rs.forEach(r => { r._str = H_.realmStrength(r.top); });
  if (realmQ) { const q = realmQ.toLowerCase(); rs = rs.filter(r => H_.realmName(H_.getC(r.top)).toLowerCase().includes(q) || H_.fullName(H_.getC(r.top)).toLowerCase().includes(q)); }
  rs.sort((a, b) => realmSort === 'pop' ? b.pop - a.pop : realmSort === 'str' ? b._str - a._str : b.counties.length - a.counties.length);
  return `<div class="filters"><input type="search" id="realmQ" placeholder="Search realm or sovereign…" value="${esc(realmQ)}">
  <select id="realmSort"><option value="counties"${realmSort === 'counties' ? ' selected' : ''}>Territories</option><option value="pop"${realmSort === 'pop' ? ' selected' : ''}>Population</option><option value="str"${realmSort === 'str' ? ' selected' : ''}>Strength</option></select></div>
  <div class="sub">${rs.length} independent realms</div>
  <div class="list">${rs.slice(0, 150).map((r, i) => { const t = H_.getC(r.top); return `<div class="li" data-sel="realm:${r.top}" data-center="1"><span class="num" style="width:22px">${i + 1}</span><span class="sw" style="background:${rgb(r.color)};width:14px;height:14px"></span><div class="grow"><div class="t1">${esc(H_.realmName(t))}</div><div class="t2">${esc(govName(r.gov))} · ${esc(H_.fullName(t))} (${esc(raceName(t.race))})</div></div><div class="num">${r.counties.length} terr.<br><span style="color:var(--ink3)">${fmtPop(realmSort === 'str' ? r._str : r.pop)}</span></div></div>`; }).join('')}</div>`;
}
document.addEventListener('input', e => {
  if (e.target.id === 'realmQ') { realmQ = e.target.value; const pos = e.target.selectionStart; renderPanel(true); const el = $('#realmQ'); el.focus(); el.setSelectionRange(pos, pos); }
  if (e.target.id === 'raceQ') { raceQ = e.target.value; const pos = e.target.selectionStart; renderPanel(true); const el = $('#raceQ'); el.focus(); el.setSelectionRange(pos, pos); }
  if (e.target.id === 'chronQ') { chronQ = e.target.value; const pos = e.target.selectionStart; renderPanel(true); const el = $('#chronQ'); el.focus(); el.setSelectionRange(pos, pos); }
});
document.addEventListener('change', e => {
  if (e.target.id === 'realmSort') { realmSort = e.target.value; renderPanel(true); }
  if (e.target.id === 'chronImp') { chronImp = +e.target.value; chronLimit = 300; renderPanel(true); }
  if (e.target.dataset && e.target.dataset.ctype) { const t = e.target.dataset.ctype; if (e.target.checked) chronTypes.add(t); else chronTypes.delete(t); renderPanel(true); }
});

const CHRON_TYPES = [['world', 'World'], ['war', 'Wars'], ['peace', 'Peace'], ['betrayal', 'Betrayals'], ['succession', 'Successions'], ['election', 'Elections'], ['death', 'Deaths'], ['title', 'Titles'], ['raid', 'Raids'], ['settle', 'Settlement'], ['culture', 'Culture'], ['plague', 'Plagues']];
const TYPE_PT = { war: 'war', peace: 'peace', succession: 'succession', death: 'death', title: 'title', world: 'world', culture: 'culture', plague: 'plague', faith: 'faith', betrayal: 'betrayal', election: 'election', raid: 'raid', settle: 'settlers' };
let chronImp = 2, chronQ = '', chronTypes = new Set(CHRON_TYPES.map(x => x[0]));
function chronFiltered() {
  const q = chronQ.toLowerCase();
  return sim.w.chron.filter(e => e.imp >= chronImp && chronTypes.has(e.type) && (!q || e.text.toLowerCase().includes(q)));
}
function renderChron() {
  lastChronLen = sim.w.chron.length;
  const list = chronFiltered();
  const shown = list.slice(-chronLimit).reverse();
  return `<div class="filters"><input type="search" id="chronQ" placeholder="Search the chronicle…" value="${esc(chronQ)}">
  <select id="chronImp"><option value="1"${chronImp === 1 ? ' selected' : ''}>All</option><option value="2"${chronImp === 2 ? ' selected' : ''}>Notable</option><option value="3"${chronImp === 3 ? ' selected' : ''}>Major events only</option></select></div>
  <div class="filters">${CHRON_TYPES.map(([k, l]) => `<label class="tog"><input type="checkbox" data-ctype="${k}"${chronTypes.has(k) ? ' checked' : ''}>${l}</label>`).join('')}</div>
  <div class="btnrow"><button class="btn small" id="exportMd">Export chronicle (Markdown / Obsidian)</button></div>
  <div class="sub">${nf(list.length)} entries${list.length > shown.length ? ` · showing the ${shown.length} most recent` : ''}</div>
  <div class="chron">${shown.map((e, i) => {
    const ref = e.refs.w && e.refs.w.length ? `war:${e.refs.w[0]}` : e.refs.c && e.refs.c.length ? `char:${e.refs.c[e.type === 'succession' ? Math.min(1, e.refs.c.length - 1) : 0]}` : e.refs.t && e.refs.t.length ? `title:${e.refs.t[0]}` : e.refs.k && e.refs.k.length ? `county:${e.refs.k[0]}` : '';
    return `<div class="e${ref ? ' clk' : ''} imp${e.imp}"${ref ? ` data-sel="${ref}"` : ''}><div class="d"><span>${esc(H_.shortDate(e.y, e.m))}</span><span class="ty ${e.type}">${TYPE_PT[e.type] || e.type}</span></div>${esc(e.text)}</div>`;
  }).join('')}</div>${list.length > shown.length ? `<div class="btnrow"><button class="btn small" id="chronMore">Show more</button></div>` : ''}`;
}
function bindChron() {
  const m = $('#chronMore'); if (m) m.onclick = () => { chronLimit += 500; renderPanel(true); };
  const x = $('#exportMd'); if (x) x.onclick = exportMarkdown;
}
function exportMarkdown() {
  const w = sim.w, S = sim.S;
  const list = chronFiltered().slice().sort((a, b) => a.y - b.y || a.m - b.m);
  const from = sim.S.start === 11 ? 11 : 1;
  let md = `---\ntype: simulated-chronicle\nseed: ${S.seed}\nstart: ${from} AGT\nend: ${w.year} AGT\nsource: Ogard Simulator (data from the CK3 mod «${DATA.source}»)\n---\n\n`;
  md += `# Simulated chronicle of Ogard, ${from}–${w.year} AGT\n\n> [!warning] Alternative history\n> Generated by simulation from the state of the mod. **Not canon** — meant as inspiration for campaigns and worldbuilding.\n\n`;
  md += `**Seed:** ${S.seed} · **Canon events:** ${S.canonEvents ? 'yes' : 'no'} · **Aggression:** ${S.aggression} · **Revolts:** ${S.revolts}\n\n`;
  sim.refresh();
  const top = [...w.realms.values()].filter(r => H_.getC(r.top) && !H_.getC(r.top).ph).sort((a, b) => b.counties.length - a.counties.length).slice(0, 10);
  md += `## State of the world in ${w.year} AGT\n\n| # | Realm | Sovereign | Territories | Population |\n|---|---|---|---|---|\n`;
  top.forEach((r, i) => { const t = H_.getC(r.top); md += `| ${i + 1} | ${H_.realmName(t)} | ${H_.fullName(t)} (${raceName(t.race)}) | ${r.counties.length} | ${fmtPop(r.pop)} |\n`; });
  md += '\n';
  let cent = null;
  for (const e of list) {
    const c = Math.floor((e.y - 1) / 100);
    if (c !== cent) { cent = c; md += `\n## ${c * 100 + 1}–${(c + 1) * 100} AGT\n\n`; }
    md += `- **${H_.shortDate(e.y, e.m)}** — ${e.text}\n`;
  }
  download(`Ogard chronicle ${from}-${w.year} AGT seed ${S.seed}.md`, new Blob([md], { type: 'text/markdown' }));
}
let DL = null;
(async () => { try { if (window.claude && typeof window.claude.use === 'function') DL = await window.claude.use('downloads'); } catch (e) { DL = null; } })();
function toast(msg) {
  let t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('show');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 3500);
}
async function download(name, blob) {
  if (DL) {
    try { await DL.save({ filename: name, data: blob }); toast('File saved: ' + name); }
    catch (e) { if (!e || e.code !== 'declined') toast('Could not save the file (' + ((e && (e.message || e.code)) || 'error') + ').'); }
    return;
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

// ------------------------------------------------------------------ stats
function renderStats() {
  const w = sim.w;
  const last = w.stats[w.stats.length - 1] || { race: {} };
  const races = Object.entries(last.race || {}).sort((a, b) => b[1] - a[1]);
  const tot = races.reduce((s, x) => s + x[1], 0) || 1;
  const livingByRace = {}; for (const c of w.living) livingByRace[c.race] = (livingByRace[c.race] || 0) + 1;
  const cultures = new Set(); for (let i = 1; i <= NC; i++) cultures.add(w.counties[i].cul);
  return `<h3>Independent realms</h3><canvas class="chart" id="ch1"></canvas>
  <h3>Total population</h3><canvas class="chart" id="ch2"></canvas>
  <h3>Owned land (%)</h3><canvas class="chart" id="ch3"></canvas>
  <h3>Peoples of the world (population)</h3>${races.slice(0, 12).map(([k, v]) => `<div class="barrow"><div class="lbl">${swatch(raceCol(k))}${esc(raceName(k))}</div><div class="bar"><div style="width:${(v / tot * 100).toFixed(1)}%;background:${rgb(raceCol(k))}"></div></div><div class="pc">${(v / tot * 100).toFixed(1)}%</div></div>`).join('')}
  <h3>Figures</h3><div class="kv">
  <div>Living cultures</div><div>${cultures.size}${Object.values(w.cultures).some(c => c.parent) ? ` (${Object.values(w.cultures).filter(c => c.parent).length} born in the simulation)` : ''}</div>
  <div>Living characters</div><div>${nf(w.living.length)}</div>
  <div>Recorded characters</div><div>${nf(w.chars.size)}</div>
  <div>Conversions (culture/faith)</div><div>${nf(w.conversions || 0)}</div>
  <div>Active wars</div><div>${w.wars.length}</div>
  <div>Chronicle entries</div><div>${nf(w.chron.length)}</div></div>
  <h3>Living characters by race</h3><div class="chips">${Object.entries(livingByRace).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<span class="chip">${swatch(raceCol(k))}${esc(raceName(k))} ${v}</span>`).join('')}</div>`;
}
function lineChart(id, pts, color, fmt) {
  const el = document.getElementById(id); if (!el) return;
  const dpr = devicePixelRatio || 1; const cw = el.clientWidth, chh = el.clientHeight;
  el.width = cw * dpr; el.height = chh * dpr;
  const g = el.getContext('2d'); g.scale(dpr, dpr);
  if (pts.length < 2) { g.fillStyle = '#8a8679'; g.font = '12px sans-serif'; g.fillText('Not enough data — simulate a few years.', 10, 24); return; }
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y1 = Math.max(...ys) * 1.08, y0 = 0;
  const L_ = 44, R_ = 8, T_ = 8, B_ = 20;
  const X = x => L_ + (x - x0) / Math.max(1, x1 - x0) * (cw - L_ - R_);
  const Y = y => T_ + (1 - (y - y0) / Math.max(1e-9, y1 - y0)) * (chh - T_ - B_);
  g.strokeStyle = '#2c3442'; g.lineWidth = 1; g.fillStyle = '#8a8679'; g.font = '10px sans-serif';
  for (let i = 0; i <= 3; i++) { const v = y0 + (y1 - y0) * i / 3; g.beginPath(); g.moveTo(L_, Y(v)); g.lineTo(cw - R_, Y(v)); g.stroke(); g.fillText(fmt(v), 4, Y(v) + 3); }
  g.fillText(`${x0} AGT`, L_, chh - 5); const t = `${x1} AGT`; g.fillText(t, cw - R_ - g.measureText(t).width, chh - 5);
  g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1])));
  g.strokeStyle = color; g.lineWidth = 2; g.stroke();
  g.lineTo(X(x1), Y(0)); g.lineTo(X(x0), Y(0)); g.closePath(); g.fillStyle = color + '22'; g.fill();
}
function drawCharts() {
  const s = sim.w.stats;
  lineChart('ch1', s.map(x => [x.y, x.realms]), '#d9b24c', v => Math.round(v));
  lineChart('ch2', s.map(x => [x.y, x.pop]), '#6c9bd8', v => fmtPop(v));
  lineChart('ch3', s.filter(x => x.owned != null).map(x => [x.y, x.owned * 100]), '#7fb07a', v => Math.round(v) + '%');
}

// ------------------------------------------------------------------ races
const TERR_SHORT = { farmlands: 'farmland', plains: 'plains', oasis: 'oasis', floodplains: 'floodplains', hills: 'hills', forest: 'forest', jungle: 'jungle', wetlands: 'wetlands', taiga: 'taiga', steppe: 'steppe', drylands: 'drylands', mountains: 'mountains', desert_mountains: 'desert mtns.', desert: 'desert' };
let raceQ = '';
function renderRaces() {
  const w = sim.w;
  const popBy = {}, culBy = {};
  for (let i = 1; i <= NC; i++) { const c = w.counties[i]; for (const g of c.pops) { popBy[g.r] = (popBy[g.r] || 0) + g.n; (culBy[g.r] = culBy[g.r] || {})[g.c] = ((culBy[g.r] || {})[g.c] || 0) + g.n; } }
  const livBy = {}; for (const c of w.living) livBy[c.race] = (livBy[c.race] || 0) + 1;
  let keys = Object.keys(DATA.races).sort((a, b) => (popBy[b] || 0) - (popBy[a] || 0) || raceName(a).localeCompare(raceName(b)));
  if (raceQ) keys = keys.filter(k => raceName(k).toLowerCase().includes(raceQ.toLowerCase()));
  const card = k => {
    const d = sim.demo[k], pr = sim.PROF[k] || {}, r = DATA.races[k];
    const good = Object.entries(pr.hab || {}).filter(([, v]) => v >= 1.15).sort((a, b) => b[1] - a[1]).map(([t]) => TERR_SHORT[t] || t);
    const bad = Object.entries(pr.hab || {}).filter(([, v]) => v <= 0.6).map(([t]) => TERR_SHORT[t] || t);
    const tags = [];
    if (pr.aquatic) tags.push('breathes underwater'); if (pr.flying) tags.push('flies'); if (pr.nomadic) tags.push('nomadic');
    if (pr.coast > 1) tags.push('prefers the coast'); if (pr.inland < 0.5) tags.push('never strays from the water');
    if (pr.breeds === false) tags.push('has no children: turns heirs');
    if ((pr.mil || 1) !== 1) tags.push(`military strength ×${pr.mil}`); if ((pr.econ || 1) !== 1) tags.push(`economy ×${pr.econ}`);
    if ((pr.growth || 1) !== 1) tags.push(`growth ×${pr.growth}`); if ((pr.density || 1) !== 1) tags.push(`density ×${pr.density}`);
    if (pr.honor) tags.push(`honour +${pr.honor}`);
    const og = H_.orgOf(k); if (og < 2) tags.push(og === 0 ? 'rules no lands' : 'local communities only');
    const cults = Object.entries(culBy[k] || {}).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([c]) => cultureName(c));
    const bon = ['diplomacy', 'martial', 'stewardship', 'intrigue', 'learning', 'prowess'].filter(x => r[x]).map(x => `${C_.STAT_PT[['diplomacy', 'martial', 'stewardship', 'intrigue', 'learning', 'prowess'].indexOf(x)]} ${r[x] > 0 ? '+' : ''}${r[x]}`);
    const fld = (f, step, dis) => `<label class="rf"><span>${{ life: 'Life', sd: '±', adult: 'Adult', fertEnd: 'Fertile until', rate: 'Birth rate' }[f]}</span><input type="number" step="${step}" data-race="${k}" data-f="${f}" value="${d[f]}" ${dis ? 'disabled' : ''}></label>`;
    return `<div class="rcard"><div class="rhead">${swatch(raceCol(k))}<b>${esc(r.name)}</b>${d.src === 'c' ? '<span class="badge">life: canon</span>' : '<span class="badge lg">life: logical</span>'}<span class="rnum">${fmtPop(popBy[k] || 0)} inh. · ${livBy[k] || 0} chars.</span></div>
      <ul class="rnotes">${(pr.notes || []).map(n => `<li>${esc(n)}</li>`).join('')}</ul>
      <div class="chips">${good.length ? `<span class="chip">thrives: ${esc(good.join(', '))}</span>` : ''}${bad.length ? `<span class="chip">avoids: ${esc(bad.join(', '))}</span>` : ''}${tags.map(t => `<span class="chip">${esc(t)}</span>`).join('')}${bon.length ? `<span class="chip">${esc(bon.join(' · '))}</span>` : ''}</div>
      ${cults.length ? `<div class="rcul">Cultures where it lives: ${cults.map(esc).join(', ')}</div>` : ''}
      <div class="rfields">${fld('life', 1, d.immortal)}${fld('sd', 1, d.immortal)}${fld('adult', 1)}${fld('fertEnd', 1)}${fld('rate', 0.001)}<label class="rf"><span>Immortal</span><input type="checkbox" data-race="${k}" data-f="immortal" ${d.immortal ? 'checked' : ''}></label></div></div>`;
  };
  return `<div class="note">Each race has the characteristics of the Lore Bible and, where the canon is silent, logical values (marked). The race defines the body — longevity, fertility, terrains where it thrives, strength, sea or air — and <b>culture</b> is independent: a realm can have several peoples sharing the same culture.</div>
  <div class="filters"><input type="search" id="raceQ" placeholder="Search race…" value="${esc(raceQ)}"><button class="btn small" id="reapply">Reapply lifespans to living characters</button></div>
  ${keys.map(card).join('')}`;
}
function bindRaces() {
  document.querySelectorAll('[data-race]').forEach(el => el.addEventListener('change', () => {
    const d = sim.demo[el.dataset.race];
    if (el.dataset.f === 'immortal') d.immortal = el.checked; else d[el.dataset.f] = +el.value;
    persist();
    if (el.dataset.f === 'immortal') renderPanel(true);
  }));
  const b = $('#reapply');
  if (b) b.onclick = () => {
    let n = 0;
    for (const ch of sim.w.living) {
      if (ch.ph) continue;
      const d = sim.demo[ch.race]; if (!d) continue;
      if (d.immortal) { ch.life = -1; n++; continue; }
      const a = H_.ageOf(ch);
      ch.life = Math.max(a + 1, d.life + (Math.random() * 2 - 1) * d.sd);
      n++;
    }
    b.textContent = `Applied to ${n} characters`;
  };
}

// ------------------------------------------------------------------ settings / world
function renderSettings() {
  const S = sim.S;
  const rng = (id, label, min, max, step, v, hint) => `<div class="field"><label for="${id}">${label}${hint ? `<div style="font-size:11px;color:var(--ink3)">${hint}</div>` : ''}</label><div style="display:flex;gap:8px;align-items:center"><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${v}"><span class="val" id="${id}V">${v}</span></div></div>`;
  return `<h2>World</h2><div class="sub">Seed ${S.seed} · start in ${S.start} AGT</div>
  <h3>Live settings</h3>
  ${rng('sAggr', 'Aggression', 0, 3, 0.1, S.aggression, 'frequency of wars of conquest')}
  ${rng('sRev', 'Revolts', 0, 3, 0.1, S.revolts, 'how easily vassals break away')}
  ${rng('sConv', 'Conversion', 0, 4, 0.1, S.conversion, 'speed of change of culture and faith')}
  ${rng('sGrow', 'Birth rate', 0.3, 2, 0.05, S.growth, 'multiplier of births and growth')}
  <div class="field"><label>Canon events <div style="font-size:11px;color:var(--ink3)">always happen, on the canon dates or on a drawn date</div></label><input type="checkbox" id="sCanon"${S.canonEvents ? ' checked' : ''}></div>
  <div class="field"><label>Plagues</label><input type="checkbox" id="sPlague"${S.plagues ? ' checked' : ''}></div>
  <div class="field"><label>Cultural divergence <div style="font-size:11px;color:var(--ink3)">cultures kept apart for centuries give rise to new ones</div></label><input type="checkbox" id="sDiv"${S.divergence ? ' checked' : ''}></div>
  <h3>Calendar of canon events</h3>
  <div class="note">Fixed dates come from the Lore Bible; the rest were drawn with this world's seed, within the right age. Participants the canon does not define are chosen by the simulation.</div>
  <div class="list">${(sim.w.agenda || []).map(a => `<div class="li" style="cursor:default"><div class="grow"><div class="t1">${a.done ? '✓ ' : ''}${esc(a.name)}</div><div class="t2">${a.fixed ? 'canon date' : a.cond && !a.done ? 'when the story calls for it — at the latest in' : 'drawn date'}</div></div><div class="num">${a.cond && !a.done ? '≤ ' : ''}${a.y} AGT</div></div>`).join('')}</div>
  <h3>New world</h3>
  <div class="field"><label>Seed</label><div style="display:flex;gap:4px"><input type="number" id="nSeed" value="${S.seed}" style="width:110px"><button class="btn small" id="nRand" title="Random seed">🎲</button></div></div>
  <div class="field"><label>Starting point</label><select id="nStart"><option value="1"${S.start === 1 ? ' selected' : ''}>1 AGT — Start of the Age of Reckoning</option><option value="11"${S.start === 11 ? ' selected' : ''}>11 AGT — Elven Wars</option></select></div>
  <div class="btnrow"><button class="btn primary" id="nGo">Restart history</button></div>
  <h3>Files</h3>
  <div class="btnrow"><button class="btn" id="fSave">Save state (.json)</button><label class="btn">Load state<input type="file" id="fLoad" accept=".json,application/json" class="hidden"></label></div>
  <div class="btnrow"><button class="btn" id="fMap">Export map (.png)</button><button class="btn" id="fMd">Export chronicle (.md)</button></div>
  <div class="note">The saved state includes all characters, titles, wars and the chronicle. You can continue the simulation on another device by loading the file.</div>`;
}
function bindSettings() {
  const S = sim.S;
  const live = (id, key) => { const el = $('#' + id); if (!el) return; el.oninput = () => { S[key] = +el.value; $('#' + id + 'V').textContent = el.value; persist(); }; };
  live('sAggr', 'aggression'); live('sRev', 'revolts'); live('sConv', 'conversion'); live('sGrow', 'growth');
  $('#sCanon').onchange = e => { S.canonEvents = e.target.checked; persist(); };
  $('#sPlague').onchange = e => { S.plagues = e.target.checked; persist(); };
  $('#sDiv').onchange = e => { S.divergence = e.target.checked; persist(); };
  $('#nRand').onclick = () => { $('#nSeed').value = Math.floor(Math.random() * 1e9); };
  $('#nGo').onclick = e => {
    const b = e.currentTarget;
    if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'Confirm: the current simulation will be lost'; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = 'Restart history'; } }, 4000); return; }
    setRunning(false);
    const opts = { seed: +$('#nSeed').value || 1, start: +$('#nStart').value, canonEvents: S.canonEvents, plagues: S.plagues, divergence: S.divergence,
      aggression: S.aggression, revolts: S.revolts, conversion: S.conversion, growth: S.growth, raceDemo: S.raceDemo };
    newSim(opts); persist(); renderHeader(); setTab('chron'); toast(`New world created (seed ${opts.seed}).`);
  };
  $('#fSave').onclick = () => download(`Ogard ${sim.w.year} AGT semente ${S.seed}.json`, new Blob([sim.serialize()], { type: 'application/json' }));
  $('#fLoad').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      setRunning(false);
      const txt = await f.text();
      const st = JSON.parse(txt);
      newSim(Object.assign({}, st.S));
      sim.load(st);
      dirtyBase = true; renderHeader(); setTab('chron');
    } catch (err) { toast('Could not load: ' + err.message); }
  };
  $('#fMap').onclick = exportMap;
  $('#fMd').onclick = exportMarkdown;
}
function exportMap() {
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const g = out.getContext('2d'); g.drawImage(base, 0, 0);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const placed = [];
  for (const Lb of labels) {
    const f = Math.min(Lb.fs, 40); if (f < 7) continue;
    g.font = `600 ${f}px Georgia, serif`;
    const tw = g.measureText(Lb.name).width;
    const box = [Lb.x - tw / 2, Lb.y - f / 2, Lb.x + tw / 2, Lb.y + f / 2];
    if (placed.some(b => !(box[2] < b[0] || box[0] > b[2] || box[3] < b[1] || box[1] > b[3]))) continue;
    placed.push(box);
    g.lineWidth = Math.max(2, f / 6); g.strokeStyle = 'rgba(10,12,16,.75)'; g.strokeText(Lb.name, Lb.x, Lb.y);
    g.fillStyle = '#faf6ec'; g.fillText(Lb.name, Lb.x, Lb.y);
  }
  g.font = '600 22px Georgia, serif'; g.textAlign = 'left'; g.fillStyle = '#e7e1d3';
  g.fillText(`Ogard — ${H_.shortDate()} · ${MODES.find(m => m[0] === mode)[1]}`, 20, H - 30);
  out.toBlob(b => download(`Ogard ${sim.w.year} AGT ${mode}.png`, b));
}

function renderAbout() {
  return `<h2>Ogard — History Simulator</h2><div class="sub">Generated from the CK3 mod «${esc(DATA.source)}» and the Lore Bible</div>
  <p>The map, titles, characters, dynasties, cultures, faiths and races come from the mod; the rules of the world are our own, without the limits of Crusader Kings III.</p>
  <h3>Peoples</h3>
  <ul class="plain">
    <li><b>Race and culture are different things.</b> Every territory has a mixed population (race × culture groups) that grows, migrates, mixes and assimilates. A realm can have several races sharing the same culture.</li>
    <li><b>Races with the characteristics of the canon</b> (elves ~1,750 years, Heraclids ~300, Atlanteans and sea elves breathe underwater, Wingedfolk fly, dwarves and giants in the mountains, vampires who have no children but turn heirs…) and, where the canon is silent, marked logical values.</li>
    <li>Elves and humans living together give rise to half-elves; giants to half-giants.</li>
  </ul>
  <h3>Politics</h3>
  <ul class="plain">
    <li><b>Varied governments</b>: feudal monarchies and empires as in CK3, but also republics with elected consuls, city leagues, councils of elders, holy orders, khanates, jarldoms, clans without a king, confederations, nomadic tribes, vampiric lineages and warlords — each with its own succession, aggression and cohesion.</li>
    <li><b>Unowned land.</b> After the Great Tempest there is land to claim; the humans, newly arrived, live in scattered communities and only later form nations.</li>
    <li><b>Patient AI.</b> A war is prepared for years (decades for the long-lived peoples). Long truces, non-aggression pacts and alliances are respected.</li>
    <li><b>Betrayals have consequences.</b> Whoever breaks their word becomes an oathbreaker, loses allies, angers their vassals and faces coalitions. Failed revolts cost the ringleader their life or lands.</li>
  </ul>
  <h3>History</h3>
  <ul class="plain">
    <li>The Elven Wars are long (centuries): they begin in 11 AGT with the canon dates (Verdant Pact, Fall of Larethil, Grianuan Intervention, Eldar Accord…). When Myndor can no longer grow, it creates the vampires (Blood Rites) and later the shadow elves (Shadow Rites); centuries later they rise up in the Eclipse Revolt, fracture the Ashen Peaks and leave Myndor surrounded — but Myndor is very hard to defeat deep inside the mountains.</li>
    <li>Canon events always happen; those without a date happen on a drawn date — Korag, the Lava Mountain War and the Fireseed Union, the Rendal Empire, Morphicca, the Atlantean Tempest, the War Under the Sea, Bloody Clouds, the Golden War, the Moon War. The simulation covers the Age of Reckoning and stops when the Age of Renewal begins (5001 AGT).</li>
    <li>Ogard calendar (212 days, Dozens of 12 days) and no end date.</li>
  </ul>
  <div class="note">It is a "what if?" tool: the results are not canon. The world data lives in <code>data/</code> and does not depend on the mod; after changing it run <code>tools/build_html.py</code> (see the README).</div>
  <h3>Copyright</h3>
  <p><b>Ogard © 2026 Stark.</b> The world of Ogard — the continent and its maps, the nations, the peoples, the names, the lore and the history — is the work of Stark and is licensed under <a href="https://creativecommons.org/licenses/by-nc-nd/4.0/" target="_blank" rel="noopener">CC BY-NC-ND 4.0</a>: you may use and share it, crediting Stark, non-commercially and without publishing modified versions. The simulator code: all rights reserved.</p>
  <p class="sub">Map drawn in Inkarnate · relief generated in Wilbur · data from the mod «Ogard – Age of Reckoning» for Crusader Kings III, by Stark. Crusader Kings III is a trademark of Paradox Interactive; this simulator is not affiliated with Paradox.</p>`;
}

// ------------------------------------------------------------------ boot
function persist() {
  try {
    localStorage.setItem(LS_SETTINGS, JSON.stringify({ speed, S: { aggression: sim.S.aggression, revolts: sim.S.revolts, conversion: sim.S.conversion,
      growth: sim.S.growth, canonEvents: sim.S.canonEvents, plagues: sim.S.plagues, divergence: sim.S.divergence, raceDemo: sim.S.raceDemo } }));
  } catch (e) { /* storage unavailable */ }
}
const initOpts = Object.assign({ seed: Math.floor(Math.random() * 1e9), start: 1 }, saved.S || {});
newSim(initOpts);
addEventListener('resize', () => { resize(); dirtyView = true; });
resize(); fitView();
renderHeader(); renderPanel(true);
$('#loading').remove();
requestAnimationFrame(ts => { lastTs = ts; frame(ts); });
window.__og = { get sim() { return sim; }, get labels() { return labels; }, get view() { return view; }, centerOn, select, setTab, setRunning, renderBase: () => { dirtyBase = true; }, setMode: m => { mode = m; document.querySelectorAll('#modes button[data-mode]').forEach(x => x.classList.toggle('on', x.dataset.mode === m)); dirtyBase = true; } };
})().catch(err => {
  console.error(err);
  const l = document.getElementById('loading');
  if (l) l.innerHTML = `<div style="max-width:420px;text-align:center;padding:20px">Could not start the simulator.<br><br><small>${String(err.message || err)}</small></div>`;
});
