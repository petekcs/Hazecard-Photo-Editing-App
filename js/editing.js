'use strict';
/* Photo assets, photo editing (light, colour, grading, effects) and photo layers. */

/* ---------- edits ---------- */
const NEUTRAL = Object.freeze({
  exposure: 0, contrast: 0, highlights: 0, shadows: 0, whites: 0, blacks: 0,
  warmth: 0, tint: 0, saturation: 0, vibrance: 0,
  shHue: 215, shAmt: 0, midHue: 40, midAmt: 0, hiHue: 45, hiAmt: 0,
  texture: 0, clarity: 0, dehaze: 0, blur: 0, glow: 0, vignette: 0, grain: 0,
});
const neutral = () => ({ ...NEUTRAL });

/* The edits expressed as .xmp settings, so the preset colour engine can run them. */
function asPreset(values) {
  const p = { curves: {}, grayscale: false, absoluteWB: false, lutFull: null };
  p.n = (k, d = 0) => k in values ? values[k] : d;
  p.has = k => k in values;
  return p;
}
const colourPreset = a => asPreset({
  Exposure2012: a.exposure * 2, Contrast2012: a.contrast * 100, Highlights2012: a.highlights * 100, Shadows2012: a.shadows * 100,
  Whites2012: a.whites * 100, Blacks2012: a.blacks * 100, IncrementalTemperature: a.warmth * 100, IncrementalTint: a.tint * 100,
  Saturation: a.saturation * 100, Vibrance: a.vibrance * 100, Dehaze: a.dehaze * 100,
  ColorGradeShadowHue: a.shHue, ColorGradeShadowSat: a.shAmt * 100,
  ColorGradeMidtoneHue: a.midHue, ColorGradeMidtoneSat: a.midAmt * 100,
  ColorGradeHighlightHue: a.hiHue, ColorGradeHighlightSat: a.hiAmt * 100,
});
const COLOUR_KEYS = ['exposure', 'contrast', 'highlights', 'shadows', 'whites', 'blacks', 'warmth', 'tint', 'saturation', 'vibrance', 'dehaze', 'shHue', 'shAmt', 'midHue', 'midAmt', 'hiHue', 'hiAmt'];
const finishPreset = a => asPreset({ PostCropVignetteAmount: -a.vignette * 100, GrainAmount: a.grain * 100 });

/* ---------- pixel effects ---------- */
/* Running-sum box blur of one channel, in place. */
function boxBlur(v, w, h, r) {
  const line = new Float32Array(Math.max(w, h));
  const pass = (n, lines, step, stride) => {
    for (let j = 0; j < lines; j++) {
      const at = j * stride;
      for (let i = 0; i < n; i++) line[i] = v[at + i * step];
      let sum = line[0] * r;
      for (let i = 0; i <= r; i++) sum += line[Math.min(n - 1, i)];
      for (let i = 0; i < n; i++) {
        v[at + i * step] = sum / (2 * r + 1);
        sum += line[Math.min(n - 1, i + r + 1)] - line[Math.max(0, i - r)];
      }
    }
  };
  pass(w, h, 1, w);
  pass(h, w, w, 1);
}
/* Raise or soften detail of a given size: texture (fine) and clarity (broad). */
function localContrast(d, w, h, radius, amount, midtones) {
  const lum = new Float32Array(w * h);
  for (let i = 0, j = 0; j < lum.length; i += 4, j++) lum[j] = .299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2];
  const soft = lum.slice();
  boxBlur(soft, w, h, radius); boxBlur(soft, w, h, radius);
  for (let i = 0, j = 0; j < lum.length; i += 4, j++) {
    const m = midtones ? 1 - ((lum[j] - 128) / 128) ** 2 * .7 : 1;
    const k = (lum[j] - soft[j]) * amount * m;
    d[i] += k; d[i + 1] += k; d[i + 2] += k;
  }
}
function gaussian(d, w, h, radius) {
  const ch = new Float32Array(w * h);
  for (let c = 0; c < 3; c++) {
    for (let i = c, j = 0; j < ch.length; i += 4, j++) ch[j] = d[i];
    for (let n = 0; n < 3; n++) boxBlur(ch, w, h, radius);
    for (let i = c, j = 0; j < ch.length; i += 4, j++) d[i] = ch[j];
  }
}
function addGlow(canvas, amount) {
  const small = scaled(canvas, 400), g = small.getContext('2d'), img = g.getImageData(0, 0, small.width, small.height), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const k = clamp((.299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2] - 120) / 100, 0, 1);
    d[i] *= k; d[i + 1] *= k; d[i + 2] *= k;
  }
  gaussian(d, small.width, small.height, Math.max(2, Math.round(Math.max(small.width, small.height) * .025)));
  g.putImageData(img, 0, 0);
  const c = canvas.getContext('2d');
  c.save(); c.globalCompositeOperation = 'screen'; c.globalAlpha = amount; c.drawImage(small, 0, 0, canvas.width, canvas.height); c.restore();
}

