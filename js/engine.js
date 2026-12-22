'use strict';
/* Poster renderer, weather layers and the .xmp filter engine. */

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const newCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${clamp(a, 0, 1)})`; };

function seeded(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  next.gauss = () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(6.283185 * next());
  next.int = n => Math.floor(next() * n);
  return next;
}

/* ---------- textures ---------- */
function once(make) { let v; return () => v || (v = make()); }

const grungeTile = once(() => {
  const n = 512, c = newCanvas(n, n), g = c.getContext('2d'), r = seeded(7);
  const dot = (x, y, rad) => {
    for (const xx of [x, x - n, x + n]) for (const yy of [y, y - n, y + n]) {
      if (xx + rad < 0 || xx - rad > n || yy + rad < 0 || yy - rad > n) continue;
      g.beginPath(); g.arc(xx, yy, rad, 0, 7); g.fill();
    }
  };
  for (let i = 0; i < 55; i++) {
    const cx = r() * n, cy = r() * n, spread = 5 + r() * 26, m = 30 + r.int(110);
    for (let j = 0; j < m; j++) {
      const x = ((cx + r.gauss() * spread) % n + n) % n;
      const y = ((cy + r.gauss() * spread * .8) % n + n) % n;
      dot(x, y, .4 + r() ** 3 * 3.4);
    }
  }
  for (let i = 0; i < 900; i++) dot(r() * n, r() * n, .3 + r() * .9);
  return c;
});

const grainTile = once(() => {
  const n = 256, c = newCanvas(n, n), g = c.getContext('2d'), r = seeded(3), d = g.createImageData(n, n);
  for (let i = 0; i < d.data.length; i += 4) {
    const v = clamp(128 + r.gauss() * 48, 0, 255);
    d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  return c;
});

const dots = new Map();
function dotSprite(core, color) {
  const key = core + color;
  let c = dots.get(key);
  if (c) return c;
  const n = 128; c = newCanvas(n, n);
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, rgba(color, 1)); gr.addColorStop(core, rgba(color, 1));
  gr.addColorStop((core + 1) / 2, rgba(color, 110 / 255)); gr.addColorStop(1, rgba(color, 0));
  g.fillStyle = gr; g.fillRect(0, 0, n, n);
  if (dots.size > 40) dots.clear();
  dots.set(key, c);
  return c;
}

/* ---------- weather ---------- */
const FX = [
  { key: 'fog', label: 'Fog', extraLabel: 'Height (how far up it reaches)', from: .1, to: 1, hasColor: true },
  { key: 'smoke', label: 'Smoke', extraLabel: 'Spread / drift', from: 0, to: 1, hasColor: true },
  { key: 'rain', label: 'Rain', extraLabel: 'Angle', from: -40, to: 40, hasColor: false },
  { key: 'snow', label: 'Snow', extraLabel: 'Depth blur', from: 0, to: 1, hasColor: false },
];
const fxDefaults = () => ({
  fog: { on: false, opacity: .6, amount: .5, size: 1, extra: .55, color: '#e6e6e6', seed: 1 },
  smoke: { on: false, opacity: .5, amount: .5, size: 1, extra: .5, color: '#a0a0a0', seed: 1 },
  rain: { on: false, opacity: .55, amount: .5, size: 1, extra: 12, color: '#ffffff', seed: 1 },
  snow: { on: false, opacity: .85, amount: .5, size: 1, extra: .4, color: '#ffffff', seed: 1 },
});

const FXDRAW = {
  fog(c, W, H, l, r) {
    const top = H * (1 - l.extra), gr = c.createLinearGradient(0, top, 0, H);
    gr.addColorStop(0, rgba(l.color, 0)); gr.addColorStop(1, rgba(l.color, l.opacity * (.25 + .45 * l.amount)));
    c.fillStyle = gr; c.fillRect(0, top, W, H - top);
    const dot = dotSprite(0, l.color), n = Math.floor(6 + l.amount * 44);
    for (let i = 0; i < n; i++) {
      const cx = r() * W * 1.3 - W * .15, cy = top + r() ** .6 * (H - top), rad = W * .32 * l.size * (.5 + r());
      c.globalAlpha = clamp(l.opacity * (.12 + .22 * r()), 0, 1);
      c.drawImage(dot, cx - rad * 1.7, cy - rad * .6, rad * 3.4, rad * 1.2);
    }
  },
  smoke(c, W, H, l, r) {
    const dot = dotSprite(0, l.color), plumes = Math.floor(1 + l.amount * 9);
    for (let p = 0; p < plumes; p++) {
      const x0 = r() * W, freq = 1.2 + r() * 2.2, phase = r() * 6.28, amp = W * .07 * (.4 + l.extra);
      const drift = (r() - .5) * W * .5 * l.extra, rise = H * (.45 + .5 * r());
      for (let i = 0; i < 80; i++) {
        const t = i / 80, y = H * 1.03 - t * rise, x = x0 + Math.sin(t * freq * 6.28 + phase) * amp * t + drift * t;
        const rad = W * .035 * l.size * (1 + t * 5 * (.4 + l.extra)), j = (r() - .5) * rad * .6;
        c.globalAlpha = clamp(l.opacity * (1 - t) ** 1.3 * .2, 0, 1);
        c.drawImage(dot, x - rad + j, y - rad, rad * 2, rad * 2);
      }
    }
  },
  rain(c, W, H, l, r) {
    const ang = l.extra * Math.PI / 180, dx = Math.sin(ang), dy = Math.cos(ang), n = Math.floor(20 + l.amount * 1400);
    c.strokeStyle = l.color; c.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const x = r() * (W + H * .7) - H * .35, y = r() * H, depth = r(), len = W * .055 * l.size * (.35 + depth);
      c.lineWidth = W * .0018 * l.size * (.4 + depth);
      c.globalAlpha = clamp(l.opacity * (.12 + .5 * depth), 0, 1);
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + dx * len, y + dy * len); c.stroke();
    }
  },
  snow(c, W, H, l, r) {
    const soft = dotSprite(0, l.color), flake = dotSprite(.55, l.color), n = Math.floor(10 + l.amount * 800);
    for (let i = 0; i < n; i++) {
      const x = r() * W, y = r() * H, depth = r();
      let rad = W * .006 * l.size * (.35 + depth * depth * 2.2);
      const near = depth > 1 - l.extra * .45;
      if (near) rad *= 2.4;
      c.globalAlpha = clamp(l.opacity * (near ? .45 : .35 + .65 * depth), 0, 1);
      c.drawImage(near ? soft : flake, x - rad, y - rad, rad * 2, rad * 2);
    }
  },
};
function drawEffects(c, W, H, fx) {
  FX.forEach((t, i) => {
    const l = fx[t.key];
    if (!l.on || l.opacity < .01 || l.amount < .01) return;
    c.save(); FXDRAW[t.key](c, W, H, l, seeded(l.seed * 7919 + i)); c.restore();
  });
}

/* ---------- poster ---------- */
let layerCanvas;
/* s: state, o: { preview, photo, filtered, fonts } ; returns the text bounds */
function renderPoster(c, W, H, s, o) {
  c.clearRect(0, 0, W, H);
  drawBackground(c, W, H, s, o);
  if (!o.before && s.adj && (s.adj.vignette || s.adj.grain)) presetFinish(c, W, H, finishPreset(s.adj), 1);
  drawLayers(c, W, H, s, o);
  if (!s.fxOverText) drawEffects(c, W, H, s.fx);
  if (!layerCanvas) layerCanvas = newCanvas(1, 1);
  if (layerCanvas.width !== W || layerCanvas.height !== H) { layerCanvas.width = W; layerCanvas.height = H; }
  const t = layerCanvas.getContext('2d');
  t.clearRect(0, 0, W, H);
  t.save();
  t.textAlign = 'left'; t.textBaseline = 'alphabetic';
  const box = s.showText === false ? null : s.template === 'location' ? drawLocation(t, W, H, s, o) : drawStamp(t, W, H, s, o);
  t.restore();
  if (s.distress > .01) {
    const k = W / 1080 * (s.template === 'stamp' ? 1.5 * s.size : .6);
    grunge(t, W, H, k, 0, 0, Math.min(1, s.distress * 1.6));
    if (s.distress > .55) grunge(t, W, H, k * .83, 211, 97, (s.distress - .55) / .45);
  }
  c.drawImage(layerCanvas, 0, 0);
  if (s.fxOverText) drawEffects(c, W, H, s.fx);
  return box;
}
function drawLayers(c, W, H, s, o) {
  for (const l of s.layers || []) {
    const img = o.layer && o.layer(l);
    if (!img) continue;
    const g = layerGeometry(l, img, W, H), rad = Math.min(g.w, g.h) * l.round, frame = l.frame * g.w;
    const shape = (grow) => {
      const x = -g.w / 2 - grow, y = -g.h / 2 - grow, w = g.w + grow * 2, h = g.h + grow * 2;
      c.beginPath();
      if (c.roundRect) c.roundRect(x, y, w, h, rad ? rad + grow : 0); else c.rect(x, y, w, h);
    };
    c.save();
    c.translate(g.cx, g.cy); c.rotate(g.a); c.globalAlpha = l.opacity;
    if (l.shadow || frame) {
      if (l.shadow) { c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = W * .03; c.shadowOffsetY = W * .01; }
      c.fillStyle = frame ? '#f7f4ee' : '#000';
      shape(frame); c.fill();
      c.shadowColor = 'transparent';
    }
    shape(0); c.clip();
    if (l.flip) c.scale(-1, 1);
    c.drawImage(img, -g.w / 2, -g.h / 2, g.w, g.h);
    c.restore();
  }
}
function grunge(c, W, H, k, dx, dy, a) {
  c.save();
  c.globalCompositeOperation = 'destination-out'; c.globalAlpha = clamp(a, 0, 1);
  c.scale(k, k); c.translate(dx, dy);
  c.fillStyle = c.createPattern(grungeTile(), 'repeat');
  c.fillRect(-dx, -dy, W / k, H / k);
  c.restore();
}

function drawBackground(c, W, H, s, o) {
  if (s.bgMode === 'solid') { c.fillStyle = s.solid; c.fillRect(0, 0, W, H); return; }
  if (s.bgMode === 'gradient') {
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, s.color1); g.addColorStop(1, s.color2);
    c.fillStyle = g; c.fillRect(0, 0, W, H); return;
  }
  const b = o.photo;
  if (s.bgMode === 'collage') {
    drawCollage(c, W, H, s, o);
    if (o.filtered) presetFinish(c, W, H, o.filtered, s.filterStrength);
  } else if (!b) {
    c.fillStyle = '#1c1c1c'; c.fillRect(0, 0, W, H);
    if (o.preview) {
      c.fillStyle = '#8a8a8a'; c.textAlign = 'center'; c.font = `${W * .04}px Roboto, sans-serif`;
      c.fillText('Background → Choose photo', W / 2, H * .4);
    }
  } else {
    const sc = Math.max(W / b.width, H / b.height) * s.photoZoom, dw = b.width * sc, dh = b.height * sc;
    c.drawImage(b, -(dw - W) / 2 - s.panX * (dw - W) / 2, -(dh - H) / 2 - s.panY * (dh - H) / 2, dw, dh);
    if (o.filtered) presetFinish(c, W, H, o.filtered, s.filterStrength);
  }
  if (s.scrim > .01) {
    const g = c.createLinearGradient(0, H * .5, 0, H);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${s.scrim * 220 / 255})`);
    c.fillStyle = g; c.fillRect(0, H * .5, W, H * .5);
  }
}

