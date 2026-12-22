'use strict';
/* Projects: every poster is kept in this browser and can be reopened, copied or deleted. */

let projectId = null, project = null, projectTimer;

function posterThumb() {
  const w = 240, h = Math.max(1, Math.round(w * s.outH / s.outW));
  const c = newCanvas(w, Math.min(h, 520));
  renderPoster(c.getContext('2d'), c.width, c.height, s, renderOpts(false, screenBackground()));
  return c.toDataURL('image/jpeg', .72);
}
async function saveProject() {
  clearTimeout(projectTimer);
  if (!project) return;
  const state = JSON.stringify(s);
  if (project.state !== state) project.updated = Date.now();
  project.state = state;
  if (!waiting.size) project.thumb = posterThumb();
  await idb('projects', 'readwrite', o => o.put({ ...project }, project.id));
  if (waiting.size) queueProjectSave();
}
function queueProjectSave() { clearTimeout(projectTimer); projectTimer = setTimeout(saveProject, 700); }
const allProjects = async () => (await idb('projects', 'readonly', o => o.getAll()) || []).sort((a, b) => b.updated - a.updated);

function startProject(state, name) {
  const now = Date.now();
  project = { id: newId(), name: name || '', created: now, updated: now, state: JSON.stringify(state), thumb: '' };
  projectId = project.id;
}
/* Puts a stored state on screen; missing or unknown fields fall back to the defaults. */
async function showState(saved) {
  const next = defaults();
  for (const k of Object.keys(next)) if (saved && k in saved && (next[k] === null || typeof saved[k] === typeof next[k])) next[k] = saved[k];
  if (saved && !('showText' in saved)) next.showText = true;
  next.fx = { ...fxDefaults(), ...next.fx };
  next.adj = { ...NEUTRAL, ...next.adj };
  next.collage = { ...newCollage(), ...next.collage };
  next.layers = next.layers.map(l => ({ ...l, adj: { ...NEUTRAL, ...l.adj } }));
  await Promise.all([next.bgAsset, ...next.layers.map(l => l.asset), ...cellAssets(next)].map(loadAsset));
  Object.assign(s, next);
  selected = null; cellSel = swapFrom = null; editTarget = 'bg'; cropping = false;
  developed.clear(); photoChanged();
}
function freshState() {
  const next = defaults();
  looks[2][1](next);
  return next;
}
function resetHistory() { history.length = 0; historyAt = -1; commit(); }
async function openProject(p) {
  await saveProject();
  project = null;
  await showState(JSON.parse(p.state));
  project = { ...p }; projectId = p.id;
  store(); resetHistory(); closeGallery(); buildPanel();
}
async function newProject() {
  await saveProject();
  const state = freshState();
  startProject(state);
  await showState(state);
  store(); resetHistory(); closeGallery(); openTab(0); queueProjectSave();
}

/* ---------- gallery ---------- */
const closeGallery = () => $('gallery').hidden = true;
const startOfDay = t => new Date(t).setHours(0, 0, 0, 0);
function period(t) {
  const days = Math.round((startOfDay(Date.now()) - startOfDay(t)) / 864e5);
  return days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : days < 7 ? 'This week' : new Date(t).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}
const nameOf = p => {
  if (p.name) return p.name;
  const v = JSON.parse(p.state);
  if (v.showText === false) return 'Untitled';
  return (v.template === 'location' ? v.title : v.word).split('\n')[0] || 'Untitled';
};
async function showGallery() {
  await saveProject();
  const list = await allProjects(), box = $('projects');
  box.textContent = '';
  let last = '', grid;
  for (const p of list) {
    const when = period(p.updated);
    if (when !== last) {
      grid = el('div', { className: 'pgrid' });
      box.append(el('h3', { textContent: when }), grid);
      last = when;
    }
    const name = el('input', { type: 'text', value: nameOf(p), 'aria-label': 'Project name', maxLength: 60 });
    name.onchange = async () => {
      p.name = name.value.trim();
      if (p.id === projectId) project.name = p.name;
      await idb('projects', 'readwrite', o => o.put(p, p.id));
    };
    const img = el('img', { src: p.thumb || '', alt: `Open ${nameOf(p)}` });
    const remove = btn('Delete', async () => {
      if (remove.dataset.sure !== '1') { remove.dataset.sure = '1'; remove.textContent = 'Tap again to delete'; return; }
      await idb('projects', 'readwrite', o => o.delete(p.id));
      if (p.id === projectId) {
        const rest = await allProjects();
        project = null;
        if (rest.length) await openProject(rest[0]); else await newProject();
      }
      showGallery();
    });
    const copy = btn('Copy', async () => {
      const now = Date.now(), c = { ...p, id: newId(), name: `${nameOf(p)} copy`, created: now, updated: now };
      await idb('projects', 'readwrite', o => o.put(c, c.id));
      showGallery();
    });
    const time = new Date(p.updated).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    grid.append(el('div', { className: 'pcard' + (p.id === projectId ? ' on' : '') },
      el('button', { type: 'button', className: 'open', onclick: () => openProject(p) }, img),
      name, el('small', { textContent: p.id === projectId ? `Open now · ${time}` : time }),
      el('div', { className: 'row' }, copy, remove)));
  }
  $('gallery').hidden = false;
}

/* Delete what's on the poster and begin again (undo brings it back). */
async function startOver() {
  $('confirm').hidden = true;
  if (project) project.name = '';
  await showState(freshState());
  store(); commit(); openTab(0); queueProjectSave();
  toast('Started over. Undo brings it back.');
}

/* Reopen the last project, or turn an earlier build's saved poster into the first one. */
async function restoreProjects() {
  let mirror = null;
  try { mirror = JSON.parse(localStorage.getItem('hazecard')); } catch (e) { /* nothing saved */ }
  const list = await allProjects();
  const current = list.find(p => mirror && p.id === mirror.projectId) || list[0];
  if (current) {
    await showState(mirror && mirror.projectId === current.id ? mirror : JSON.parse(current.state));
    project = { ...current }; projectId = current.id;
  } else {
    const state = mirror ? { ...mirror } : freshState();
    if (!state.bgAsset) {
      const blob = await idb('photo', 'readonly', o => o.get('current'));
      if (blob) try { state.bgAsset = addAsset(await readImage(blob)); } catch (e) { /* unreadable */ }
    }
    await showState(state);
    startProject(state);
  }
  // drop photos no project uses any more
  const used = new Set();
  for (const p of [...list, { state: JSON.stringify(s) }]) {
    const v = JSON.parse(p.state);
    [v.bgAsset, ...(v.layers || []).map(l => l.asset), ...cellAssets(v)].forEach(a => used.add(a));
  }
  for (const k of await idb('assets', 'readonly', o => o.getAllKeys()) || []) if (!used.has(k)) idb('assets', 'readwrite', o => o.delete(k));
}
