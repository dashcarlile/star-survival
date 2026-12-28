// Refreshes data-source/facts: star types (Hipparcos via GAVO), known planets (NASA Exoplanet Archive),
// asteroids and comets (NASA JPL). Run, then run build-data.mjs. Worth repeating once or twice a year for new comets.
import fs from 'node:fs';
const dir = new URL('../data-source/facts/', import.meta.url); fs.mkdirSync(dir, { recursive: true });
const get = async (u, o) => { const r = await fetch(u, o), t = await r.text(); if (!r.ok) throw Error(r.status + ' ' + u + ' ' + t.slice(0, 200)); return t; };
const F = 'full_name,epoch,e,q,i,om,w,tp,H,G,M1,K1,diameter,class,pdes,name', jd = Date.now() / 864e5 + 2440587.5;
const sb = async (kind, filter) => JSON.parse(await get('https://ssd-api.jpl.nasa.gov/sbdb_query.api?' + new URLSearchParams({ fields: F, 'full-prec': 'true', 'sb-kind': kind, 'sb-cdata': JSON.stringify(filter) }))).data || [];
const [hip, exo, small] = await Promise.all([
  get('https://dc.g-vo.org/tap/sync', { method: 'POST', body: new URLSearchParams({ REQUEST: 'doQuery', LANG: 'ADQL', FORMAT: 'csv', MAXREC: '20000', QUERY: 'SELECT hipno, vmag, parallax, SpType FROM hipparcos.main WHERE vmag < 6.6' }) }),
  get('https://exoplanetarchive.ipac.caltech.edu/TAP/sync?' + new URLSearchParams({ format: 'csv', query: 'select hip_name,pl_name,pl_bmasse,pl_rade,pl_orbper,disc_year from pscomppars where hip_name is not null and sy_vmag<7.5' })),
  (async () => { // one JPL request at a time
    const near = await sb('a', { OR: [433, 99942, 101955, 25143, 3200, 162173, 65803, 4179, 1862].map(n => 'pdes|EQ|' + n) });
    const big = await sb('a', { AND: ['H|LT|7.6'] }), com = await sb('c', { AND: [`tp|RG|${Math.round(jd - 400)}|${Math.round(jd + 1900)}`] });
    const dwarf = ['1', '134340', '136199', '136108', '136472', '90377'];
    const ast = big.filter(x => dwarf.includes(x[14]) || (x[15] && +x[3] > 1.2 && +x[8] + 5 * Math.log10(+x[3] * (+x[3] - 1)) < 10.8));
    const comets = com.filter(x => x[10] != null && +x[3] > .01 && !/-[A-Z]\d? /.test(x[0]) && +x[10] + (+x[11] || 10) * Math.log10(+x[3]) + 5 * Math.log10(Math.max(.3, Math.abs(+x[3] - 1))) < 14);
    return { fetched: new Date().toISOString().slice(0, 10), near, ast, comets };
  })()]);
fs.writeFileSync(new URL('stars.csv', dir), hip); fs.writeFileSync(new URL('planets.csv', dir), exo); fs.writeFileSync(new URL('small.json', dir), JSON.stringify(small));
console.log(hip.split('\n').length, 'stars,', exo.split('\n').length, 'planets,', small.near.length, '+', small.ast.length, 'asteroids,', small.comets.length, 'comets');