function presetFinish(c, W, H, p, strength) {
  const amt = p.n('PostCropVignetteAmount') / 100 * strength;
  if (Math.abs(amt) > .01) {
    const mid = p.n('PostCropVignetteMidpoint', 50) / 100, feather = p.n('PostCropVignetteFeather', 50) / 100;
    const inner = Math.min(.25 + mid * .6, .95), start = clamp(inner * (1 - feather * .75), 0, 1);
    const rgb = amt < 0 ? '0,0,0' : '255,255,255';
    const g = c.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.hypot(W, H) / 2);
    g.addColorStop(0, `rgba(${rgb},0)`); g.addColorStop(start, `rgba(${rgb},0)`);
    g.addColorStop(1, `rgba(${rgb},${clamp(Math.abs(amt) * 230 / 255, 0, 1)})`);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  }
  const grain = p.n('GrainAmount') / 100 * strength;
  if (grain > .01) {
    const k = W / 1080 * (.6 + p.n('GrainSize', 25) / 40);
    c.save(); c.globalCompositeOperation = 'overlay'; c.globalAlpha = clamp(grain * .7, 0, 1);
    c.scale(k, k); c.fillStyle = c.createPattern(grainTile(), 'repeat'); c.fillRect(0, 0, W / k, H / k);
    c.restore();
  }
}

