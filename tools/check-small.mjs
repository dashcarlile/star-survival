// Compares asteroid and comet positions with NASA JPL Horizons, today and two years on. Needs internet.
import '../app/astro.js'; import '../app/data.js';
const D = Astro.D, pick = SKY.small.filter(s => ['Ceres', 'Vesta', 'Pluto', 'Eros', 'Apophis'].includes(s[0])).concat(SKY.small.filter(s => s[1] === 'c')), now = Math.floor(Date.now() / 864e5) + 2440587.5;
for (const s of pick) {
  const o = { epoch: s[2], e: s[3], q: s[4], i: s[5], n: s[6], w: s[7], tp: s[8], H: s[9], G: s[10], comet: s[1] === 'c' }, js = [now, now + (s[1] === 'c' ? 180 : 730)];
  const cmd = o.comet ? `'DES=${s[0].replace(/ \(.*/, '').replace(/^(\d+P).*/, '$1')};CAP;NOFRAG'` : `'NAME=${s[0]};'`;
  const q = new URLSearchParams({ format: 'text', COMMAND: s[0] === 'Pluto' ? "'999'" : cmd, OBJ_DATA: 'NO', EPHEM_TYPE: 'OBSERVER', CENTER: "'500@399'", TLIST: js.map(j => `'${j}'`).join(' '), TLIST_TYPE: 'JD', QUANTITIES: "'1,9'", CSV_FORMAT: 'YES', ANG_FORMAT: 'DEG' });
  const t = await (await fetch('https://ssd.jpl.nasa.gov/api/horizons.api?' + q)).text(), k = t.match(/\$\$SOE\s*([\s\S]*?)\$\$EOE/); if (!k) { console.log(s[0], 'no data', t.replace(/\s+/g, ' ').slice(0, 200)); continue; }
  console.log(s[0].padEnd(28), `elements ${Math.round(now - o.epoch)} days old`, k[1].trim().split('\n').map((l, i) => { const n = l.split(',').slice(1).map(x => x.trim()).filter(x => /^-?\d+\.\d+$/.test(x)).map(Number), a = Astro.small(o, (js[i] - 2440587.5) * 864e5, SKY.planets); return `${i ? 'later' : 'today'}: off ${(Math.acos(Math.min(1, Astro.dot(Astro.vec(n[0], n[1]), a.v))) / D).toFixed(2)} deg, brightness ${a.mag.toFixed(1)} (NASA ${n[2]})`; }).join(' | '));
}
