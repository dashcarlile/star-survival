// Compares star positions in app/data.js with the Hipparcos satellite catalogue (copy at GAVO, Heidelberg). Needs internet.
import fs from 'node:fs';
import '../app/astro.js';
const f = JSON.parse(fs.readFileSync(new URL('../data-source/d3-celestial/stars.6.json', import.meta.url))).features;
const pick = f.filter((s, i) => s.properties.mag < 2.5 || i % 25 === 0);
const q = `SELECT hipno, ra, dec, pmRA, pmDE FROM hipparcos.main WHERE hipno IN (${pick.map(s => s.id).join(',')})`;
const r = await fetch('https://dc.g-vo.org/tap/sync', { method: 'POST', body: new URLSearchParams({ REQUEST: 'doQuery', LANG: 'ADQL', FORMAT: 'csv', QUERY: q }) });
const txt = await r.text(); if (!r.ok || !txt.startsWith('hipno')) { console.log('No data:', r.status, txt.slice(0, 300)); process.exit(1); }
// Positions are for 1991.25 and motions in degrees a year: carry them forward to 2000
const rows = new Map(txt.trim().split(/\r?\n/).slice(1).map(l => l.split(',').map(Number)).map(d => ['HIP ' + d[0], [d[0], d[1] + d[3] * 8.75 / Math.cos(d[2] * Astro.D), d[2] + d[4] * 8.75, d[3], d[4]]]));
const yrs = (Date.now() - Date.UTC(2000, 0, 1, 12)) / 31557600000, off = [], drift = [];
for (const s of pick) {
  const d = rows.get('HIP ' + s.id); if (!d || d[1] == null) continue;
  const e = Math.acos(Math.min(1, Astro.dot(Astro.vec(...s.geometry.coordinates), Astro.vec(d[1], d[2])))) / Astro.D;
  off.push([e, s.id]); drift.push([Math.hypot(d[3] || 0, d[4] || 0) * yrs, s.id]);
}
const worst = a => a.sort((x, y) => y[0] - x[0])[0], mid = a => a[a.length >> 1][0];
console.log(`${off.length} of ${pick.length} stars compared. Catalogue error (deg): worst`, worst(off), 'median', mid(off).toFixed(5));
console.log('Star drift since 2000, not modelled (deg): worst', worst(drift), 'median', mid(drift).toFixed(5));