function setText(t, font, size, spacingEm, boldIt) {
  const weight = boldIt ? Math.max(700, font.weight) : font.weight;
  t.font = `${font.style || 'normal'} ${weight} ${size}px ${font.family}`;
  if ('letterSpacing' in t) t.letterSpacing = `${spacingEm * size}px`;
}
const spacedWidth = (t, text) => t.measureText(text).width;
const trail = t => parseFloat(t.letterSpacing) || 0;
function shadow(t, W, s) {
  if (!s.shadow) return;
  t.shadowColor = 'rgba(0,0,0,.45)'; t.shadowBlur = W * .012; t.shadowOffsetY = W * .0015;
}
function grow(box, l, top, r, b) {
  if (!box) return { l, t: top, r, b };
  return { l: Math.min(box.l, l), t: Math.min(box.t, top), r: Math.max(box.r, r), b: Math.max(box.b, b) };
}

function drawLocation(t, W, H, s, o) {
  shadow(t, W, s);
  const z = s.size, sp = s.spacing, x = s.xPos * W, title = o.fonts(s.titleFont), body = o.fonts(s.bodyFont);
  let y = s.yPos * H, box = null;
  const line = (raw, font, bold, size, em, alpha) => {
    const text = s.caps ? raw.toUpperCase() : raw;
    if (!text.trim()) return;
    setText(t, font, size, em, bold);
    let w = spacedWidth(t, text), px = size;
    if (w > W * .92) { px = size * W * .92 / w; setText(t, font, px, em, bold); w = spacedWidth(t, text); }
    t.globalAlpha = alpha / 255; t.fillStyle = s.textColor;
    t.fillText(text, x - (w - trail(t)) / 2, y);
    box = grow(box, x - w / 2, y - px * .93, x + w / 2, y + px * .25);
  };
  line(s.title, title, false, W * .052 * z, .15 * sp, 255); y += W * .047 * z;
  line(s.subtitle, body, true, W * .024 * z, .2 * sp, 235); y += W * .045 * z;
  line(s.coords, body, false, W * .021 * z, .1 * sp, 160); y += W * .063 * z;
  line(s.brand, body, true, W * .023 * z, .05 * sp, 255);
  return box;
}

