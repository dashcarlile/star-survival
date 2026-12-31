(() => {
  const $ = id => document.getElementById(id), { D, vec, mul, dot, altaz } = Astro, { sin, cos, tan, PI, hypot, min, max } = Math;
  const cv = $('sky'), g = cv.getContext('2d');
  const store = { get: k => { try { return JSON.parse(localStorage.getItem('star-survival.' + k)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('star-survival.' + k, JSON.stringify(v)); } catch {} } };

  // First run: a rough guess from the clock's time zone until the user sets a location.
  const y = new Date().getFullYear();
  const guess = { lat: 40, lon: -Math.max(new Date(y, 0, 1).getTimezoneOffset(), new Date(y, 6, 1).getTimezoneOffset()) / 4, rough: true };
  let place = store.get('place') || guess;
  // Icon bar: key, caption, icon, what it means when it comes on
  const LAYERS = [
    ['aim', 'Point phone', '<rect x="8" y="5" width="8" height="14" rx="1.800"/><path d="M11 16.500h2M4.500 8.500a7 7 0 0 0 0 7M19.500 8.500a7 7 0 0 1 0 7"/>', 'The sky moves as you move the phone'],
    ['lines', 'Lines', '<circle cx="5" cy="17" r="1.6"/><circle cx="10" cy="7" r="1.6"/><circle cx="19" cy="6" r="1.6"/><circle cx="17" cy="18" r="1.6"/><path d="M5.8 15.5 9.3 8.5M11.6 6.9l5.8-.7M18.8 7.6l-1.6 8.8"/>', 'Lines joining the constellations'],
    ['cons', 'Names', '<path d="M4 7V4h16v3M12 4v16M9 20h6"/>', 'Constellation names'],
    ['stars', 'Star names', '<path d="m12 3 2.6 5.8 6.4.7-4.8 4.2 1.4 6.3L12 16.8 6.4 20l1.4-6.3L3 9.500l6.400-.7z"/>', 'Names of the brighter stars'],
    ['mw', 'Milky Way', '<path d="M3 20C8 18 7 13 11 11s5-6 10-7M7 21c4-2 5-6 8-7s4-4 6-5"/><path d="M5 9h.01M9 5h.01M19 17h.01M15 20h.01"/>', 'Our galaxy, seen from inside'],
    ['deep', 'Deep space', '<ellipse cx="12" cy="12" rx="10" ry="4.200" transform="rotate(-28 12 12)"/><circle cx="12" cy="12" r="2.200"/>', 'Galaxies, nebulae and star clusters'],
    ['sat', 'Satellites', '<rect x="9.500" y="9.500" width="5" height="5" transform="rotate(45 12 12)"/><path d="m8.500 8.500-5-1 3-3 3.500 3.500M15.500 15.500l5 1-3 3-3.500-3.500M15 9l2-2M17 4a3 3 0 0 1 3 3"/>', 'The Space Station and about 150 bright satellites'],
    ['ast', 'Asteroids', '<path d="m8 4 6-1 5 4 2 6-4 6-7 2-6-4-1-7z"/><circle cx="10" cy="10" r="1.800"/><circle cx="15" cy="14" r="1.200"/>', 'Asteroids and dwarf planets'],
    ['com', 'Comets', '<circle cx="7.500" cy="16.500" r="3.500"/><path d="M9 12 19 3M12 15l9-6M11 13.500 21 4"/>', 'Comets near the Sun around now'],
    ['solo', 'Only rocks', '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/><circle cx="12" cy="12" r="3"/>', 'Only asteroids, comets and planets'],
    ['coord', 'Sky grid', '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3.500 9h17M3.500 15h17"/>', "The celestial sphere's coordinates, and the Sun's yearly path"],
    ['grid', 'Bearings', '<circle cx="12" cy="12" r="9"/><path d="m15.500 8.500-2 5-5 2 2-5z"/>', 'Compass direction and height above the horizon'],
    ['red', 'Red light', '<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z"/>', 'Protects your night vision'],
    ['air', 'Daylight', '<circle cx="12" cy="13" r="4"/><path d="M12 4v2M4 13h2M18 13h2M6.300 7.300l1.400 1.400M17.700 7.300l-1.400 1.400M3 20h18"/>', 'Realistic sky: daylight and twilight hide the stars']
  ];
  const saved = store.get('show'); if (saved && saved.v !== 2) delete saved.air; // older saves pick up the current default
  const show = { lines: true, cons: true, stars: true, mw: true, deep: false, sat: false, ast: false, com: false, solo: false, air: false, coord: false, grid: false, ...saved, v: 2 };

  let offset = null;              // ms the user has moved away from now; null = live
  const time = () => Date.now() + (offset || 0);
  let visit = null, home = place; // visit: a trip to another date and place; home is never overwritten by it
  const view = { az: 180, alt: 24, fov: 80 };
  let aim = null; // while the phone steers the view: {c, u, trim, ...}
  let W = 0, H = 0, S = 1, CY = 0, M, B, sel = null, F, dirty = false;

  // ---- catalogue ----
  const conName = Object.fromEntries(SKY.cons.map(c => [c[0], c[1]]));
  const BODY = { sun: 'Sun', moon: 'Moon', mer: 'Mercury', ven: 'Venus', mar: 'Mars', jup: 'Jupiter', sat: 'Saturn', ura: 'Uranus', nep: 'Neptune' };
  const TINT = { sun: '#ffe49a', moon: '#f3efe2', mer: '#d8c7ae', ven: '#fff3cf', mar: '#ff9166', jup: '#f3d5a8', sat: '#ecd38e', ura: '#a9dfe0', nep: '#8fb1f2' };
  const DEEP = { snr: 'Supernova remnant', gc: 'Globular star cluster', oc: 'Open star cluster', sfr: 'Nebula, star-forming region', pos: 'Star group', pn: 'Planetary nebula', s: 'Spiral galaxy', e: 'Elliptical galaxy', rn: 'Reflection nebula', i: 'Irregular galaxy' };
  const tint = bv => bv < 0 ? '#b9ccff' : bv < .3 ? '#dbe5ff' : bv < .6 ? '#fbf8f2' : bv < 1 ? '#ffecc9' : bv < 1.4 ? '#ffd29c' : '#ffb37c';
  const stars = SKY.stars.map(s => ({ kind: 'star', v: vec(s[0], s[1]), mag: s[2], color: tint(s[3]), name: s[4], label: s[4] || (s[5] ? `${s[5]} ${conName[s[6]] || s[6]}` : `Star in ${conName[s[6]] || 'unnamed region'}`), con: s[6], f: s[7] }));
  const cons = SKY.cons.map(c => ({ kind: 'con', ab: c[0], label: c[1], en: c[2], rank: c[3], v: vec(c[4], c[5]) }));
  const rocks = SKY.small.map(s => ({ kind: 'small', label: s[0], comet: s[1] === 'c', epoch: s[2], e: s[3], q: s[4], i: s[5], n: s[6], w: s[7], tp: s[8], H: s[9], G: s[10], km: s[11], cls: s[12] }));
  const deep = SKY.messier.map(m => ({ kind: 'deep', label: m[1] || m[0], code: m[0], type: m[2], mag: m[3], v: vec(m[4], m[5]), dim: m[6], size: (m[6].match(/[\d.]+/g) || [5]).map(Number) }));
  const lines = SKY.lines.flatMap(l => l[1].map(p => p.map(q => vec(...q))));
  const mw = SKY.mw.map(m => ({ v: vec(m[0], m[1]), n: m[2] }));
  const bodies = Object.keys(BODY).map(id => ({ kind: 'body', id, label: BODY[id] }));
  const all = [...bodies, ...stars.filter(s => s.name), ...cons, ...deep, ...rocks];
  // Reference circles on the celestial sphere (J2000, the same frame the star catalogue uses)
  const arc = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  const ring = dec => arc(120, k => vec(k * 360, dec));
  const hours = arc(11, k => Math.round(k * 11)).map(h => arc(32, k => vec(h * 30, -80 + 160 * k)));
  const decs = [-60, -30, 30, 60].map(ring), equator = ring(0);
  const eclip = arc(120, k => { const l = k * 2 * PI, e = 23.4393 * D; return [cos(l), sin(l) * cos(e), sin(l) * sin(e)]; });
  const horiz = o => o.kind === 'body' ? B[o.id].h : o.kind === 'sat' ? satLook(o)?.h || [0, 0, -1] : mul(M, o.kind === 'small' ? o.now.v : o.v);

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
    if (toastFor !== 'sat' || !show.sat) return; const age = (Date.now() - satAt) / 864e5;
    toast('sat', satBusy ? 'Getting the latest satellite orbits…' : !sats.length ? `${satErr} Satellites need internet once to get started.`.trim()
      : `${satErr ? satErr + ' ' : ''}Satellite orbits saved ${age < 1 / 24 ? 'just now' : age < 1 ? `${Math.round(age * 24)} hours ago` : `${Math.round(age)} days ago`}.${age > 7 ? ' Positions may be off until you go online.' : ' They work offline for about a week.'}`);
  }
  // Orbits can't be trusted far from the date they were measured
  const satOk = o => Math.abs(time() - o.s.epoch) < 14 * 864e5;
  { const c = store.get('sats'); if (c?.txt) satLoad(c.txt, c.at); }

  // ---- projection (stereographic: keeps constellation shapes true) ----
  function frame() {
    const a = view.az * D, h = view.alt * D;
    if (aim?.c) { const { c, u } = aim; F = { c, u, r: [u[1] * c[2] - u[2] * c[1], u[2] * c[0] - u[0] * c[2], u[0] * c[1] - u[1] * c[0]] }; }
    else F = { c: [cos(h) * cos(a), cos(h) * sin(a), sin(h)], r: [-sin(a), cos(a), 0], u: [-sin(h) * cos(a), -sin(h) * sin(a), cos(h)] };
    S = max(W, H) / (4 * tan(view.fov * D / 4));
  }
  function pt(h) {
    const c = dot(h, F.c); if (c < -.5) return null;
    const k = 2 * S / (1 + c); return [W / 2 + k * dot(h, F.r), CY - k * dot(h, F.u)];
  }
  const on = (p, m = 20) => p && p[0] > -m && p[1] > -m && p[0] < W + m && p[1] < H + m;
  function unproject(x, y) {
    const a = (x - W / 2) / (2 * S), b = (CY - y) / (2 * S), q = a * a + b * b, n = 1 + q;
    return [0, 1, 2].map(i => (F.c[i] * (1 - q) + 2 * a * F.r[i] + 2 * b * F.u[i]) / n);
  }

  // Orbits drift from the real ones over years, so these only appear near the dates they were measured for
  const rockOk = o => Math.abs(time() / 864e5 + 2440587.5 - (o.comet ? o.tp : o.epoch)) < (o.comet ? 900 : /TNO|DWARF/.test(o.cls) && o.label !== 'Ceres' ? 9000 : 3650);
  function rockWork() { for (const o of rocks) if (sel === o || (o.comet ? show.com : show.ast)) o.now = Astro.small(o, time(), SKY.planets); }
  function compute() { const t = time(); M = Astro.skyMatrix(t, place.lat, place.lon); B = Astro.bodies(t, place.lat, place.lon, SKY.planets); rockWork(); }
  function layout() { document.documentElement.style.setProperty('--foot', document.querySelector('footer').offsetHeight + 'px'); draw(); }
  function draw() { if (!dirty) { dirty = true; requestAnimationFrame(() => { dirty = false; paint(); }); } }

  const puff = document.createElement('canvas'); puff.width = puff.height = 64;
  { const p = puff.getContext('2d'), r = p.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#aebbd8ff'); r.addColorStop(.5, '#aebbd866'); r.addColorStop(1, '#aebbd800'); p.fillStyle = r; p.fillRect(0, 0, 64, 64); }

  // ---- dates: Julian calendar before October 1582, and local solar time on trips to the past ----
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function toMs(y, m, d, h, lon) { // y astronomical; h in local solar time
    const a = Math.floor((14 - m) / 12), Y = y + 4800 - a, n = d + Math.floor((153 * (m + 12 * a - 3) + 2) / 5) + 365 * Y + Math.floor(Y / 4);
    const j = y > 1582 || (y === 1582 && (m > 10 || (m === 10 && d >= 15))) ? n - Math.floor(Y / 100) + Math.floor(Y / 400) - 32045 : n - 32083;
    return (j - .5 - 2440587.5 + (h - lon / 15) / 24) * 864e5;
  }
  function parts(t) {
    const x = t / 864e5 + 2440588 + place.lon / 360, j = Math.floor(x), min = Math.round((x - j) * 1440) % 1440;
    const a = j + 32044, b = Math.floor((4 * a + 3) / 146097), greg = j >= 2299161, c = greg ? a - Math.floor(146097 * b / 4) : j + 32082, d = Math.floor((4 * c + 3) / 1461), e = c - Math.floor(1461 * d / 4), m = Math.floor((5 * e + 2) / 153);
    return { y: (greg ? 100 * b : 0) + d - 4800 + Math.floor(m / 10), m: m + 3 - 12 * Math.floor(m / 10), d: e - Math.floor((153 * m + 2) / 5) + 1, min, wd: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][((j % 7) + 7) % 7] };
  }
  const era = y => y < 1 ? `${1 - y} BC` : y < 1000 ? `AD ${y}` : `${y}`;
  const hm = n => `${(Math.floor(n / 60) + 11) % 12 + 1}:${String(n % 60).padStart(2, '0')} ${n < 720 ? 'AM' : 'PM'}`;
  const oldDate = t => { const p = parts(t); return `${p.wd}, ${MON[p.m - 1]} ${p.d}, ${era(p.y)}`; };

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

    const solo = show.solo, L = solo ? { ...show, mw: false, lines: false, cons: false, stars: false, deep: false, sat: false } : show;
    if (L.mw && dark > .02) {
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
    if (L.lines) { g.strokeStyle = '#5b7097'; g.lineWidth = 1; for (const l of lines) curve(l.map(v => mul(M, v))); }
    g.globalAlpha = 1;

    const limit = min(6.5, 5.3 + 1.6 * Math.log2(max(zoom, .5))), nameLimit = 1.6 + 1.7 * Math.log2(max(zoom, .5));
    for (const s of stars) {
      if (s.mag > limit) break; // sorted brightest first
      const h = mul(M, s.v), p = pt(h); if (!on(p)) continue;
      const dim = show.air ? haze(h[2]) : 0; if (s.mag + dim > eye && s !== sel) continue;
      const r = max(.7, (5.9 - s.mag - dim) * .68 * min(1.7, zoom ** .3));
      if (solo && s !== sel) { if (s.mag > 4) continue; g.globalAlpha = .28; } else g.globalAlpha = min(1, max(.35, 1.25 - (s.mag + dim) * .16)); g.fillStyle = s.color; g.beginPath(); g.arc(p[0], p[1], r, 0, 2 * PI); g.fill();
      picks.push([p, s, r]);
      if (L.stars && s.name && s.mag < nameLimit) labels.push([s.name, p[0], p[1] + r + 14, '#d5d0c4', 13]);
    }
    g.globalAlpha = 1;
    if (L.deep) for (const o of deep) {
      const p = pt(horiz(o)); if (!on(p, 80) || (dark < .5 && o !== sel)) continue;
      const r = deepMark(o, p); picks.push([p, o, r]);
      if (zoom > 1.6 || o.mag < 5) labels.push([zoom > 1.6 && o.label !== o.code ? `${o.label} (${o.code})` : o.label, p[0], p[1] + r + 14, DCOL[o.type] || '#8fc4b7', 12]);
    }
    if (visit?.guest) guest(labels);
    for (const o of [bodies[0], ...bodies.slice(1).reverse()]) {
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
    paintRocks(labels, zoom); if (L.sat) paintSats(labels, zoom);
    ground(); compass();
    if (aim) pointer();
    for (const l of labels) text(...l);
    if (L.cons && dark > .3) for (const c of cons) { if (c.rank > (zoom < 1.2 ? 2 : 3)) continue; const p = pt(horiz(c)); if (on(p, 0)) { text(c.label, p[0], p[1], '#94a7cc', 14); picks.push([p, c, 0]); } }

    if (sel) { const p = pt(horiz(sel)); if (on(p)) { g.strokeStyle = '#e2b463'; g.lineWidth = 2; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(...p, 20, i * PI / 2 + .3, (i + 1) * PI / 2 - .3); g.stroke(); } } }
  }
  function paintRocks(labels, zoom) {
    for (const o of rocks) {
      if (!(o === sel || (o.comet ? show.com : show.ast)) || !o.now || !rockOk(o)) continue;
      const m = o.now.mag, h = mul(M, o.now.v), p = pt(h); if (!on(p) || (!show.solo && o !== sel && !o.comet && m > 9 + 2 * Math.log2(max(1, zoom)) && o.cls !== 'DWARF')) continue;
      const bright = o === sel || m < (o.comet ? 13 : 9.5), col = o.comet ? '#8fe3e8' : o.cls === 'DWARF' ? '#f0c9a0' : '#c9b59a';
      g.globalAlpha = bright ? 1 : .6; g.fillStyle = g.strokeStyle = col;
      if (o.comet) { // tail points away from the Sun
        const s = B.sun.h, k = dot(s, h), q = pt(Astro.unit(h.map((x, i) => x - .05 * (s[i] - k * x)))), a = q ? Math.atan2(q[1] - p[1], q[0] - p[0]) : 0;
        g.save(); g.translate(...p); g.rotate(a); const f = g.createLinearGradient(0, 0, 24, 0); f.addColorStop(0, col); f.addColorStop(1, col + '00'); g.fillStyle = f; g.beginPath(); g.moveTo(0, -2.5); g.lineTo(24, -6); g.lineTo(24, 6); g.lineTo(0, 2.5); g.fill(); g.restore(); g.fillStyle = col; g.beginPath(); g.arc(...p, 3.2, 0, 2 * PI); g.fill();
      } else { const r = bright ? 4.5 : 3.2; g.beginPath(); [[-1, -.2], [-.4, -1], [.6, -.9], [1, .1], [.4, 1], [-.6, .8]].forEach(([x, y], i) => i ? g.lineTo(p[0] + x * r, p[1] + y * r) : g.moveTo(p[0] + x * r, p[1] + y * r)); g.fill(); }
      g.globalAlpha = 1; picks.push([p, o, 9]);
      if (bright || o.comet || o.cls === 'DWARF' || zoom > 1.8) labels[o === sel ? 'unshift' : 'push']([o.label, p[0], p[1] + 18, col, 12]);
    }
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
  function pointer() { // arrow towards what you searched for
    const h = sel ? sel.kind === 'sat' && !satOk(sel) || sel.kind === 'small' && !rockOk(sel) ? null : horiz(sel) : guide; if (!h) return; const p = pt(h);
    if (on(p, -20) && p[1] > 110) { if (!sel) guide = null; return; }
    const x = dot(h, F.r), y = -dot(h, F.u), a = Math.atan2(y, x), d = Math.round(Math.acos(max(-1, min(1, dot(h, F.c)))) / D), R = min(W * .3, max(40, (CY - 120) * .6), 170), q = [W / 2 + R * cos(a), CY + R * sin(a)];
    g.save(); g.translate(...q); g.rotate(a); g.fillStyle = '#e2b463'; g.beginPath(); g.moveTo(16, 0); g.lineTo(-8, -11); g.lineTo(-3, 0); g.lineTo(-8, 11); g.fill(); g.restore();
    text(`${sel ? sel.label : 'North'}, ${d}° away`, W / 2, CY + 5, '#e2b463', 15, true);
  }
  const equatorial = h => { const v = [0, 1, 2].map(i => M[0][i] * h[0] + M[1][i] * h[1] + M[2][i] * h[2]); return [(Math.atan2(v[1], v[0]) / D + 360) % 360, Math.asin(max(-1, min(1, v[2]))) / D]; };
  function haloes(labels, q) { // light effects around the Sun: a cross, or sun dogs
    const [alt, az] = altaz(B.sun.h), p = pt(B.sun.h); if (alt < -1 || Math.abs(time() - visit.at) > 432e5 || !p) return;
    const at = (da, dh) => { const h = (alt + dh) * D, a = az * D + da * D / max(.2, cos(alt * D)); return [cos(h) * cos(a), cos(h) * sin(a), sin(h)]; }, line = f => Array.from({ length: 41 }, (_, i) => f(i / 20 - 1));
    const s = B.sun.h, e1 = Astro.unit([-s[1], s[0], 0]), e2 = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], ring = arc(90, k => [0, 1, 2].map(i => s[i] * cos(22 * D) + sin(22 * D) * (e1[i] * cos(k * 2 * PI) + e2[i] * sin(k * 2 * PI))));
    g.lineCap = 'round'; for (const [w, a] of [[14, '22'], [7, '44'], [2.5, 'aa']]) { g.lineWidth = w; g.strokeStyle = '#fff3cf' + a; if (q.halo === 'cross') { curve(line(k => at(0, 14 * k + 3))); curve(line(k => at(11 * k, 5))); } else if (w > 7) { g.lineWidth = 5; curve(ring); } } g.lineCap = 'butt';
    if (q.halo === 'dogs') for (const d of [-22, 22]) { const c = pt(at(d, 0)); if (!c) continue; const f = g.createRadialGradient(...c, 0, ...c, 26); f.addColorStop(0, '#fffbe8'); f.addColorStop(.3, '#ffe49ad0'); f.addColorStop(1, '#ffb86b00'); g.fillStyle = f; g.beginPath(); g.arc(...c, 26, 0, 2 * PI); g.fill(); }
    const t = pt(at(0, q.halo === 'cross' ? -15 : 11)); if (t) labels.unshift([`${q.name} (artist's impression)`, t[0], t[1], '#fff3cf', 14]);
  }
  function guest(labels) { // a recorded comet or new star, at the star group the record names
    const q = visit.guest; if (q.halo) return haloes(labels, q); if (q.brief && Math.abs(time() - visit.at) > 1296e5) return; // comets move on after a day or two
    const h = mul(M, vec(q.ra, q.dec)), p = pt(h); if (!on(p, 80)) return;
    const s = B.sun.h, k = dot(s, h), away = pt(Astro.unit(h.map((x, i) => x - .05 * (s[i] - k * x)))), a = away ? Math.atan2(away[1] - p[1], away[0] - p[0]) : 0;
    g.save(); g.translate(...p); g.rotate(a);
    if (q.tail) { const f = g.createLinearGradient(0, 0, 90, 0); f.addColorStop(0, '#dfeaffb0'); f.addColorStop(1, '#dfeaff00'); g.fillStyle = f; g.beginPath(); g.moveTo(0, -4); g.lineTo(90, -17); g.lineTo(90, 17); g.lineTo(0, 4); g.fill(); }
    const c = g.createRadialGradient(0, 0, 0, 0, 0, 18); c.addColorStop(0, '#ffffff'); c.addColorStop(.25, '#dfeaffc0'); c.addColorStop(1, '#dfeaff00'); g.fillStyle = c; g.beginPath(); g.arc(0, 0, 18, 0, 2 * PI); g.fill(); g.restore();
    labels.unshift([q.exact ? q.name : `${q.name} (approximate)`, p[0], p[1] + 34, '#dfeaff', 14]);
  }
  function moon(p, r, b) {
    // lit side faces the Sun along the great circle joining them
    const s = B.sun.h, k = dot(s, b.h), q = pt(Astro.unit(b.h.map((x, i) => x + .02 * (s[i] - k * x)))) || [p[0] + 1, p[1]];
    g.save(); g.translate(...p); g.rotate(Math.atan2(q[1] - p[1], q[0] - p[0]));
    g.fillStyle = '#39445a'; g.beginPath(); g.arc(0, 0, r, 0, 2 * PI); g.fill();
    const e = 1 - 2 * b.lit; g.fillStyle = TINT.moon; g.beginPath(); g.arc(0, 0, r, -PI / 2, PI / 2); g.ellipse(0, 0, r * Math.abs(e), r, 0, PI / 2, -PI / 2, e > 0); g.fill(); g.restore();
    const z = b.shade, c = z.mag > 0 && pt(Astro.unit(b.h.map((x, i) => x + z.d[i])));
    if (c) { // Earth's shadow falling on the Moon, scaled with the drawn disc
      const f = r / (z.rm * hypot(c[0] - p[0], c[1] - p[1]) / hypot(...z.d)); g.save(); g.beginPath(); g.arc(...p, r, 0, 2 * PI); g.clip();
      g.fillStyle = '#4d1a10e0'; g.beginPath(); g.arc(p[0] + (c[0] - p[0]) * f, p[1] + (c[1] - p[1]) * f, r * z.um / z.rm, 0, 2 * PI); g.fill(); g.restore();
    }
  }
  function ground() {
    // the horizon is a circle in this projection; objects under it stay faintly visible
    const a = Math.asin(max(-1, min(1, F.c[2]))) / D, big = 2 * (W + H); g.save(); g.translate(W / 2, CY); g.rotate(Math.atan2(F.r[2], F.u[2])); // level with the real ground even when the phone is tilted
    g.fillStyle = '#19170ff0'; g.strokeStyle = '#7d6a45'; g.lineWidth = 1.5; g.beginPath();
    if (Math.abs(a) < .2) { g.rect(-big, 0, 2 * big, big); g.fill(); g.stroke(); }
    else {
      const cy = -2 * S / tan(a * D), r = 2 * S / Math.abs(sin(a * D)); g.arc(0, cy, r, 0, 2 * PI);
      if (a > 0) { g.rect(-big, -big, 2 * big, 2 * big); g.fill('evenodd'); g.beginPath(); g.arc(0, cy, r, 0, 2 * PI); } else g.fill();
      g.stroke();
    }
    g.restore();
  }
  function compass() {
    ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].forEach((n, i) => { const z = i * 45 * D, p = pt([cos(z), sin(z), 0]); if (on(p)) text(n, p[0], p[1] + 22, i % 2 ? '#b3a17a' : '#e2b463', i % 2 ? 14 : 19, true); });
  }

  // ---- status and details ----
  const clock = t => visit?.solar ? hm(parts(t).min) : new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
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
    $('when').textContent = visit?.solar ? `${oldDate(t)}, ${hm(parts(t).min)}` : new Date(t).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
    $('cond').textContent = (s > -.8 ? (show.air ? 'Daytime. Turn off Daylight (last icon) to see the stars' : "Daytime: the stars are up there, but too faint to see outside") : s > -6 ? 'Twilight: only the brightest show' : s > -18 ? 'Twilight: fainter stars hidden' : 'Fully dark') + (place.rough && !visit ? '. Location is a guess: set yours in Settings' : '');
    $('where').textContent = visit ? visit.name : place.rough ? '' : `${deg(place.lat, 'N', 'S')}, ${deg(place.lon, 'E', 'W')}${locFrom === 'gps' ? ' (from this device)' : ''}`;
    $('cond').classList.toggle('day', s > -.8);
    $('now').setAttribute('aria-pressed', offset === null);
  }
  function details() {
    $('info').hidden = !sel; if (!sel) return; $('i-more').hidden = !lore(sel);
    $('i-pass').hidden = sel.kind !== 'sat'; if (sel.kind === 'small' && !rockOk(sel)) { $('i-name').textContent = sel.label; $('i-kind').textContent = rockKind(sel); return $('i-look').textContent = '', fill($('i-facts'), [['Orbits', orbits(sel)], ['Position', "Its orbit isn't reliable this far from today"]]); } if (sel.kind === 'sat') return satDetails();
    const [alt, az] = altaz(horiz(sel)), t = time(), b = sel.kind === 'body' && B[sel.id], rows = [];
    $('i-name').textContent = sel.label;
    $('i-kind').textContent = b ? (sel.id === 'sun' ? (dot(b.h, B.moon.h) > cos(.52 * D) ? 'Solar eclipse: the Moon is in front of it' : 'Our star. Never look at it directly.') : sel.id === 'moon' ? (b.shade.mag > 0 ? `Lunar eclipse: ${b.shade.mag >= 1 ? 'fully' : Math.round(b.shade.mag * 100) + '%'} in Earth's shadow` : phase(b)) : 'Planet')
      : sel.kind === 'small' ? rockKind(sel) : sel.kind === 'star' ? starKind(sel) : sel.kind === 'con' ? `Constellation${sel.en && sel.en !== sel.label ? `: ${sel.en}` : ''}` : `${DEEP[sel.type]} (${sel.code})`;
    if (sel.kind === 'star') rows.push(...starRows(sel)); if (sel.kind === 'small') rows.push(...rockRows(sel)); if (b) rows.push(...bodyRows(sel.id, b));
    rows.push(['Look', `${dir(az)} (${Math.round(az) % 360}°)`], ['Height', alt < 0 ? 'Below the horizon' : `${Math.round(alt)}° up`]);
    const h0 = sel.id === 'sun' || sel.id === 'moon' ? -.833 : -.567;
    const rs = Astro.riseSet(b ? u => altaz(Astro.bodies(u, place.lat, place.lon, SKY.planets)[sel.id].h)[0] : u => altaz(mul(Astro.skyMatrix(u, place.lat, place.lon), sel.now?.v || sel.v))[0], t, h0);
    $('i-look').textContent = alt >= 0 ? `Look ${dir(az)}, ${Math.round(alt)}° up` : `Below the horizon${rs.rise ? `, rises ${clock(rs.rise)}` : ''}`;
    if (!rs.rise && !rs.set) rows.push(['Rise/set', rs.up ? 'Up all day and night here' : 'Never rises here today']);
    else for (const [k, v] of [['Rises', rs.rise], ['Sets', rs.set]].filter(r => r[1]).sort((p, q) => p[1] - q[1])) rows.push([k, clock(v)]);
    if (sel.kind !== 'con' && !['sun', 'moon'].includes(sel.id)) { const m = b ? b.mag : sel.now ? sel.now.mag : sel.mag; rows.push([sel.comet ? 'Expected brightness' : 'Brightness', `${m.toFixed(1)} (${m < 1.5 ? 'very bright' : m < 3.5 ? 'easy to see' : m < 6 ? 'needs dark skies' : m < 9.5 ? 'needs binoculars' : m < 13 ? 'needs a telescope' : m < 16 ? 'needs a large telescope' : 'too faint for backyard telescopes'})`]); }
    if (sel.kind === 'deep' && sel.dim) { const s = sel.size[0]; rows.push(['Size', s >= 25 ? `${(s / 31).toFixed(1)}× the Moon's width` : `${s} arcminutes (Moon is 31)`]); }
    if (show.coord) { const [r, d] = equatorial(horiz(sel)), m = Math.round(r * 4) % 1440; rows.push(['Coordinates', `${Math.floor(m / 60)}h ${m % 60}m, ${d < 0 ? '−' : '+'}${Math.abs(d).toFixed(1)}°`]); }
    fill($('i-facts'), rows);
  }
  // ---- the stories behind them ----
  function lore(o) { // [heading, text, sources]
    const L = LORE, of = (h, e) => e && [h, ...e];
    if (o.kind === 'con') return of(o.label, L.con[o.ab]);
    if (o.kind === 'body') return of(o.label, L.body[o.id]);
    if (o.kind === 'star') return of(o.name, L.star[o.name]) || of(`Its constellation, ${conName[o.con]}`, L.con[o.con]);
    if (o.kind === 'deep') return of(o.label, L.deep[o.code]) || of("On Messier's list", L.deep['']);
    if (o.kind === 'small') return o.comet ? of('What people made of comets', L.comet) : of(o.label, L.small[o.label]) || of('Naming the asteroids', L.small['']);
    return null;
  }
  function read(v) {
    const c = $('info'), b = $('i-more'); c.classList.toggle('reading', v); b.textContent = v ? 'Facts' : 'More'; b.setAttribute('aria-expanded', v); if (!v) return;
    const [h, text, from] = lore(sel), el = (t, x, k) => { const e = document.createElement(t); e.textContent = x; if (k) e.className = k; return e; };
    $('i-read').replaceChildren(...(h === sel.label ? [] : [el('h2', h)]), ...text.split('|').map(t => el('p', t)), el('p', `From: ${from}`, 'hint'));
  }
  // ---- what things are ----
  const HUE = { O: 'Blue', B: 'Blue-white', A: 'White', F: 'Yellow-white', G: 'Yellow', K: 'Orange', M: 'Red', W: 'Very hot blue', C: 'Deep red carbon', S: 'Deep red', N: 'Deep red carbon', R: 'Deep red carbon', D: 'White' };
  const STAGE = ['', 'Prime of life, burning steadily like the Sun', 'Leaving its prime and starting to swell', 'Late in life, swollen into a giant', 'Late in life, a bright giant', 'Near the end, a supergiant burning out fast', 'Dead: the leftover core of a star'];
  const SIZE = ['star', 'star', 'subgiant star', 'giant star', 'bright giant star', 'supergiant star', 'dwarf'];
  function starKind(o) { const f = o.f, k = f && (f[1].match(/[OBAFGKMWCSNRD]/) || [])[0]; return `${k ? `${HUE[k]} ${SIZE[f[2]]}` : 'Star'} in ${conName[o.con] || 'the sky'}`; }
  function starRows(o) {
    const f = o.f, rows = []; if (!f) return rows; const [ly, type, stage, R, pl] = f;
    if (stage) rows.push(['Life stage', STAGE[stage]]);
    if (R) rows.push(['Size', `About ${R < 10 ? R : Math.round(R)}× the Sun's width`]);
    if (ly) rows.push(['Distance', ly < 0 ? 'More than about 1,300 light-years' : `${ly > 100 ? 'About ' : ''}${ly.toLocaleString()} light-years`]);
    if (type) rows.push(['Type', type]);
    rows.push(['Known planets', !pl ? 'None found so far' : `${pl.length}: ` + pl.slice(0, 5).map(([n, kind, d]) => `${n} (${kind}${d ? `, ${d < 700 ? `${d}-day` : `${+(d / 365.25).toPrecision(2)}-year`} orbit` : ''})`).join('; ') + (pl.length > 5 ? '; and more' : '')]);
    return rows;
  }
  const KM = { sun: 1391400, moon: 3475, mer: 4879, ven: 12104, mar: 6779, jup: 139820, sat: 116460, ura: 50724, nep: 49244 }, AUKM = 149.5979;
  const far = au => au < .05 ? `${Math.round(au * AUKM * 1000).toLocaleString()} thousand km` : `${Math.round(au * AUKM).toLocaleString()} million km`;
  function bodyRows(id, b) {
    const w = KM[id], rows = [['Width', `${w.toLocaleString()} km (${w > 12742 ? `${+(w / 12742).toPrecision(2)}× Earth` : `${Math.round(w / 127.42)}% of Earth`})`], ['Distance', id === 'moon' ? `${Math.round(b.km).toLocaleString()} km` : far(b.au)]];
    if (id === 'sun') rows.unshift(['Life stage', 'Prime of life, about halfway through']); else if (id !== 'moon') { const d = SKY.planets[id].el[0][0] ** 1.5; rows.push(['Orbits', `The Sun, once every ${d < 2 ? `${Math.round(d * 365.25)} days` : `${d.toFixed(d < 20 ? 1 : 0)} years`}`]); rows.unshift(['Type', { mer: 'Rocky', ven: 'Rocky, thick hot air', mar: 'Rocky, thin cold air', jup: 'Gas giant', sat: 'Gas giant with rings', ura: 'Ice giant', nep: 'Ice giant' }[id]]); }
    if (id === 'moon') rows.push(['Orbits', 'Earth, once every 27 days']);
    return rows;
  }
  const rockKind = o => o.comet ? (o.e < .97 ? 'Comet that keeps coming back' : 'Comet on a very long journey') : { DWARF: 'Dwarf planet', APO: 'Near-Earth asteroid', ATE: 'Near-Earth asteroid', AMO: 'Near-Earth asteroid', IEO: 'Near-Earth asteroid', MCA: 'Asteroid that crosses Mars’s path', TJN: 'Asteroid sharing Jupiter’s path', TNO: 'Icy world beyond Neptune', CEN: 'Icy body among the outer planets' }[o.cls] || 'Asteroid in the main belt';
  const PATH = { MBA: 'between Mars and Jupiter', OMB: 'between Mars and Jupiter', AMO: 'coming close to Earth’s path', APO: 'crossing Earth’s path', ATE: 'crossing Earth’s path', TNO: 'far beyond Neptune' };
  function orbits(o) {
    const a = o.q / (1 - o.e), P = a ** 1.5, way = o.comet ? 'on a long, stretched path' : o.cls === 'DWARF' ? (a < 5 ? PATH.MBA : 'mostly beyond Neptune') : PATH[o.cls];
    return `The Sun, ${way ? way + ', ' : ''}${o.e >= .97 ? 'taking centuries or more, or passing only once' : `once every ${P < 2 ? `${Math.round(P * 365.25)} days` : `${P < 20 ? P.toFixed(1) : P < 1000 ? Math.round(P) : `${(+P.toPrecision(2)).toLocaleString()} or so`} years`}`}`;
  }
  function rockRows(o) {
    const rows = [['Orbits', orbits(o)]];
    rows.push(['Made of', o.comet ? 'Ice and dust, with a glowing cloud near the Sun' : o.cls === 'TNO' || (o.cls === 'DWARF' && o.label !== 'Ceres') ? 'Ice and rock' : o.label === 'Ceres' ? 'Rock and ice' : 'Rock and metal']);
    if (o.km) rows.push(['Width', `${o.km < 10 ? o.km.toFixed(1) : Math.round(o.km).toLocaleString()} km`]);
    if (o.comet) rows.push(['Closest to Sun', new Date((o.tp - 2440587.5) * 864e5).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })]);
    rows.push(['From Earth', far(o.now.au)], ['From the Sun', far(o.now.r)]);
    if (o.comet && Math.abs(time() / 864e5 + 2440587.5 - o.epoch) > 700) rows.push(['Position', 'Approximate, may be off by a degree or so']);
    return rows;
  }
  let passKey = '', pass = null;
  const day = t => new Date(t).toDateString() === new Date(time()).toDateString() ? '' : new Date(t).toLocaleDateString([], { weekday: 'short' }) + ' ';
  function satDetails() {
    const l = satOk(sel) && satLook(sel), rows = []; $('i-name').textContent = sel.label;
    $('i-kind').textContent = sel.main ? 'Space station, people on board' : sel.junk ? 'Spent rocket part in orbit' : 'Satellite';
    if (!l) { $('i-pass').hidden = true; $('i-look').textContent = ''; return fill($('i-facts'), [['Position', "The saved orbit doesn't cover this date"]]); }
    const [alt, az] = altaz(l.h), dark = altaz(B.sun.h)[0] < -6;
    rows.push(['Look', `${dir(az)} (${Math.round(az) % 360}°)`], ['Height', alt < 0 ? 'Below the horizon' : `${Math.round(alt)}° up`], ['Distance', `${Math.round(l.km).toLocaleString()} km`], ['Orbits', `Earth, ${Math.round(l.up).toLocaleString()} km up`],
      ['Right now', alt < 0 ? 'Out of view' : !l.lit ? "In Earth's shadow" : !dark ? 'Sky is too bright to see it' : alt < 10 ? 'Very low, hard to see' : 'Visible: watch it move']);
    const key = [sel.s.id, sel.s.epoch, place.lat, place.lon].join(), t = time(); // passes are worked out once, then reused until over
    if (key !== passKey || t < passFrom || (pass ? t > pass.end : t > passFrom + 36e5)) { passKey = key; passFrom = t; pass = Sats.passes(sel.s, t, place.lat, place.lon, SKY.planets)[0] || null; }
    { const age = Math.round((Date.now() - sel.s.epoch) / 864e5); if (age > 7) rows.push(['Orbit data', `${age} days old, may be off`]); }
    rows.push(['Next visible', pass ? `${day(pass.start)}${clock(pass.start)} to ${clock(pass.end)}` : 'Not in the next 3 days']);
    if (pass) rows.push(['Path', `${dir(altaz(pass.from)[1])} to ${dir(altaz(pass.to)[1])}, ${Math.round(altaz(pass.top)[0])}° at its highest`]);
    $('i-look').textContent = alt >= 0 ? `Look ${dir(az)}, ${Math.round(alt)}° up` : pass ? `Next visible ${day(pass.start)}${clock(pass.start)}` : 'Below the horizon';
    $('i-pass').hidden = !pass; fill($('i-facts'), rows);
  }
  let passFrom = 0;
  function fill(dl, rows) { dl.replaceChildren(...rows.flatMap(([k, v]) => { const a = document.createElement('dt'), c = document.createElement('dd'); a.textContent = k; c.textContent = v; return [a, c]; })); }
  const refresh = () => { compute(); status(); details(); draw(); };

  // ---- looking around ----
  const clampView = () => { view.az = (view.az % 360 + 360) % 360; view.alt = max(-89, min(89.9, view.alt)); view.fov = max(5, min(150, view.fov)); };
  let fly = 0, guide = null;
  function lookAt(h, fov = view.fov) {
    follow = false; if (aim) { guide = sel ? null : h; return draw(); } // while pointing the phone, an arrow shows the way instead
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
  function hush() { $('toast').hidden = true; toastFor = ''; }
  function select(o, go) { if (o !== sel) { expand($('info'), false); read(false); } sel = o; guide = null; if (o) hush(); if (o) { plan(false); past(false); $('story').hidden = true; if (o.kind === 'small') o.now = Astro.small(o, time(), SKY.planets); } details(); draw(); if (o && go) lookAt(horiz(o), min(view.fov, 60)); }

  const ptr = new Map(); let moved = 0, pinch = 0;
  const pan = (dx, dy) => { const k = view.fov / max(W, H); if (aim) { aim.trim -= dx * k / max(.25, cos(view.alt * D)); return; } view.az -= dx * k / max(.25, cos(view.alt * D)); view.alt += dy * k; clampView(); draw(); };
  cv.addEventListener('pointerdown', e => { fly++; follow = false; cv.setPointerCapture(e.pointerId); if (e.isPrimary) ptr.clear(); ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size === 1) moved = 0; else { moved = 99; pinch = 0; } $('hits').hidden = true; });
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
    $('q').blur(); wake();
    let best = null, score = 26;
    for (const [p, o, r] of picks) { const d = hypot(p[0] - x, p[1] - y) - min(r, 14) * 1.5 + (o.kind === 'con' ? 4 : 0); if (d < score) { score = d; best = o; } }
    select(best);
  }

  // ---- search ----
  const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const index = all.map(o => ({ o, keys: [o.label, o.en, o.code].filter(Boolean).map(norm) }));
  const kindName = o => o.id === 'sun' ? 'Star' : o.id === 'moon' ? 'Moon' : { body: 'Planet', star: 'Star', con: 'Constellation', deep: 'Deep sky', sat: 'Satellite', small: o.comet ? 'Comet' : 'Asteroid' }[o.kind];
  function find() {
    const q = norm($('q').value.trim()), box = $('hits'); box.replaceChildren(); box.hidden = !q; if (!q) return [];
    const more = show.sat ? sats.map(o => ({ o, keys: [o.label, o.en].map(norm) })) : [];
    const hits = [...index, ...more].map(i => [i.o, min(...i.keys.map(k => k === q ? 0 : k.startsWith(q) ? 1 : k.includes(q) ? 2 : 9))]).filter(h => h[1] < 9).sort((a, b) => a[1] - b[1]).slice(0, 7).map(h => h[0]);
    if (!hits.length) { const p = document.createElement('p'); p.textContent = 'Nothing by that name in this chart.'; box.append(p); }
    for (const o of hits) { const li = document.createElement('li'), b = document.createElement('button'), s = document.createElement('small'); b.textContent = o.label; s.textContent = kindName(o); b.append(s); b.onclick = () => pick(o); li.append(b); box.append(li); }
    return hits;
  }
  function pick(o) { if (o.kind === 'small' && !show[o.comet ? 'com' : 'ast']) setLayer(o.comet ? 'com' : 'ast', true); $('q').value = ''; $('q').blur(); $('hits').hidden = true; select(o, true); }
  $('q').addEventListener('input', find);
  $('q').addEventListener('keydown', e => { if (e.key === 'Enter') { const h = find(); if (h[0]) pick(h[0]); } if (e.key === 'Escape') { $('q').value = ''; $('hits').hidden = true; } });

  // ---- tonight ----
  function plan(open) {
    $('plan').hidden = !open; $('tonight').setAttribute('aria-expanded', open); if (!open) return;
    past(false); hush(); $('story').hidden = true; if (sel) select(null);
    const n = Astro.night(time(), place.lat, place.lon, SKY.planets), facts = [];
    $('p-title').textContent = offset === null ? 'Tonight' : `Night of ${visit?.solar ? oldDate(n.sunset || time()) : new Date(n.sunset || time()).toLocaleDateString([], { month: 'short', day: 'numeric' })}`;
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
  $('i-more').onclick = () => { read(!$('info').classList.contains('reading')); expand($('info'), true); $('info').querySelector('.more').scrollTop = 0; };
  $('i-center').onclick = () => sel && lookAt(horiz(sel), min(view.fov, 60));
  for (const b of document.querySelectorAll('[data-step]')) b.onclick = () => { offset = (offset || 0) + +b.dataset.step; refresh(); plan(!$('plan').hidden); };
  $('now').onclick = () => { leave(); offset = null; refresh(); plan(!$('plan').hidden); };
  const polaris = stars.find(s => s.name === 'Polaris');
  $('pole').onclick = () => {
    if (place.lat > 5) select(polaris, true);          // straight below Polaris is true north
    else { select(null); lookAt([1, 0, .25], 80); }     // Polaris is hidden or too low: face north
  };
  function red(v) { redOn = v; draw(); $('redlight').hidden = !v; document.documentElement.classList.toggle('red', v); document.querySelector('meta[name=theme-color]').content = v ? '#0c0000' : '#0c1321'; store.set('red', v); }

  // ---- pointing the phone ----
  const wrap = d => ((d + 540) % 360 + 360) % 360 - 180;
  function sensed(e) {
    if (!aim || e.alpha == null || e.beta == null || e.gamma == null) return;
    const exact = e.type === 'deviceorientationabsolute' || e.absolute === true; if (aim.exact && !exact) return;
    const turnBy = (screen.orientation?.angle ?? globalThis.orientation ?? 0), p = Motion.pose(e.alpha, e.beta, e.gamma, turnBy), head = Math.atan2(p.top[1], p.top[0]) / D;
    if (exact && !aim.exact) { aim.exact = true; aim.yaw = 0; aim.north = true; }
    // iPhone: its compass is only trustworthy here while the screen faces up, so north is learned then and kept while you point at the sky
    const h = e.webkitCompassHeading;
    if (!exact && h != null && h >= 0 && !(e.webkitCompassAccuracy < 0) && !turnBy && p.face[2] > .2 && hypot(p.top[0], p.top[1]) > .5) { const off = wrap(h - head); aim.yaw = aim.north ? aim.yaw + wrap(off - aim.yaw) * .03 : off; if (!aim.north) { aim.north = true; aim.told && hush(); } }
    if (aim.yaw == null) aim.yaw = wrap(view.az - Math.atan2(p.c[1], p.c[0]) / D - aim.decl); // no compass yet: carry on from the current view
    aim.want = p; if (!aim.moving) { aim.moving = true; aim.last = 0; requestAnimationFrame(glide); }
  }
  function glide(t) { // smooths out hand shake, but keeps up with quick turns
    if (!aim) return; const dt = min(.1, aim.last ? (t - aim.last) / 1000 : .016), by = aim.yaw + aim.decl + aim.trim, c = Motion.turn(aim.want.c, by), u = Motion.turn(aim.want.u, by); aim.last = t;
    const gap = aim.c ? hypot(...c.map((x, i) => x - aim.c[i])) + hypot(...u.map((x, i) => x - aim.u[i])) : 9, k = gap > 3 ? 1 : 1 - Math.exp(-dt * (5 + 60 * min(.4, gap)));
    if (gap < .0004) { aim.moving = false; return; }
    aim.c = aim.c ? Astro.unit(aim.c.map((x, i) => x + (c[i] - x) * k)) : c; const q = aim.c ? u.map((x, i) => aim.u ? aim.u[i] + (x - aim.u[i]) * k : x) : u, m = dot(q, aim.c); aim.u = Astro.unit(q.map((x, i) => x - m * aim.c[i]));
    [view.alt, view.az] = altaz(aim.c); clampView(); draw(); requestAnimationFrame(glide);
  }
  async function awake() { try { const l = await navigator.wakeLock?.request('screen'); if (!aim) l?.release(); else aim.lock = l; } catch { /* the screen may dim, nothing else changes */ } }
  function aimOff(msg) {
    if (!aim) return; aim.lock?.release().catch(() => {}); aim = guide = null; removeEventListener('deviceorientationabsolute', sensed); removeEventListener('deviceorientation', sensed);
    store.set('aim', false); glow(); draw(); if (msg) toast('aim', msg);
  }
  async function aimOn(say) {
    const E = globalThis.DeviceOrientationEvent, here = visit ? home : place; if (!E) return toast('aim', "This device can't sense how it's being held");
    if (say && E.requestPermission) { let ok = ''; try { ok = await E.requestPermission(); } catch { /* treated as no */ } if (ok !== 'granted') return toast('aim', 'Motion is blocked. Close the app fully, reopen it, and choose Allow.'); }
    if (aim) return; fly++; follow = false; const me = aim = { trim: 0, decl: Motion.declination(here.lat, here.lon, Date.now()) };
    addEventListener('deviceorientationabsolute', sensed); addEventListener('deviceorientation', sensed); store.set('aim', true); glow(); awake();
    if (say) toast('aim', 'Point the phone at the sky. If it looks off, drag to line it up.');
    setTimeout(() => {
      if (aim !== me) return; if (!me.want) return aimOff(say && "This device can't sense how it's being held");
      if (!me.north) { me.told = true; toast('aim', "Can't find north yet. Hold the phone flat for a moment, or drag the sky to line it up."); }
    }, 2500);
  }

  let toastFor = '', toastEnd = 0;
  function toast(key, msg) { toastFor = key; $('toast').textContent = msg; $('toast').hidden = false; clearTimeout(toastEnd); toastEnd = setTimeout(() => { $('toast').hidden = true; toastFor = ''; }, 4000); }
  const LB = {}, HIDDEN = ['lines', 'cons', 'stars', 'mw', 'deep', 'sat']; // what "Only rocks" hides
  const lit = k => k === 'aim' ? !!aim : k === 'red' ? !$('redlight').hidden : !!show[k] && !(show.solo && HIDDEN.includes(k));
  function glow() { for (const k in LB) LB[k].setAttribute('aria-pressed', lit(k)); }
  function setLayer(k, v, say) {
    const L = LAYERS.find(l => l[0] === k);
    if (k === 'red') red(v); else {
      show[k] = v; if (v && show.solo && HIDDEN.includes(k)) show.solo = false;
      if (k === 'solo' && v && !show.ast && !show.com) { setLayer('ast', true); setLayer('com', true); }
      if ((k === 'ast' || k === 'com') && !v && !show.ast && !show.com && show.solo) setLayer('solo', false);
      if (!v && sel && ((k === 'sat' && sel.kind === 'sat') || (sel.kind === 'small' && k === (sel.comet ? 'com' : 'ast')))) select(null);
      store.set('show', show); compute(); status(); details(); draw();
    }
    glow();
    if (say) toast(k, !v ? `${L[1]} off` : (k === 'ast' || k === 'com' || k === 'solo') && !rocks.some(o => rockOk(o)) ? `${L[1]}: only near today's date` : `${L[3]}`);
    if (k === 'sat') satUpdate();
  }
  for (const [k, cap, svg, about] of LAYERS) {
    const b = document.createElement('button'); b.type = 'button'; b.id = 'c-' + k; b.title = about; b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${svg}</svg>`; b.append(cap);
    b.onclick = () => k !== 'aim' ? setLayer(k, !lit(k), true) : aim ? aimOff('Drag to look around') : aimOn(true); LB[k] = b; $('bar').append(b);
  }
  $('bar').addEventListener('wheel', e => { if (!e.deltaX) { $('bar').scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
  setLayer('red', !!store.get('red'));
  if (store.get('aim') && !('webkitCompassHeading' in (globalThis.DeviceOrientationEvent?.prototype || {}))) setTimeout(aimOn, 0); // iPhone needs a fresh tap each time
  const dlg = $('dlg');
  // ---- history ----
  const HP = HISTORY.places;
  function past(open) { if (open) hush(); $('past').hidden = !open; $('hist').setAttribute('aria-expanded', open); if (open) { plan(false); if (sel) select(null); $('story').hidden = true; $('past').scrollTop = 0; } }
  function leave() { if (!visit) return; visit = null; place = home; follow = false; $('story').hidden = true; if (sel) select(null); }
  function travel(v, ms) { past(false); if (sel) select(null); visit = v; place = v.place; offset = ms - Date.now(); refresh(); }
  function visitEvent(e) {
    aimOff(); // bookmarks bring the view to the event
    const [name, lat, lon] = HP[e.p], ms = toMs(...e.at, lon);
    travel({ name, place: { lat, lon }, solar: true, guest: e.guest, at: ms }, ms);
    const at = e.look.map(k => k === 'guest' ? mul(M, vec(e.guest.ra, e.guest.dec)) : B[k].h), aim = Astro.unit([0, 1, 2].map(i => at.reduce((s, h) => s + h[i], 0)));
    if (e.lift) aim[2] = sin(e.lift * D) * hypot(aim[0], aim[1]) / cos(e.lift * D);
    $('s-title').textContent = e.title; $('s-when').textContent = `${oldDate(ms)}, seen from ${name}`; $('s-note').textContent = e.note; $('story').hidden = false; expand($('story'), false);
    lookAt(Astro.unit(aim), e.fov);
  }
  let grp = '';
  for (const e of HISTORY.list) {
    if (e.group !== grp) { const h = document.createElement('h2'); h.textContent = grp = e.group; $('past-list').append(h); }
    const b = document.createElement('button'), s = document.createElement('small'), [y, m, d] = e.at; b.textContent = e.title; s.textContent = `${MON[m - 1]} ${d}, ${era(y)} · ${HP[e.p][0]}`; b.append(s); b.onclick = () => visitEvent(e); $('past-list').append(b);
  }
  $('hist').onclick = () => past($('past').hidden); $('past-close').onclick = () => past(false);
  $('story-close').onclick = () => { $('story').hidden = true; }; $('s-back').onclick = () => { $('now').click(); view.fov = 80; draw(); };
  const opt = (sel, v, t) => { const o = document.createElement('option'); o.value = v; o.textContent = t; sel.append(o); };
  MON.forEach((n, i) => opt($('d-m'), i + 1, n)); for (let h = 0; h < 24; h++) opt($('d-h'), h, `${(h + 11) % 12 + 1} ${h < 12 ? 'AM' : 'PM'}`); opt($('d-p'), '', 'My location'); for (const k in HP) opt($('d-p'), k, HP[k][0]);
  { const n = new Date(); $('d-y').value = n.getFullYear(); $('d-m').value = n.getMonth() + 1; $('d-d').value = n.getDate(); $('d-h').value = 21; }
  $('past-form').onsubmit = ev => {
    ev.preventDefault(); const n = +$('d-y').value, y = $('d-e').value === 'bc' ? 1 - n : n, m = +$('d-m').value, d = +$('d-d').value, h = +$('d-h').value, k = $('d-p').value;
    const pl = k ? { lat: HP[k][1], lon: HP[k][2] } : home, solar = !!k || y < 1900, ms = solar ? toMs(y, m, d, h, pl.lon) : +new Date(y, m - 1, d, h);
    const was = place; place = pl; const c = solar ? parts(ms) : { m: new Date(ms).getMonth() + 1, d: new Date(ms).getDate() }; place = was;
    if (c.m !== m || c.d !== d) { $('d-err').textContent = "That day isn't in the calendar. Check the month and day."; return; }
    $('d-err').textContent = ''; view.fov = max(view.fov, 60); travel({ name: k ? HP[k][0] : 'My location', place: pl, solar }, ms);
  };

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
    if (home.rough || Math.abs(lat - home.lat) > .01 || Math.abs(lon - home.lon) > .01) { home = { lat, lon }; store.set('place', home); if (!visit) place = home; }
    refresh(); plan(!$('plan').hidden);
  }
  for (const k of ['lat', 'lon']) $(k).addEventListener('input', () => { $('auto').checked = false; fix = null; });

  $('setup').onclick = () => {
    if (visit) { leave(); offset = null; refresh(); } // settings are about the real location
    $('lat').value = +place.lat.toFixed(4); $('lon').value = +place.lon.toFixed(4); $('loc-err').textContent = ''; $('auto').checked = auto; opened = [$('lat').value, $('lon').value]; fix = null;
    $('loc-note').textContent = place.rough ? "This is a rough guess from your time zone. Set your real location so the sky lines up." : 'The sky is drawn for this spot.';
    dlg.showModal();
  };
  dlg.addEventListener('close', () => {
    if (dlg.returnValue === 'save') {
      const lat = $('lat').valueAsNumber, lon = $('lon').valueAsNumber;
      const changed = $('lat').value !== opened[0] || $('lon').value !== opened[1], was = auto;
      auto = $('auto').checked; store.set('auto', auto);
      if (changed && Number.isFinite(lat) && Number.isFinite(lon)) { locSeq++; home = place = { lat, lon }; store.set('place', place); locFrom = fix ? 'gps' : ''; if (fix) locTry = Date.now(); }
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

  // ---- cards: small until tapped or swiped up ----
  function expand(c, v) {
    if (c.classList.contains('open') === v) return; const a = c.offsetHeight;
    if (!v && c.id === 'info') read(false); c.classList.toggle('open', v); c.querySelector('.more').scrollTop = 0;
    const b = c.querySelector('.chev'); b.setAttribute('aria-expanded', v); b.setAttribute('aria-label', v ? 'Fewer details' : 'More details');
    if (a && !matchMedia('(prefers-reduced-motion: reduce)').matches) c.animate([{ height: a + 'px' }, { height: c.offsetHeight + 'px' }], { duration: 200, easing: 'ease-out' });
  }
  for (const c of document.querySelectorAll('.card')) {
    let y0 = null, swiped = false; const open = () => c.classList.contains('open');
    c.addEventListener('pointerdown', e => { swiped = false; y0 = open() && e.target.closest('.more') ? null : e.clientY; });
    c.addEventListener('pointermove', e => {
      if (y0 === null || !e.buttons) return; const d = e.clientY - y0; if (Math.abs(d) < 24) return;
      y0 = null; swiped = true; if (d < 0) expand(c, true); else if (open()) expand(c, false); else c.querySelector('button').click();
    });
    c.addEventListener('click', e => { if (swiped && e.isTrusted) { swiped = false; e.stopPropagation(); e.preventDefault(); } }, true);
    c.addEventListener('click', e => { if (e.target.closest('.chev')) expand(c, !open()); else if (!e.target.closest('button') && !(open() && e.target.closest('.more'))) expand(c, !open()); });
  }

  // ---- bars fade when unused ----
  const root = document.documentElement, bars = ['header', 'footer'].map(q => document.querySelector(q)), mouse = matchMedia('(hover:hover)');
  let idleEnd = 0;
  function wake() { root.classList.remove('idle'); clearTimeout(idleEnd); idleEnd = setTimeout(rest, 5000); }
  function rest() {
    const busy = dlg.open || document.querySelector('.card.open:not([hidden])') || !$('plan').hidden || !$('past').hidden || document.activeElement === $('q') || bars.some(b => (mouse.matches && b.matches(':hover')) || b.querySelector(':focus-visible'));
    if (busy) return wake();
    root.classList.add('idle');
    if (!store.get('faded') && !document.querySelector('.card:not([hidden])')) { store.set('faded', true); toast('idle', 'Tap the sky to bring the buttons back'); }
  }
  for (const b of bars) for (const ev of ['pointerdown', 'pointermove', 'click', 'focusin']) b.addEventListener(ev, wake);
  $('bar').addEventListener('scroll', wake, { passive: true });
  addEventListener('keydown', wake, true);
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && !e.buttons) wake(); });

  // ---- keep the page itself from zooming (if it ever does, let it zoom back out) ----
  const zoomed = () => (window.visualViewport?.scale || 1) > 1.01;
  const zoomCheck = () => root.classList.toggle('zoomed', zoomed());
  window.visualViewport?.addEventListener('resize', zoomCheck); zoomCheck();
  document.addEventListener('gesturestart', e => { if (!zoomed()) e.preventDefault(); }, { passive: false }); // Safari only

  function size() { const d = min(devicePixelRatio || 1, 2.5); W = innerWidth; H = innerHeight; CY = H / 2; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); layout(); }
  addEventListener('resize', size); { const o = new ResizeObserver(layout); o.observe(document.querySelector('footer')); }
  if (place.lat < 0) view.az = 0;
  compute(); size(); refresh(); wake();
  setInterval(() => { if (!document.hidden) refresh(); }, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (aim) awake(); refresh(); satUpdate(); locate(); } });
  addEventListener('online', () => { satTry = 0; satUpdate(); }); setInterval(satUpdate, 36e5); satUpdate(); locate();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(e => console.warn('Offline copy not saved:', e));
})();
