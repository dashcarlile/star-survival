// Tests the magnetic correction against NOAA's published values, and the phone-angle math against known poses. Usage: node check-motion.mjs <WMM2025_TEST_VALUES.txt>
import fs from 'node:fs'; import '../app/motion.js';
const rows = fs.readFileSync(process.argv[2], 'utf8').split('\n').filter(l => l.trim() && !l.startsWith('#')).map(l => l.trim().split(/\s+/).map(Number)).filter(r => r.length > 5);
let worst = 0; for (const r of rows) { const d = Motion.declination(r[2], r[3], (r[0] - 1970) * 31556952000, r[1]); const e = Math.abs(((d - r[4] + 540) % 360) - 180); worst = Math.max(worst, e); }
console.log(rows.length, 'NOAA test points, worst', worst.toFixed(3), 'deg', worst < .05 && rows.length > 5 ? 'OK' : 'BAD');
const s = v => v.map(x => (Math.round(x * 100) / 100) + 0).join(',');
const want = [ // [alpha, beta, gamma, screen, points at, screen-up]
  [0, 0, 0, 0, '0,0,-1', '1,0,0', 'flat on a table, top to north'], [0, 90, 0, 0, '1,0,0', '0,0,1', 'upright, facing north'], [270, 90, 0, 0, '0,1,0', '0,0,1', 'upright, facing east'],
  [0, 180, 0, 0, '0,0,1', '-1,0,0', 'overhead'], [0, 135, 0, 0, '0.71,0,0.71', '-0.71,0,0.71', 'north, 45 up'], [0, 0, -90, 90, '0,1,0', '0,0,1', 'on its side, facing east']];
for (const [a, b, c, sc, P, U, n] of want) { const p = Motion.pose(a, b, c, sc); console.log(s(p.c) === P && s(p.u) === U ? 'OK ' : 'BAD', n, s(p.c), '|', s(p.u)); }
console.log(s(Motion.turn([1, 0, 0], 90)) === '0,1,0' ? 'OK  turn' : 'BAD turn', 'Denver', Motion.declination(39.74, -104.99, Date.now()).toFixed(2), 'London', Motion.declination(51.5, -.1, Date.now()).toFixed(2));