/* src with edits, then the filter, then black & white. finish adds vignette and grain into the pixels. */
function develop(src, adj, filter, strength, mono, finish) {
  let out = src;
  if (COLOUR_KEYS.some(k => adj[k] !== NEUTRAL[k] && !k.endsWith('Hue'))) out = applyLut(out, lutFor(colourPreset(adj), 1));
  if (adj.texture || adj.clarity || adj.blur) {
    const c = newCanvas(out.width, out.height), g = c.getContext('2d');
    g.drawImage(out, 0, 0);
    const img = g.getImageData(0, 0, c.width, c.height), long = Math.max(c.width, c.height);
    if (adj.texture) localContrast(img.data, c.width, c.height, Math.max(1, Math.round(long * .002)), adj.texture * 1.2, false);
    if (adj.clarity) localContrast(img.data, c.width, c.height, Math.max(2, Math.round(long * .02)), adj.clarity * .8, true);
    if (adj.blur) gaussian(img.data, c.width, c.height, Math.max(1, Math.round(long * .016 * adj.blur)));
    g.putImageData(img, 0, 0);
    out = c;
  }
  if (adj.glow) { if (out === src) out = scaled(src, 1e9); addGlow(out, adj.glow); }
  if (filter) out = applyLut(out, lutFor(filter, strength));
  if (mono) out = grayscaleCopy(out);
  if (finish && (adj.vignette || adj.grain)) {
    if (out === src) out = scaled(src, 1e9);
    presetFinish(out.getContext('2d'), out.width, out.height, finishPreset(adj), 1);
  }
  return out;
}

/* ---------- photo assets ---------- */
const assets = new Map();    // id -> full-size canvas
const smalls = new Map();    // id -> screen-sized canvas
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
function addAsset(c) {
  const id = newId();
  assets.set(id, c);
  c.toBlob(b => b && idb('assets', 'readwrite', o => o.put(b, id)), 'image/jpeg', .95);
  return id;
}
async function loadAsset(id) {
  if (!id || assets.has(id)) return;
  const blob = await idb('assets', 'readonly', o => o.get(id));
  if (!blob) return;
  const url = URL.createObjectURL(blob), img = new Image();
  try { img.src = url; await img.decode(); assets.set(id, scaled(img, 3000)); }
  catch (e) { /* unreadable photo */ }
  URL.revokeObjectURL(url);
}
function smallOf(id) {
  if (!assets.has(id)) return null;
  if (!smalls.has(id)) smalls.set(id, scaled(assets.get(id), 1280));
  return smalls.get(id);
}
async function readImage(file) {
  const url = URL.createObjectURL(file), img = new Image();
  try { img.src = url; await img.decode(); return scaled(img, 3000); }
  finally { URL.revokeObjectURL(url); }
}

/* Edited screen copies, rebuilt after a short pause; the previous one shows meanwhile. */
const developed = new Map();  // slot -> { key, asset, canvas }
const waiting = new Map();
let developTimer;
function screenImage(slot, asset, adj, filter, strength, mono, finish) {
  const src = smallOf(asset);
  if (!src) return null;
  const key = JSON.stringify([asset, adj, filter && filter.id, filter && strength, mono, finish]);
  const have = developed.get(slot);
  if (have && have.key === key) return have.canvas;
  waiting.set(slot, () => {
    try { developed.set(slot, { key, asset, canvas: develop(src, adj, filter, strength, mono, finish) }); }
    catch (e) { developed.set(slot, { key, asset, canvas: src }); toast("Couldn't apply that edit: " + e.message); }
  });
  busy(true);
  clearTimeout(developTimer);
  developTimer = setTimeout(() => {
    const jobs = [...waiting.values()]; waiting.clear();
    jobs.forEach(j => j()); busy(false); draw();
  }, 40);
  return have && have.asset === asset ? have.canvas : src;
}

