# Kadoma Stories

A Vietnamese-language 3D game set on real streets around the FamilyMart in Suehirochō, near Furukawabashi Station in Kadoma, Osaka. The default mode is third-person walking exploration. Orange Mamachari, the bicycle game, is available at `/?mode=bike`. Built with strict TypeScript, Vite, three.js and MapLibre GL JS. No API keys or paid map services are required.

## Run

Requires Node.js 22.12+ (or 24 LTS) and npm.

```sh
npm ci
npm run dev
```

```sh
npm run build
npm start
```

The production build is the static `dist/` directory. Deploy it to any static host; set `BASE_PATH` (for example `BASE_PATH=/game/ npm run build`) when it is not served at the root of its domain. On every push to `main`, `.github/workflows/pages.yml` publishes it to GitHub Pages at `https://<user>.github.io/<repo>/` once Pages is set to deploy from GitHub Actions in the repository's settings. `npm start` serves that build on port 4173; `npm run preview -- --port 4174` selects another port. No server-side API is needed.

## Explore on foot

- Use **W / A / S / D** or the arrow keys to walk. Hold **Shift** to run. The camera swings round behind her as she goes, so no mouse is needed; drag to look around.
- On touch screens, use the joystick on the left, hold **Chạy** to run and drag the scene to orbit.
- The game starts on the lane outside her house. Her orange mamachari is an item: press **E** or the bicycle button to take it out and ride it seated, and again to put it away. Put away, it stands outside the house or the FamilyMart while she is there. Its front basket is bent and held together with zip ties.
- Press **M**, or click the minimap, to open the full map. Click anywhere, or use **Về nhà** / **Đến FamilyMart**, to mark a destination: the way along the streets is drawn on the road and both maps, with turn-by-turn guidance.
- The shop selector groups businesses around Keihan Ōwada and FamilyMart Kadoma Furukawachō. **Đi dạo tại đây** starts a walk at a selected storefront or on a nearby street. Opening the map again returns to route selection.
- Osaka manners: about one driver in three speeds, tailgates, drifts over the centre line and runs the late amber, and cyclists ride against the traffic and ignore the lights.
- Three neighbours with their dogs gossip across the lane from her house and fall silent when she comes close.
- FamilyMart Kadoma Furukawachō is busy inside: customers come in to the door chime, look along the shelves, queue and pay, a colleague in the teal uniform minds the till and restocks when it is quiet, and the manager in shirt and tie walks his rounds from the back room. Customers step aside for her.
- Her day runs on a clock in the top-right corner: one real second is one game minute, and day 1 starts at 08:00 outside her house. At 08:30 the phone calls her to her 09:00–15:00 shift at FamilyMart Furukawachō, with a **Chỉ đường** button. She punches in at the time clock in the back room, and is paid ¥1,200 per game hour punched in on a payslip at 15:00; nothing she does ever docks her pay. A skipped shift is only a voicemail from the manager.
- On shift, someone in the store raises a "!" every 25–40 s. Walk up and press **F** for a card of Normal (do as told) and Phá cách (misbehave); left alone for 40 s it counts as ignored. She can also eat from the snack shelf, nap on the crates or take the microphone while she works.
- Every card asks only **Normal** or **Phá cách**. What is then said and done is drawn at random from the lines Poke, a Devin Bot, writes into `src/explore/pokeLines.json` and adds to every day by pull request (see `docs/poke/prompt.md`). Every character says their lines aloud in Japanese through the browser's voices, in the tone each line is written in, with a subtitle and its Vietnamese; the mute button silences them. Without a Japanese voice the subtitles alone are shown.
- The **Uất ức** meter starts each morning at 60. Enduring raises it, misbehaving lowers it; reaching 0 is a light day, and at 100 the **Xả hết!** button lets her scream it out. Misbehaving earns wanted stars: with one or two the manager comes to scold her, from three he chases her, and each 20 s out of his sight takes a star away. Being caught is a card too, never a loss.
- The 7-Eleven under the viaduct, FamilyMart Ōwada Ekimae, Kansai Super and Sugi Pharmacy each open on their own inside, with their own staff uniforms, customers and door chime: a narrow konbini with a big oden pot, a station shop of grab-and-go food, a supermarket of produce, fish and meat with four staffed lanes, and a drugstore with cosmetics and a pharmacist behind the dispensing counter. She is only a customer there.
- At home her uniform hangs by the door. At the table she can eat something she bought, which eases the meter a little.
- She sleeps at the bed in **Nhà mình** to start the next morning. The day, the wallet, the bag and the meter are saved in the browser; **Chơi lại từ đầu** in the help dialog starts again.
- Press **R** or use the reset button to return home. The north-up minimap shows your heading and live coordinates.
- The street layout, building footprints, parks and waterways come from the local OpenStreetMap snapshot. Railway lines, traffic signals and shop names come from the same snapshot. Roof shapes, utilities, the FamilyMart forecourt, vehicles and pedestrian appearance are generated for the scene; the wall, roof and ground textures in `public/textures` are generated images, not photographs of the place. Pedestrians walk on paths or along street edges, cars keep left and stop at signals, and Keihan trains pass on the viaduct. The scene is limited to the snapshot around Suehirochō and Furukawachō.

