'use strict';
/* Loaded last: builds the tab bar, connects the buttons and starts the app. */

const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const sections = [
  ['Looks', looksPanel, '<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/>'],
  ['Photo', photoPanel, '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="M4 18l5-5 4 4 3-3 4 4"/>'],
  ['Edit', editPanel, '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2.2"/><circle cx="10" cy="17" r="2.2"/>'],
  ['Filters', filtersPanel, '<circle cx="9" cy="10" r="6"/><circle cx="15" cy="14" r="6"/>'],
  ['Weather', weatherPanel, '<path d="M7 15a4 4 0 0 1 .5-8 6 6 0 0 1 11.3 2A3.5 3.5 0 0 1 17.5 15z"/><path d="M8 18l-1 3M13 18l-1 3M18 18l-1 3"/>'],
  ['Text', textPanel, '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>'],
];
function buildPanel() {
  const y = panel.scrollTop;
  panel.textContent = '';
  sections[tab][1]();
  panel.scrollTop = y;
  $('addPhoto').hidden = !!photo() || s.layers.length > 0 || cropping || s.bgMode === 'collage';
  draw();
}
function openTab(i) {
  tab = i; [...$('tabs').children].forEach((c, j) => c.setAttribute('aria-selected', i === j));
  cropping = false;
  if (i !== 1 && i !== 2) selected = null;
  if (i === 2 && layerById(selected)) editTarget = selected;
  buildPanel(); panel.scrollTop = 0;
}
sections.forEach(([n, , d], i) => {
  const b = el('button', { type: 'button', role: 'tab', 'aria-selected': i === 0, onclick: () => openTab(i) });
  b.innerHTML = icon(d); b.append(n); $('tabs').append(b);
});

/* ---------- buttons ---------- */
$('gallery-open').onclick = showGallery;
$('gallery-close').onclick = closeGallery;
$('gallery-new').onclick = newProject;
$('trash').onclick = () => $('confirm').hidden = false;
$('confirm-no').onclick = () => $('confirm').hidden = true;
$('confirm-yes').onclick = startOver;
addEventListener('pagehide', () => { if (project) { store(); saveProject(); } });

$('save').onclick = exportPoster;
$('undo').onclick = () => travel(-1);
$('redo').onclick = () => travel(1);
$('addInput').onchange = () => {
  const f = $('addInput').files[0]; $('addInput').value = '';
  if (!f) return;
  if (s.bgMode !== 'photo' && s.template === 'stamp') locationLook(s, { scrim: .35 });
  loadPhoto(f);
};
addEventListener('keydown', e => {
  if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
  e.preventDefault(); travel(e.shiftKey ? 1 : -1);
});
$('sheetClose').onclick = () => $('sheet').hidden = true;
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => {
  e.preventDefault();
  const f = [...e.dataTransfer.files].find(f => f.type.startsWith('image/'));
  if (f) loadPhoto(f);
});

/* ---------- start ---------- */
async function start() {
  $('app').inert = true;
  Object.assign(s, freshState());
  new ResizeObserver(draw).observe(stage);
  buildPanel();
  fonts.forEach(loadFont);
  document.fonts.addEventListener?.('loadingdone', draw);
  for (const n of ['Moody Teal', 'Warm Film', 'Silver BW']) {
    try {
      const text = await (await fetch(`presets/${encodeURIComponent(n)}.xmp`)).text();
      const p = parseXmp(n, text, 'Samples', 'Samples/' + n);
      if (p) presets.push(Object.assign(p, { sample: true }));
    } catch (e) { /* sample missing */ }
  }
  const keys = await idb('presets', 'readonly', o => o.getAllKeys()) || [];
  for (const k of keys) {
    const v = await idb('presets', 'readonly', o => o.get(k));
    const p = v && parseXmp(v.fileName.replace(/\.xmp$/, ''), v.text, v.group, k);
    if (p) presets.push(p);
  }
  for (const k of await idb('fonts', 'readonly', o => o.getAllKeys()) || []) {
    try { await addFont(k, await idb('fonts', 'readonly', o => o.get(k))); } catch (e) { /* unreadable font */ }
  }
  try { await restoreProjects(); }
  finally { $('app').inert = false; }
  store(); buildPanel(); resetHistory(); queueProjectSave();
}
start();