/* ---------- layers ---------- */
let selected = null;  // id of the selected layer
const layerById = id => s.layers.find(l => l.id === id) || null;
const screenLayer = l => showOriginal ? smallOf(l.asset) : screenImage('layer:' + l.id, l.asset, l.adj, null, 1, false, true);
function layerGeometry(l, img, W, H) {
  const w = l.w * W;
  return { cx: l.x * W, cy: l.y * H, w, h: w * img.height / img.width, a: l.rot * Math.PI / 180 };
}
/* A screen point in the layer's own unrotated coordinates, measured from its centre. */
function localPoint(g, p) {
  const dx = p.x - g.cx, dy = p.y - g.cy, c = Math.cos(-g.a), n = Math.sin(-g.a);
  return { x: dx * c - dy * n, y: dx * n + dy * c };
}
function geometryOf(l) {
  const img = smallOf(l.asset);
  return img && layerGeometry(l, img, canvas.width, canvas.height);
}
function layerAt(p) {
  for (let i = s.layers.length - 1; i >= 0; i--) {
    const g = geometryOf(s.layers[i]);
    if (!g) continue;
    const q = localPoint(g, p);
    if (Math.abs(q.x) <= g.w / 2 && Math.abs(q.y) <= g.h / 2) return s.layers[i];
  }
  return null;
}
/* Which handle of the selected layer is under p: 'resize', 'rotate' or null. */
function layerHandle(l, p) {
  const g = geometryOf(l);
  if (!g) return null;
  const q = localPoint(g, p), r = 22 * DPR;
  if (Math.hypot(q.x, q.y - (g.h / 2 + 30 * DPR)) < r) return 'rotate';
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) if (Math.hypot(q.x - sx * g.w / 2, q.y - sy * g.h / 2) < r) return 'resize';
  return null;
}
function paintLayerBox() {
  const l = layerById(selected), g = l && geometryOf(l);
  if (!g) return;
  ctx.save();
  ctx.translate(g.cx, g.cy); ctx.rotate(g.a);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5 * DPR; ctx.shadowColor = '#000a'; ctx.shadowBlur = 4 * DPR;
  ctx.strokeRect(-g.w / 2, -g.h / 2, g.w, g.h);
  ctx.beginPath(); ctx.moveTo(0, g.h / 2); ctx.lineTo(0, g.h / 2 + 30 * DPR); ctx.stroke();
  ctx.fillStyle = '#fff';
  const dot = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r * DPR, 0, 7); ctx.fill(); };
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) dot(sx * g.w / 2, sy * g.h / 2, 8);
  dot(0, g.h / 2 + 30 * DPR, 11);
  ctx.fillStyle = '#111'; ctx.shadowBlur = 0; ctx.font = `700 ${15 * DPR}px Roboto, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('↻', 0, g.h / 2 + 30 * DPR);
  ctx.restore();
}
const snapAngle = a => { a = ((a + 180) % 360 + 360) % 360 - 180; const q = Math.round(a / 90) * 90; return Math.abs(a - q) < 4 ? q : a; };

async function addLayers(files) {
  busy(true);
  let bad = 0;
  for (const f of files) {
    if (s.layers.length >= 8) { toast('Eight photo layers is the limit'); break; }
    try {
      s.photoGeo ||= await readGps(f);
      const c = await readImage(f), aspect = c.width / c.height, poster = s.outW / s.outH;
      const w = Math.min(.66, .5 * aspect / poster), n = s.layers.length;
      const l = { id: newId(), asset: addAsset(c), x: .5 + (n ? (n % 3 - 1) * .06 : 0), y: .42 + (n % 4) * .04, w, rot: 0, opacity: 1, round: .04, frame: 0, shadow: true, flip: false, adj: neutral() };
      s.layers.push(l); selected = l.id;
    } catch (e) { bad++; }
  }
  busy(false);
  if (bad) toast("Couldn't open that image");
  changed(); buildPanel();
}
function layersPanel() {
  if (!s.layers.length) {
    rowOf([filePick('＋ Add photo layer', 'image/*', true, addLayers)]);
    return hint('Put another photo on top of your background. Then drag it, pinch it or pull a corner to place it.');
  }
  const addTile = filePick('＋', 'image/*', true, addLayers);
  addTile.className = 'file addlayer';
  addTile.title = 'Add photo layer';
  addTile.querySelector('input').setAttribute('aria-label', 'Add photo layer');
  add(el('div', { className: 'strip layers' }, ...s.layers.map((l, i) => {
    const c = newCanvas(128, 128), img = smallOf(l.asset);
    if (img) { const side = Math.min(img.width, img.height); c.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 128, 128); }
    return el('button', { type: 'button', className: 'card' + (l.id === selected ? ' on' : ''), 'aria-label': `Layer ${i + 1}`, onclick: () => { selected = l.id; buildPanel(); } }, c, el('span', { textContent: i + 1 }));
  }), addTile));
  const l = layerById(selected);
  if (!l) return hint('Tap a layer to change it. Higher numbers sit on top.');
  const move = d => {
    const i = s.layers.indexOf(l), j = i + d;
    if (j < 0 || j >= s.layers.length) return;
    [s.layers[i], s.layers[j]] = [s.layers[j], s.layers[i]]; changed(); buildPanel();
  };
  const tool = (name, paths, fn, cls = '') => {
    const b = el('button', { type: 'button', className: cls, onclick: fn });
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${paths}</svg><span>${name}</span>`;
    return b;
  };
  add(el('div', { className: 'tools', role: 'toolbar', 'aria-label': 'Layer options' },
    tool('Edit', '<path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/>', () => { editTarget = l.id; openTab(2); }, 'primary'),
    tool('Forward', '<rect x="9" y="3" width="12" height="12" rx="2"/><path d="M5 9H3v12h12v-2"/>', () => move(1)),
    tool('Back', '<rect x="3" y="9" width="12" height="12" rx="2"/><path d="M9 5V3h12v12h-2"/>', () => move(-1)),
    tool('Centre', '<circle cx="12" cy="12" r="3"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>', () => { l.x = .5; l.y = .5; l.rot = 0; changed(); }),
    tool('Flip', '<path d="M12 3v18M8 7l-5 10h5zM16 7l5 10h-5z"/>', () => { l.flip = !l.flip; changed(); }),
    tool('Fill', '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>', () => {
      const img = smallOf(l.asset);
      if (!img) return;
      l.w = Math.max(1, (img.width / img.height) / (s.outW / s.outH)); l.x = .5; l.y = .5; l.rot = 0; l.round = 0; l.frame = 0; changed(); buildPanel();
    }),
    tool('Remove', '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>', () => { s.layers.splice(s.layers.indexOf(l), 1); selected = null; changed(); buildPanel(); toast('Layer removed. Undo brings it back.'); })));
  slider('Size', l.w, .1, 2, v => l.w = v);
  slider('Opacity', l.opacity, 0, 1, v => l.opacity = v);
  slider('Rounded corners', l.round, 0, .5, v => l.round = v);
  slider('White frame', l.frame, 0, .1, v => l.frame = v);
  toggle('Soft shadow', l.shadow, v => { l.shadow = v; changed(); });
  hint('On the poster: drag to move, pinch or pull a corner to resize, turn with ↻.');
}

