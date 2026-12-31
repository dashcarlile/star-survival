# Star Survival App

Offline star chart, for Android and iPhone. This app is only the star chart.

- `app/` is the whole app. It uses no network after the first load.
- The Satellites layer is the one exception: when switched on, it downloads orbit data from CelesTrak (at most every 6 hours) and keeps a copy for offline use.
- `tools/build-data.mjs` rebuilds `app/data.js` and the icons from `data-source/`.
- `app/motion.js` turns the phone's motion sensors into a viewing direction. Its magnetic field table (WMM 2025) runs through 2029, then needs the next edition.
- `app/history.js` holds the History bookmarks (sky events tied to the birth and crucifixion, battles, and other famous moments, 585 BC to 1879).
- `app/lore.js` holds the myths and history shown by the More button. Constellation entries were checked against Ian Ridpath's Star Tales.
- `tools/fetch-facts.mjs` refreshes star types, known planets, asteroids and comets (needs internet). Run it once or twice a year, then `tools/build-data.mjs`, or new comets won't appear.
- `tools/check-motion.mjs` checks the compass correction and phone angles.
- `tools/check-small.mjs` compares asteroids and comets with NASA, `tools/check-ancient.mjs` the ancient dates.
- `tools/check-stars.mjs` compares star positions with the Hipparcos catalogue (needs internet).
- `tools/check-astro.mjs` compares sky positions with NASA JPL Horizons (needs internet).

Run it on this PC, from the `app` folder: `python -m http.server 8793 --bind 127.0.0.1`, then open http://localhost:8793

After changing any file in `app/`, raise the version number in `app/sw.js`, or devices keep the old copy.

`tools/check-sats.mjs` tests the satellite math against the published SGP4 case and NASA.

Star types and distances: Hipparcos (ESA 1997). Planets of other stars: NASA Exoplanet Archive. Asteroids and comets: NASA/JPL Small-Body Database. Satellite orbits: CelesTrak. Star data: d3-celestial (c) 2015 Olaf Frohn, BSD-3-Clause (`app/LICENSE-star-data.txt`).
