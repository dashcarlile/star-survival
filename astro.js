// Sky positions. Pure math, no network. Horizontal vectors are [north, east, up].
globalThis.Astro = (() => {
  const D = Math.PI / 180, { sin, cos, atan2, asin, sqrt, hypot } = Math;
  const jd = ms => ms / 86400000 + 2440587.5;
  const cent = ms => (jd(ms) + 69 / 86400 - 2451545) / 36525; // Julian centuries, dynamical time
  const vec = (ra, dec) => [cos(dec * D) * cos(ra * D), cos(dec * D) * sin(ra * D), sin(dec * D)];
  const mul = (m, v) => [m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2], m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2], m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2]];
  const cols = f => { const a = f([1, 0, 0]), b = f([0, 1, 0]), c = f([0, 0, 1]); return [0, 1, 2].map(i => [a[i], b[i], c[i]]); };
  const ecl2eq = (v, eps) => [v[0], v[1] * cos(eps) - v[2] * sin(eps), v[1] * sin(eps) + v[2] * cos(eps)];
  const E0 = 23.43928 * D;

  // Equator of date -> horizon
  function dateMatrix(ms, lat, lon) {
    const d = jd(ms) - 2451545, T = d / 36525;
    const th = (280.46061837 + 360.98564736629 * d + 0.000387933 * T * T + lon) % 360 * D, p = lat * D;
    return cols(v => {
      const c = v[0] * cos(th) + v[1] * sin(th), s = v[0] * sin(th) - v[1] * cos(th);
      return [cos(p) * v[2] - sin(p) * c, -s, sin(p) * v[2] + cos(p) * c];
    });
  }
  // J2000 -> horizon, including precession
  function skyMatrix(ms, lat, lon) {
    const T = cent(ms), S = D / 3600, H = dateMatrix(ms, lat, lon);
    const ze = (2306.2181 * T + 0.30188 * T * T) * S, z = (2306.2181 * T + 1.09468 * T * T) * S, t = (2004.3109 * T - 0.42665 * T * T) * S;
    return cols(v => {
      const A = v[1] * cos(ze) + v[0] * sin(ze), q = v[0] * cos(ze) - v[1] * sin(ze);
      const B = cos(t) * q - sin(t) * v[2], C = sin(t) * q + cos(t) * v[2];
      return mul(H, [B * cos(z) - A * sin(z), A * cos(z) + B * sin(z), C]);
    });
  }
  // Heliocentric J2000 ecliptic position (AU) from mean elements
  function helio(p, T) {
    const [a, e, i, L, W, N] = p.el.map(([v, d]) => v + d * T);
    const M = (((L - W) % 360 + 540) % 360 - 180) * D; let E = M + e * sin(M);
    for (let k = 0; k < 8; k++) E -= (E - e * sin(E) - M) / (1 - e * cos(E));
    const x = a * (cos(E) - e), y = a * sqrt(1 - e * e) * sin(E), w = (W - N) * D, n = N * D, c = i * D;
    return [(cos(w) * cos(n) - sin(w) * sin(n) * cos(c)) * x + (-sin(w) * cos(n) - cos(w) * sin(n) * cos(c)) * y,
      (cos(w) * sin(n) + sin(w) * cos(n) * cos(c)) * x + (-sin(w) * sin(n) + cos(w) * cos(n) * cos(c)) * y,
      sin(w) * sin(c) * x + cos(w) * sin(c) * y];
  }
  const ML = [[0,0,1,0,6288774,-20905355],[2,0,-1,0,1274027,-3699111],[2,0,0,0,658314,-2955968],[0,0,2,0,213618,-569925],[0,1,0,0,-185116,48888],[0,0,0,2,-114332,-3149],[2,0,-2,0,58793,246158],[2,-1,-1,0,57066,-152138],[2,0,1,0,53322,-170733],[2,-1,0,0,45758,-204586],[0,1,-1,0,-40923,-129620],[1,0,0,0,-34720,108743],[0,1,1,0,-30383,104755],[2,0,0,-2,15327,10321],[0,0,1,2,-12528,0],[0,0,1,-2,10980,79661],[4,0,-1,0,10675,-34782],[0,0,3,0,10034,-23210],[4,0,-2,0,8548,-21636],[2,1,-1,0,-7888,24208],[2,1,0,0,-6766,30824]];
  const MB = [[0,0,0,1,5128122],[0,0,1,1,280602],[0,0,1,-1,277693],[2,0,0,-1,173237],[2,0,-1,1,55413],[2,0,-1,-1,46271],[2,0,0,1,32573],[0,0,2,1,17198],[2,0,1,-1,9266],[0,0,2,-1,8822],[2,-1,0,-1,8216]];
  function moonEcl(T) { // ecliptic of date: longitude, latitude (deg), distance (km)
    const A = [297.8501921 + 445267.1114034 * T, 357.5291092 + 35999.0502909 * T, 134.9633964 + 477198.8675055 * T, 93.272095 + 483202.0175233 * T];
    const arg = t => (t[0] * A[0] + t[1] * A[1] + t[2] * A[2] + t[3] * A[3]) % 360 * D;
    let l = 218.3164477 + 481267.88123421 * T, b = 0, d = 385000.56;
    for (const t of ML) { l += t[4] * 1e-6 * sin(arg(t)); d += t[5] * 1e-3 * cos(arg(t)); }
    for (const t of MB) b += t[4] * 1e-6 * sin(arg(t));
    return [l, b, d];
  }
  const unit = v => { const n = hypot(...v); return v.map(x => x / n); };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const MAG = { mer: [-0.42, .038], ven: [-4.40, .0009], mar: [-1.52, .016], jup: [-9.40, .005], sat: [-8.88, 0], ura: [-7.19, 0], nep: [-6.87, 0] };

  const sun = (ms, lat, lon, planets) => unit(mul(skyMatrix(ms, lat, lon), ecl2eq(helio(planets.ter, cent(ms)).map(x => -x), E0)));
  // Sun, Moon and planets as {id, h: horizontal unit vector, ...}
  function bodies(ms, lat, lon, planets) {
    const T = cent(ms), sky = skyMatrix(ms, lat, lon), out = {}, earth = helio(planets.ter, T);
    const R = hypot(...earth);
    out.sun = { h: unit(mul(sky, ecl2eq(earth.map(x => -x), E0))), mag: -26.7, au: R };
    for (const id in MAG) {
      let v, dist = 0;
      for (let k = 0; k < 2; k++) { v = helio(planets[id], T - dist * 0.0057755 / 36525); dist = hypot(...v.map((x, i) => x - earth[i])); } // light travel time
      const g = v.map((x, i) => x - earth[i]), r = hypot(...v);
      const ph = Math.acos(Math.max(-1, Math.min(1, (r * r + dist * dist - R * R) / (2 * r * dist)))) / D;
      out[id] = { h: unit(mul(sky, ecl2eq(g, E0))), mag: MAG[id][0] + 5 * Math.log10(r * dist) + MAG[id][1] * ph, au: dist };
    }
    const [l, b, km] = moonEcl(T), eps = (23.439291 - 0.0130042 * T) * D;
    const m = mul(dateMatrix(ms, lat, lon), ecl2eq(vec(l, b), eps)).map(x => x * km);
    m[2] -= 6371; // seen from the surface, not Earth's centre
    const h = unit(m);
    const sunL = atan2(-earth[1], -earth[0]) / D + 1.39697 * T;
    out.moon = { h, mag: -12, km: hypot(...m), lit: (1 - dot(h, out.sun.h)) / 2, age: ((l - sunL) % 360 + 360) % 360 };
    return out;
  }
  const altaz = h => [asin(Math.max(-1, Math.min(1, h[2]))) / D, (atan2(h[1], h[0]) / D + 360) % 360];
  // Next rise and set within 25 h (the Moon can skip a day). altAt(ms) gives degrees.
  function riseSet(altAt, start, h0) {
    const step = 6e5, out = { rise: null, set: null }; let a = altAt(start) - h0; out.up = a > 0;
    for (let t = start + step; t <= start + 9e7; t += step) {
      const b = altAt(t) - h0;
      if ((a > 0) !== (b > 0)) { const at = t - step + step * a / (a - b); if (b > 0) out.rise ??= at; else out.set ??= at; }
      a = b;
    }
    return out;
  }
  // Plan for the night at hand: runs from one local solar noon to the next.
  function night(ms, lat, lon, planets) {
    const solar = ((ms / 36e5 + lon / 15) % 24 + 24) % 24, up = t => altaz(bodies(t, lat, lon, planets).sun.h)[0];
    let start = ms - ((solar + 12) % 24) * 36e5; if (solar < 12 && up(ms) > -.833) start += 864e5; // morning: look ahead to tonight
    const S = Array.from({ length: 145 }, (_, i) => { const t = start + i * 6e5; return { t, b: bodies(t, lat, lon, planets) }; });
    const cross = (h0, down) => { for (let i = 1; i < 145; i++) { const a = altaz(S[i - 1].b.sun.h)[0] - h0, b = altaz(S[i].b.sun.h)[0] - h0; if (down ? a > 0 && b <= 0 : a <= 0 && b > 0) return S[i - 1].t + 6e5 * a / (a - b); } return null; };
    const out = { sunset: cross(-.833, true), dark: cross(-12, true), light: cross(-12, false), sunrise: cross(-.833, false), planets: [], moonUp: null };
    const noon = altaz(S[72].b.sun.h)[0]; out.sunNever = altaz(S[0].b.sun.h)[0] < -.833; out.sunAlways = noon > -.833;
    for (const id of ['moon', ...Object.keys(MAG)]) {
      const m = S[72].b[id].mag, need = id === 'moon' ? -.833 : m < 1.5 ? -6 : -12, low = id === 'moon' ? 0 : 8;
      const seen = S.filter(s => altaz(s.b.sun.h)[0] < need && altaz(s.b[id].h)[0] > low);
      const best = seen.reduce((q, s) => !q || s.b[id].h[2] > q.b[id].h[2] ? s : q, null);
      out.planets.push({ id, mag: m, from: seen[0]?.t, to: seen.at(-1)?.t, best: best?.t, at: best && altaz(best.b[id].h), sunGap: Math.acos(dot(S[72].b[id].h, S[72].b.sun.h)) / D });
    }
    return out;
  }
  return { D, vec, night, dateMatrix, sun, mul, dot, unit, skyMatrix, bodies, altaz, riseSet };
})();
