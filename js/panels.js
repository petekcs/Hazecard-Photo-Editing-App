'use strict';
/* The Looks, Photo, Weather and Text panels. */

/* ---------- panels ---------- */
function segments(names, current, fn) {
  add(el('div', { className: 'seg' }, ...names.map((n, i) => el('button', {
    type: 'button', textContent: n, 'aria-pressed': i === current, onclick: () => { fn(i); buildPanel(); panel.scrollTop = 0; },
  }))));
}
function tile(canvasEl, name, fn) {
  return el('button', { type: 'button', className: 'tile', onclick: fn }, canvasEl, el('span', { textContent: name }));
}
function looksPanel() {
  const apply = fn => { const collage = s.bgMode === 'collage'; s.showText = true; fn(); if (collage) s.bgMode = 'collage'; photoChanged(); changed(); buildPanel(); };
  rowOf([btn('⤮ Surprise me', shuffle, 'primary'), btn('♡ Save this look', saveLook)]);
  if (myLooks.length) {
    label('Your looks');
    add(el('div', { className: 'strip' }, ...myLooks.map(l => el('div', { className: 'mine' },
      tile(thumbnail({ ...s, ...l.style }), `Look ${l.n}`, () => apply(() => Object.assign(s, JSON.parse(JSON.stringify(l.style))))),
      el('button', { type: 'button', className: 'del', textContent: '×', 'aria-label': `Delete look ${l.n}`, onclick: () => { myLooks.splice(myLooks.indexOf(l), 1); keepLooks(); buildPanel(); } })))));
  }
  label('Ready-made looks');
  add(el('div', { className: 'grid' }, ...looks.map(([n, fn]) => {
    const t = { ...s, filterId: null }; fn(t);
    return tile(thumbnail(t), n, () => apply(() => fn(s)));
  })));
  label('Layout');
  segments(['Place card', 'Big word'], s.template === 'location' ? 0 : 1, i => {
    const t = i ? 'stamp' : 'location';
    if (t !== s.template || !s.showText) { s.showText = true; s.template = t; s.yPos = defaultY(t); s.xPos = .5; changed(); }
  });
}
function photoPanel() {
  segments(['Background', 'Layers', 'Crop & size'], photoSub, i => { photoSub = i; cropping = false; });
  if (photoSub === 1) return layersPanel();
  if (photoSub === 2) return cropPanel();
  const modes = ['photo', 'collage', 'gradient', 'solid'];
  segments(['Photo', 'Collage', 'Gradient', 'Colour'], modes.indexOf(s.bgMode), i => { if (modes[i] === 'collage') startCollage(); else { s.bgMode = modes[i]; photoChanged(); changed(); } });
  if (s.bgMode === 'collage') return collagePanel();
  if (s.bgMode === 'photo') {
    rowOf([filePick(photo() ? 'Change photo' : 'Choose photo', 'image/*', false, f => loadPhoto(f[0]))]);
    toggle('Black & white', s.photoMono, v => { s.photoMono = v; changed(); });
    slider('Bottom shade', s.scrim, 0, 1, v => s.scrim = v);
  } else if (s.bgMode === 'gradient') {
    colorRow('Top colour', () => s.color1, c => s.color1 = c);
    colorRow('Bottom colour', () => s.color2, c => s.color2 = c);
    button('Swap colours', () => { [s.color1, s.color2] = [s.color2, s.color1]; changed(); buildPanel(); });
  } else colorRow('Colour', () => s.solid, c => s.solid = c);
}
function weatherPanel() {
  hint('Tap a weather to add it. Tap the highlighted one again to remove it.');
  add(el('div', { className: 'seg weather' }, ...FX.map(t => el('button', {
    type: 'button', textContent: (s.fx[t.key].on ? '✓ ' : '') + t.label, 'aria-pressed': fxSel === t.key && s.fx[t.key].on,
    // Off: add it. On: show its sliders. Already showing: remove it.
    onclick: () => {
      const w = s.fx[t.key];
      if (!w.on || fxSel === t.key) { w.on = !w.on; changed(); }
      fxSel = t.key; buildPanel();
    },
  }))));
  const t = FX.find(x => x.key === fxSel), l = s.fx[t.key];
  if (!l.on) return;
  slider('Strength', l.opacity, 0, 1, v => l.opacity = v);
  slider('Amount', l.amount, 0, 1, v => l.amount = v);
  slider('Size', l.size, .3, 3, v => l.size = v);
  slider(t.extraLabel, l.extra, t.from, t.to, v => l.extra = v);
  if (t.hasColor) colorRow(`${t.label} colour`, () => l.color, c => l.color = c);
  rowOf([btn('New pattern', () => { l.seed++; changed(); })]);
  toggle('Weather in front of the text', s.fxOverText, v => { s.fxOverText = v; changed(); });
}
function textPanel() {
  if (!s.showText) {
    hint('No text on this poster yet.');
    button('＋ Add text', () => { s.showText = true; textSub = 0; changed(); buildPanel(); }, 'primary');
    return locationControls();
  }
  toggle('Show text on the poster', true, () => { s.showText = false; changed(); buildPanel(); });
  segments(['Words', 'Font', 'Size & style'], textSub, i => textSub = i);
  [wordsPanel, fontPanel, stylePanel][textSub]();
}
function wordsPanel() {
  locationControls();
  if (s.template === 'location') {
    input('Place', s.title, v => s.title = v);
    input('City · Country', s.subtitle, v => s.subtitle = v);
    input('Your name / brand (optional)', s.brand, v => s.brand = v);
  } else input('Word (new line = second row)', s.word, v => s.word = v, true);
  toggle('ALL CAPS', s.caps, v => { s.caps = v; changed(); });
  colorRow('Text colour', () => s.textColor, c => s.textColor = c);
}
function fontPanel() {
  const pick = (title, key) => {
    label(title);
    const r = chips(fonts.map(f => f.name), fonts.findIndex(f => f.name === s[key]), i => { s[key] = fonts[i].name; loadFont(fonts[i]); changed(); });
    [...r.children].forEach((b, i) => { b.style.fontFamily = fonts[i].family; b.style.fontWeight = fonts[i].weight; });
  };
  if (s.template === 'location') { pick('Place font', 'titleFont'); pick('Details font', 'bodyFont'); }
  else pick('Font', 'stampFont');
  rowOf([filePick('Import font (.ttf / .otf)', '.ttf,.otf', false, f => importFont(f[0]))]);
}
function stylePanel() {
  hint('Drag the text on the poster to move it. Drag its round handle, or pinch, to resize.');
  slider('Text size', s.size, MIN_SIZE, MAX_SIZE, v => s.size = v);
  slider('Letter spacing', s.spacing, 0, 3, v => s.spacing = v);
  slider('Worn ink', s.distress, 0, 1, v => s.distress = v);
  toggle('Soft shadow', s.shadow, v => { s.shadow = v; changed(); });
  rowOf([
    btn('Centre', () => { s.xPos = .5; changed(); }),
    btn('Reset size & position', () => { s.xPos = .5; s.size = 1; s.yPos = defaultY(s.template); changed(); buildPanel(); }),
  ]);
}