function drawStamp(t, W, H, s, o) {
  shadow(t, W, s);
  const lines = (s.caps ? s.word.toUpperCase() : s.word).split('\n').filter(l => l.trim());
  if (!lines.length) return null;
  const font = o.fonts(s.stampFont), em = .02 * s.spacing;
  let size = W * .22 * s.size;
  setText(t, font, size, em);
  const widest = Math.max(...lines.map(l => spacedWidth(t, l)));
  if (widest > W * .92) { size *= W * .92 / widest; setText(t, font, size, em); }
  t.fillStyle = s.textColor;
  const lh = size * 1.02, x = s.xPos * W;
  let box = null;
  lines.forEach((l, i) => {
    const y = s.yPos * H - (lines.length - 1 - i) * lh, w = spacedWidth(t, l);
    t.fillText(l, x - (w - trail(t)) / 2, y);
    box = grow(box, x - w / 2, y - size * .75, x + w / 2, y + size * .12);
  });
  return box;
}

/* ---------- .xmp presets ---------- */
const BANDS = ['Red', 'Orange', 'Yellow', 'Green', 'Aqua', 'Blue', 'Purple', 'Magenta'];

function parseXmp(fallback, raw, group, id) {
  if (!raw.includes('camera-raw-settings') && !raw.includes('crs:')) return null;
  let text = raw, lookName = null;
  const look = /<crs:Look\b[\s\S]*?<\/crs:Look>|<crs:Look\b[^>]*\/>/.exec(text);
  if (look) {
    const m = /crs:Name="([^"]*)"|<crs:Name>\s*(?:<rdf:Alt>\s*<rdf:li[^>]*>)?([^<]+)</.exec(look[0]);
    if (m) lookName = (m[1] || m[2] || '').trim() || null;
    text = text.slice(0, look.index) + text.slice(look.index + look[0].length);
  }
  const unesc = v => v.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  const nm = /<crs:Name>\s*<rdf:Alt>\s*<rdf:li[^>]*>([^<]+)<\/rdf:li>/.exec(text);
  const name = nm && nm[1].trim() ? unesc(nm[1].trim()) : fallback;
  const curves = {};
  for (const m of text.matchAll(/<crs:(ToneCurvePV2012(?:Red|Green|Blue)?)>\s*<rdf:Seq>([\s\S]*?)<\/rdf:Seq>/g)) {
    const pts = [...m[2].matchAll(/<rdf:li>([^<]*)<\/rdf:li>/g)]
      .map(li => li[1].split(',').map(v => parseFloat(v))).filter(p => p.length === 2 && p.every(Number.isFinite));
    if (pts.length >= 2) curves[m[1]] = pts;
  }
  const strs = {};
  for (const m of text.matchAll(/crs:(\w+)="([^"]*)"/g)) strs[m[1]] = m[2];
  for (const m of text.matchAll(/<crs:(\w+)>([^<]*)<\/crs:\1>/g)) strs[m[1]] = m[2].trim();
  const nums = {};
  for (const [k, v] of Object.entries(strs)) if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(v.trim())) nums[k] = parseFloat(v);
  if (!Object.keys(nums).length && !Object.keys(curves).length && !lookName) return null;

  const p = { id, name, group, curves, strs, lookName, lutFull: null };
  p.n = (k, d = 0) => k in nums ? nums[k] : d;
  p.has = k => k in nums;
  p.grayscale = (strs.ConvertToGrayscale || '').toLowerCase() === 'true' || /monochrome|b&w|black & white/i.test(lookName || '');
  p.absoluteWB = !p.has('IncrementalTemperature') && p.has('Temperature') && !!strs.WhiteBalance && strs.WhiteBalance.toLowerCase() !== 'as shot';
  return p;
}

