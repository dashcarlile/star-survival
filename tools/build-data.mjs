// Packs data-source/d3-celestial/*.json into app/data.js, and draws the app icons.
// Run from the project folder: node tools/build-data.mjs
import fs from 'node:fs';
import zlib from 'node:zlib';
const root = new URL('..', import.meta.url);
const read = f => JSON.parse(fs.readFileSync(new URL(`data-source/d3-celestial/${f}.json`, root), 'utf8'));
const r = (x, d = 3) => +(+x).toFixed(d);
const ra = x => r((x + 360) % 360);

// ---- star facts from Hipparcos types and distances ----
const facts = f => fs.readFileSync(new URL('data-source/facts/' + f, root), 'utf8');
const csv = t => t.trim().split(/\r?\n/).slice(1).map(l => l.match(/("([^"]*)"|[^,]*)(,|$)/g).map(c => c.replace(/,$/, '').replace(/^"|"$/g, '')));
const hip = new Map(csv(facts('stars.csv')).map(x => [+x[0], { v: +x[1], plx: +x[2] * 3600, sp: x[3] }]));
const exo = {};
for (const [h, n, m, rad, per, yr] of csv(facts('planets.csv'))) {
  const id = +(h.match(/HIP (\d+)/) || [])[1], size = +rad, kind = size < 1.7 ? 'rocky' : size < 4 ? 'small gas or water world' : size < 8 ? 'Neptune-size' : +m > 4132 ? 'very heavy, may be a failed star' : 'gas giant';
  if (id) (exo[id] ??= []).push([n.replace(/^.* (\S+)$/, '$1'), kind, per ? +(+per).toPrecision(3) : 0, +yr]);
}
const interp = (t, x) => { let i = 1; while (i < t.length - 1 && x > t[i][0]) i++; const [a, b] = [t[i - 1], t[i]]; return a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, (x - a[0]) / (b[0] - a[0]))); };
// spectral position: O=0, B=10, A=20, F=30, G=40, K=50, M=60, plus the digit
const DWARF_T = [[5, 42000], [10, 30000], [13, 18700], [15, 15200], [18, 11400], [20, 9700], [25, 8100], [30, 7200], [35, 6500], [40, 5940], [45, 5560], [50, 5150], [55, 4410], [60, 3840], [65, 3170]];
const GIANT_T = [[5, 40000], [10, 27000], [15, 14500], [18, 11500], [20, 9700], [25, 8000], [30, 7100], [35, 6400], [40, 5600], [45, 5050], [50, 4800], [55, 3980], [60, 3850], [62, 3650], [65, 3380], [70, 3000]];
const MS_MV = [[5, -5.7], [10, -4], [15, -1.2], [20, .6], [25, 1.9], [30, 2.7], [35, 3.5], [40, 4.4], [45, 5.1], [50, 5.9], [55, 7.4], [60, 8.8], [65, 12]];
const bc = T => { const x = Math.log10(T), P = c => c.reduceRight((q, k) => q * x + k, 0); return x < 3.7 ? P([-19053.7291496456, 15514.4866764412, -4212.78819301717, 381.476328422343]) : x < 3.9 ? P([-37051.0203809015, 38567.2629965804, -15065.1486316025, 2617.24637119416, -170.623810323864]) : P([-118115.450538963, 137145.973583929, -63623.3812100225, 14741.2923562646, -1705.87278406872, 78.873172180499]); };
function starFacts(id) { // [light years (negative = at least), type, life stage 0-6, Sun widths, planets]
  const s = hip.get(+id), pl = exo[id] || 0; if (!s) return pl ? [0, '', 0, 0, pl] : 0;
  const m = s.sp.match(/^(?:sd|[dgc])?([OBAFGKMWCSNR])(\d(?:\.\d)?)?/);
  const far = s.plx < .0025, dist = far ? -1000 : +(3.26156 / s.plx).toPrecision(s.plx > .05 ? 3 : 2);
  if (/^D[ABZOQ]/.test(s.sp)) return [dist, s.sp, 6, 0, pl];
  if (!m) return [dist, s.sp, 0, 0, pl];
  const k = 'OBAFGKM'.indexOf(m[1]); if (k < 0) return [dist, s.sp, m[1] === 'W' ? 5 : 3, 0, pl];
  const x = k * 10 + (m[2] ? +m[2] : 5), Mv = far ? null : s.v + 5 + 5 * Math.log10(s.plx), L = (s.sp.slice(m[0].length).match(/III|II|IV|VI|V|I/) || [])[0];
  let stage = { V: 1, VI: 1, IV: 2, III: 3, II: 4, I: 5 }[L] || 0;
  if (!stage && Mv !== null) { const d = Mv - interp(MS_MV, x); stage = Mv < -5 ? 5 : d < -1.8 && x > 25 ? 3 : 1; }
  let R = 0; if (Mv !== null && m[2]) { const T = interp(stage > 2 ? GIANT_T : DWARF_T, x); R = Math.sqrt(10 ** ((4.74 - Mv - bc(T)) / 2.5)) * (5772 / T) ** 2; R = +R.toPrecision(R < 10 ? 2 : 1 + (R < 100)); }
  return [dist, s.sp, stage, R, pl];
}

