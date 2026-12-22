'use strict';
/* Font import and saving the finished picture. */

/* ---------- font import ---------- */
async function addFont(name, buffer) {
  const family = 'imported-' + name.replace(/[^A-Za-z0-9]/g, '-');
  const face = new FontFace(family, buffer);
  await face.load(); document.fonts.add(face);
  const f = F(name, `"${family}"`, 400), at = fonts.findIndex(x => x.name === name);
  if (at >= 0) fonts[at] = f; else fonts.push(f);
  return f;
}
async function importFont(file) {
  try {
    const buf = await file.arrayBuffer(), name = safeName(file.name.replace(/\.[^.]*$/, ''));
    await addFont(name, buf.slice(0));
    idb('fonts', 'readwrite', o => o.put(buf, name));
    if (s.template === 'location') s.titleFont = name; else s.stampFont = name;
    toast('Added ' + name); changed(); buildPanel();
  } catch (e) { toast("That file isn't a .ttf or .otf font"); }
}
const loadFont = f => document.fonts.load(`${f.style || ''} ${f.weight} 40px ${f.family}`, 'AŁŮ').then(draw, () => {});

/* ---------- export ---------- */
let exporting = false, downloads = null;
window.claude?.use?.('downloads').then(d => downloads = d, () => {});
function exportPoster() {
  if (exporting) return toast('Still saving, one moment');
  if (cropping) return toast('Apply or cancel the crop first');
  exporting = true; busy(true);
  later(async () => {
    try {
      const c = newCanvas(s.outW, s.outH);
      let b = null;
      if (s.bgMode === 'photo' && photo()) b = develop(photo(), s.adj, activeFilter(), s.filterStrength, s.photoMono, false);
      const layers = new Map(s.layers.filter(l => assets.has(l.asset)).map(l => {
        const full = assets.get(l.asset), need = Math.max(400, Math.ceil(l.w * s.outW * Math.max(1, full.height / full.width)));
        return [l.id, develop(scaled(full, need), l.adj, null, 1, false, true)];
      }));
      const cells = s.bgMode === 'collage' ? exportCells(s.outW, s.outH) : [];
      const held = showOriginal; showOriginal = false;
      renderPoster(c.getContext('2d'), c.width, c.height, s, { ...renderOpts(false, b), layer: l => layers.get(l.id), cell: i => cells[i] });
      showOriginal = held;
      const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', .95));
      if (!blob) throw new Error('that size is too large for this browser');
      const filename = `hazecard_${Date.now()}.jpg`;
      if (window.AndroidHost) {  // the Android app saves to the gallery itself
        const data = await new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result.split(',')[1]); r.readAsDataURL(blob); });
        if (!window.AndroidHost.savePicture(filename, data)) throw new Error('the phone refused the file');
        toast('Saved to Pictures/Hazecard');
      } else if (downloads) {
        await downloads.save({ filename, data: blob });
        toast('Saved');
      } else if (!window.claude) {
        const link = el('a', { href: URL.createObjectURL(blob), download: filename });
        document.body.append(link); link.click(); link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href), 60000);
        toast('Saved to your downloads');
      } else {
        URL.revokeObjectURL($('sheetImg').src);
        $('sheetImg').src = URL.createObjectURL(blob); $('sheet').hidden = false;
      }
    } catch (e) {
      if (!/declin|cancel/i.test(`${e.code} ${e.message}`)) toast("Couldn't save: " + (e.message || e.code));
    } finally {
      exporting = false; busy(false); draw();
    }
  });
}