function summarize(p) {
  const used = [], skipped = [], any = (...k) => k.some(x => Math.abs(p.n(x)) > .001);
  if (any('IncrementalTemperature', 'IncrementalTint') || p.absoluteWB) used.push('white balance');
  if (any('Exposure2012', 'Exposure')) used.push('exposure');
  if (any('Contrast2012')) used.push('contrast');
  if (any('Highlights2012', 'Shadows2012', 'Whites2012', 'Blacks2012')) used.push('highlights / shadows / whites / blacks');
  if (Object.keys(p.curves).length) used.push('tone curve');
  if (any('ParametricShadows', 'ParametricDarks', 'ParametricLights', 'ParametricHighlights')) used.push('parametric curve');
  if (any('Vibrance', 'Saturation')) used.push('vibrance / saturation');
  if (BANDS.some(b => any('HueAdjustment' + b, 'SaturationAdjustment' + b, 'LuminanceAdjustment' + b))) used.push('colour mixer (HSL)');
  if (p.grayscale) used.push('black & white');
  if (any('SplitToningShadowSaturation', 'SplitToningHighlightSaturation', 'ColorGradeShadowSat', 'ColorGradeMidtoneSat', 'ColorGradeHighlightSat', 'ColorGradeGlobalSat')) used.push('colour grading / split toning');
  if (any('PostCropVignetteAmount')) used.push('vignette');
  if (any('GrainAmount')) used.push('grain');
  if (any('Dehaze')) used.push('dehaze (approximated)');
  if (any('Clarity2012')) used.push('clarity (approximated)');
  if (any('Texture')) skipped.push('texture');
  if (any('LuminanceSmoothing', 'ColorNoiseReduction')) skipped.push('noise reduction');
  if ('HasMasks' in p.strs || Object.keys(p.strs).some(k => k.startsWith('Mask'))) skipped.push('masks / local adjustments');
  if (p.lookName && !p.grayscale) skipped.push(`profile “${p.lookName}”`);
  return { used, skipped };
}