// ---- asteroids and comets: [name, kind, epoch, e, q, i, node, peri, tp, H or M1, G or K1, km, class] ----
const sbj = JSON.parse(facts('small.json')), dwarfs = ['1', '134340', '136199', '136108', '136472'];
const body = (x, c) => [c ? x[0].trim().replace(/^(\d+P)\/(.*)$/, '$1/$2') : x[15] || x[0].trim(), c ? 'c' : 'a', +x[1], +(+x[2]).toFixed(8), +(+x[3]).toFixed(8), +(+x[4]).toFixed(5), +(+x[5]).toFixed(5), +(+x[6]).toFixed(5), +(+x[7]).toFixed(5), +(c ? x[10] : x[8]), +((c ? x[11] : x[9]) ?? (c ? 10 : .15)), +x[12] || 0, dwarfs.includes(x[14]) ? 'DWARF' : x[13]];
const small = [...new Map([...sbj.near, ...sbj.ast].map(x => [x[14], body(x)])).values(), ...sbj.comets.map(x => body(x, true))];

const names = read('starnames');
const stars = read('stars.6').features.map(f => {
  const n = names[f.id] || {}, [x, y] = f.geometry.coordinates;
  return [ra(x), r(y), f.properties.mag, r(f.properties.bv || 0.6, 2), n.name || '', n.bayer || n.flam || '', n.c || '', starFacts(f.id)];
}).sort((a, b) => a[2] - b[2]);

const cons = read('constellations').features.map(f =>
  [f.properties.desig, f.properties.name, f.properties.en, +f.properties.rank, ra(f.geometry.coordinates[0]), r(f.geometry.coordinates[1])]);
const lines = read('constellations.lines').features.map(f =>
  [f.id, f.geometry.coordinates.map(l => l.map(([x, y]) => [ra(x), r(y)]))]);
const messier = read('messier').features.map(f => {
  const p = f.properties; return [p.name, p.alt || '', p.type, +p.mag, ra(f.geometry.coordinates[0]), r(f.geometry.coordinates[1]), p.dim || ''];
});
const pj = read('planets'), planets = {};
for (const k of ['mer', 'ven', 'ter', 'mar', 'jup', 'sat', 'ura', 'nep']) {
  const e = pj[k].elements[0];
  planets[k] = { key: k, name: pj[k].name || pj[k].en, el: ['a', 'e', 'i', 'L', 'W', 'N'].map(q => [e[q], e['d' + q] || 0]) };
}