/* ---------- edit panel ---------- */
let editTarget = 'bg', editSub = 0;
function editPanel() {
  if (editTarget !== 'bg' && !layerById(editTarget)) editTarget = 'bg';
  if (s.layers.length) {
    label('Editing');
    chips(['Background', ...s.layers.map((l, i) => `Layer ${i + 1}`)], editTarget === 'bg' ? 0 : s.layers.findIndex(l => l.id === editTarget) + 1, i => {
      editTarget = i ? s.layers[i - 1].id : 'bg'; selected = i ? editTarget : null; buildPanel();
    });
  }
  const adj = editTarget === 'bg' ? s.adj : layerById(editTarget).adj;
  segments(['Light', 'Colour', 'Grading', 'Effects'], editSub, i => editSub = i);
  const needsPhoto = editTarget === 'bg' && !filterAsset();
  if (needsPhoto) hint('Your background has no photo, so only vignette and grain (under Effects) show on it.');
  const row = (title, key, from = -1, to = 1) => slider(title, adj[key], from, to, v => adj[key] = Math.abs(v) < .006 && from < 0 ? 0 : v);
  if (editSub === 0) {
    row('Exposure', 'exposure'); row('Contrast', 'contrast'); row('Highlights', 'highlights');
    row('Shadows', 'shadows'); row('Whites', 'whites'); row('Blacks', 'blacks');
  } else if (editSub === 1) {
    row('Warmth', 'warmth'); row('Tint', 'tint'); row('Vibrance', 'vibrance'); row('Saturation', 'saturation');
  } else if (editSub === 2) {
    for (const [title, hue, amt] of [['Shadows', 'shHue', 'shAmt'], ['Midtones', 'midHue', 'midAmt'], ['Highlights', 'hiHue', 'hiAmt']]) {
      label(title);
      const i = el('input', { type: 'range', className: 'hue', min: 0, max: 359, step: 1, 'aria-label': `${title} colour` });
      i.value = adj[hue];
      i.oninput = () => { adj[hue] = +i.value; if (!adj[amt]) { adj[amt] = .3; buildPanel(); } changed(); };
      add(i);
      row('Strength', amt, 0, 1);
    }
  } else {
    row('Texture', 'texture'); row('Clarity', 'clarity'); row('Dehaze', 'dehaze'); row('Blur', 'blur', 0, 1);
    row('Glow', 'glow', 0, 1); row('Vignette', 'vignette'); row('Grain', 'grain', 0, 1);
  }
  const hold = btn('Hold to see before', () => {});
  const show = on => { showOriginal = on; draw(); };
  hold.onpointerdown = e => { hold.setPointerCapture(e.pointerId); show(true); };
  hold.onpointerup = hold.onpointercancel = () => show(false);
  rowOf([hold, btn('Reset edits', () => { Object.assign(adj, NEUTRAL); changed(); buildPanel(); })]);
}