/* Smooth, non-overshooting curve through 0..255 points (Fritsch–Carlson). */
function toneCurve(pts0) {
  if (!pts0) return null;
  const pts = [...pts0].sort((a, b) => a[0] - b[0]).filter((p, i, a) => !i || p[0] !== a[i - 1][0]);
  const n = pts.length;
  if (n < 2 || (n === 2 && pts[0].join() === '0,0' && pts[1].join() === '255,255')) return null;
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), m = [];
  for (let i = 0; i < n - 1; i++) m.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  const t = xs.map((_, i) => i === 0 ? m[0] : i === n - 1 ? m[n - 2] : m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2);
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue; }
    const a = t[i] / m[i], b = t[i + 1] / m[i], q = a * a + b * b;
    if (q > 9) { const tau = 3 / Math.sqrt(q); t[i] = tau * a * m[i]; t[i + 1] = tau * b * m[i]; }
  }
  const out = new Float32Array(256);
  for (let x = 0; x < 256; x++) {
    let y;
    if (x <= xs[0]) y = ys[0];
    else if (x >= xs[n - 1]) y = ys[n - 1];
    else {
      let i = 0; while (x > xs[i + 1]) i++;
      const h = xs[i + 1] - xs[i], u = (x - xs[i]) / h, u2 = u * u, u3 = u2 * u;
      y = (2 * u3 - 3 * u2 + 1) * ys[i] + (u3 - 2 * u2 + u) * h * t[i] + (-2 * u3 + 3 * u2) * ys[i + 1] + (u3 - u2) * h * t[i + 1];
    }
    out[x] = clamp(y / 255, 0, 1);
  }
  return out;
}

