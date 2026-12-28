// Tests app/sats.js: the published SGP4 test case, then the live Space Station against NASA JPL Horizons.
// Usage: node tools/check-sats.mjs orbits.txt   (a saved CelesTrak TLE file)
import fs from 'node:fs'; import '../app/astro.js'; import '../app/data.js'; import '../app/sats.js';
const D = Math.PI / 180, test = { b: .66816e-4, i: 72.8435 * D, o: 115.9689 * D, e: .0086731, w: 52.6988 * D, m: 110.5714 * D, n0: 16.05824518 * 2 * Math.PI / 1440 };
for (const [t, x] of [[0, [2328.97048951, -5995.22076416, 1719.97067261]], [360, [2456.10705566, -6071.93853760, 1222.89727783]]])
  console.log(`Test case, ${t} min: off by`, Math.hypot(...Sats.propagate(test, t).map((v, i) => v - x[i])).toFixed(3), 'km');
const list = Sats.parse(fs.readFileSync(process.argv[2], 'utf8')), iss = list.find(s => s.id === '25544');
console.log(list.length, 'satellites read; oldest orbit', new Date(Math.min(...list.map(s => s.epoch))).toISOString(), '; ISS', !!iss, '; Tiangong', list.some(s => s.id === '48274'));
if (iss) for (const [lat, lon] of [[40, -100], [-33.9, 151.2]]) {
  const t0 = Math.ceil(Date.now() / 36e5) * 36e5, d = x => new Date(x).toISOString().slice(0, 16).replace('T', ' ');
  const q = new URLSearchParams({ format: 'text', COMMAND: "'-125544'", OBJ_DATA: 'NO', EPHEM_TYPE: 'OBSERVER', CENTER: "'coord@399'", COORD_TYPE: 'GEODETIC', SITE_COORD: `'${lon},${lat},0'`, START_TIME: `'${d(t0)}'`, STOP_TIME: `'${d(t0 + 864e5)}'`, STEP_SIZE: "'5m'", QUANTITIES: "'4'", CSV_FORMAT: 'YES' });
  const txt = await (await fetch('https://ssd.jpl.nasa.gov/api/horizons.api?' + q)).text(), m = txt.match(/\$\$SOE\s*([\s\S]*?)\$\$EOE/); if (!m) { console.log(txt.slice(0, 500)); break; }
  let worst = 0, n = 0;
  m[1].trim().split('\n').forEach((l, k) => {
    const [az, alt] = l.split(',').slice(1).map(s => s.trim()).filter(s => /^-?\d+\.\d+$/.test(s)).map(Number); if (!(alt > 0)) return;
    const t = t0 + k * 3e5, h = Sats.look(iss, t, lat, Astro.dateMatrix(t, lat, lon)).h, r = [Math.cos(alt * D) * Math.cos(az * D), Math.cos(alt * D) * Math.sin(az * D), Math.sin(alt * D)];
    worst = Math.max(worst, Math.acos(Math.min(1, Astro.dot(r, h))) / D); n++;
  });
  console.log(`ISS from ${lat},${lon}, next 24 h: ${n} moments above the horizon, worst error ${worst.toFixed(2)} degrees`);
}
