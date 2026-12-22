'use strict';
/* Real location for the text: GPS saved in a photo, the device, or pasted coordinates. Nothing is sent anywhere. */

const CITIES = CITY_DATA.split(';').flatMap(part => {
  const [country, list] = part.trim().split(':');
  return list.trim().split(',').map(c => {
    const m = c.trim().match(/^(.+) (-?[\d.]+) (-?[\d.]+)$/);
    return { name: m[1], country, lat: +m[2], lon: +m[3] };
  });
});
function nearestCity(lat, lon) {
  let best = null, dist = 40;  // km: further than this and no name is better than a wrong one
  for (const c of CITIES) {
    const d = 111.2 * Math.hypot(c.lat - lat, (c.lon - lon) * Math.cos(lat * Math.PI / 180));
    if (d < dist) { dist = d; best = c; }
  }
  return best;
}
const formatCoords = (lat, lon) => `${Math.abs(lat).toFixed(3)}°${lat < 0 ? 'S' : 'N'}  ${Math.abs(lon).toFixed(3)}°${lon < 0 ? 'W' : 'E'}`;
/* Accepts "51.5055, -0.0754" (as map apps copy it) or "51.506°N 0.075°W". */
function parseCoords(text) {
  const m = String(text).trim().match(/^(-?\d+(?:\.\d+)?)\s*°?\s*([NS])?[\s,;]+(-?\d+(?:\.\d+)?)\s*°?\s*([EW])?$/i);
  if (!m) return null;
  const lat = +m[1] * (/s/i.test(m[2] || '') ? -1 : 1), lon = +m[3] * (/w/i.test(m[4] || '') ? -1 : 1);
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}

/* GPS position from a photo's Exif data, or null. */
async function readGps(file) {
  try {
    const v = new DataView(await file.slice(0, 1 << 19).arrayBuffer());
    let tiff = -1;
    for (let i = 0; i + 10 < v.byteLength; i++) if (v.getUint32(i) === 0x45786966 && v.getUint16(i + 4) === 0) { tiff = i + 6; break; }
    if (tiff < 0) return null;
    const le = v.getUint16(tiff) === 0x4949;
    const u16 = at => v.getUint16(tiff + at, le), u32 = at => v.getUint32(tiff + at, le);
    const entries = ifd => new Map(Array.from({ length: u16(ifd) }, (_, i) => [u16(ifd + 2 + i * 12), ifd + 2 + i * 12 + 8]));
    const pointer = entries(u32(4)).get(0x8825);
    if (pointer === undefined) return null;
    const gps = entries(u32(pointer));
    if (!gps.has(2) || !gps.has(4)) return null;
    const degrees = at => [0, 1, 2].reduce((sum, i) => sum + u32(u32(at) + i * 8) / u32(u32(at) + i * 8 + 4) / 60 ** i, 0);
    const ref = tag => gps.has(tag) ? String.fromCharCode(v.getUint8(tiff + gps.get(tag))) : '';
    const lat = degrees(gps.get(2)) * (ref(1) === 'S' ? -1 : 1), lon = degrees(gps.get(4)) * (ref(3) === 'W' ? -1 : 1);
    return Number.isFinite(lat) && Number.isFinite(lon) && (lat || lon) ? { lat, lon } : null;
  } catch (e) { return null; }
}

/* Write a position into the location text. */
function useLocation(lat, lon) {
  const city = nearestCity(lat, lon), first = defaults();
  s.template = 'location'; s.showText = true; s.coords = formatCoords(lat, lon);
  if (city) {
    // Replace the title unless it was typed by hand.
    if (!s.title.trim() || s.title === first.title || s.title === s.autoPlace) { s.title = s.autoPlace = city.name; s.subtitle = city.country; }
    else s.subtitle = `${city.name} · ${city.country}`;
    toast(`${city.name}, ${city.country} added. Edit the words if you like.`);
  } else {
    if (s.title === first.title) s.title = 'Somewhere';
    if (s.subtitle === first.subtitle) s.subtitle = '';
    toast('Coordinates added. No city nearby in the list, so type the place name.');
  }
  changed(); buildPanel();
}
/* Only offered where the page is allowed to ask the device. */
const canLocate = () => !!navigator.geolocation && (document.permissionsPolicy || document.featurePolicy)?.allowsFeature('geolocation') !== false;
function locateDevice() {
  toast('Finding you…');
  navigator.geolocation.getCurrentPosition(
    p => useLocation(p.coords.latitude, p.coords.longitude),
    () => toast("This page isn't allowed to read your location. Use a photo's GPS or paste coordinates."),
    { enableHighAccuracy: true, timeout: 12000 });
}
function locationControls() {
  label('Real location');
  const kids = [btn('⌖ From my photo', () => s.photoGeo
    ? useLocation(s.photoGeo.lat, s.photoGeo.lon)
    : toast('No GPS found in this photo. Add the photo again from Files, or paste coordinates.'), s.photoGeo ? 'primary' : '')];
  if (canLocate()) kids.push(btn('Where I am now', locateDevice));
  rowOf(kids);
  // One box for the coordinates: it shows what's on the poster, and takes typing or pasting.
  const onPoster = () => s.showText && s.template === 'location';
  const i = el('input', { type: 'text', value: onPoster() ? s.coords : '', placeholder: 'Paste coordinates: 51.5055, -0.0754', 'aria-label': 'Coordinates' });
  i.onfocus = () => i.select();  // so a paste replaces what's there
  i.oninput = () => { if (onPoster()) { s.coords = i.value; changed(); } };
  const go = () => {
    const c = parseCoords(i.value);
    if (c) useLocation(c.lat, c.lon); else toast('Type it like 51.5055, -0.0754');
  };
  i.onkeydown = e => { if (e.key === 'Enter') go(); };
  i.onpaste = () => setTimeout(() => { if (parseCoords(i.value)) go(); }, 0);
  rowOf([i, btn('Use', go)]).classList.add('locate');
}
