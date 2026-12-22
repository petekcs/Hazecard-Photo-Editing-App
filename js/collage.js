'use strict';
/* Collage background: several photos in a ready-made layout, each moved and zoomed in its own frame. */

const third = 1 / 3;
const LAYOUTS = [  // frames as [x, y, width, height] fractions of the poster
  [[0, 0, 1, .5], [0, .5, 1, .5]],
  [[0, 0, .5, 1], [.5, 0, .5, 1]],
  [[0, 0, 1, .6], [0, .6, .5, .4], [.5, .6, .5, .4]],
  [[0, 0, 1, third], [0, third, 1, third], [0, 2 * third, 1, third]],
  [[0, 0, .6, 1], [.6, 0, .4, .5], [.6, .5, .4, .5]],
  [[0, 0, .5, .5], [.5, 0, .5, .5], [0, .5, .5, .5], [.5, .5, .5, .5]],
  [[0, 0, 1, .64], [0, .64, third, .36], [third, .64, third, .36], [2 * third, .64, third, .36]],
  [[0, 0, .5, third], [.5, 0, .5, third], [0, third, .5, third], [.5, third, .5, third], [0, 2 * third, .5, third], [.5, 2 * third, .5, third]],
];
const newCollage = () => ({ layout: 5, gap: .015, round: 0, colour: '#f4eee0', cells: [] });
const newCell = asset => ({ asset, zoom: 1, x: 0, y: 0, flip: false });
const frames = () => LAYOUTS[s.collage.layout] || LAYOUTS[0];
const cellAssets = state => (state.collage && state.collage.cells || []).filter(Boolean).map(c => c.asset);
let cellSel = null, swapFrom = null;

function frameRect(i, W, H) {
  const [x, y, w, h] = frames()[i], gap = s.collage.gap * W;
  return { x: gap + x * (W - gap), y: gap + y * (H - gap), w: Math.max(1, w * (W - gap) - gap), h: Math.max(1, h * (H - gap) - gap) };
}
/* Drawn size of a photo that covers its frame at the chosen zoom. */
function coverSize(img, f, zoom) {
  const k = Math.max(f.w / img.width, f.h / img.height) * zoom;
  return { w: img.width * k, h: img.height * k };
}
function drawCollage(c, W, H, s, o) {
  c.fillStyle = s.collage.colour; c.fillRect(0, 0, W, H);
  frames().forEach((_, i) => {
    const f = frameRect(i, W, H), cell = s.collage.cells[i], img = cell && o.cell && o.cell(i);
    c.save();
    c.beginPath();
    const r = s.collage.round * Math.min(f.w, f.h);
    if (c.roundRect) c.roundRect(f.x, f.y, f.w, f.h, r); else c.rect(f.x, f.y, f.w, f.h);
    c.clip();
    if (img) {
      const d = coverSize(img, f, cell.zoom);
      c.translate(f.x + f.w / 2 - cell.x * (d.w - f.w) / 2, f.y + f.h / 2 - cell.y * (d.h - f.h) / 2);
      if (cell.flip) c.scale(-1, 1);
      c.drawImage(img, -d.w / 2, -d.h / 2, d.w, d.h);
    } else {
      c.fillStyle = '#3a454b'; c.fillRect(f.x, f.y, f.w, f.h);
      if (o.preview) {
        c.fillStyle = '#c3d8df'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `${Math.min(f.w, f.h) * .3}px Roboto, sans-serif`;
        c.fillText('＋', f.x + f.w / 2, f.y + f.h / 2);
      }
    }
    c.restore();
  });
}
const screenCell = i => {
  const cell = s.collage.cells[i];
  if (!cell) return null;
  return showOriginal ? smallOf(cell.asset) : screenImage('cell:' + i, cell.asset, s.adj, activeFilter(), s.filterStrength, s.photoMono, false);
};
/* The collage photos at full quality, each only as large as its frame needs. */
function exportCells(W, H) {
  return frames().map((_, i) => {
    const cell = s.collage.cells[i], full = cell && assets.get(cell.asset);
    if (!full) return null;
    const d = coverSize(full, frameRect(i, W, H), cell.zoom);
    return develop(scaled(full, Math.ceil(Math.max(d.w, d.h))), s.adj, activeFilter(), s.filterStrength, s.photoMono, false);
  });
}
function cellAt(p) {
  const i = frames().findIndex((_, i) => {
    const f = frameRect(i, canvas.width, canvas.height);
    return p.x >= f.x && p.x <= f.x + f.w && p.y >= f.y && p.y <= f.y + f.h;
  });
  return i < 0 ? null : i;
}
function moveCell(i, dx, dy) {
  const cell = s.collage.cells[i], img = cell && smallOf(cell.asset);
  if (!img) return;
  const f = frameRect(i, canvas.width, canvas.height), d = coverSize(img, f, cell.zoom);
  if (d.w - f.w > 1) cell.x = clamp(cell.x - dx * 2 / (d.w - f.w), -1, 1);
  if (d.h - f.h > 1) cell.y = clamp(cell.y - dy * 2 / (d.h - f.h), -1, 1);
}
function swapCells(a, b) {
  const c = s.collage.cells, x = c[a] || null;
  c[a] = c[b] || null; c[b] = x;
}
function paintCellBox() {
  if (cellSel === null || cellSel >= frames().length) return;
  const f = frameRect(cellSel, canvas.width, canvas.height);
  ctx.save();
  ctx.strokeStyle = swapFrom === null ? '#fff' : '#ff4fd8'; ctx.lineWidth = 3 * DPR; ctx.shadowColor = '#000a'; ctx.shadowBlur = 4 * DPR;
  ctx.strokeRect(f.x + 2 * DPR, f.y + 2 * DPR, f.w - 4 * DPR, f.h - 4 * DPR);
  ctx.restore();
}