function colorFn(p) {
  const s2l = c => { c = clamp(c, 0, 1); return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; };
  const l2s = c => c <= 0 ? 0 : c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055;
  const luma = (r, g, b) => .299 * r + .587 * g + .114 * b;
  const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const look = (l, x) => { const f = clamp(x, 0, 1) * 255, i = Math.min(Math.floor(f), 254); return l[i] + (l[i + 1] - l[i]) * (f - i); };
  let t = 0, ti = 0;
  if (p.has('IncrementalTemperature') || p.has('IncrementalTint')) {
    t = p.n('IncrementalTemperature') / 100; ti = p.n('IncrementalTint') / 100;
  } else if (p.absoluteWB) {
    const k = clamp(p.n('Temperature', 5500), 2000, 50000);
    t = clamp((1e6 / 5500 - 1e6 / k) / 100, -1, 1); ti = clamp(p.n('Tint') / 150, -1, 1);
  }
  let wr = (1 + .3 * t) * (1 + .1 * ti), wg = 1 - .25 * ti, wb = (1 - .3 * t) * (1 + .1 * ti);
  const L0 = .2126 * wr + .7152 * wg + .0722 * wb; wr /= L0; wg /= L0; wb /= L0;
  const expo = 2 ** (p.has('Exposure2012') ? p.n('Exposure2012') : p.n('Exposure'));
  const dehaze = p.n('Dehaze') / 100, clarity = p.n('Clarity2012') / 100;
  const contrast = clamp(p.n('Contrast2012') / 100 + dehaze * .3 + clarity * .15, -1, 1);
  const sat = p.n('Saturation') / 100 + dehaze * .15, vib = p.n('Vibrance') / 100;
  const hi = p.n('Highlights2012') / 100, sh = p.n('Shadows2012') / 100, wh = p.n('Whites2012') / 100;
  const bl = p.n('Blacks2012') / 100 - dehaze * .2;
  const par = ['ParametricShadows', 'ParametricDarks', 'ParametricLights', 'ParametricHighlights'].map(k => p.n(k) / 100);
  const s1 = p.n('ParametricShadowSplit', 25) / 100, s2 = p.n('ParametricMidtoneSplit', 50) / 100, s3 = p.n('ParametricHighlightSplit', 75) / 100;
  const parC = [s1 / 2, (s1 + s2) / 2, (s2 + s3) / 2, (s3 + 1) / 2];
  const master = toneCurve(p.curves.ToneCurvePV2012), cR = toneCurve(p.curves.ToneCurvePV2012Red);
  const cG = toneCurve(p.curves.ToneCurvePV2012Green), cB = toneCurve(p.curves.ToneCurvePV2012Blue);
  const hueA = BANDS.map(b => p.n('HueAdjustment' + b) / 100), satA = BANDS.map(b => p.n('SaturationAdjustment' + b) / 100);
  const lumA = BANDS.map(b => p.n('LuminanceAdjustment' + b) / 100), grayA = BANDS.map(b => p.n('GrayMixer' + b) / 100);
  const hasHsl = [...hueA, ...satA, ...lumA].some(v => v);
  const useGrade = ['Shadow', 'Midtone', 'Highlight', 'Global'].some(k => p.n(`ColorGrade${k}Sat`) || p.n(`ColorGrade${k}Lum`));
  const zone = k => [p.n(`ColorGrade${k}Hue`), p.n(`ColorGrade${k}Sat`) / 100, p.n(`ColorGrade${k}Lum`) / 100];
  const zS = useGrade ? zone('Shadow') : [p.n('SplitToningShadowHue'), p.n('SplitToningShadowSaturation') / 100, 0];
  const zH = useGrade ? zone('Highlight') : [p.n('SplitToningHighlightHue'), p.n('SplitToningHighlightSaturation') / 100, 0];
  const zM = useGrade ? zone('Midtone') : [0, 0, 0], zG = useGrade ? zone('Global') : [0, 0, 0];
  const balance = p.n('SplitToningBalance') / 100;
  const CENTERS = [0, 30, 60, 120, 180, 240, 270, 300];

  const tone = x => {
    x = clamp(x, 0, 1);
    if (contrast > 0) x += (x * x * (3 - 2 * x) - x) * contrast * 1.2;
    else if (contrast < 0) x += (.5 + (x - .5) * .5 - x) * -contrast;
    for (let i = 0; i < 4; i++) if (par[i]) x += par[i] * Math.max(0, 1 - Math.abs(x - parC[i]) / .25) * .12;
    x = clamp(x, 0, 1);
    return master ? look(master, x) : x;
  };
  const weights = h => {
    const w = [0, 0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 8; i++) {
      const c0 = CENTERS[i], c1 = i === 7 ? 360 : CENTERS[i + 1];
      if (h >= c0 && h < c1) { const k = (h - c0) / (c1 - c0); w[i] += 1 - k; w[(i + 1) % 8] += k; return w; }
    }
    w[0] = 1; return w;
  };
  const toHsv = (r, g, b) => {
    const mx = Math.max(r, g, b), d = mx - Math.min(r, g, b);
    let h = d < 1e-6 ? 0 : mx === r ? 60 * (((g - b) / d) % 6) : mx === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4);
    if (h < 0) h += 360;
    return [h, mx <= 0 ? 0 : d / mx, mx];
  };
  const toRgb = (h, s, v) => {
    const c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c;
    const o = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][clamp(Math.floor(h / 60), 0, 5)];
    return [o[0] + m, o[1] + m, o[2] + m];
  };

  return (inR, inG, inB) => {
    let r = l2s(s2l(inR) * wr * expo), g = l2s(s2l(inG) * wg * expo), b = l2s(s2l(inB) * wb * expo);
    const L = luma(r, g, b);
    const d = hi * ss(.5, 1, L) * .3 + sh * (1 - ss(0, .5, L)) * .3 + wh * ss(.7, 1, L) * .2 + bl * (1 - ss(0, .3, L)) * .15;
    r = tone(r + d); g = tone(g + d); b = tone(b + d);
    if (cR) r = look(cR, r);
    if (cG) g = look(cG, g);
    if (cB) b = look(cB, b);
    if (p.grayscale) {
      const [h, s] = toHsv(r, g, b), w = weights(h);
      const adj = w.reduce((a, v, i) => a + v * grayA[i], 0);
      r = g = b = clamp(luma(r, g, b) * (1 + adj * s * .6), 0, 1);
    } else {
      if (hasHsl) {
        const [h, s, v] = toHsv(r, g, b), w = weights(h);
        let dh = 0, ds = 0, dl = 0;
        for (let i = 0; i < 8; i++) { dh += w[i] * hueA[i]; ds += w[i] * satA[i]; dl += w[i] * lumA[i]; }
        [r, g, b] = toRgb((h + dh * 30 + 360) % 360, clamp(s * (1 + ds), 0, 1), clamp(v * (1 + dl * .4 * s), 0, 1));
      }
      if (sat || vib) {
        const y = luma(r, g, b), cs = Math.max(r, g, b) - Math.min(r, g, b);
        const f = (1 + sat) * (1 + vib * (1 - clamp(cs, 0, 1)));
        r = y + (r - y) * f; g = y + (g - y) * f; b = y + (b - y) * f;
      }
    }
    const lb = clamp(luma(r, g, b) + balance * .25, 0, 1), wS = (1 - lb) ** 2, wH = lb * lb, wM = Math.max(0, 1 - wS - wH);
    for (const [z, w] of [[zS, wS], [zM, wM], [zH, wH], [zG, 1]]) {
      if (w <= 0 || (!z[1] && !z[2])) continue;
      const c = toRgb(z[0], 1, 1), y = luma(...c), k = z[1] * .35 * w, l = z[2] * .25 * w;
      r += (c[0] - y) * k + l; g += (c[1] - y) * k + l; b += (c[2] - y) * k + l;
    }
    return [clamp(r, 0, 1), clamp(g, 0, 1), clamp(b, 0, 1)];
  };
}

