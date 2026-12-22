'use strict';
/* Alignment guides while dragging, and the format label and snapping for free crop. */

let showGrid = false;
try { showGrid = localStorage.getItem('hazecard-grid') === '1'; } catch (e) { /* storage blocked */ }
function toggleGrid() {
  showGrid = !showGrid;
  try { localStorage.setItem('hazecard-grid', showGrid ? '1' : '0'); } catch (e) { /* storage blocked */ }
}
let guides = { x: null, y: null };  // lines the dragged item is stuck to, in canvas pixels

/* The space a layer takes up on screen, allowing for rotation. */
function layerBounds(l) {
  const g = geometryOf(l);
  if (!g) return null;
  const c = Math.abs(Math.cos(g.a)), n = Math.abs(Math.sin(g.a));
  const hw = (g.w * c + g.h * n) / 2, hh = (g.w * n + g.h * c) / 2;
  return { cx: g.cx, cy: g.cy, hw, hh };
}
function snapAxis(centre, half, targets) {
  let best = { centre, line: null }, near = 7 * DPR;
  for (const t of targets) for (const a of [0, -half, half]) {
    const d = Math.abs(t - centre - a);
    if (d < near) { near = d; best = { centre: t - a, line: t }; }
  }
  return best;
}
/* Where a box of this size centred at (cx, cy) should sit; skip is the thing being dragged. */
function snapBox(cx, cy, hw, hh, skip) {
  const W = canvas.width, H = canvas.height;
  const xs = [W / 2, 0, W, W * .05, W * .95], ys = [H / 2, 0, H, H * .05, H * .95];
  const others = s.layers.filter(l => l !== skip).map(layerBounds).filter(Boolean);
  if (skip !== 'text' && textBox) others.push({ cx: (textBox.l + textBox.r) / 2, cy: (textBox.t + textBox.b) / 2, hw: (textBox.r - textBox.l) / 2, hh: (textBox.b - textBox.t) / 2 });
  for (const o of others) { xs.push(o.cx, o.cx - o.hw, o.cx + o.hw); ys.push(o.cy, o.cy - o.hh, o.cy + o.hh); }
  const x = snapAxis(cx, hw, xs), y = snapAxis(cy, hh, ys);
  guides = { x: x.line, y: y.line };
  return { x: x.centre, y: y.centre };
}
function paintGuides() {
  const W = canvas.width, H = canvas.height;
  ctx.save();
  if (showGrid) {
    ctx.strokeStyle = '#ffffff66'; ctx.lineWidth = DPR;
    for (const k of [1 / 3, 2 / 3]) { line(W * k, 0, W * k, H); line(0, H * k, W, H * k); }
    ctx.setLineDash([4 * DPR, 5 * DPR]);
    line(W / 2, 0, W / 2, H); line(0, H / 2, W, H / 2);
    ctx.strokeRect(W * .05, H * .05, W * .9, H * .9);
    ctx.setLineDash([]);
  }
  ctx.strokeStyle = '#ff4fd8'; ctx.lineWidth = 1.5 * DPR;
  const at = (v, max) => Math.min(max - DPR, Math.max(DPR, v));
  if (guides.x !== null) line(at(guides.x, W), 0, at(guides.x, W), H);
  if (guides.y !== null) line(0, at(guides.y, H), W, at(guides.y, H));
  ctx.restore();
}

/* ---------- crop formats ---------- */
const RATIOS = [['1:1', 1], ['4:5', .8], ['3:4', .75], ['2:3', 2 / 3], ['9:16', 9 / 16], ['6:13', 6 / 13], ['5:4', 1.25], ['4:3', 4 / 3], ['3:2', 1.5], ['16:9', 16 / 9], ['1.91:1', 1.91]];
const cropSize = () => s.bgMode === 'photo' && photo() ? [photo().width, photo().height] : [s.outW, s.outH];
const cropRatio = () => { const [w, h] = cropSize(); return (crop.r - crop.l) * w / ((crop.b - crop.t) * h); };
const nearRatio = (r, within) => RATIOS.find(([, v]) => Math.abs(r / v - 1) < within);
function formatName() {
  const r = cropRatio(), known = nearRatio(r, .004);
  return known ? known[0] : r >= 1 ? `${r.toFixed(2)}:1` : `1:${(1 / r).toFixed(2)}`;
}
/* Pull the dragged side onto a common format when it is close to one. */
function snapCrop(g) {
  if (g.l && g.r && g.t && g.b) return;
  const hit = nearRatio(cropRatio(), .025);
  if (!hit) return;
  const [w, h] = cropSize(), v = hit[1];
  const next = { ...crop };
  if (g.t || g.b) {
    const tall = (crop.r - crop.l) * w / v / h;
    if (g.t) next.t = crop.b - tall; else next.b = crop.t + tall;
  } else {
    const wide = (crop.b - crop.t) * h * v / w;
    if (g.l) next.l = crop.r - wide; else next.r = crop.l + wide;
  }
  if (next.l >= 0 && next.t >= 0 && next.r <= 1 && next.b <= 1) Object.assign(crop, next);
}
function paintFormat() {
  const [w, h] = cropSize();
  badge(`${formatName()}   ${Math.round((crop.r - crop.l) * w)} × ${Math.round((crop.b - crop.t) * h)}`, 3 * DPR, 14);
}
