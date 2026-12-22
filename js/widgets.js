'use strict';
/* Small builders for the controls in the tool sheet. */

/* ---------- widgets ---------- */
function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) if (k in e) e[k] = v; else e.setAttribute(k, v);
  e.append(...kids);
  return e;
}
const add = (...n) => panel.append(...n);
const hint = t => add(el('p', { className: 'hint', textContent: t }));
const label = t => add(el('span', { className: 'label', textContent: t }));
const changed = () => { draw(); remember(); };
const btn = (t, fn, cls = '') => el('button', { type: 'button', textContent: t, className: cls, onclick: fn });
const button = (t, fn, cls = '') => add(btn(t, fn, 'wide ' + cls));
const rowOf = kids => { const r = el('div', { className: 'row' }, ...kids); add(r); return r; };
function chips(names, selected, fn) {
  const r = rowOf(names.map((n, i) => btn(n, () => {
    [...r.children].forEach((c, j) => c.classList.toggle('on', i === j)); fn(i);
  }, i === selected ? 'on' : '')));
  return r;
}
function toggle(t, on, fn) {
  const i = el('input', { type: 'checkbox', checked: on, onchange: () => fn(i.checked) });
  add(el('label', { className: 'check' }, i, t));
}
function slider(t, v, from, to, fn, onRelease) {
  const show = x => to > 5 ? `${Math.round(x)}°` : `${Math.round(x * 100)}%`;
  const out = el('output', { textContent: show(v) });
  add(el('div', { className: 'sl' }, el('span', { textContent: t }), out));
  const i = el('input', { type: 'range', min: from, max: to, step: (to - from) / 200, 'aria-label': t });
  i.value = v;
  i.oninput = () => { out.textContent = show(+i.value); fn(+i.value); changed(); };
  if (onRelease) i.onchange = () => onRelease(+i.value);
  add(i);
  return i;
}
function input(t, value, fn, multi) {
  label(t);
  const i = el(multi ? 'textarea' : 'input', { 'aria-label': t, value });
  if (!multi) i.type = 'text'; else i.rows = 2;
  i.oninput = () => { fn(i.value); changed(); };
  add(i);
}
const SWATCHES = ['#f4eee0', '#ffffff', '#000000', '#2e2e2e', '#012a27', '#4b6170', '#cfa8ae', '#ff0000', '#00001e', '#8b0000', '#c8553d', '#f2a541', '#e9d8a6', '#2a9d8f', '#264653', '#6d597a'];
function colorRow(t, get, set) {
  label(t);
  const i = el('input', { type: 'color', value: get(), 'aria-label': t, oninput: () => { set(i.value); changed(); } });
  rowOf([i, ...SWATCHES.map(c => el('button', { type: 'button', className: 'sw', style: `background:${c}`, 'aria-label': `${t} ${c}`, onclick: () => { set(c); i.value = c; changed(); } }))]);
}
function filePick(text, accept, multiple, fn, folder) {
  const i = el('input', { type: 'file', multiple });
  if (accept) i.accept = accept;
  if (folder) i.setAttribute('webkitdirectory', '');
  i.onchange = () => { const f = [...i.files]; i.value = ''; if (f.length) fn(f); };
  return el('label', { className: 'file' }, text, i);
}
