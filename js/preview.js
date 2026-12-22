'use strict';
/* Draws the on-screen preview, including the text box and the crop frame. */

/* ---------- drawing ---------- */
let area = { x: 0, y: 0, w: 1, h: 1 };
function layout() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  const cs = getComputedStyle(stage);
  const aw = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const ah = stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  const aspect = cropping && s.bgMode === 'photo' && photo() ? photo().width / photo().height : s.outW / s.outH;
  const m = cropping ? 36 : 0, top = cropping ? 22 : 0;
  let w = aw - m, h = w / aspect;
  if (h > ah - m - top) { h = ah - m - top; w = h * aspect; }
  w = Math.max(40, w); h = Math.max(40, h);
  canvas.style.width = `${w + m}px`; canvas.style.height = `${h + m + top}px`;
  const cw = Math.round((w + m) * DPR), ch = Math.round((h + m + top) * DPR);
  if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
  area = { x: m / 2 * DPR, y: (m / 2 + top) * DPR, w: cw - m * DPR, h: ch - (m + top) * DPR };
}
let queued = false;
function draw() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; paint(); });
}
function renderOpts(isPreview, b) {
  return { preview: isPreview, photo: b, filtered: (s.bgMode === 'photo' || s.bgMode === 'collage') && !showOriginal ? activeFilter() : null, cell: screenCell, fonts: fontByName, layer: screenLayer, before: isPreview && showOriginal };
}
const textTabs = () => tab === 5 && !cropping;
function paintedTextBox() {
  return textBox && { l: textBox.l - 8 * DPR, t: textBox.t - 6 * DPR, r: textBox.r + 8 * DPR, b: textBox.b + 6 * DPR };
}
function paint() {
  layout();
  if (cropping) return paintCrop();
  const W = canvas.width, H = canvas.height;
  textBox = renderPoster(ctx, W, H, s, renderOpts(true, screenBackground()));
  if (tab === 1 && photoSub === 1 || tab === 2) paintLayerBox();
  paintGuides();
  if (s.bgMode === 'collage' && tab === 1 && photoSub === 0) paintCellBox();
  if (showOriginal) badge('BEFORE', 14 * DPR, 12);
  if (flash) badge(flash, H / 2 - 20 * DPR, 18);
  const b = textTabs() && paintedTextBox();
  if (b) {
    ctx.save();
    ctx.strokeStyle = '#fffc'; ctx.lineWidth = 1.2 * DPR; ctx.setLineDash([6 * DPR, 4 * DPR]);
    ctx.strokeRect(b.l, b.t, b.r - b.l, b.b - b.t); ctx.setLineDash([]);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#222'; ctx.lineWidth = 1.5 * DPR;
    ctx.beginPath(); ctx.arc(b.r, b.b, 11 * DPR, 0, 7); ctx.fill(); ctx.stroke();
    const k = 5 * DPR, h = 3 * DPR;
    ctx.beginPath();
    ctx.moveTo(b.r - k, b.b - k); ctx.lineTo(b.r + k, b.b + k);
    ctx.moveTo(b.r - k + h, b.b - k); ctx.lineTo(b.r - k, b.b - k); ctx.lineTo(b.r - k, b.b - k + h);
    ctx.moveTo(b.r + k - h, b.b + k); ctx.lineTo(b.r + k, b.b + k); ctx.lineTo(b.r + k, b.b + k - h);
    ctx.stroke(); ctx.restore();
  }
}
function badge(t, top, size) {
  ctx.save();
  ctx.font = `700 ${size * DPR}px Roboto, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(t).width + 28 * DPR, h = (size + 18) * DPR, x = canvas.width / 2 - w / 2;
  ctx.fillStyle = '#000000b3'; ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, top, w, h, h / 2); else ctx.rect(x, top, w, h);
  ctx.fill(); ctx.fillStyle = '#c3d8df'; ctx.fillText(t, canvas.width / 2, top + h / 2);
  ctx.restore();
}
const cropRect = () => ({ l: area.x + crop.l * area.w, t: area.y + crop.t * area.h, r: area.x + crop.r * area.w, b: area.y + crop.b * area.h });
function paintCrop() {
  const W = canvas.width, H = canvas.height, f = cropRect();
  ctx.clearRect(0, 0, W, H);
  if (s.bgMode === 'photo' && photo()) ctx.drawImage(screenBackground(), area.x, area.y, area.w, area.h);
  else {
    const c = newCanvas(Math.round(area.w), Math.round(area.h));
    renderPoster(c.getContext('2d'), c.width, c.height, s, renderOpts(true, screenBackground()));
    ctx.drawImage(c, area.x, area.y);
  }
  ctx.fillStyle = '#000000b3';
  ctx.fillRect(area.x, area.y, area.w, f.t - area.y);
  ctx.fillRect(area.x, f.b, area.w, area.y + area.h - f.b);
  ctx.fillRect(area.x, f.t, f.l - area.x, f.b - f.t);
  ctx.fillRect(f.r, f.t, area.x + area.w - f.r, f.b - f.t);
  ctx.save();
  ctx.strokeStyle = '#ffffff80'; ctx.lineWidth = DPR;
  for (let i = 1; i <= 2; i++) {
    const x = f.l + (f.r - f.l) * i / 3, y = f.t + (f.b - f.t) * i / 3;
    line(x, f.t, x, f.b); line(f.l, y, f.r, y);
  }
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 * DPR; ctx.strokeRect(f.l, f.t, f.r - f.l, f.b - f.t);
  ctx.lineWidth = 4 * DPR; ctx.lineCap = 'square';
  const L = 24 * DPR, o = 2 * DPR, M = 12 * DPR, cx = (f.l + f.r) / 2, cy = (f.t + f.b) / 2;
  for (const [x, sx] of [[f.l + o, 1], [f.r - o, -1]]) for (const [y, sy] of [[f.t + o, 1], [f.b - o, -1]]) {
    line(x, y, x + sx * L, y); line(x, y, x, y + sy * L);
  }
  line(cx - M, f.t + o, cx + M, f.t + o); line(cx - M, f.b - o, cx + M, f.b - o);
  line(f.l + o, cy - M, f.l + o, cy + M); line(f.r - o, cy - M, f.r - o, cy + M);
  ctx.restore();
  paintFormat();
}
function line(a, b, c, d) { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke(); }
