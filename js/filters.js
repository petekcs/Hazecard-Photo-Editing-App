'use strict';
/* The Filters panel and preset import. */

/* ---------- filters ---------- */
const thumbCache = new Map();
let thumbBase = null, thumbGen = 0;
const groups = () => ['All', ...[...new Set(presets.map(p => p.group))].sort((a, b) => (a === 'Samples') - (b === 'Samples'))];
const visiblePresets = () => filterGroup === 'All' ? presets : presets.filter(p => p.group === filterGroup);
function selectFilter(p, announce) {
  s.filterId = p ? p.id : null;
  photoChanged(); remember();
  if (announce) {
    flash = p ? p.name : 'Original';
    clearTimeout(selectFilter.t); selectFilter.t = setTimeout(() => { flash = ''; draw(); }, 900);
  }
  buildPanel();
}
function swipeFilter(dir) {
  const list = [null, ...visiblePresets()];
  const i = Math.max(0, list.indexOf(activeFilter()));
  selectFilter(list[(i + dir + list.length) % list.length], true);
}
function filtersPanel() {
  const hasPhoto = !!filterAsset();
  if (!hasPhoto) hint('Filters change photo backgrounds. Pick a photo in Background to see them.');
  const gs = groups();
  if (!gs.includes(filterGroup)) filterGroup = 'All';
  chips(gs.map(g => `${g}  ${g === 'All' ? presets.length : presets.filter(p => p.group === g).length}`), gs.indexOf(filterGroup), i => { filterGroup = gs[i]; buildPanel(); });

  if (hasPhoto && !thumbBase) {
    const preview = smallOf(filterAsset()), side = Math.min(preview.width, preview.height);
    thumbBase = newCanvas(128, 128);
    thumbBase.getContext('2d').drawImage(preview, (preview.width - side) / 2, (preview.height - side) / 2, side, side, 0, 0, 128, 128);
  }
  const strip = el('div', { className: 'strip' }), pending = [], cur = activeFilter();
  [null, ...visiblePresets()].forEach(p => {
    const c = newCanvas(128, 128);
    const show = src => c.getContext('2d').drawImage(src, 0, 0);
    if (thumbBase) {
      if (!p) show(thumbBase); else if (thumbCache.has(p.id)) show(thumbCache.get(p.id)); else pending.push([p, show]);
    }
    strip.append(el('button', { type: 'button', className: 'card' + (p === cur ? ' on' : ''), title: p ? p.name : 'Original', onclick: () => selectFilter(p) },
      c, el('span', { textContent: p ? p.name : 'Original' })));
  });
  add(strip);
  requestAnimationFrame(() => {
    const on = strip.querySelector('.on');
    if (on) strip.scrollLeft = on.offsetLeft - strip.offsetLeft - (strip.clientWidth - on.clientWidth) / 2;
  });
  const gen = ++thumbGen, base = thumbBase;
  (function next() {
    const job = pending.shift();
    if (!job || gen !== thumbGen || base !== thumbBase) return;
    const t = applyLut(base, lutFor(job[0], 1));
    thumbCache.set(job[0].id, t); job[1](t);
    setTimeout(next, 0);
  })();

  const nameRow = rowOf([btn('‹', () => swipeFilter(-1)), el('strong', { textContent: cur ? cur.name : 'Original', style: 'flex:1;text-align:center' }), btn('›', () => swipeFilter(1))]);
  nameRow.style.flexWrap = 'nowrap';
  if (cur) {
    slider('Strength', s.filterStrength, 0, 1, v => { s.filterStrength = v; photoChanged(); });
  }
  if (hasPhoto) hint('Swipe the photo left or right to change filter. Press and hold it to see the original.');
  if (cur) {
    const { used, skipped } = summarize(cur);
    if (used.length) hint('Applied: ' + used.join(', '));
    if (skipped.length) hint('Not reproduced: ' + skipped.join(', '));
  }
  label('Add presets');
  rowOf([
    filePick('Import pack (.zip) or .xmp files', '.zip,.xmp', true, importPresets),
    ...window.AndroidHost ? [] : [filePick('Import a folder', '', true, importFolder, true)],  // WebView can't pick folders
  ]);
  if (cur && !cur.sample) button(`Remove “${cur.name}”`, () => removePresets([cur]));
  if (filterGroup !== 'All' && filterGroup !== 'Samples' && filterGroup !== 'Imported')
    button(`Remove the “${filterGroup}” pack`, () => removePresets(presets.filter(p => p.group === filterGroup)));
  hint('Presets you import stay in this browser and are not uploaded.');
}
function removePresets(list) {
  list.forEach(p => { idb('presets', 'readwrite', o => o.delete(p.id)); presets.splice(presets.indexOf(p), 1); });
  if (!activeFilter()) s.filterId = null;
  photoChanged(); remember(); buildPanel();
}
function addPreset(fileName, text, group) {
  const base = safeName(fileName.replace(/\.[^.]*$/, '')), id = `${group}/${base}`;
  if (text.length > 8e6) return null;
  const p = parseXmp(base, text, group, id);
  if (!p) return null;
  const at = presets.findIndex(q => q.id === id);
  if (at >= 0) presets[at] = p; else presets.push(p);
  thumbCache.delete(id); developed.clear();
  idb('presets', 'readwrite', o => o.put({ fileName: base + '.xmp', text, group }, id));
  return p;
}
const isXmp = n => /\.xmp$/i.test(n) && !n.split('/').pop().startsWith('._') && !n.includes('__MACOSX');
function finishImport(added, group, bad) {
  busy(false);
  toast(!added.length ? 'No Lightroom / Camera Raw presets found there'
    : bad ? `Added ${added.length} preset(s) to “${group}”; ${bad} file(s) weren't presets` : `Added ${added.length} preset(s) to “${group}”`);
  if (added.length) { filterGroup = group; s.filterId = added[0].id; photoChanged(); remember(); }
  buildPanel();
}
async function importPresets(files) {
  busy(true);
  const added = []; let pack = null, bad = 0;
  for (const f of files) {
    try {
      if (/\.zip$/i.test(f.name)) {
        const group = safeName(f.name.replace(/\.zip$/i, '')), zip = await JSZip.loadAsync(f);
        const names = Object.keys(zip.files).filter(n => !zip.files[n].dir && isXmp(n)).slice(0, 1000).sort((a, b) => a.split('/').pop().localeCompare(b.split('/').pop()));
        let got = 0;
        for (const n of names) { const p = addPreset(n.split('/').pop(), await zip.files[n].async('string'), group); if (p) { added.push(p); got++; } }
        if (got) pack = group; else bad++;
      } else {
        const p = addPreset(f.name, await f.text(), 'Imported');
        if (p) added.push(p); else bad++;
      }
    } catch (e) { bad++; }
  }
  finishImport(added, pack || 'Imported', bad);
}
async function importFolder(files) {
  busy(true);
  const group = safeName((files[0].webkitRelativePath || '').split('/')[0] || 'Pack'), added = [];
  for (const f of files.filter(f => isXmp(f.name)).sort((a, b) => a.name.localeCompare(b.name)).slice(0, 1000)) {
    const p = addPreset(f.name, await f.text(), group);
    if (p) added.push(p);
  }
  finishImport(added, group, 0);
}