// Milky Way: sample the outline polygons on a grid (galactic coordinates) into soft dots.
const D = Math.PI / 180;
const G = [[-0.0548755604, -0.8734370902, -0.4838350155], [0.4941094279, -0.4448296300, 0.7469822445], [-0.8676661490, -0.1980763734, 0.4559837762]];
const vec = (x, y) => [Math.cos(y * D) * Math.cos(x * D), Math.cos(y * D) * Math.sin(x * D), Math.sin(y * D)];
const toGal = (x, y) => { const v = vec(x, y), g = G.map(q => q[0] * v[0] + q[1] * v[1] + q[2] * v[2]); return [Math.atan2(g[1], g[0]) / D, Math.asin(g[2]) / D]; };
const wrap = x => ((x + 540) % 360) - 180;
const levels = read('mw').features.map(f => f.geometry.coordinates.flat().map(ring => ring.map(([x, y]) => toGal(x, y))));
const inside = (rings, l, b) => {
  let c = 0;
  for (const g of rings) for (let i = 0; i < g.length; i++) {
    const p = g[i], q = g[(i + 1) % g.length], a = wrap(p[0] - l), z = a + wrap(q[0] - p[0]);
    if ((a > 0) !== (z > 0) && Math.abs(a - z) < 180 && p[1] + (q[1] - p[1]) * (a / (a - z)) > b) c++;
  }
  return c % 2 === 1;
};
const mw = [];
let seed = 7; const jit = () => ((seed = seed * 16807 % 2147483647) / 2147483647 - .5) * 1.7; // breaks up the grid pattern
for (let b = -44; b <= 44; b += 2) {
  const step = 2 / Math.cos(b * D);
  for (let l = -180; l < 180; l += step) {
    const n = levels.filter(g => inside(g, l, b)).length;
    if (!n) continue;
    const g = vec(l + jit(), b + jit()), v = [0, 1, 2].map(i => G[0][i] * g[0] + G[1][i] * g[1] + G[2][i] * g[2]);
    mw.push([ra(Math.atan2(v[1], v[0]) / D), r(Math.asin(v[2]) / D), n]);
  }
}
const out = { smallDate: sbj.fetched, small, stars, cons, lines, messier, planets, mw };
fs.writeFileSync(new URL('app/data.js', root), '// Generated by tools/build-data.mjs from d3-celestial (c) 2015 Olaf Frohn, BSD-3-Clause (see LICENSE-star-data.txt), Hipparcos (ESA 1997), NASA Exoplanet Archive and NASA/JPL SBDB\nglobalThis.SKY=' + JSON.stringify(out) + ';\n');
fs.copyFileSync(new URL('data-source/d3-celestial/LICENSE', root), new URL('app/LICENSE-star-data.txt', root));

// Icons: the Big Dipper pointing to a brass Polaris.
const crc = b => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xEDB88320 : c >>> 1; } return ~c >>> 0; };
const chunk = (t, d) => { const h = Buffer.alloc(4), e = Buffer.alloc(4), b = Buffer.concat([Buffer.from(t), d]); h.writeUInt32BE(d.length); e.writeUInt32BE(crc(b)); return Buffer.concat([h, b, e]); };
const pts = [[.20, .60, .020], [.32, .56, .020], [.42, .60, .020], [.52, .64, .018], [.55, .76, .022], [.72, .74, .022], [.72, .60, .026], [.66, .25, .050]];
for (const n of [180, 192, 512]) {
  const raw = Buffer.alloc(n * (n * 3 + 1));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const o = y * (n * 3 + 1) + 1 + x * 3; let c = [12, 19, 33];
    pts.forEach(([px, py, s], i) => {
      const t = Math.min(1, Math.max(0, (s - Math.hypot(x / n - px, y / n - py)) * n + .5)), q = i === 7 ? [226, 180, 99] : [240, 234, 220];
      c = c.map((v, k) => v + (q[k] - v) * t);
    });
    c.forEach((v, k) => raw[o + k] = v);
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(n, 0); ihdr.writeUInt32BE(n, 4); ihdr[8] = 8; ihdr[9] = 2;
  fs.writeFileSync(new URL(`app/icon-${n}.png`, root), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
for (const n of ['Sirius', 'Vega', 'Arcturus', 'Betelgeuse', 'Rigel', 'Aldebaran', 'Pollux', 'Antares', 'Procyon', 'Fomalhaut', 'Rigil Kentaurus', 'Polaris', 'Deneb']) { const q = stars.find(z => z[4] === n); console.log(n, JSON.stringify(q && q[7])); }
console.log('small', small.length, 'with facts', stars.filter(q => q[7]).length, 'with planets', stars.filter(q => q[7] && q[7][4]).length, 'stages', [0, 1, 2, 3, 4, 5, 6].map(k => stars.filter(q => q[7] && q[7][2] === k).length));
console.log({ stars: stars.length, named: stars.filter(s => s[4]).length, cons: cons.length, messier: messier.length, types: [...new Set(messier.map(m => m[2]))], mw: mw.length, mwLevels: [1, 2, 3, 4, 5].map(n => mw.filter(m => m[2] === n).length), planets: Object.values(planets).map(p => p.name + ' ' + p.el[0][0]), bytes: fs.statSync(new URL('app/data.js', root)).size });
