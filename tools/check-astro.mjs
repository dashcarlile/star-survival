// Compares app/astro.js with NASA JPL Horizons for sample places and dates. Needs internet.
import '../app/astro.js'; import '../app/data.js';
const ids = { sun: 10, moon: 301, mer: 199, ven: 299, mar: 499, jup: 599, sat: 699, ura: 799, nep: 899 };
const cases = [[51.48, 0, '2026-12-28 22:00'], [40, -100, '2027-06-15 04:00'], [-33.9, 151.2, '2030-03-01 12:00'], [40, -100, '2049-10-01 04:00']];
let worst = 0;
for (const [lat, lon, t] of cases) {
  const b = Astro.bodies(Date.parse(t.replace(' ', 'T') + ':00Z'), lat, lon, SKY.planets), row = [];
  for (const id in ids) {
    const q = new URLSearchParams({ format: 'text', COMMAND: `'${ids[id]}'`, OBJ_DATA: 'NO', EPHEM_TYPE: 'OBSERVER', CENTER: "'coord@399'", COORD_TYPE: 'GEODETIC', SITE_COORD: `'${lon},${lat},0'`, TLIST: `'${t}'`, QUANTITIES: "'4'", CSV_FORMAT: 'YES' });
    const txt = await (await fetch('https://ssd.jpl.nasa.gov/api/horizons.api?' + q)).text();
    const m = txt.match(/\$\$SOE\s*([\s\S]*?)\$\$EOE/); if (!m) { console.log(id, txt.slice(0, 400)); continue; }
    const n = m[1].split(',').map(s => s.trim()).filter(s => /^-?\d+\.\d+$/.test(s)).map(Number), [az, alt] = n;
    const ref = [Math.cos(alt * Astro.D) * Math.cos(az * Astro.D), Math.cos(alt * Astro.D) * Math.sin(az * Astro.D), Math.sin(alt * Astro.D)];
    const e = Math.acos(Math.min(1, Astro.dot(ref, b[id].h))) / Astro.D; worst = Math.max(worst, e); row.push(`${id} ${e.toFixed(3)}`);
  }
  console.log(t, `(${lat},${lon})`, 'error in degrees:', row.join('  '));
}
console.log('worst', worst.toFixed(3), worst < 0.25 ? 'OK' : 'FAIL'); process.exitCode = worst < 0.25 ? 0 : 1;