/* Put chosen photos into frames: the given one first, then any empty ones. */
async function fillCells(files, start) {
  busy(true);
  let at = start, bad = 0;
  for (const file of files) {
    if (at === null || at === undefined) at = frames().findIndex((_, i) => !s.collage.cells[i]);
    if (at < 0) break;
    try { s.photoGeo ||= await readGps(file); s.collage.cells[at] = newCell(addAsset(await readImage(file))); cellSel = at; at = null; }
    catch (e) { bad++; }
  }
  busy(false);
  if (bad) toast("Couldn't open that image");
  photoChanged(); changed(); buildPanel();
}
function pickCell(i) {
  const input = el('input', { type: 'file', accept: 'image/*', multiple: true });
  input.onchange = () => { if (input.files.length) fillCells([...input.files], i); };
  input.click();
}
/* Start a collage with whatever photos are already on the poster. */
function startCollage() {
  s.bgMode = 'collage';
  if (!cellAssets(s).length) [s.bgAsset, ...s.layers.map(l => l.asset)].filter(a => a && assets.has(a)).slice(0, 1).forEach(a => s.collage.cells[0] = newCell(a));
  cellSel = null; swapFrom = null;
  photoChanged(); changed();
}

const layoutIcon = i => `<svg viewBox="0 0 30 40" aria-hidden="true">${LAYOUTS[i].map(([x, y, w, h]) => `<rect x="${x * 30 + 1}" y="${y * 40 + 1}" width="${w * 30 - 2}" height="${h * 40 - 2}" rx="2"/>`).join('')}</svg>`;
function collagePanel() {
  const col = s.collage, n = frames().length;
  if (cellSel !== null && cellSel >= n) cellSel = null;
  add(el('div', { className: 'strip layouts' }, ...LAYOUTS.map((_, i) => {
    const b = el('button', { type: 'button', className: i === col.layout ? 'on' : '', 'aria-label': `Layout ${i + 1}, ${LAYOUTS[i].length} photos`, 'aria-pressed': i === col.layout, onclick: () => { col.layout = i; cellSel = swapFrom = null; changed(); buildPanel(); } });
    b.innerHTML = layoutIcon(i);
    return b;
  })));
  const filled = frames().filter((_, i) => col.cells[i]).length;
  rowOf([filePick(filled ? (filled < n ? `＋ Add photos (${filled}/${n})` : 'Replace all photos') : `＋ Choose ${n} photos`, 'image/*', true, f => {
    if (filled === n) col.cells = [];
    fillCells(f, null);
  })]);
  const cell = cellSel !== null && col.cells[cellSel];
  if (cell) {
    const tool = (name, paths, fn, on) => {
      const b = el('button', { type: 'button', className: on ? 'on' : '', onclick: fn });
      b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${paths}</svg><span>${name}</span>`;
      return b;
    };
    add(el('div', { className: 'tools four', role: 'toolbar', 'aria-label': 'Frame options' },
      tool('Replace', '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M4 18l5-5 4 4 3-3 4 4"/>', () => pickCell(cellSel)),
      tool('Swap', '<path d="M4 8h14l-4-4M20 16H6l4 4"/>', () => { swapFrom = swapFrom === null ? cellSel : null; buildPanel(); }, swapFrom !== null),
      tool('Flip', '<path d="M12 3v18M8 7l-5 10h5zM16 7l5 10h-5z"/>', () => { cell.flip = !cell.flip; changed(); }),
      tool('Remove', '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>', () => { col.cells[cellSel] = null; swapFrom = null; photoChanged(); changed(); buildPanel(); })));
    if (swapFrom !== null) hint('Now tap the frame to swap with.');
    slider('Zoom', cell.zoom, 1, 4, v => cell.zoom = v);
  } else hint('On the poster: tap a frame to choose it, drag to move its photo, pinch to zoom.');
  slider('Spacing', col.gap, 0, .06, v => col.gap = v);
  slider('Rounded corners', col.round, 0, .25, v => col.round = v);
  colorRow('Border colour', () => col.colour, c => col.colour = c);
  label('Format');
  const sizes = [['1:1', 1080, 1080], ['4:5', 1080, 1350], ['3:4', 1080, 1440], ['9:16', 1080, 1920], ['Phone', 1440, 3120]];
  chips(sizes.map(x => x[0]), sizes.findIndex(x => x[1] === s.outW && x[2] === s.outH), i => { s.outW = sizes[i][1]; s.outH = sizes[i][2]; changed(); });
  toggle('Black & white', s.photoMono, v => { s.photoMono = v; changed(); });
  slider('Bottom shade', s.scrim, 0, 1, v => s.scrim = v);
}
