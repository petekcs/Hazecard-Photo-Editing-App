'use strict';
/* The Crop & size panel. */

/* ---------- crop ---------- */
const igSizes = [['Post 1:1', 1080, 1080], ['Portrait 4:5', 1080, 1350], ['Grid 3:4', 1080, 1440], ['Landscape 1.91:1', 1080, 566], ['Story / Reel 9:16', 1080, 1920]];
const otherSizes = [['Phone wallpaper', 1440, 3120], ['Print 2:3', 2400, 3600], ['A4 print', 2480, 3508], ['HD 16:9', 1920, 1080]];
function setOutput(w, h) {
  const long = Math.max(w, h);
  let k = clamp(long, 1080, 4000) / long;
  if (w * k * h * k > 24e6) k = Math.sqrt(24e6 / (w * h));
  s.outW = Math.max(100, Math.round(w * k)); s.outH = Math.max(100, Math.round(h * k));
}
function applyCrop() {
  const cw = crop.r - crop.l, ch = crop.b - crop.t;
  cropping = false;
  if (s.bgMode !== 'photo' || !photo()) {
    for (const l of s.layers) { l.x = (l.x - crop.l) / cw; l.y = (l.y - crop.t) / ch; l.w /= cw; }
    const w = cw * s.outW, h = ch * s.outH;
    s.xPos = clamp((s.xPos - crop.l) / cw, 0, 1); s.yPos = clamp((s.yPos - crop.t) / ch, MIN_Y, MAX_Y);
    s.size = clamp(s.size / cw, MIN_SIZE, MAX_SIZE);
    setOutput(w, h);
  } else {
    const full = photo();
    const x = clamp(Math.round(crop.l * full.width), 0, full.width - 1), y = clamp(Math.round(crop.t * full.height), 0, full.height - 1);
    const w = clamp(Math.round(cw * full.width), 1, full.width - x), h = clamp(Math.round(ch * full.height), 1, full.height - y);
    const c = newCanvas(w, h); c.getContext('2d').drawImage(full, x, y, w, h, 0, 0, w, h);
    setOutput(w, h);
    Object.assign(s, { photoZoom: 1, panX: 0, panY: 0 });
    setPhoto(c);
  }
  remember(); buildPanel();
}
let cropTool = null;  // which options show under the icon bar: 'size', 'zoom' or 'move'
function cropPanel() {
  const onPhoto = s.bgMode === 'photo' && !!photo();
  if (cropping) {
    const [pw, ph] = cropSize();
    add(el('p', { textContent: `Free crop ${formatName()}: ${Math.round((crop.r - crop.l) * pw)} × ${Math.round((crop.b - crop.t) * ph)} px` }));
    hint('Drag the corners or edges. The frame clicks into common formats as you get close.');
    rowOf([
      btn('✓ Apply crop', applyCrop, 'primary'),
      btn('Cancel', () => { cropping = false; buildPanel(); }),
      btn('Reset frame', () => { Object.assign(crop, { l: 0, t: 0, r: 1, b: 1 }); buildPanel(); }),
    ]);
    return;
  }
  if (!onPhoto && cropTool !== 'size') cropTool = null;
  const tool = (name, paths, fn, on, off) => {
    const b = el('button', { type: 'button', className: on ? 'on' : '', disabled: !!off, onclick: fn });
    if (on !== undefined) b.setAttribute('aria-pressed', on);
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${paths}</svg><span>${name}</span>`;
    return b;
  };
  const open = key => () => { cropTool = cropTool === key ? null : key; buildPanel(); };
  const reframe = () => Object.assign(s, { photoZoom: 1, panX: 0, panY: 0 });
  const turn = rotate => {
    const full = photo(), c = newCanvas(rotate ? full.height : full.width, rotate ? full.width : full.height), g = c.getContext('2d');
    g.translate(c.width, 0);
    if (rotate) g.rotate(Math.PI / 2); else g.scale(-1, 1);
    g.drawImage(full, 0, 0);
    reframe();
    setPhoto(c); changed(); buildPanel();
  };
  add(el('div', { className: 'tools eight', role: 'toolbar', 'aria-label': 'Crop and size' },
    tool('Crop', '<path d="M6 2v16h16M2 6h16v16"/>', () => { Object.assign(crop, { l: 0, t: 0, r: 1, b: 1 }); cropping = true; buildPanel(); }),
    tool('Size', '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M8 16l8-8M11 8h5v5"/>', open('size'), cropTool === 'size'),
    tool('Zoom', '<circle cx="10" cy="10" r="6"/><path d="M15 15l6 6M7 10h6M10 7v6"/>', open('zoom'), cropTool === 'zoom', !onPhoto),
    tool('Move', '<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>', open('move'), cropTool === 'move', !onPhoto),
    tool('Rotate', '<path d="M20 12a8 8 0 1 1-3-6M18 2v5h-5"/>', () => turn(true), undefined, !onPhoto),
    tool('Flip', '<path d="M12 3v18M8 7l-5 10h5zM16 7l5 10h-5z"/>', () => turn(false), undefined, !onPhoto),
    tool('Reset', '<path d="M4 12a8 8 0 1 0 3-6M6 2v5h5"/>', () => { reframe(); changed(); buildPanel(); }, undefined, !onPhoto),
    tool('Guides', '<path d="M9 3v18M15 3v18M3 9h18M3 15h18"/>', () => { toggleGrid(); buildPanel(); }, showGrid)));
  if (cropTool === 'size') {
    add(el('p', { textContent: `Output: ${s.outW} × ${s.outH} px` }));
    const size = (w, h) => { s.outW = w; s.outH = h; changed(); buildPanel(); };
    for (const [title, list] of [['Instagram', igSizes], ['Other', otherSizes]]) {
      label(title);
      chips(list.map(x => x[0]), list.findIndex(x => x[1] === s.outW && x[2] === s.outH), i => size(list[i][1], list[i][2]));
    }
    label('Custom size (pixels)');
    const w = el('input', { type: 'number', value: s.outW, 'aria-label': 'Width' }), h = el('input', { type: 'number', value: s.outH, 'aria-label': 'Height' });
    rowOf([w, '×', h, btn('Apply', () => {
      const a = Math.round(+w.value), b = Math.round(+h.value);
      if (!(a >= 100 && b >= 100)) toast('Use at least 100 × 100 px');
      else if (a > 6000 || b > 6000 || a * b > 24e6) toast('Too big: max 6000 px a side, 24 megapixels');
      else size(a, b);
    })]);
  } else if (cropTool === 'zoom') {
    slider('Zoom', s.photoZoom, 1, 4, v => s.photoZoom = v);
    toggle('Drag on poster moves photo, pinch to zoom', dragPhoto, v => dragPhoto = v);
  } else if (cropTool === 'move') {
    slider('Move left / right', s.panX, -1, 1, v => s.panX = v);
    slider('Move up / down', s.panY, -1, 1, v => s.panY = v);
    toggle('Drag on poster moves photo, pinch to zoom', dragPhoto, v => dragPhoto = v);
  } else hint(onPhoto ? 'Tap an icon. Crop cuts the photo; Size sets the format.' : 'Tap Crop or Size to reshape the poster. Pick a photo background for the other tools.');
}
