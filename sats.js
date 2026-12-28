// Satellite positions from published orbit data (TLE), using the standard SGP4 model for
// low orbits (after Hoots & Roehrich 1980 and Vallado et al. 2006). Pure math, no network.
globalThis.Sats = (() => {
  const { sin, cos, sqrt, abs, atan2, hypot, PI } = Math, TAU = 2 * PI, D = PI / 180;
  const RE = 6378.135, KE = 60 / sqrt(RE ** 3 / 398600.8), J2 = .001082616, J4 = -.00000165597, J32 = -.00000253881 / J2;

  function init(s) {
    const { e, i, w, m, b } = s, e2 = e * e, o2 = 1 - e2, ro = sqrt(o2), c = cos(i), c2 = c * c, c4 = c2 * c2, si = sin(i);
    const ak = (KE / s.n0) ** (2 / 3), d1 = .75 * J2 * (3 * c2 - 1) / (ro * o2); let del = d1 / (ak * ak);
    const ad = ak * (1 - del * del - del * (1 / 3 + 134 * del * del / 81)); del = d1 / (ad * ad);
    const n = s.n0 / (1 + del), a = (KE / n) ** (2 / 3), po = a * o2, con42 = 1 - 5 * c2, con41 = 3 * c2 - 1, x1 = 1 - c2, rp = a * (1 - e);
    const simple = rp < 220 / RE + 1, per = (rp - 1) * RE; let sf = 78, q = 42;
    if (per < 156) { sf = per < 98 ? 20 : per - 78; q = 120 - sf; }
    const q4 = (q / RE) ** 4; sf = sf / RE + 1;
    const ts = 1 / (a - sf), eta = a * e * ts, h2 = eta * eta, ee = e * eta, ps = abs(1 - h2), co = q4 * ts ** 4, co1 = co / ps ** 3.5;
    const C2 = co1 * n * (a * (1 + 1.5 * h2 + ee * (4 + h2)) + .375 * J2 * ts / ps * con41 * (8 + 3 * h2 * (8 + h2))), C1 = b * C2;
    const C3 = e > 1e-4 ? -2 * co * ts * J32 * n * si / e : 0;
    const C4 = 2 * n * co1 * a * o2 * (eta * (2 + .5 * h2) + e * (.5 + 2 * h2) - J2 * ts / (a * ps) * (-3 * con41 * (1 - 2 * ee + h2 * (1.5 - .5 * ee)) + .75 * x1 * (2 * h2 - ee * (1 + h2)) * cos(2 * w)));
    const C5 = 2 * co1 * a * o2 * (1 + 2.75 * (h2 + ee) + ee * h2);
    const pv = 1 / (po * po), t1 = 1.5 * J2 * pv * n, t2 = .5 * t1 * J2 * pv, t3 = -.46875 * J4 * pv * pv * n, xh = -t1 * c;
    const g = { n, simple, eta, C1, C4, C5, con41, x1, x7: 7 * c2 - 1, c, si,
      md: n + .5 * t1 * ro * con41 + .0625 * t2 * ro * (13 - 78 * c2 + 137 * c4),
      wd: -.5 * t1 * con42 + .0625 * t2 * (7 - 114 * c2 + 395 * c4) + t3 * (3 - 36 * c2 + 49 * c4),
      od: xh + (.5 * t2 * (4 - 19 * c2) + 2 * t3 * (3 - 7 * c2)) * c,
      omg: b * C3 * cos(w), xm: e > 1e-4 ? -2 / 3 * co * b / ee : 0, nc: 3.5 * o2 * xh * C1, k2: 1.5 * C1,
      xl: -.25 * J32 * si * (3 + 5 * c) / (abs(1 + c) > 1.5e-12 ? 1 + c : 1.5e-12), ay: -.5 * J32 * si, dm: (1 + eta * cos(m)) ** 3, sm: sin(m) };
    if (!simple) {
      const q1 = C1 * C1; g.D2 = 4 * a * ts * q1; const t = g.D2 * ts * C1 / 3; g.D3 = (17 * a + sf) * t; g.D4 = .5 * t * a * ts * (221 * a + 31 * sf) * C1;
      g.k3 = g.D2 + 2 * q1; g.k4 = .25 * (3 * g.D3 + C1 * (12 * g.D2 + 10 * q1)); g.k5 = .2 * (3 * g.D4 + 12 * C1 * g.D3 + 6 * g.D2 ** 2 + 15 * q1 * (2 * g.D2 + q1));
    }
    return g;
  }
  // Position in km (equator of date), t minutes after the orbit data's own time; null once decayed
  function propagate(s, t) {
    const g = s.g ??= init(s), xmdf = s.m + g.md * t; let w = s.w + g.wd * t, mm = xmdf;
    const node = s.o + g.od * t + g.nc * t * t; let A = 1 - g.C1 * t, E = s.b * g.C4 * t, L = g.k2 * t * t;
    if (!g.simple) {
      const d = g.omg * t + g.xm * ((1 + g.eta * cos(xmdf)) ** 3 - g.dm); mm += d; w -= d;
      A -= g.D2 * t ** 2 + g.D3 * t ** 3 + g.D4 * t ** 4; E += s.b * g.C5 * (sin(mm) - g.sm); L += g.k3 * t ** 3 + t ** 4 * (g.k4 + t * g.k5);
    }
    const a = (KE / g.n) ** (2 / 3) * A * A, e = Math.max(1e-6, s.e - E); if (!(e < 1) || !(a > .95)) return null;
    mm += g.n * L; const ax = e * cos(w), tp = 1 / (a * (1 - e * e)), ay = e * sin(w) + tp * g.ay, u = (mm + w + tp * g.xl * ax) % TAU;
    let k = u; for (let i = 0; i < 10; i++) { const x = (u - ay * cos(k) + ax * sin(k) - k) / (1 - cos(k) * ax - sin(k) * ay); k += Math.max(-.95, Math.min(.95, x)); if (abs(x) < 1e-12) break; }
    const sk = sin(k), ck = cos(k), ec = ax * ck + ay * sk, es = ax * sk - ay * ck, l2 = ax * ax + ay * ay, pl = a * (1 - l2); if (pl < 0) return null;
    const rl = a * (1 - ec), be = sqrt(1 - l2), q = es / (1 + be), su0 = a / rl * (sk - ay - ax * q), cu0 = a / rl * (ck - ax + ay * q);
    const s2 = 2 * su0 * cu0, k2 = 1 - 2 * su0 * su0, t1 = .5 * J2 / pl, t2 = t1 / pl;
    const r = rl * (1 - 1.5 * t2 * be * g.con41) + .5 * t1 * g.x1 * k2; if (r < 1) return null;
    const su = atan2(su0, cu0) - .25 * t2 * g.x7 * s2, no = node + 1.5 * t2 * g.c * s2, inc = s.i + 1.5 * t2 * g.c * g.si * k2, R = r * RE;
    return [R * (-sin(no) * cos(inc) * sin(su) + cos(no) * cos(su)), R * (cos(no) * cos(inc) * sin(su) + sin(no) * cos(su)), R * sin(inc) * sin(su)];
  }
  function parse(txt) {
    const L = txt.split(/\r?\n/), out = [], seen = new Set();
    const sum = l => [...l.slice(0, 68)].reduce((a, c) => a + (c === '-' ? 1 : +c || 0), 0) % 10;
    for (let i = 0; i + 2 < L.length; i++) {
      const [n, a, b] = [L[i], L[i + 1], L[i + 2]]; if (!a.startsWith('1 ') || !b.startsWith('2 ')) continue;
      if (sum(a) !== +a[68] || sum(b) !== +b[68]) continue; // damaged line
      const id = a.slice(2, 7).trim(), yy = +a.slice(18, 20), exp = x => +(x[0] + '.' + x.slice(1, 6).trim()) * 10 ** +x.slice(6);
      const s = { id, name: n.replace(/^0 /, '').trim(), epoch: Date.UTC(yy < 57 ? 2000 + yy : 1900 + yy, 0, 1) + (+a.slice(20, 32) - 1) * 864e5, b: +(a[53] === '-' ? -1 : 1) * abs(exp(' ' + a.slice(54, 61))),
        i: +b.slice(8, 16) * D, o: +b.slice(17, 25) * D, e: +('.' + b.slice(26, 33)), w: +b.slice(34, 42) * D, m: +b.slice(43, 51) * D, n0: +b.slice(52, 63) * TAU / 1440 };
      if (seen.has(id) || !(s.n0 > TAU / 225) || !Number.isFinite(s.b + s.e + s.i)) continue; // SGP4 here covers orbits under 225 minutes
      seen.add(id); out.push(s);
    }
    return out;
  }
  // Seen from the ground: H is Astro.dateMatrix for this time and place, sun the Sun's horizontal unit vector (optional)
  function look(s, ms, lat, H, sun) {
    const p = propagate(s, (ms - s.epoch) / 6e4); if (!p) return null;
    const v = Astro.mul(H, p), f = lat * D, N = 6378.137 / sqrt(1 - .00669438 * sin(f) ** 2), z = N * (1 - .00669438) * sin(f), x = N * cos(f);
    const t = [v[0] - (cos(f) * z - sin(f) * x), v[1], v[2] - (sin(f) * z + cos(f) * x)], km = hypot(...t), out = { h: t.map(q => q / km), km, up: hypot(...p) - 6371 };
    if (sun) { const d = Astro.dot(v, sun); out.lit = d > 0 || hypot(...v.map((q, i) => q - d * sun[i])) > 6371; }
    return out;
  }
  // Next times it can be seen by eye: above 10 degrees, in sunlight, with a dark sky
  function passes(s, from, lat, lon, planets, hours = 72, count = 1) {
    const out = []; let cur = null;
    for (let t = from; t < from + hours * 36e5 && out.length < count; t += 2e4) {
      const H = Astro.dateMatrix(t, lat, lon); let l = look(s, t, lat, H); if (!l) break;
      let ok = l.h[2] > .1736; if (ok) { const sun = Astro.sun(t, lat, lon, planets); ok = sun[2] < -.1045 && look(s, t, lat, H, sun).lit; }
      if (ok) { cur ??= { start: t, from: l.h, top: l.h, best: t }; cur.end = t; cur.to = l.h; if (l.h[2] > cur.top[2]) { cur.top = l.h; cur.best = t; } }
      else { if (cur && cur.end - cur.start >= 4e4) out.push(cur); cur = null; if (l.h[2] < -.35) t += 12e4; }
    }
    return out;
  }
  return { parse, propagate, look, passes };
})();
