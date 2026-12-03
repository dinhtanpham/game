# Working on this repository

A three.js walking game in strict TypeScript, built with Vite. Requires Node.js 22.12+ and npm.

## Commands

- `npm ci` installs the dependencies.
- `npm test` runs every test (`node:test` through `tsx`).
- `npm run build` type-checks with `tsc` and builds `dist/`.
- `node --import tsx --test <file>` runs one test file, for example `node --import tsx --test src/explore/storeRoom.test.ts`.

## Tests

- A new test file must sit at `src/<directory>/*.test.ts`, exactly one directory below `src`. The `npm test` glob matches nothing deeper or shallower.
- Tests run in Node, where there is no `document`. Code that paints on a canvas must skip itself when `typeof document === 'undefined'`.

## Screenshots of a room

The dev server reads three extra query parameters (development builds only):

- `enter=<entrance id>` walks straight into that building after the first frame, for example `enter=familymart-work`.
- `room=<stem>` walks instead into a room built from the `StoreLayout` that `src/explore/<stem>Layout.ts` exports, whether or not
  an entrance uses that layout yet, for example `room=familyMart`.
- `clock=HH:MM` sets her day's clock at start, for example `clock=08:29` for the phone call a few seconds later.
- `at=<x>,<z>,<heading>` then stands at that point of the room and looks along that heading (radians; 0 looks to `-z`, `1.57` to `+x`).

Start the dev server, take the picture with headless Chrome, then stop the server:

```sh
npx vite --port 5199 --strictPort &
google-chrome --headless=new --no-sandbox --use-angle=swiftshader --enable-unsafe-swiftshader \
  --window-size=1280,720 --virtual-time-budget=15000 --screenshot=/tmp/fm-door.png \
  "http://localhost:5199/?quality=low&enter=familymart-work"
```

That recipe stops the page after about 15 s of its own time, before the shop has filled and anyone has queued.
For a busy room use `scripts/screenshot.mjs`, which lets the page run in real time before it takes the picture:

```sh
node scripts/screenshot.mjs "http://localhost:5199/?quality=low&enter=familymart-work&at=-5,1.5,-1.57" /tmp/fm-counter.png 45
```

Its arguments are the URL, the PNG to write and the seconds to wait (20 by default). It needs only Node and
`google-chrome` (set `CHROME` to run another browser), writes a 1280 × 720 picture and prints the errors and warnings
of the page's console.

Views of the work FamilyMart worth checking after a change to its room: the door (no `at`), the counter `at=-5,1.5,-1.57`,
the aisles towards the drink coolers `at=-1,2.5,0` and the back room `at=7.6,2,0`. Each picture takes about 20–40 s.
Open every picture and look at it. Do not commit screenshots.

## Pictures of the protagonist

`look=front|side|back|face` (development builds only) stands her still outside her house, hides the HUD and puts the
camera 2.6 m from that side of her at chest height (`face`: 0.7 m from her head, through a long lens).
Add `ride=1` to seat her on her bicycle, or `act=scan|carry|shoo|eat|shout|flee` to have her play that work gesture
every three seconds; with `t=<seconds>` as well she holds the gesture that far in (`act=eat&t=0.7` is the bite).
Headless Chrome renders in software, which the game takes for a slow machine, so add `quality=high` to get the picture
a player with a graphics card sees:

```sh
node scripts/screenshot.mjs "http://localhost:5199/?look=face&quality=high" /tmp/her-face.png 40
```

## Her working day

`window.walkLife` (development builds only) is the `WorkLife` that runs her day, and `window.walkShow(events)` shows what it
returns, so a script can drive the day before a picture: `walkShow(walkLife.interact({ x: 8.2, z: 2 }, 'clock'))` punches her
in while she is in the work FamilyMart, `walkLife.clock.minute = 899.8` brings the payslip, `walkLife.wanted.set(4)` sets the
stars, `walkShow(walkLife.caught())` opens the card of being caught. `walkActions.standAt(x, z, heading)` moves her inside a
room. Headless Chrome draws a few frames a second, so the game clock runs slower there than a minute a second.
Her save is the `kadoma-life-v1` key of `localStorage`.