## Orange Mamachari

- Click **Bắt đầu một ngày mới**, then hold **W / ↑** to pedal. Route assistance is on by default and steers along the real bicycle route; this is not automatic movement.
- **A / D / ← / →** steer; **S / ↓** brakes, then reverses; **Shift** pedals faster.
- **Space** rings the bell; **E** enters FamilyMart when within 27 meters; **C** changes the camera.
- On mobile, hold the on-screen arrow buttons. The route-assist toggle works on both desktop and mobile.
- At FamilyMart, finish the three short interactive store tasks to unlock free roaming. Turn route assistance off to explore the mapped roads.
- The worry shredder clears its text from memory after use. It never transmits or persists that text.

## Scope and data

The first version covers the neighborhood around the home-to-store route, not the entire city. The exact home is `[135.5985098, 34.7441829]`; FamilyMart is `[135.5947702, 34.7409415]`. Characters, trees, traffic and the hero store are stylized procedural models. Building footprints and streets come from real OpenStreetMap data; heights are inferred from levels or a two-story default when missing. Cars use simple left-hand-lane paths and yield to the bicycle, not a full intersection simulation. Store tasks are lightweight click-through micro-interactions, not physics cooking simulations.

The bicycle is constrained to a street corridor (including the final entrance connector), rather than individual building colliders. Free roam is limited to the included street snapshot. The 60fps goal depends on the device; it is not a measured guarantee on all phones. WebGL2 is required. Rendering pauses when the tab is hidden. No service worker is registered.

### Free sources and attribution

- The storefront survey uses business names and approximate map pins around [Ōwada](https://www.google.com/maps/@34.74285,135.60252,19z) and [FamilyMart Kadoma Furukawachō](https://www.google.com/maps/@34.740974,135.59475,19z), cross-checked where possible with [El Ōwada](https://keihan-eru.jp/owada/), [FamilyMart](https://store.family.co.jp/points/36280) and [Keihan](https://www.keihan-the-store.jp/moyoriichi-eki/). Ground-floor fronts follow OSM walls. Their artwork is an original approximation, baked by `scripts/shopfront-atlas.py`. The block north of Ōwada Station (FamilyMart Ōwada Ekimae, Sugi Pharmacy, the coin parks, the plaza and Kōriyama Books) follows a November 2025 street-level survey; its signs are original artwork baked by `scripts/station-front-atlas.py`. East of the station the OSM snapshot also includes ways from `135.6032,34.7417,135.6042,34.7440`.

- **Roads/buildings:** © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), licensed under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Snapshot retrieved 2026-11-21 from `https://api.openstreetmap.org/api/0.6/map?bbox=135.5885,34.7360,135.6032,34.7462`. The derived database is distributed in `public/data/kadoma.geojson` under ODbL. The small importer is `scripts/import-osm.py`.
- **Routing:** [FOSSGIS routing service](https://routing.openstreetmap.de/) (`routed-bike` bicycle profile), based on OpenStreetMap. The route is requested once with a 3.5-second timeout; a checked-in real bicycle route is used if unavailable. The public OSRM car-only demo is deliberately not used. The profile URL contains `/driving` for OSRM API compatibility; the server instance itself is bicycle-specific. The saved route is approximately 608m plus the exact home/store entrance connectors.
- **Optional satellite imagery:** [Geospatial Information Authority of Japan](https://maps.gsi.go.jp/development/ichiran.html), seamless aerial photographs (`seamlessphoto`). Imagery needs a network connection and is subject to that service's availability and terms. The complete vector world remains playable if imagery is unavailable.
- **Fonts:** Be Vietnam Pro and Playfair Display through Google Fonts; system/Georgia fallbacks are provided.
- **Audio:** Synthesized locally with the native Web Audio API after a user gesture.

The initial vector scene, 3D models and saved route do not depend on live map tile servers. The first page visit still needs a network connection to retrieve the site; offline installation is not supported.

## Modules

`src/config`: exact coordinates and camera presets. `src/map`: map styles and bicycle routing. `src/engine`: world coordinates, shared WebGL custom layer and input. `src/entities`: bicycle/manager, FamilyMart and kei cars. `src/gameplay`: mission state, tasks and worry shredder. `src/audio`: synthesized audio. `src/ui`: HUD and accessible modal shell.

## Checks

`npm run build` performs a strict TypeScript check and a production build. `npm test` covers coordinate transforms, route projection and the mission transitions. No git hooks were configured in this previously empty repository.
