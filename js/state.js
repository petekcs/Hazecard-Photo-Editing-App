'use strict';
/* Shared state, ready-made looks, undo, saved looks, storage and the photo behind the poster. */

const $ = id => document.getElementById(id);
const canvas = $('poster'), ctx = canvas.getContext('2d'), stage = $('stage'), panel = $('panel');
const MIN_SIZE = .3, MAX_SIZE = 3, MIN_Y = .05, MAX_Y = .98;
let DPR = 1;

/* ---------- fonts ---------- */
const F = (name, family, weight, style) => ({ name, family, weight, style });
const fonts = [
  F('Sans Bold', 'Roboto', 700), F('Sans Black', 'Roboto', 900), F('Sans Medium', 'Roboto', 500), F('Sans', 'Roboto', 400),
  F('Sans Light', 'Roboto', 300), F('Sans Thin', 'Roboto', 100), F('Condensed Bold', '"Roboto Condensed"', 700),
  F('Condensed', '"Roboto Condensed"', 400), F('Serif Bold', '"Noto Serif"', 700), F('Serif', '"Noto Serif"', 400),
  F('Serif Italic', '"Noto Serif"', 400, 'italic'), F('Mono Bold', '"Roboto Mono"', 700), F('Mono', '"Roboto Mono"', 400),
  F('Casual', '"Coming Soon"', 400), F('Cursive', '"Dancing Script"', 400), F('Small Caps', '"Carrois Gothic SC"', 400),
];
const fontByName = n => fonts.find(f => f.name === n) || fonts[0];

/* ---------- state ---------- */
const defaults = () => ({
  template: 'location', bgMode: 'gradient', photoMono: false, filterId: null, filterStrength: 1, photoZoom: 1, panX: 0, panY: 0, scrim: .35,
  color1: '#4b6170', color2: '#cfa8ae', solid: '#2e2e2e',
  title: 'TOWER BRIDGE', subtitle: 'LONDON · UK', coords: '51.506°N  0.075°W', brand: '', word: 'DRIFT',
  titleFont: 'Sans Bold', bodyFont: 'Sans', stampFont: 'Sans Black',
  textColor: '#f4eee0', caps: true, size: 1, yPos: .89, xPos: .5, spacing: 1, distress: 0, shadow: true,
  outW: 1440, outH: 3120, fx: fxDefaults(), fxOverText: false,
  bgAsset: null, adj: neutral(), layers: [], collage: newCollage(), showText: false, photoGeo: null, autoPlace: '',
});
const s = defaults();
const defaultY = t => t === 'location' ? .89 : .845;

const photo = () => assets.get(s.bgAsset) || null;
let presets = [], tab = 0, filterGroup = 'All', photoSub = 0, textSub = 0, fxSel = 'fog';
let cropping = false, dragPhoto = false, showOriginal = false, textBox = null, flash = '';
const crop = { l: 0, t: 0, r: 1, b: 1 };
const activeFilter = () => presets.find(p => p.id === s.filterId) || null;

/* ---------- looks ---------- */
function locationLook(t, o) {
  Object.assign(t, { template: 'location', bgMode: 'photo', photoMono: false, textColor: '#f4eee0', titleFont: 'Sans Bold', bodyFont: 'Sans', size: 1, spacing: 1, distress: 0, shadow: true, caps: true, yPos: .89, xPos: .5 }, o);
}
function stampLook(t, bgMode, o) {
  Object.assign(t, { template: 'stamp', bgMode, textColor: '#ffffff', stampFont: 'Sans Black', size: 1, spacing: 1, distress: .6, shadow: false, caps: true, yPos: .845, xPos: .5 }, o);
}
const looks = [
  ['Place B&W', t => locationLook(t, { photoMono: true, scrim: .45 })],
  ['Place colour', t => locationLook(t, { scrim: .35 })],
  ['Dusk', t => stampLook(t, 'gradient', { color1: '#4b6170', color2: '#cfa8ae' })],
  ['Red night', t => stampLook(t, 'gradient', { color1: '#ff0000', color2: '#00001e' })],
  ['Forest', t => stampLook(t, 'solid', { solid: '#012a27' })],
  ['Charcoal', t => stampLook(t, 'solid', { solid: '#2e2e2e' })],
];

/* ---------- undo / redo ---------- */
const history = [];
let historyAt = -1;
function commit() {
  const state = JSON.stringify(s);
  if (history[historyAt] === state) return;
  history.splice(historyAt + 1);
  history.push(state);
  if (history.length > 40) history.shift();
  historyAt = history.length - 1;
  historyButtons();
}
function historyButtons() {
  $('undo').disabled = historyAt <= 0;
  $('redo').disabled = historyAt >= history.length - 1;
}
function travel(dir) {
  clearTimeout(saveTimer); commit();
  const state = history[historyAt + dir];
  if (!state) return;
  historyAt += dir;
  Object.assign(s, JSON.parse(state));
  cropping = false;
  if (!layerById(selected)) selected = null;
  photoChanged(); store(); historyButtons(); buildPanel(); queueProjectSave();
}

