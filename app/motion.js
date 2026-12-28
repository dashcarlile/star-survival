// Turns phone motion readings into a viewing direction. World vectors are [north, east, up].
globalThis.Motion = (() => {
  const D = Math.PI / 180;
  // World Magnetic Model 2025 (NOAA/NCEI and BGS, public domain), good through 2029: [n, m, g, h, yearly change of g, of h]
  const WMM = [
[1, 0, -29351.8, 0, 12, 0], [1, 1, -1410.8, 4545.4, 9.7, -21.5], [2, 0, -2556.6, 0, -11.6, 0], [2, 1, 2951.1, -3133.6, -5.2, -27.7], [2, 2, 1649.3, -815.1, -8, -12.1],
[3, 0, 1361, 0, -1.3, 0], [3, 1, -2404.1, -56.6, -4.2, 4], [3, 2, 1243.8, 237.5, 0.4, -0.3], [3, 3, 453.6, -549.5, -15.6, -4.1], [4, 0, 895, 0, -1.6, 0],
[4, 1, 799.5, 278.6, -2.4, -1.1], [4, 2, 55.7, -133.9, -6, 4.1], [4, 3, -281.1, 212, 5.6, 1.6], [4, 4, 12.1, -375.6, -7, -4.4], [5, 0, -233.2, 0, 0.6, 0],
[5, 1, 368.9, 45.4, 1.4, -0.5], [5, 2, 187.2, 220.2, 0, 2.2], [5, 3, -138.7, -122.9, 0.6, 0.4], [5, 4, -142, 43, 2.2, 1.7], [5, 5, 20.9, 106.1, 0.9, 1.9],
[6, 0, 64.4, 0, -0.2, 0], [6, 1, 63.8, -18.4, -0.4, 0.3], [6, 2, 76.9, 16.8, 0.9, -1.6], [6, 3, -115.7, 48.8, 1.2, -0.4], [6, 4, -40.9, -59.8, -0.9, 0.9],
[6, 5, 14.9, 10.9, 0.3, 0.7], [6, 6, -60.7, 72.7, 0.9, 0.9], [7, 0, 79.5, 0, -0, 0], [7, 1, -77, -48.9, -0.1, 0.6], [7, 2, -8.8, -14.4, -0.1, 0.5],
[7, 3, 59.3, -1, 0.5, -0.8], [7, 4, 15.8, 23.4, -0.1, 0], [7, 5, 2.5, -7.4, -0.8, -1], [7, 6, -11.1, -25.1, -0.8, 0.6], [7, 7, 14.2, -2.3, 0.8, -0.2],
[8, 0, 23.2, 0, -0.1, 0], [8, 1, 10.8, 7.1, 0.2, -0.2], [8, 2, -17.5, -12.6, 0, 0.5], [8, 3, 2, 11.4, 0.5, -0.4], [8, 4, -21.7, -9.7, -0.1, 0.4],
[8, 5, 16.9, 12.7, 0.3, -0.5], [8, 6, 15, 0.7, 0.2, -0.6], [8, 7, -16.8, -5.2, -0, 0.3], [8, 8, 0.9, 3.9, 0.2, 0.2], [9, 0, 4.6, 0, -0, 0],
[9, 1, 7.8, -24.8, -0.1, -0.3], [9, 2, 3, 12.2, 0.1, 0.3], [9, 3, -0.2, 8.3, 0.3, -0.3], [9, 4, -2.5, -3.3, -0.3, 0.3], [9, 5, -13.1, -5.2, 0, 0.2],
[9, 6, 2.4, 7.2, 0.3, -0.1], [9, 7, 8.6, -0.6, -0.1, -0.2], [9, 8, -8.7, 0.8, 0.1, 0.4], [9, 9, -12.9, 10, -0.1, 0.1], [10, 0, -1.3, 0, 0.1, 0],
[10, 1, -6.4, 3.3, 0, 0], [10, 2, 0.2, 0, 0.1, -0], [10, 3, 2, 2.4, 0.1, -0.2], [10, 4, -1, 5.3, -0, 0.1], [10, 5, -0.6, -9.1, -0.3, -0.1],
[10, 6, -0.9, 0.4, 0, 0.1], [10, 7, 1.5, -4.2, -0.1, 0], [10, 8, 0.9, -3.8, -0.1, -0.1], [10, 9, -2.7, 0.9, -0, 0.2], [10, 10, -3.9, -9.1, -0, -0],
[11, 0, 2.9, 0, 0, 0], [11, 1, -1.5, 0, -0, -0], [11, 2, -2.5, 2.9, 0, 0.1], [11, 3, 2.4, -0.6, 0, -0], [11, 4, -0.6, 0.2, 0, 0.1],
[11, 5, -0.1, 0.5, -0.1, -0], [11, 6, -0.6, -0.3, 0, -0], [11, 7, -0.1, -1.2, -0, 0.1], [11, 8, 1.1, -1.7, -0.1, -0], [11, 9, -1, -2.9, -0.1, 0],
[11, 10, -0.2, -1.8, -0.1, 0], [11, 11, 2.6, -2.3, -0.1, 0], [12, 0, -2, 0, 0, 0], [12, 1, -0.2, -1.3, 0, -0], [12, 2, 0.3, 0.7, -0, 0],
[12, 3, 1.2, 1, -0, -0.1], [12, 4, -1.3, -1.4, -0, 0.1], [12, 5, 0.6, -0, -0, -0], [12, 6, 0.6, 0.6, 0.1, -0], [12, 7, 0.5, -0.1, -0, -0],
[12, 8, -0.1, 0.8, 0, 0], [12, 9, -0.4, 0.1, 0, -0], [12, 10, -0.2, -1, -0.1, -0], [12, 11, -1.3, 0.1, -0, 0], [12, 12, -0.7, 0.2, -0.1, -0.1]];
  // Degrees that a compass needle points east of true north
  function declination(lat, lon, ms, km = 0) {
    const dt = 1970 + ms / 31556952000 - 2025, a = 6378.137, f = 1 / 298.257223563, e2 = f * (2 - f), p = Math.max(-89.9, Math.min(89.9, lat)) * D;
    const Rc = a / Math.sqrt(1 - e2 * Math.sin(p) ** 2), x = (Rc + km) * Math.cos(p), z = (Rc * (1 - e2) + km) * Math.sin(p), r = Math.hypot(x, z), g = Math.asin(z / r); // geocentric latitude
    const s = Math.sin(g), c = Math.cos(g), P = [[1]], dP = [[0]]; // Schmidt semi-normalised Legendre functions of sin(latitude), and their latitude slopes
    for (let n = 1; n <= 12; n++) { P[n] = []; dP[n] = [];
      for (let m = 0; m <= n; m++) {
        if (m === n) { const k = n === 1 ? 1 : Math.sqrt(1 - 1 / (2 * n)); P[n][m] = k * c * P[n - 1][m - 1]; dP[n][m] = k * (c * dP[n - 1][m - 1] - s * P[n - 1][m - 1]); }
        else { const q = Math.sqrt(n * n - m * m), u = (2 * n - 1) / q, w = m <= n - 2 ? Math.sqrt((n - 1) ** 2 - m * m) / q : 0; P[n][m] = u * s * P[n - 1][m] - (w && w * P[n - 2][m]); dP[n][m] = u * (s * dP[n - 1][m] + c * P[n - 1][m]) - (w && w * dP[n - 2][m]); }
      } }
    let X = 0, Y = 0, Z = 0;
    for (const [n, m, g0, h0, gd, hd] of WMM) {
      const G = g0 + gd * dt, H = h0 + hd * dt, k = (6371.2 / r) ** (n + 2), cm = Math.cos(m * lon * D), sm = Math.sin(m * lon * D);
      X -= k * (G * cm + H * sm) * dP[n][m]; Y += k * m * (G * sm - H * cm) * P[n][m] / c; Z -= k * (n + 1) * (G * cm + H * sm) * P[n][m];
    }
    const t = g - p; return Math.atan2(Y, X * Math.cos(t) - Z * Math.sin(t)) / D;
  }
  // Phone angles (W3C alpha, beta, gamma) and screen rotation to: c = where the back of the phone points, u = up on the screen, top = the phone's top edge, face = out of the screen
  function pose(alpha, beta, gamma, screen) {
    const [ca, sa, cb, sb, cg, sg] = [alpha, beta, gamma].flatMap(v => [Math.cos(v * D), Math.sin(v * D)]);
    const x = [sa * cg + ca * sb * sg, ca * cg - sa * sb * sg, -cb * sg], y = [ca * cb, -sa * cb, sb], z = [sa * sg - ca * sb * cg, ca * sg + sa * sb * cg, cb * cg]; // each as [north, east, up]
    const k = Math.cos(screen * D), s = Math.sin(screen * D);
    return { c: z.map(v => -v), u: y.map((v, i) => v * k + x[i] * s), top: y, face: z };
  }
  // Turns a vector clockwise (towards the east) by some degrees
  const turn = (v, d) => { const c = Math.cos(d * D), s = Math.sin(d * D); return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]]; };
  return { declination, pose, turn };
})();
