// Compares ancient sky positions with NASA JPL Horizons (one combined request per body, in turn). Needs internet.
import '../app/astro.js'; import '../app/data.js';
const ids = { sun: 10, moon: 301, mer: 1, ven: 2, mar: 4, jup: 5, sat: 6 }, D = Astro.D;
// Julian day of 00:00 UT, Julian calendar; y is astronomical (0 = 1 BC)
const jdn = (y, m, d) => { const a = Math.floor((14 - m) / 12), Y = y + 4800 - a; return d + Math.floor((153 * (m + 12 * a - 3) + 2) / 5) + 365 * Y + Math.floor(Y / 4) - 32083 - .5; };
const cases = [['7 BC', -6, 10, 6, 18], ['6 BC', -5, 4, 17, 10], ['5 BC', -4, 4, 1, 22], ['4 BC', -3, 4, 24, 22], ['2 BC', -1, 6, 17, 18], ['AD 31', 31, 5, 10, 4], ['AD 33', 33, 4, 3, 16], ['1000 BC', -999, 6, 1, 0], ['AD 1054', 1054, 7, 5, 2]];
const lat = 31.78, lon = 35.23, js = cases.map(c => jdn(...c.slice(1, 4)) + c[4] / 24).sort((a, b) => a - b), rows = {};
const name = j => cases.find(c => Math.abs(jdn(...c.slice(1, 4)) + c[4] / 24 - j) < 1e-6)[0];
const ours = js.map(j => Astro.bodies((j - 2440587.5) * 864e5, lat, lon, SKY.planets)), ref = {};
for (const id in ids) {
  const q = new URLSearchParams({ format: 'text', COMMAND: `'${ids[id]}'`, OBJ_DATA: 'NO', EPHEM_TYPE: 'OBSERVER', CENTER: "'coord@399'", COORD_TYPE: 'GEODETIC', SITE_COORD: `'${lon},${lat},0'`, TLIST: js.map(j => `'${j}'`).join(' '), TLIST_TYPE: 'JD', QUANTITIES: "'4'", CSV_FORMAT: 'YES' });
  const t = await (await fetch('https://ssd.jpl.nasa.gov/api/horizons.api?' + q)).text(), k = t.match(/\$\$SOE\s*([\s\S]*?)\$\$EOE/);
  if (!k) { console.log(id, 'no data:', t.replace(/<[^>]*>/g, '').trim().slice(-200)); continue; }
  ref[id] = k[1].trim().split('\n').map(l => { const [az, alt] = l.split(',').slice(1).map(s => s.trim()).filter(s => /^-?\d+\.\d+$/.test(s)).map(Number); return [Math.cos(alt * D) * Math.cos(az * D), Math.cos(alt * D) * Math.sin(az * D), Math.sin(alt * D)]; });
  ref[id].forEach((r, i) => (rows[i] ??= []).push(`${id} ${(Math.acos(Math.min(1, Astro.dot(r, ours[i][id].h))) / D).toFixed(2)}`));
}
js.forEach((j, i) => console.log(name(j).padEnd(8), 'error in degrees:', (rows[i] || []).join('  ')));
const sep = (a, b) => (Math.acos(Math.min(1, Astro.dot(a, b))) / D).toFixed(2);
js.forEach((j, i) => { if (['7 BC', '2 BC'].includes(name(j)) && ref.jup) { const o = name(j) === '7 BC' ? 'sat' : 'ven'; console.log(name(j), 'Jupiter to', o, ': NASA', sep(ref.jup[i], ref[o][i]), 'app', sep(ours[i].jup.h, ours[i][o].h)); } });