/* ---------- your saved looks ---------- */
const STYLE_KEYS = ['template', 'bgMode', 'photoMono', 'filterId', 'filterStrength', 'scrim', 'color1', 'color2', 'solid', 'titleFont', 'bodyFont', 'stampFont', 'textColor', 'caps', 'size', 'yPos', 'xPos', 'spacing', 'distress', 'shadow', 'fx', 'fxOverText', 'adj'];
let myLooks = [];
try { myLooks = JSON.parse(localStorage.getItem('hazecard-looks')) || []; } catch (e) { /* none saved */ }
function keepLooks() {
  try { localStorage.setItem('hazecard-looks', JSON.stringify(myLooks)); } catch (e) { toast("This browser won't let the page keep looks"); }
}
/* A small picture of the poster as it would be with these settings. */
function thumbnail(state) {
  const w = 156, h = 208, c = newCanvas(w, h);
  if (s.bgMode === 'collage') state = { ...state, bgMode: 'collage' };
  const filter = state.bgMode !== 'gradient' && state.bgMode !== 'solid' && presets.find(p => p.id === state.filterId);
  let b = state.bgMode === 'photo' ? smallOf(s.bgAsset) : null;
  if (b) b = develop(scaled(b, 320), { ...NEUTRAL, ...state.adj }, filter || null, state.filterStrength, state.photoMono, false);
  const t = { ...state, showText: true, size: state.size * (state.template === 'location' ? 1.9 : 1.15) };
  if (t.template === 'location') t.yPos = Math.min(t.yPos, .8);
  if (state.bgMode === 'photo' && !b) { t.bgMode = 'gradient'; t.color1 = '#44545c'; t.color2 = state.photoMono ? '#777777' : '#a98d78'; }
  renderPoster(c.getContext('2d'), w, h, t, { preview: false, photo: b, filtered: filter || null, fonts: fontByName, layer: l => smallOf(l.asset), cell: i => s.collage.cells[i] && smallOf(s.collage.cells[i].asset) });
  return c;
}
function saveLook() {
  const style = {};
  for (const k of STYLE_KEYS) style[k] = JSON.parse(JSON.stringify(s[k]));
  const n = myLooks.reduce((m, l) => Math.max(m, l.n), 0) + 1;
  myLooks.unshift({ n, style });
  myLooks.length = Math.min(myLooks.length, 24);
  keepLooks(); toast('Look saved. It will be here next time.'); buildPanel();
}
const pickOne = list => list[Math.floor(Math.random() * list.length)];
function shuffle() {
  const pairs = [['#4b6170', '#cfa8ae'], ['#264653', '#e9d8a6'], ['#00001e', '#c8553d'], ['#012a27', '#2a9d8f'], ['#2e2e2e', '#6d597a'], ['#8b0000', '#f2a541']];
  if (filterAsset()) {
    s.filterId = pickOne([null, ...presets.map(p => p.id).filter(id => id !== s.filterId)]);
    s.photoMono = Math.random() < .2;
  } else {
    [s.color1, s.color2] = pickOne(pairs.filter(c => c[0] !== s.color1));
    s.bgMode = 'gradient';
  }
  const fontList = ['Sans Bold', 'Sans Black', 'Condensed Bold', 'Serif Bold', 'Serif Italic', 'Mono Bold', 'Sans Light'];
  if (s.template === 'location') s.titleFont = pickOne(fontList); else { s.stampFont = pickOne(fontList); s.distress = pickOne([0, .35, .6]); }
  photoChanged(); changed(); buildPanel();
}

/* ---------- storage (this browser only) ---------- */
let dbp;
function idb(store, mode, fn) {
  dbp ||= new Promise((res, rej) => {
    const q = indexedDB.open('hazecard', 2);
    q.onupgradeneeded = () => ['photo', 'presets', 'fonts', 'assets', 'projects'].forEach(n => q.result.objectStoreNames.contains(n) || q.result.createObjectStore(n));
    q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
  });
  return dbp.then(db => new Promise((res, rej) => {
    const t = db.transaction(store, mode), r = fn(t.objectStore(store));
    t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error);
  })).catch(() => undefined);
}
let saveTimer;
function store() { try { localStorage.setItem('hazecard', JSON.stringify({ ...s, projectId })); } catch (e) { /* storage blocked */ } }
function remember() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { store(); commit(); queueProjectSave(); }, 350);
}

/* ---------- small helpers ---------- */
let toastTimer;
function toast(t) {
  $('toast').textContent = t; $('toast').hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').hidden = true, 2800);
}
const busy = on => $('busy').hidden = !on;
const later = fn => requestAnimationFrame(() => setTimeout(fn, 0));
const safeName = n => n.split(/[\\/]/).pop().replace(/[\u0000-\u001f:*?"<>|]/g, '_').trim().replace(/^\.+/, '').slice(0, 80) || 'preset';

/* ---------- photo and filter pipeline ---------- */
function scaled(src, long) {
  const k = Math.min(1, long / Math.max(src.width, src.height));
  const c = newCanvas(Math.max(1, Math.round(src.width * k)), Math.max(1, Math.round(src.height * k)));
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return c;
}
function setPhoto(c) { s.bgAsset = addAsset(c); photoChanged(); }
let thumbsFor = null;
const filterAsset = () => s.bgMode === 'photo' ? photo() && s.bgAsset : s.bgMode === 'collage' ? cellAssets(s).find(a => assets.has(a)) : null;
function photoChanged() {
  if (thumbsFor !== filterAsset()) { thumbsFor = filterAsset(); thumbCache.clear(); thumbBase = null; }
  draw();
}
async function loadPhoto(file) {
  busy(true);
  try {
    const c = await readImage(file);
    s.photoGeo = await readGps(file);
    Object.assign(s, { bgMode: 'photo', photoZoom: 1, panX: 0, panY: 0 });
    setPhoto(c); busy(false);
    buildPanel(); remember();
  } catch (e) { busy(false); toast("Couldn't open that image"); }
}
/* The background as it should look on screen right now. */
function screenBackground() {
  if (s.bgMode !== 'photo') return null;
  if (showOriginal) return smallOf(s.bgAsset);
  return screenImage('bg', s.bgAsset, s.adj, activeFilter(), s.filterStrength, s.photoMono, false);
}
