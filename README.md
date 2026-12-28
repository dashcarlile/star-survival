# Star Survival App

Offline star chart, for Android and iPhone. This app is only the star chart.

- `app/` is the whole app. It uses no network after the first load.
- The Satellites layer is the one exception: when switched on, it downloads orbit data from CelesTrak (at most every 6 hours) and keeps a copy for offline use.
- `tools/build-data.mjs` rebuilds `app/data.js` and the icons from `data-source/`.
- `tools/check-stars.mjs` compares star positions with the Hipparcos catalogue (needs internet).
- `tools/check-astro.mjs` compares sky positions with NASA JPL Horizons (needs internet).

Run it on this PC, from the `app` folder: `python -m http.server 8793 --bind 127.0.0.1`, then open http://localhost:8793

After changing any file in `app/`, raise the version number in `app/sw.js`, or devices keep the old copy.

`tools/check-sats.mjs` tests the satellite math against the published SGP4 case and NASA.

Satellite orbits: CelesTrak. Star data: d3-celestial (c) 2015 Olaf Frohn, BSD-3-Clause (`app/LICENSE-star-data.txt`).
