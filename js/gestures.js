'use strict';
/* Touch and mouse: drag, pinch, resize, swipe and crop. */

/* ---------- gestures ---------- */
const pointers = new Map();
let gesture = null, holdTimer;
const pos = e => {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * canvas.width / r.width, y: (e.clientY - r.top) * canvas.height / r.height };
};
const mode = () => cropping ? 'crop' : tab === 3 && filterAsset() ? 'filter'
  : tab === 1 && photoSub === 2 && dragPhoto && s.bgMode === 'photo' && photo() ? 'photo' : 'free';
const two = () => { const [a, b] = [...pointers.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, a: Math.atan2(b.y - a.y, b.x - a.x), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
const inBox = (b, p, m) => b && p.x > b.l - m && p.x < b.r + m && p.y > b.t - m && p.y < b.b + m;
const layerTools = () => tab === 1 && photoSub === 1 || tab === 2;

/* What a finger landing at p takes hold of. */
function grab(p) {
  const sel = layerById(selected), handle = sel && layerTools() && layerHandle(sel, p);
  if (handle) {
    const g = geometryOf(sel);
    return { m: 'layer', l: sel, handle, cx: g.cx, cy: g.cy, w: sel.w, rot: sel.rot, dist: Math.max(1, Math.hypot(p.x - g.cx, p.y - g.cy)), angle: Math.atan2(p.y - g.cy, p.x - g.cx) };
  }
  const b = paintedTextBox();
  if (b && textTabs() && Math.hypot(p.x - b.r, p.y - b.b) < 24 * DPR) {
    const cx = (b.l + b.r) / 2, cy = (b.t + b.b) / 2;
    return { m: 'text', resize: true, cx, cy, start: s.size, dist: Math.max(1, Math.hypot(p.x - cx, p.y - cy)) };
  }
  if (inBox(textBox, p, 10 * DPR)) return { m: 'text' };
  const l = layerAt(p);
  if (l) return { m: 'layer', l };
  if (s.bgMode === 'collage' && !textTabs()) { const i = cellAt(p); if (i !== null) return { m: 'cell', i }; }
  return { m: textTabs() ? 'text' : 'none', empty: true };
}

canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId);
  const p = pos(e);
  pointers.set(e.pointerId, p);
  const m = mode();
  if (pointers.size === 2) {
    if (m === 'photo') gesture = { m, pinch: two(), start: s.photoZoom };
    else if (m === 'free') {
      const t = two(), l = gesture && gesture.l || layerAt(t) || (layerTools() && layerById(selected));
      if (l) { selected = l.id; gesture = { m: 'layer', l, pinch: t, w: l.w, rot: l.rot, x0: l.x, y0: l.y }; }
      else {
        const i = s.bgMode === 'collage' && !textTabs() ? cellAt(t) : null;
        gesture = i !== null && s.collage.cells[i] ? { m: 'cell', i, pinch: t, start: s.collage.cells[i].zoom } : { m: 'text', pinch: t, start: s.size };
      }
    }
    draw();
    return;
  }
  if (pointers.size > 2) return;
  const at = { id: e.pointerId, x: p.x, y: p.y, downX: p.x, downY: p.y };
  if (m === 'free') {
    gesture = { ...grab(p), ...at };
    if (gesture.m === 'layer') { selected = gesture.l.id; draw(); }
    return;
  }
  gesture = { m, ...at };
  if (m === 'filter') {
    holdTimer = setTimeout(() => { if (gesture && !gesture.swiping) { showOriginal = true; draw(); } }, 120);
  } else if (m === 'crop') {
    const f = cropRect(), k = 26 * DPR;
    const nl = Math.abs(p.x - f.l) < k, nr = Math.abs(p.x - f.r) < k && !nl;
    const nt = Math.abs(p.y - f.t) < k, nb = Math.abs(p.y - f.b) < k && !nt;
    const inY = p.y > f.t - k && p.y < f.b + k, inX = p.x > f.l - k && p.x < f.r + k;
    Object.assign(gesture, { l: nl && inY, r: nr && inY, t: nt && inX, b: nb && inX, raw: { ...crop } });
    if (!gesture.l && !gesture.r && !gesture.t && !gesture.b && p.x > f.l && p.x < f.r && p.y > f.t && p.y < f.b)
      gesture.l = gesture.r = gesture.t = gesture.b = true;
  }
});
canvas.addEventListener('pointermove', e => {
  if (!gesture || !pointers.has(e.pointerId)) return;
  const p = pos(e);
  pointers.set(e.pointerId, p);
  const g = gesture, W = canvas.width, H = canvas.height;
  if (g.pinch) {
    if (pointers.size < 2) return;
    const t = two(), k = t.d / g.pinch.d;
    if (g.m === 'text') s.size = clamp(g.start * k, MIN_SIZE, MAX_SIZE);
    else if (g.m === 'cell') s.collage.cells[g.i].zoom = clamp(g.start * k, 1, 4);
    else if (g.m === 'photo') s.photoZoom = clamp(g.start * k, 1, 4);
    else {
      g.l.w = clamp(g.w * k, .08, 3);
      g.l.rot = snapAngle(g.rot + (t.a - g.pinch.a) * 180 / Math.PI);
      g.l.x = clamp(g.x0 + (t.x - g.pinch.x) / W, 0, 1); g.l.y = clamp(g.y0 + (t.y - g.pinch.y) / H, 0, 1);
    }
    return draw();
  }
  if (e.pointerId !== g.id) return;
  const dx = p.x - g.x, dy = p.y - g.y;
  g.x = p.x; g.y = p.y;
  if (g.m === 'none') return;
  if (g.m === 'cell') { if (Math.hypot(p.x - g.downX, p.y - g.downY) > 6 * DPR) moveCell(g.i, dx, dy); return draw(); }
  if (g.m === 'layer') {
    if (g.handle === 'resize') g.l.w = clamp(g.w * Math.hypot(p.x - g.cx, p.y - g.cy) / g.dist, .08, 3);
    else if (g.handle === 'rotate') g.l.rot = snapAngle(g.rot + (Math.atan2(p.y - g.cy, p.x - g.cx) - g.angle) * 180 / Math.PI);
    else {
      const at = g.from ||= layerBounds(g.l);
      if (!at || Math.hypot(p.x - g.downX, p.y - g.downY) < 4 * DPR) return;
      const to = snapBox(at.cx + p.x - g.downX, at.cy + p.y - g.downY, at.hw, at.hh, g.l);
      g.l.x = clamp(to.x / W, 0, 1); g.l.y = clamp(to.y / H, 0, 1);
    }
    return draw();
  }
  if (g.m === 'filter') {
    const slop = 12 * DPR;
    if (!g.swiping && !showOriginal && (Math.abs(p.x - g.downX) > slop || Math.abs(p.y - g.downY) > slop)) { g.swiping = true; clearTimeout(holdTimer); }
    return;
  }
  if (g.m === 'crop') {
    const x = dx / area.w, y = dy / area.h;
    Object.assign(crop, g.raw);
    if (g.l && g.r && g.t && g.b) {
      const mx = clamp(x, -crop.l, 1 - crop.r), my = clamp(y, -crop.t, 1 - crop.b);
      crop.l += mx; crop.r += mx; crop.t += my; crop.b += my;
    } else {
      const mw = 40 * DPR / area.w, mh = 40 * DPR / area.h;
      if (g.l) crop.l = clamp(crop.l + x, 0, crop.r - mw);
      if (g.r) crop.r = clamp(crop.r + x, crop.l + mw, 1);
      if (g.t) crop.t = clamp(crop.t + y, 0, crop.b - mh);
      if (g.b) crop.b = clamp(crop.b + y, crop.t + mh, 1);
    }
    g.raw = { ...crop };
    snapCrop(g);
  } else if (g.m === 'photo') {
    const b = photo(), sc = Math.max(W / b.width, H / b.height) * s.photoZoom;
    const ox = b.width * sc - W, oy = b.height * sc - H;
    if (ox > 1) s.panX = clamp(s.panX - dx * 2 / ox, -1, 1);
    if (oy > 1) s.panY = clamp(s.panY - dy * 2 / oy, -1, 1);
  } else if (g.resize) {
    s.size = clamp(g.start * Math.hypot(p.x - g.cx, p.y - g.cy) / g.dist, MIN_SIZE, MAX_SIZE);
  } else {
    const b = g.box ||= textBox && { ...textBox, xPos: s.xPos, yPos: s.yPos };
    if (!b || Math.hypot(p.x - g.downX, p.y - g.downY) < 4 * DPR) return;
    const hw = (b.r - b.l) / 2, hh = (b.b - b.t) / 2, m = 21 * DPR;
    const to = snapBox(b.l + hw + p.x - g.downX, b.t + hh + p.y - g.downY, hw, hh, 'text');
    const x = hw + m >= W / 2 ? b.l + hw : clamp(to.x, hw + m, W - hw - m);
    const y = hh + m >= H / 2 ? b.t + hh : clamp(to.y, hh + m, H - hh - m);
    s.xPos = clamp(b.xPos + (x - b.l - hw) / W, 0, 1); s.yPos = clamp(b.yPos + (y - b.t - hh) / H, MIN_Y, MAX_Y);
  }
  draw();
});
function endGesture(e) {
  if (!pointers.delete(e.pointerId) || !gesture) return;
  clearTimeout(holdTimer);
  const g = gesture;
  if (g.pinch) pointers.clear(); else if (e.pointerId !== g.id) return;
  gesture = null;
  guides = { x: null, y: null }; draw();
  if (g.m === 'filter') {
    if (showOriginal) { showOriginal = false; draw(); }
    else if (g.swiping && e.type === 'pointerup') {
      const p = pos(e), dx = p.x - g.downX;
      if (Math.abs(dx) > 48 * DPR && Math.abs(dx) > Math.abs(p.y - g.downY)) swipeFilter(dx < 0 ? 1 : -1);
    }
    return;
  }
  const p = pos(e), tapped = !g.pinch && e.type === 'pointerup' && Math.hypot(p.x - g.downX, p.y - g.downY) < 8 * DPR;
  remember();
  if (g.m === 'cell') {
    if (swapFrom !== null && tapped) swapCells(swapFrom, g.i);
    swapFrom = null; cellSel = g.i; selected = null;
    if (tab !== 1 || photoSub !== 0) { photoSub = 0; openTab(1); } else buildPanel();
    if (tapped && !s.collage.cells[g.i]) pickCell(g.i);
    return;
  }
  if (g.m === 'layer') {
    if (tab === 2) { editTarget = g.l.id; buildPanel(); }
    else if (!(tab === 1 && photoSub === 1)) { photoSub = 1; const id = g.l.id; openTab(1); selected = id; buildPanel(); }
    else buildPanel();
    return;
  }
  if (tapped && g.empty && selected) { selected = null; if (tab === 2) editTarget = 'bg'; buildPanel(); return; }
  if (tapped && g.m === 'text' && !g.empty && !(tab === 5 && textSub === 0)) { textSub = 0; openTab(5); }
  else if (tab === 5 || tab === 1) buildPanel();
}
canvas.addEventListener('pointerup', endGesture);
canvas.addEventListener('pointercancel', endGesture);
canvas.addEventListener('wheel', e => {
  const l = layerTools() && layerById(selected);
  if (!l) return;
  e.preventDefault();
  l.w = clamp(l.w * Math.exp(-e.deltaY * .002), .08, 3); changed();
}, { passive: false });