const N = 33;
function lutFor(p, strength) {
  if (!p.lutFull) {
    const fn = colorFn(p), lut = new Float32Array(N * N * N * 3);
    let k = 0;
    for (let bi = 0; bi < N; bi++) for (let gi = 0; gi < N; gi++) for (let ri = 0; ri < N; ri++) {
      const o = fn(ri / (N - 1), gi / (N - 1), bi / (N - 1));
      lut[k++] = o[0]; lut[k++] = o[1]; lut[k++] = o[2];
    }
    p.lutFull = lut;
  }
  if (strength >= .999) return p.lutFull;
  const full = p.lutFull, out = new Float32Array(full.length);
  let k = 0;
  for (let bi = 0; bi < N; bi++) for (let gi = 0; gi < N; gi++) for (let ri = 0; ri < N; ri++) {
    for (const v of [ri, gi, bi]) { const id = v / (N - 1); out[k] = id + (full[k] - id) * strength; k++; }
  }
  return out;
}

function applyLut(src, lut) {
  const w = src.width, h = src.height, out = newCanvas(w, h), g = out.getContext('2d');
  g.drawImage(src, 0, 0);
  const img = g.getImageData(0, 0, w, h), d = img.data, s = (N - 1) / 255, dR = 3, dG = N * 3, dB = N * N * 3;
  for (let i = 0; i < d.length; i += 4) {
    const fr = d[i] * s, fg = d[i + 1] * s, fb = d[i + 2] * s;
    const r0 = Math.min(fr | 0, N - 2), g0 = Math.min(fg | 0, N - 2), b0 = Math.min(fb | 0, N - 2);
    const x = fr - r0, y = fg - g0, z = fb - b0, a = ((b0 * N + g0) * N + r0) * 3;
    for (let ch = 0; ch < 3; ch++) {
      const j = a + ch;
      const c00 = lut[j] + (lut[j + dR] - lut[j]) * x, c10 = lut[j + dG] + (lut[j + dG + dR] - lut[j + dG]) * x;
      const c01 = lut[j + dB] + (lut[j + dB + dR] - lut[j + dB]) * x, c11 = lut[j + dB + dG] + (lut[j + dB + dG + dR] - lut[j + dB + dG]) * x;
      const c0 = c00 + (c10 - c00) * y, c1 = c01 + (c11 - c01) * y;
      d[i + ch] = (c0 + (c1 - c0) * z) * 255 + .5;
    }
  }
  g.putImageData(img, 0, 0);
  return out;
}

function grayscaleCopy(src) {
  const out = newCanvas(src.width, src.height), g = out.getContext('2d');
  g.drawImage(src, 0, 0);
  const img = g.getImageData(0, 0, out.width, out.height), d = img.data;
  for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = .213 * d[i] + .715 * d[i + 1] + .072 * d[i + 2];
  g.putImageData(img, 0, 0);
  return out;
}
