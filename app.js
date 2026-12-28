(() => {
  const $ = id => document.getElementById(id), { D, vec, mul, dot, altaz } = Astro, { sin, cos, tan, PI, hypot, min, max } = Math;
  const cv = $('sky'), g = cv.getContext('2d');
  const store = { get: k => { try { return JSON.parse(localStorage.getItem('star-survival.' + k)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('star-survival.' + k, JSON.stringify(v)); } catch {} } };

  // First run: a rough guess from the clock's time zone until the user sets a location.
  const y = new Date().getFullYear();
  const guess = { lat: 40, lon: -Math.max(new Date(y, 0, 1).getTimezoneOffset(), new Date(y, 6, 1).getTimezoneOffset()) / 4, rough: true };
  let place = store.get('place') || guess;
  const LAYERS = {
    deep: ['Deep space', 'Galaxies, nebulae and star clusters'],
    sat: ['Satellites', 'The Space Station and about 150 of the brightest, live'],
    air: ['Atmosphere', 'Realistic sky: daylight and twilight hide the stars'],
    coord: ['Sky coordinates', "The celestial sphere's own grid, and the Sun's yearly path"],
    grid: ['Direction and height', 'Compass bearing and degrees above the horizon'],
    lines: ['Constellation lines'], cons: ['Constellation names'], stars: ['Star names'], mw: ['Milky Way']
  };
  const saved = store.get('show'); if (saved && saved.v !== 2) delete saved.air; // older saves pick up the current default
  const show = { lines: true, cons: true, stars: true, mw: true, deep: false, sat: false, air: false, coord: false, grid: false, ...saved, v: 2 };

  let offset = null;              // ms the user has moved away from now; null = live
  const time = () => Date.now() + (offset || 0);
  const view = { az: 180, alt: 24, fov: 80 };
  let W = 0, H = 0, S = 1, M, B, sel = null, F, dirty = false;

  // ---- catalogue ----
  const conName = Object.fromEntries(SKY.cons.map(c => [c[0], c[1]]));
  const BODY = { sun: 'Sun', moon: 'Moon', mer: 'Mercury', ven: 'Venus', mar: 'Mars', jup: 'Jupiter', sat: 'Saturn', ura: 'Uranus', nep: 'Neptune' };
  const TINT = { sun: '#ffe49a', moon: '#f3efe2', mer: '#d8c7ae', ven: '#fff3cf', mar: '#ff9166', jup: '#f3d5a8', sat: '#ecd38e', ura: '#a9dfe0', nep: '#8fb1f2' };
  const DEEP = { snr: 'Supernova remnant', gc: 'Globular star cluster', oc: 'Open star cluster', sfr: 'Nebula, star-forming region', pos: 'Star group', pn: 'Planetary nebula', s: 'Spiral galaxy', e: 'Elliptical galaxy', rn: 'Reflection nebula', i: 'Irregular galaxy' };
  const tint = bv => bv < 0 ? '#b9ccff' : bv < .3 ? '#dbe5ff' : bv < .6 ? '#fbf8f2' : bv < 1 ? '#ffecc9' : bv < 1.4 ? '#ffd29c' : '#ffb37c';
  const stars = SKY.stars.map(s => ({ kind: 'star', v: vec(s[0], s[1]), mag: s[2], color: tint(s[3]), name: s[4], label: s[4] || (s[5] ? `${s[5]} ${conName[s[6]] || s[6]}` : `Star in ${conName[s[6]] || 'unnamed region'}`), con: s[6] }));
  const cons = SKY.cons.map(c => ({ kind: 'con', label: c[1], en: c[2], rank: c[3], v: vec(c[4], c[5]) }));
  const deep = SKY.messier.map(m => ({ kind: 'deep', label: m[1] || m[0], code: m[0], type: m[2], mag: m[3], v: vec(m[4], m[5]), dim: m[6], size: (m[6].match(/[\d.]+/g) || [5]).map(Number) }));
  const lines = SKY.lines.flatMap(l => l[1].map(p => p.map(q => vec(...q))));
  const mw = SKY.mw.map(m => ({ v: vec(m[0], m[1]), n: m[2] }));
  const bodies = Object.keys(BODY).map(id => ({ kind: 'body', id, label: BODY[id] }));
  const all = [...bodies, ...stars.filter(s => s.name), ...cons, ...deep];
  // Reference circles on the celestial sphere (J2000, the same frame the star catalogue uses)
  const arc = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  const ring = dec => arc(120, k => vec(k * 360, dec));
  const hours = arc(11, k => Math.round(k * 11)).map(h => arc(32, k => vec(h * 30, -80 + 160 * k)));
  const decs = [-60, -30, 30, 60].map(ring), equator = ring(0);
  const eclip = arc(120, k => { const l = k * 2 * PI, e = 23.4393 * D; return [cos(l), sin(l) * cos(e), sin(l) * sin(e)]; });
  const horiz = o => o.kind === 'body' ? B[o.id].h : o.kind === 'sat' ? satLook(o)?.h || [0, 0, -1] : mul(M, o.v);

  // ---- satellites ----
  const SATNAME = { 25544: 'Space Station (ISS)', 48274: 'Tiangong space station' };
  let sats = [], satAt = 0, satTry = 0, satErr = '', satBusy = false, follow = false;
  const satLook = o => Sats.look(o.s, time(), place.lat, Astro.dateMatrix(time(), place.lat, place.lon), B.sun.h);
  const satTitle = n => n.replace(/\s*\(.*\)$/, '');
  function satLoad(txt, at) {
    const l = Sats.parse(txt); if (l.length < 20) return false;
    const keep = sel?.kind === 'sat' && sel.s.id;
    sats = l.map(s => ({ kind: 'sat', s, main: !!SATNAME[s.id], junk: / (R\/B|DEB)/.test(s.name) || /CENTAUR|AGENA/.test(s.name), label: SATNAME[s.id] || satTitle(s.name), en: s.name })); satAt = at;
    if (keep) sel = sats.find(o => o.s.id === keep) || null;
    return true;
  }
  // CelesTrak asks apps not to fetch the same list more than once every 2 hours; this waits 6.
  async function satUpdate() {
    if (!show.sat || satBusy || Date.now() - satAt < 216e5 || Date.now() - satTry < 6e5) return satNote();
    satBusy = true; satTry = Date.now(); satErr = ''; satNote();
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 20000);
    try {
      const r = await fetch('https://celestrak.org/NORAD/elements/gp.php?GROUP=visual&FORMAT=tle', { signal: stop.signal, referrerPolicy: 'no-referrer', credentials: 'omit' });
      const txt = await r.text(); if (!r.ok || !satLoad(txt, Date.now())) throw Error('bad data');
      store.set('sats', { at: satAt, txt });
    } catch { satErr = navigator.onLine === false ? 'No internet.' : "Couldn't reach the orbit data."; }
    clearTimeout(timer); satBusy = false; satNote(); details(); draw();
  }
  function satNote() {
    const n = $('sat-note'), age = (Date.now() - satAt) / 864e5; n.hidden = !show.sat;
    n.textContent = satBusy ? 'Getting the latest satellite orbits…' : !sats.length ? `${satErr} Satellites need internet once to get started.`.trim()
      : `${satErr ? satErr + ' ' : ''}Satellite orbits saved ${age < 1 / 24 ? 'just now' : age < 1 ? `${Math.round(age * 24)} hours ago` : `${Math.round(age)} days ago`}.${age > 7 ? ' Positions may be off until you go online.' : ' They work offline for about a week.'}`;
  }
  // Orbits can't be trusted far from the date they were measured
  const satOk = o => Math.abs(time() - o.s.epoch) < 14 * 864e5;
  { const c = store.get('sats'); if (c?.txt) satLoad(c.txt, c.at); }

  // ---- projection (stereographic: keeps constellation shapes true) ----
  function frame() {
    const a = view.az * D, h = view.alt * D;
    F = { c: [cos(h) * cos(a), cos(h) * sin(a), sin(h)], r: [-sin(a), cos(a), 0], u: [-sin(h) * cos(a), -sin(h) * sin(a), cos(h)] };
    S = max(W, H) / (4 * tan(view.fov * D / 4));
  }
  function pt(h) {
    const c = dot(h, F.c); if (c < -.5) return null;
    const k = 2 * S / (1 + c); return [W / 2 + k * dot(h, F.r), H / 2 - k * dot(h, F.u)];
  }
  const on = (p, m = 20) => p && p[0] > -m && p[1] > -m && p[0] < W + m && p[1] < H + m;
  function unproject(x, y) {
    const a = (x - W / 2) / (2 * S), b = (H / 2 - y) / (2 * S), q = a * a + b * b, n = 1 + q;
    return [0, 1, 2].map(i => (F.c[i] * (1 - q) + 2 * a * F.r[i] + 2 * b * F.u[i]) / n);
  }

  function compute() { const t = time(); M = Astro.skyMatrix(t, place.lat, place.lon); B = Astro.bodies(t, place.lat, place.lon, SKY.planets); }
  function draw() { if (!dirty) { dirty = true; requestAnimationFrame(() => { dirty = false; paint(); }); } }

  const puff = document.createElement('canvas'); puff.width = puff.height = 64;
  { const p = puff.getContext('2d'), r = p.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#aebbd8ff'); r.addColorStop(.5, '#aebbd866'); r.addColorStop(1, '#aebbd800'); p.fillStyle = r; p.fillRect(0, 0, 64, 64); }

  // ---- atmosphere ----
  const ease = (a, b, x) => { const k = min(1, max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
  const airCv = document.createElement('canvas'), ag = airCv.getContext('2d');
  function air(s, k) { // s = Sun height in degrees, k = strength (1 = realistic, less = a tint behind the stars); painted small, then scaled up smoothly
    const w = 64, h = max(8, Math.round(64 * H / W)); if (airCv.width !== w || airCv.height !== h) { airCv.width = w; airCv.height = h; }
    const im = ag.createImageData(w, h), day = ease(-9, 8, s), glow = ease(-17, -3, s) * (1 - ease(2, 14, s) * .85), sun = B.sun.h, sl = hypot(sun[0], sun[1]) || 1;
    for (let j = 0, o = 0; j < h; j++) for (let i = 0; i < w; i++, o += 4) {
      const v = unproject((i + .5) * W / w, (j + .5) * H / h), a = max(0, v[2]), low = Math.exp(-a * 3.2), vl = hypot(v[0], v[1]) || 1;
      const side = (1 + (v[0] * sun[0] + v[1] * sun[1]) / (vl * sl)) / 2, warm = min(1, glow * side * side * Math.exp(-a * 5.5)), halo = day * Math.max(0, dot(v, sun)) ** 24 * .45;
      const N = [12 + 7 * low, 19 + 9 * low, 33 + 11 * low], Y = [52 + 96 * low, 108 + 78 * low, 178 + 40 * low], G = [232, 138, 78];
      for (let c = 0; c < 3; c++) { let x = N[c] + (Y[c] - N[c]) * day; x += (G[c] - x) * warm * .85; x += (255 - x) * halo; im.data[o + c] = N[c] + (x - N[c]) * k; }
      im.data[o + 3] = 255;
    }
    ag.putImageData(im, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(airCv, 0, 0, W, H);
  }
  // Faintest star the eye can see for a given Sun height
  const eyeLimit = s => { const T = [[-18, 6.5], [-12, 4.6], [-8, 2.6], [-5, .5], [-2, -2.2], [0, -3.8], [90, -4.4]]; if (s <= -18) return 6.5; const i = T.findIndex(q => s <= q[0]), a = T[i - 1], b = T[i]; return a[1] + (b[1] - a[1]) * (s - a[0]) / (b[0] - a[0]); };
  // Extra dimming (magnitudes) from looking through more air near the horizon
  const haze = up => up <= 0 ? 0 : .22 * (1 / (up + .025 * Math.exp(-11 * up)) - 1);

  let boxes = [], picks = [], halo = false, redOn = false;
  function text(s, x, y, color, size, force) {
    g.font = `${size}px "Segoe UI",Roboto,system-ui,sans-serif`;
    const w = g.measureText(s).width, b = [x - w / 2 - 3, y - size, x + w / 2 + 3, y + 4];
    if (!force && boxes.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) return;
    boxes.push(b); if (halo) { g.strokeStyle = '#0c1321b8'; g.lineWidth = 3; g.lineJoin = 'round'; g.strokeText(s, x, y); } g.fillStyle = color; g.fillText(s, x, y);
  }
  function curve(points) {
    let pen = false; g.beginPath();
    for (const h of points) { const p = pt(h); if (!p) { pen = false; continue; } pen ? g.lineTo(...p) : g.moveTo(...p); pen = true; }
    g.stroke();
  }

  function paint() {
    frame(); boxes = []; picks = [];
    g.fillStyle = '#0c1321'; g.fillRect(0, 0, W, H); g.textAlign = 'center';
    const zoom = 80 / view.fov, labels = [], sunUp = altaz(B.sun.h)[0], eye = show.air ? eyeLimit(sunUp) : 9;
    const dark = show.air ? ease(3, 14, -sunUp) : 1; // 1 = night, 0 = daylight: fades the drawn-on layers
    const lit = show.air && !redOn; // red light keeps the stars realistic but never paints a bright sky
    if (lit) air(sunUp, 1); else if (!redOn && sunUp > -17) air(sunUp, .34); halo = lit && sunUp > -14;

    if (show.mw && dark > .02) {
      g.globalCompositeOperation = 'lighter';
      for (const m of mw) { const h = mul(M, m.v), p = pt(h); if (!p) continue; const r = 5.2 * D * S / ((1 + dot(h, F.c)) / 2) * .5; if (!on(p, r)) continue; g.globalAlpha = (.028 + .022 * m.n) * dark; g.drawImage(puff, p[0] - r, p[1] - r, 2 * r, 2 * r); }
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    }
    if (show.grid) {
      g.strokeStyle = '#33415c'; g.lineWidth = 1;
      for (let a = 30; a < 90; a += 30) curve(Array.from({ length: 121 }, (_, i) => { const z = i * 3 * D; return [cos(a * D) * cos(z), cos(a * D) * sin(z), sin(a * D)]; }));
      for (let z = 0; z < 360; z += 45) curve(Array.from({ length: 31 }, (_, i) => { const a = i * 3 * D; return [cos(a) * cos(z * D), cos(a) * sin(z * D), sin(a)]; }));
    }
    if (show.grid) {
      const z0 = Math.round(view.az / 45) * 45 * D;
      for (const a of [30, 60]) { const p = pt([cos(a * D) * cos(z0), cos(a * D) * sin(z0), sin(a * D)]); if (on(p, 0)) labels.push([a + '° up', p[0], p[1] - 5, '#a8b3c9', 12]); }
    }
    if (show.coord) {
      const put = (v, s, col) => { const h = mul(M, v), p = pt(h); if (h[2] > 0 && on(p, -10)) labels.push([s, p[0], p[1] - 5, col, 12]); };
      g.lineWidth = 1; g.strokeStyle = '#3f6f78'; for (const c of [...hours, ...decs]) curve(c.map(v => mul(M, v)));
      g.lineWidth = 1.8; g.strokeStyle = '#62aab5'; curve(equator.map(v => mul(M, v)));
      g.strokeStyle = '#c99a4a'; g.setLineDash([7, 6]); curve(eclip.map(v => mul(M, v))); g.setLineDash([]);
      const c = equatorial(F.c), near = Math.round(c[0] / 30) * 30;
      for (let r = 0; r < 24; r += 2) put(vec(r * 15, 0), r + 'h', '#8fcbd4');
      for (const d of [-60, -30, 30, 60]) put(vec(near, d), (d > 0 ? '+' : '−') + Math.abs(d) + '°', '#8fcbd4');
      put(vec(near + 15, 0), 'Celestial equator', '#8fcbd4');
      const e = eclip.slice(1).reduce((q, v) => dot(mul(M, v), F.c) > dot(mul(M, q), F.c) ? v : q); put(e, "Sun's path", '#e2b463');
    }
    g.globalAlpha = .25 + .75 * dark;
    if (show.lines) { g.strokeStyle = '#5b7097'; g.lineWidth = 1; for (const l of lines) curve(l.map(v => mul(M, v))); }
    g.globalAlpha = 1;

    const limit = min(6.5, 5.3 + 1.6 * Math.log2(max(zoom, .5))), nameLimit = 1.6 + 1.7 * Math.log2(max(zoom, .5));
    for (const s of stars) {
      if (s.mag > limit) break; // sorted brightest first
      const h = mul(M, s.v), p = pt(h); if (!on(p)) continue;
      const dim = show.air ? haze(h[2]) : 0; if (s.mag + dim > eye && s !== sel) continue;
      const r = max(.7, (5.9 - s.mag - dim) * .68 * min(1.7, zoom ** .3));
      g.globalAlpha = min(1, max(.35, 1.25 - (s.mag + dim) * .16)); g.fillStyle = s.color; g.beginPath(); g.arc(p[0], p[1], r, 0, 2 * PI); g.fill();
      picks.push([p, s, r]);
      if (show.stars && s.name && s.mag < nameLimit) labels.push([s.name, p[0], p[1] + r + 14, '#d5d0c4', 13]);
    }
    g.globalAlpha = 1;
    if (show.deep) for (const o of deep) {
      const p = pt(horiz(o)); if (!on(p, 80) || (dark < .5 && o !== sel)) continue;
      const r = deepMark(o, p); picks.push([p, o, r]);
      if (zoom > 1.6 || o.mag < 5) labels.push([zoom > 1.6 && o.label !== o.code ? `${o.label} (${o.code})` : o.label, p[0], p[1] + r + 14, DCOL[o.type] || '#8fc4b7', 12]);
    }
    for (const o of [...bodies].reverse()) {
      const b = B[o.id], p = pt(b.h); if (!on(p, 60)) continue;
      if ((o.id === 'ura' || o.id === 'nep') && zoom < 2 && sel !== o) continue;
      if (o.id !== 'sun' && o.id !== 'moon' && b.mag > eye && sel !== o) continue;
      const real = .26 * D * S, r = o.id === 'sun' || o.id === 'moon' ? max(11, real) : max(3, min(7, 4.6 - b.mag * .6));
      if (o.id === 'moon') moon(p, r, b); else {
        if (o.id === 'sun') { g.fillStyle = '#ffe49a33'; g.beginPath(); g.arc(...p, r * 1.7, 0, 2 * PI); g.fill(); }
        g.fillStyle = TINT[o.id]; g.beginPath(); g.arc(...p, r, 0, 2 * PI); g.fill();
        if (o.id === 'sat') { g.strokeStyle = TINT.sat; g.lineWidth = 1.4; g.beginPath(); g.ellipse(...p, r * 2, r * .6, -.35, 0, 2 * PI); g.stroke(); }
      }
      picks.push([p, o, r + 6]); labels.unshift([o.label, p[0], p[1] + r + 16, '#e2b463', 14]);
    }
    if (show.sat) paintSats(labels, zoom);
    ground(); compass();
    for (const l of labels) text(...l);
    if (show.cons && dark > .3) for (const c of cons) { if (c.rank > (zoom < 1.2 ? 2 : 3)) continue; const p = pt(horiz(c)); if (on(p, 0)) { text(c.label, p[0], p[1], '#94a7cc', 14); picks.push([p, c, 0]); } }

    if (sel) { const p = pt(horiz(sel)); if (on(p)) { g.strokeStyle = '#e2b463'; g.lineWidth = 2; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(...p, 20, i * PI / 2 + .3, (i + 1) * PI / 2 - .3); g.stroke(); } } }
  }
  function paintSats(labels, zoom) {
    const t = time(), H0 = Astro.dateMatrix(t, place.lat, place.lon);
    if (sel?.kind === 'sat' && satOk(sel)) { // path: 8 minutes behind to 12 ahead
      const line = []; for (let k = -24; k <= 36; k++) { const u = t + k * 2e4, l = Sats.look(sel.s, u, place.lat, Astro.dateMatrix(u, place.lat, place.lon)); if (l) line.push(l.h); }
      g.strokeStyle = '#7fd6a8'; g.lineWidth = 1.5; g.setLineDash([3, 5]); curve(line); g.setLineDash([]);
    }
    for (const o of sats) {
      if (!satOk(o)) continue; const l = Sats.look(o.s, t, place.lat, H0, B.sun.h); if (!l || (l.h[2] < 0 && o !== sel)) continue;
      const p = pt(l.h); if (!on(p)) continue; const r = o.main || o === sel ? 6 : 3.6, col = l.lit ? '#9ff0c4' : '#5d8f78';
      g.fillStyle = col; g.beginPath(); g.moveTo(p[0], p[1] - r); g.lineTo(p[0] + r, p[1]); g.lineTo(p[0], p[1] + r); g.lineTo(p[0] - r, p[1]); g.fill();
      picks.push([p, o, r + 5]); if (o.main || o === sel) labels.unshift([o.label, p[0], p[1] + r + 15, '#9ff0c4', 14]); else if (zoom > 1.6) labels.push([o.label, p[0], p[1] + r + 13, col, 12]);
    }
  }
  // Deep-space marks: colour and shape by type, drawn at true size once you zoom in
  const DCOL = { s: '#d9b3e6', e: '#d9b3e6', i: '#d9b3e6', gc: '#f0d08a', oc: '#a9c8ff', pos: '#a9c8ff', sfr: '#f29a9a', rn: '#9fd0f0', snr: '#f29a9a', pn: '#8fd9c4' };
  function deepMark(o, p) {
    const col = DCOL[o.type] || '#8fc4b7', true_ = o.size[0] / 120 * D * S, r = max(5, true_), k = max(.35, min(1, (o.size[1] || o.size[0]) / o.size[0]));
    if (r > 6) { g.globalAlpha = .3; const f = g.createRadialGradient(...p, 0, ...p, r); f.addColorStop(0, col); f.addColorStop(1, col + '00'); g.fillStyle = f; g.beginPath(); g.ellipse(...p, r, r * k, -.6, 0, 2 * PI); g.fill(); g.globalAlpha = 1; }
    g.strokeStyle = col; g.lineWidth = 1.4; g.beginPath();
    if (['s', 'e', 'i'].includes(o.type)) g.ellipse(...p, r, r * (r > 6 ? k : .5), -.6, 0, 2 * PI);
    else if (['sfr', 'rn', 'snr'].includes(o.type)) g.rect(p[0] - r, p[1] - r, 2 * r, 2 * r);
    else { if (o.type !== 'gc' && o.type !== 'pn') g.setLineDash([2.5, 2.5]); g.arc(...p, r, 0, 2 * PI); if (o.type === 'gc') { g.moveTo(p[0] - 5, p[1]); g.lineTo(p[0] + 5, p[1]); g.moveTo(p[0], p[1] - 5); g.lineTo(p[0], p[1] + 5); } }
    g.stroke(); g.setLineDash([]); return min(r, 60);
  }
  const equatorial = h => { const v = [0, 1, 2].map(i => M[0][i] * h[0] + M[1][i] * h[1] + M[2][i] * h[2]); return [(Math.atan2(v[1], v[0]) / D + 360) % 360, Math.asin(max(-1, min(1, v[2]))) / D]; };
  function moon(p, r, b) {
    // lit side faces the Sun along the great circle joining them
    const s = B.sun.h, k = dot(s, b.h), q = pt(Astro.unit(b.h.map((x, i) => x + .02 * (s[i] - k * x)))) || [p[0] + 1, p[1]];
    g.save(); g.translate(...p); g.rotate(Math.atan2(q[1] - p[1], q[0] - p[0]));
    g.fillStyle = '#39445a'; g.beginPath(); g.arc(0, 0, r, 0, 2 * PI); g.fill();
    const e = 1 - 2 * b.lit; g.fillStyle = TINT.moon; g.beginPath(); g.arc(0, 0, r, -PI / 2, PI / 2); g.ellipse(0, 0, r * Math.abs(e), r, 0, PI / 2, -PI / 2, e > 0); g.fill(); g.restore();
  }
  function ground() {
    // the horizon is a circle in this projection; objects under it stay faintly visible
    const a = view.alt; g.fillStyle = '#19170ff0'; g.strokeStyle = '#7d6a45'; g.lineWidth = 1.5; g.beginPath();
    if (Math.abs(a) < .2) { g.rect(-5, H / 2, W + 10, H); g.fill(); g.stroke(); return; }
    const cy = H / 2 - 2 * S / tan(a * D), r = 2 * S / Math.abs(sin(a * D));
    g.arc(W / 2, cy, r, 0, 2 * PI);
    if (a > 0) { g.rect(-5, -5, W + 10, H + 10); g.fill('evenodd'); g.beginPath(); g.arc(W / 2, cy, r, 0, 2 * PI); } else g.fill();
    g.stroke();
  }
  function compass() {
    ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].forEach((n, i) => { const z = i * 45 * D, p = pt([cos(z), sin(z), 0]); if (on(p)) text(n, p[0], p[1] + 22, i % 2 ? '#b3a17a' : '#e2b463', i % 2 ? 14 : 19, true); });
  }

  // ---- status and details ----
  const clock = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const DIR = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
  const dir = az => DIR[Math.round(az / 45) % 8];
  function phase(m) {
    const a = m.age, p = Math.round(m.lit * 100);
    const n = a < 7 || a > 353 ? 'New moon' : a < 83 ? 'Waxing crescent' : a < 97 ? 'First quarter' : a < 173 ? 'Waxing gibbous' : a < 187 ? 'Full moon' : a < 263 ? 'Waning gibbous' : a < 277 ? 'Last quarter' : 'Waning crescent';
    return `${n}, ${p}% lit`;
  }
  const deg = (x, p, n) => `${Math.abs(x).toFixed(2)}° ${x < 0 ? n : p}`;
  let locFrom = '';
  function status() {
    const t = time(), s = altaz(B.sun.h)[0];
    $('when').textContent = new Date(t).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
    $('cond').textContent = (s > -.8 ? (show.air ? 'Daytime. To see the stars, turn off Atmosphere in Layers' : "Daytime: the stars are up there, but too faint to see outside") : s > -6 ? 'Twilight: only the brightest show' : s > -18 ? 'Twilight: fainter stars hidden' : 'Fully dark') + (place.rough ? '. Location is a guess: set yours in Settings' : '');
    $('where').textContent = place.rough ? '' : `${deg(place.lat, 'N', 'S')}, ${deg(place.lon, 'E', 'W')}${locFrom === 'gps' ? ' (from this device)' : ''}`;
    $('cond').classList.toggle('day', s > -.8);
    $('now').setAttribute('aria-pressed', offset === null);
  }
  function details() {
    $('info').hidden = !sel; if (!sel) return;
    $('i-pass').hidden = sel.kind !== 'sat'; if (sel.kind === 'sat') return satDetails();
    const [alt, az] = altaz(horiz(sel)), t = time(), b = sel.kind === 'body' && B[sel.id], rows = [];
    $('i-name').textContent = sel.label;
    $('i-kind').textContent = b ? (sel.id === 'sun' ? 'Our star. Never look at it directly.' : sel.id === 'moon' ? phase(b) : 'Planet')
      : sel.kind === 'star' ? `Star in ${conName[sel.con] || 'the sky'}` : sel.kind === 'con' ? `Constellation${sel.en && sel.en !== sel.label ? `: ${sel.en}` : ''}` : `${DEEP[sel.type]} (${sel.code})`;
    rows.push(['Look', `${dir(az)} (${Math.round(az) % 360}°)`], ['Height', alt < 0 ? 'Below the horizon' : `${Math.round(alt)}° up`]);
    const h0 = sel.id === 'sun' || sel.id === 'moon' ? -.833 : -.567;
    const rs = Astro.riseSet(b ? u => altaz(Astro.bodies(u, place.lat, place.lon, SKY.planets)[sel.id].h)[0] : u => altaz(mul(Astro.skyMatrix(u, place.lat, place.lon), sel.v))[0], t, h0);
    if (!rs.rise && !rs.set) rows.push(['Rise/set', rs.up ? 'Up all day and night here' : 'Never rises here today']);
    else for (const [k, v] of [['Rises', rs.rise], ['Sets', rs.set]].filter(r => r[1]).sort((p, q) => p[1] - q[1])) rows.push([k, clock(v)]);
    if (sel.kind !== 'con' && !['sun', 'moon'].includes(sel.id)) { const m = b ? b.mag : sel.mag; rows.push(['Brightness', `${m.toFixed(1)} (${m < 1.5 ? 'very bright' : m < 3.5 ? 'easy to see' : m < 6 ? 'needs dark skies' : 'needs binoculars'})`]); }
    if (sel.kind === 'deep' && sel.dim) { const s = sel.size[0]; rows.push(['Size', s >= 25 ? `${(s / 31).toFixed(1)}× the Moon's width` : `${s} arcminutes (Moon is 31)`]); }
    if (show.coord) { const [r, d] = equatorial(horiz(sel)), m = Math.round(r * 4) % 1440; rows.push(['Coordinates', `${Math.floor(m / 60)}h ${m % 60}m, ${d < 0 ? '−' : '+'}${Math.abs(d).toFixed(1)}°`]); }
    fill($('i-facts'), rows);
  }
  let passKey = '', pass = null;
  const day = t => new Date(t).toDateString() === new Date(time()).toDateString() ? '' : new Date(t).toLocaleDateString([], { weekday: 'short' }) + ' ';
  function satDetails() {
    const l = satOk(sel) && satLook(sel), rows = []; $('i-name').textContent = sel.label;
    $('i-kind').textContent = sel.main ? 'Space station, people on board' : sel.junk ? 'Spent rocket part in orbit' : 'Satellite';
    if (!l) { $('i-pass').hidden = true; return fill($('i-facts'), [['Position', "The saved orbit doesn't cover this date"]]); }
    const [alt, az] = altaz(l.h), dark = altaz(B.sun.h)[0] < -6;
    rows.push(['Look', `${dir(az)} (${Math.round(az) % 360}°)`], ['Height', alt < 0 ? 'Below the horizon' : `${Math.round(alt)}° up`], ['Distance', `${Math.round(l.km).toLocaleString()} km`], ['Orbiting', `${Math.round(l.up).toLocaleString()} km above Earth`],
      ['Right now', alt < 0 ? 'Out of view' : !l.lit ? "In Earth's shadow" : !dark ? 'Sky is too bright to see it' : alt < 10 ? 'Very low, hard to see' : 'Visible: watch it move']);
    const key = [sel.s.id, sel.s.epoch, place.lat, place.lon].join(), t = time(); // passes are worked out once, then reused until over
    if (key !== passKey || t < passFrom || (pass ? t > pass.end : t > passFrom + 36e5)) { passKey = key; passFrom = t; pass = Sats.passes(sel.s, t, place.lat, place.lon, SKY.planets)[0] || null; }
    rows.push(['Next visible', pass ? `${day(pass.start)}${clock(pass.start)} to ${clock(pass.end)}` : 'Not in the next 3 days']);
    if (pass) rows.push(['Path', `${dir(altaz(pass.from)[1])} to ${dir(altaz(pass.to)[1])}, ${Math.round(altaz(pass.top)[0])}° at its highest`]);
    $('i-pass').hidden = !pass; fill($('i-facts'), rows);
  }
  let passFrom = 0;
  function fill(dl, rows) { dl.replaceChildren(...rows.flatMap(([k, v]) => { const a = document.createElement('dt'), c = document.createElement('dd'); a.textContent = k; c.textContent = v; return [a, c]; })); }
  const refresh = () => { compute(); status(); details(); draw(); };

  // ---- looking around ----
  const clampView = () => { view.az = (view.az % 360 + 360) % 360; view.alt = max(-89, min(89.9, view.alt)); view.fov = max(5, min(150, view.fov)); };
  let fly = 0;
  function lookAt(h, fov = view.fov) {
    follow = false;
    let [alt, az] = altaz(h); const from = { ...view }, dz = ((az - from.az + 540) % 360) - 180, t0 = performance.now(), id = ++fly, track = sel?.kind === 'sat' && time_ok();
    const ms = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 500;
    const step = t => { if (id !== fly) return; const k = ms ? min(1, max(0, (t - t0) / ms)) : 1, e = k * k * (3 - 2 * k); view.az = from.az + dz * e; view.alt = from.alt + (alt - from.alt) * e; view.fov = from.fov + (fov - from.fov) * e; clampView(); draw(); if (k < 1) requestAnimationFrame(step); else if (track) { follow = true; tick(); } };
    requestAnimationFrame(step);
  }
  const time_ok = () => satOk(sel);
  function tick() { // keeps satellites moving, and the chosen one centred until you drag away
    if (!show.sat || document.hidden || !sats.length) return;
    if (follow && sel?.kind === 'sat') { const l = satLook(sel); if (l) { [view.alt, view.az] = altaz(l.h); clampView(); } }
    draw();
  }
  setInterval(tick, 200); setInterval(() => { if (sel?.kind === 'sat' && !document.hidden) details(); }, 1000);
  function select(o, go) { sel = o; if (o) { plan(false); layers(false); } details(); draw(); if (o && go) lookAt(horiz(o), min(view.fov, 60)); }

  const ptr = new Map(); let moved = 0, pinch = 0;
  const pan = (dx, dy) => { const k = view.fov / max(W, H); view.az -= dx * k / max(.25, cos(view.alt * D)); view.alt += dy * k; clampView(); draw(); };
  cv.addEventListener('pointerdown', e => { fly++; follow = false; cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size === 1) moved = 0; else { moved = 99; pinch = 0; } $('hits').hidden = true; });
  cv.addEventListener('pointermove', e => {
    const o = ptr.get(e.pointerId); if (!o) return; const dx = e.clientX - o[0], dy = e.clientY - o[1]; ptr.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptr.size === 1) { moved += hypot(dx, dy); if (moved > 5) pan(dx, dy); }
    else if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = hypot(a[0] - b[0], a[1] - b[1]); if (pinch && d) { view.fov *= pinch / d; clampView(); draw(); } pinch = d; }
  });
  const lift = e => { if (!ptr.delete(e.pointerId)) return; pinch = 0; if (e.type === 'pointerup' && moved <= 5) tap(e.clientX, e.clientY); };
  cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift);
  cv.addEventListener('wheel', e => { e.preventDefault(); fly++; view.fov *= Math.exp(e.deltaY * .001); clampView(); draw(); }, { passive: false });
  cv.addEventListener('keydown', e => {
    const s = 40, k = { ArrowLeft: [s, 0], ArrowRight: [-s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] }[e.key];
    if (k) { follow = false; pan(...k); } else if (e.key === '+' || e.key === '=') { view.fov /= 1.2; clampView(); draw(); } else if (e.key === '-') { view.fov *= 1.2; clampView(); draw(); } else if (e.key === 'Escape') select(null); else return; e.preventDefault();
  });
  function tap(x, y) {
    let best = null, score = 26;
    for (const [p, o, r] of picks) { const d = hypot(p[0] - x, p[1] - y) - min(r, 14) * 1.5 + (o.kind === 'con' ? 4 : 0); if (d < score) { score = d; best = o; } }
    select(best);
  }

  // ---- search ----
  const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const index = all.map(o => ({ o, keys: [o.label, o.en, o.code].filter(Boolean).map(norm) }));
  const kindName = o => o.id === 'sun' ? 'Star' : o.id === 'moon' ? 'Moon' : { body: 'Planet', star: 'Star', con: 'Constellation', deep: 'Deep sky', sat: 'Satellite' }[o.kind];
  function find() {
    const q = norm($('q').value.trim()), box = $('hits'); box.replaceChildren(); box.hidden = !q; if (!q) return [];
    const more = show.sat ? sats.map(o => ({ o, keys: [o.label, o.en].map(norm) })) : [];
    const hits = [...index, ...more].map(i => [i.o, min(...i.keys.map(k => k === q ? 0 : k.startsWith(q) ? 1 : k.includes(q) ? 2 : 9))]).filter(h => h[1] < 9).sort((a, b) => a[1] - b[1]).slice(0, 7).map(h => h[0]);
    if (!hits.length) { const p = document.createElement('p'); p.textContent = 'Nothing by that name in this chart.'; box.append(p); }
    for (const o of hits) { const li = document.createElement('li'), b = document.createElement('button'), s = document.createElement('small'); b.textContent = o.label; s.textContent = kindName(o); b.append(s); b.onclick = () => pick(o); li.append(b); box.append(li); }
    return hits;
  }
  function pick(o) { $('q').value = ''; $('q').blur(); $('hits').hidden = true; select(o, true); }
  $('q').addEventListener('input', find);
  $('q').addEventListener('keydown', e => { if (e.key === 'Enter') { const h = find(); if (h[0]) pick(h[0]); } if (e.key === 'Escape') { $('q').value = ''; $('hits').hidden = true; } });

  // ---- tonight ----
  function plan(open) {
    $('plan').hidden = !open; $('tonight').setAttribute('aria-expanded', open); if (!open) return;
    layers(false); if (sel) select(null);
    const n = Astro.night(time(), place.lat, place.lon, SKY.planets), facts = [];
    $('p-title').textContent = offset === null ? 'Tonight' : `Night of ${new Date(n.sunset || time()).toLocaleDateString([], { month: 'short', day: 'numeric' })}`;
    $('p-note').textContent = n.sunAlways ? 'The Sun stays up all night here.' : place.rough ? 'Times are rough until you set your location.' : 'Tap a name to see it at its highest.';
    for (const [k, v] of [['Sunset', n.sunset], ['Dark enough for stars', n.dark], ['Getting light', n.light], ['Sunrise', n.sunrise]]) if (v) facts.push([k, clock(v)]);
    fill($('p-sun'), facts);
    const list = n.planets.map(p => ({ ...p, faint: p.mag > 5.5 })).sort((a, b) => (a.id === 'moon' ? -1 : b.id === 'moon' ? 1 : (!a.best - !b.best) || a.faint - b.faint || a.from - b.from));
    $('p-list').replaceChildren(...list.map(p => {
      const li = document.createElement('li'), b = document.createElement('button'), nm = document.createElement('b'), when = document.createElement('span'), sub = document.createElement('small');
      nm.textContent = BODY[p.id]; b.append(nm, when, sub); li.append(b); b.disabled = !p.best;
      when.textContent = p.best ? `${clock(p.from)} to ${clock(p.to)}` : 'Not visible tonight';
      const extra = p.id === 'moon' ? phase(Astro.bodies(p.best || time(), place.lat, place.lon, SKY.planets).moon) + '. ' : p.faint ? 'Needs binoculars. ' : '';
      sub.textContent = p.best ? `${extra}Highest at ${clock(p.best)}, ${Math.round(p.at[0])}° up in the ${dir(p.at[1])}` : p.id !== 'moon' && p.sunGap < 20 ? 'Too close to the Sun' : extra + 'Too low while the sky is dark';
      b.onclick = () => { offset = p.best - Date.now(); refresh(); select(bodies.find(o => o.id === p.id), true); };
      return li;
    }));
    const iss = show.sat && sats.find(o => o.s.id === '25544');
    if (iss && satOk(iss) && n.sunset && n.sunrise) {
      const from = max(n.sunset, offset === null ? Date.now() : 0), ps = n.sunrise > from ? Sats.passes(iss.s, from, place.lat, place.lon, SKY.planets, (n.sunrise - from) / 36e5, 1)[0] : null;
      const li = document.createElement('li'), b = document.createElement('button'), nm = document.createElement('b'), w = document.createElement('span'), s = document.createElement('small');
      nm.textContent = 'Station'; b.disabled = !ps; w.textContent = ps ? `${clock(ps.start)} to ${clock(ps.end)}` : 'No visible pass tonight'; s.textContent = ps ? `Moves ${dir(altaz(ps.from)[1])} to ${dir(altaz(ps.to)[1])}, ${Math.round(altaz(ps.top)[0])}° at its highest` : 'International Space Station';
      b.onclick = () => { offset = ps.best - Date.now(); refresh(); select(iss, true); }; b.append(nm, w, s); li.append(b); $('p-list').prepend(li);
    }
    $('plan').scrollTop = 0;
  }
  $('tonight').onclick = () => plan($('plan').hidden); $('plan-close').onclick = () => plan(false);

  $('i-pass').onclick = () => { if (!pass) return; const p = pass; offset = p.best - Date.now(); refresh(); lookAt(horiz(sel), min(view.fov, 80)); };

  // ---- buttons ----
  $('close').onclick = () => select(null);
  $('i-center').onclick = () => sel && lookAt(horiz(sel), min(view.fov, 60));
  for (const b of document.querySelectorAll('[data-step]')) b.onclick = () => { offset = (offset || 0) + +b.dataset.step; refresh(); plan(!$('plan').hidden); };
  $('now').onclick = () => { offset = null; refresh(); plan(!$('plan').hidden); };
  const polaris = stars.find(s => s.name === 'Polaris');
  $('pole').onclick = () => {
    if (place.lat > 5) select(polaris, true);          // straight below Polaris is true north
    else { select(null); lookAt([1, 0, .25], 80); }     // Polaris is hidden or too low: face north
  };
  function red(v) { redOn = v; draw(); $('redlight').hidden = !v; document.documentElement.classList.toggle('red', v); $('red').setAttribute('aria-pressed', v); store.set('red', v); }
  $('red').onclick = () => red($('redlight').hidden); red(!!store.get('red'));

  for (const k in LAYERS) {
    const l = document.createElement('label'), i = document.createElement('input'), n = document.createElement('span'); i.type = 'checkbox'; i.id = 'c-' + k; i.checked = show[k]; n.textContent = LAYERS[k][0]; l.append(i, n);
    if (LAYERS[k][1]) { const s = document.createElement('small'); s.textContent = LAYERS[k][1]; l.append(s); }
    i.onchange = () => { show[k] = i.checked; store.set('show', show); status(); details(); draw(); satUpdate(); }; $('checks').append(l);
  }
  function layers(open) { $('lay').hidden = !open; $('layers').setAttribute('aria-expanded', open); if (open) { plan(false); if (sel) select(null); satNote(); } }
  $('layers').onclick = () => layers($('lay').hidden); $('lay-close').onclick = () => layers(false);
  const dlg = $('dlg');
  // ---- automatic location ----
  let auto = store.get('auto') ?? true, locSeq = 0, locTry = 0, opened = [], fix = null;
  const where = opt => new Promise((ok, no) => navigator.geolocation.getCurrentPosition(ok, no, opt));
  async function locate(asked) {
    if (!auto || !navigator.geolocation || (!asked && locTry && Date.now() - locTry < 18e5)) return;
    if (!asked) { // never bring up a permission request the user hasn't already said yes to
      let state = ''; try { state = (await navigator.permissions.query({ name: 'geolocation' })).state; } catch {}
      if (state === 'denied' || (state !== 'granted' && !store.get('gpsOk'))) return;
    }
    locTry = Date.now(); const id = ++locSeq; let p;
    try { p = await where({ enableHighAccuracy: false, timeout: 15000, maximumAge: 3e5 }); }
    catch (e) { if (e.code === 1) return; try { p = await where({ enableHighAccuracy: true, timeout: 9e4, maximumAge: 3e5 }); } catch { return; } } // no network: use GPS itself
    if (id !== locSeq || !auto) return; // the user changed it meanwhile
    const lat = p.coords.latitude, lon = p.coords.longitude; store.set('gpsOk', true); locFrom = 'gps';
    if (place.rough || Math.abs(lat - place.lat) > .01 || Math.abs(lon - place.lon) > .01) { place = { lat, lon }; store.set('place', place); }
    refresh(); plan(!$('plan').hidden);
  }
  for (const k of ['lat', 'lon']) $(k).addEventListener('input', () => { $('auto').checked = false; fix = null; });

  $('setup').onclick = () => {
    $('lat').value = +place.lat.toFixed(4); $('lon').value = +place.lon.toFixed(4); $('loc-err').textContent = ''; $('auto').checked = auto; opened = [$('lat').value, $('lon').value]; fix = null;
    $('loc-note').textContent = place.rough ? "This is a rough guess from your time zone. Set your real location so the sky lines up." : 'The sky is drawn for this spot.';
    dlg.showModal();
  };
  dlg.addEventListener('close', () => {
    if (dlg.returnValue === 'save') {
      const lat = $('lat').valueAsNumber, lon = $('lon').valueAsNumber;
      const changed = $('lat').value !== opened[0] || $('lon').value !== opened[1], was = auto;
      auto = $('auto').checked; store.set('auto', auto);
      if (changed && Number.isFinite(lat) && Number.isFinite(lon)) { locSeq++; place = { lat, lon }; store.set('place', place); locFrom = fix ? 'gps' : ''; if (fix) locTry = Date.now(); }
      else if (auto && !was) locate(true);
    }
    dlg.returnValue = ''; refresh(); plan(!$('plan').hidden);
  });
  $('gps').onclick = () => {
    const err = $('loc-err'); if (!navigator.geolocation) { err.textContent = "This browser can't read your location. Type it in instead."; return; }
    err.textContent = 'Finding your location…';
    navigator.geolocation.getCurrentPosition(p => { $('lat').value = p.coords.latitude.toFixed(4); $('lon').value = p.coords.longitude.toFixed(4); fix = p; $('auto').checked = true; store.set('gpsOk', true); err.textContent = 'Location found. Press Save to use it.'; },
      e => { err.textContent = e.code === 1 ? 'Location is blocked for this page. Allow it in the browser, or type it in.' : "Couldn't get a location. Try again under open sky, or type it in."; }, { enableHighAccuracy: true, timeout: 60000, maximumAge: 0 });
  };

  function size() { const d = min(devicePixelRatio || 1, 2.5); W = innerWidth; H = innerHeight; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); draw(); }
  addEventListener('resize', size);
  if (place.lat < 0) view.az = 0;
  compute(); size(); refresh();
  setInterval(() => { if (!document.hidden) refresh(); }, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { refresh(); satUpdate(); locate(); } });
  addEventListener('online', () => { satTry = 0; satUpdate(); }); setInterval(satUpdate, 36e5); satUpdate(); locate();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(e => console.warn('Offline copy not saved:', e));
})();
