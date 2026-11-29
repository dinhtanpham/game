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

The dev server reads two extra query parameters (development builds only):

- `enter=<entrance id>` walks straight into that building after the first frame, for example `enter=familymart-work`.
- `at=<x>,<z>,<heading>` then stands at that point of the room and looks along that heading (radians; 0 looks to `-z`, `1.57` to `+x`).

Start the dev server, take the picture with headless Chrome, then stop the server:

```sh
npx vite --port 5199 --strictPort &
google-chrome --headless=new --no-sandbox --use-angle=swiftshader --enable-unsafe-swiftshader \
  --window-size=1280,720 --virtual-time-budget=15000 --screenshot=/tmp/fm-door.png \
  "http://localhost:5199/?quality=low&enter=familymart-work"
```

Views of the work FamilyMart worth checking after a change to its room: the door (no `at`), the counter `at=-5,1.5,-1.57`,
the aisles towards the drink coolers `at=-1,2.5,0` and the back room `at=7.6,2,0`. Each picture takes about 20–40 s.
Open every picture and look at it. Do not commit screenshots.
