# Phase 4a: Four More Store Rooms — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Describe and draw the insides of the 7-Eleven, FamilyMart Ōwada Ekimae, Kansai Super and Sugi Pharmacy, each recognisable as that chain without reading its name.

**Architecture:** Each store is one `StoreLayout` data file checked by `validateLayout`, exactly like `familyMartLayout.ts`. Task 1 adds the fixture kinds the new stores need and a DEV hook to open any layout file; Tasks 2–5 are four independent data files that can be written in parallel. Wiring the layouts to the game's entrances is a later plan (phase 4b).

**Tech Stack:** TypeScript strict, three.js 0.170, `node --test` via `tsx`.

**Spec:** `docs/superpowers/specs/2026-11-29-familymart-shift-life-design.md` (section 8; sections 2, 3, 9, 10 bind every task)

## Global Constraints

- No new dependencies. Models are built in code. Signs are original approximations: generic words in Japanese (for example `お弁当`, `薬`, `レジ`), never a chain's logo or slogan.
- Do not touch `src/explore/interiors.ts` entrances, `storeCrowd.ts`, `storeStaff.ts`, `storeLife.ts`, `storeNav.ts`, `familyMartLayout.ts`, `hud.ts`, `playerModel.ts`, or anything outside `src/explore/` except `AGENTS.md`. `src/explore/main.ts` gets only a DEV-only hook inside the existing `import.meta.env.DEV` block.
- New files go flat in `src/explore/`; tests run in Node with no `document`.
- Interior coordinates: origin at the room centre, `+z` towards the door; heading h looks along `(sin h, -cos h)`. Body radius 0.34 m.
- Every layout passes `validateLayout(layout, (a, b) => new StoreNav(layout).reachable(a, b))` with no problems, and fills every `StoreLayout` field (`door`, `browse`, `queue`, `registers`, `staffDoor`, `timeClock`, `office`, `patrol`, `restock`, `signs`, `maxCustomers`). Aisles are at least 1.2 m clear.
- Room geometry stays under 90 000 triangles per store (`position.count / 3`).
- `npm test` passes in full and `npm run build` is clean. Commit per task, sentence-style subject, ending with the two Devin footer lines.

## Review Focus

1. A fixture kind with no drawing: every `FixtureKind` must draw something (compile-enforced by the `Record`, and tested).
2. The big room: Kansai Super at 26 × 18 m with 14 customers must still path quickly (`StoreNav` construction and a far path under 50 ms).
3. A queue that blocks the door or an aisle in the narrow 7-Eleven.
4. The indoor camera (`cameraReach`) in a room full of tall fixtures: from the door pose, the reach is at least 0.8 m.
5. Two stores that look the same: no two layouts share room size or the same set of fixture kinds.

---

### Task 1: Fixture kinds for a supermarket and a drugstore, and a way to look at any layout

**Files:** Modify `src/explore/storeLayout.ts` (`FixtureKind`, `StoreLayout['palette']`), `src/explore/storeFixtures.ts`, `src/explore/main.ts` (DEV block), `AGENTS.md`; Create `src/explore/storeFixtureKinds.ts`; Test `src/explore/storeFixtureKinds.test.ts`

**Interfaces — Produces:**

```ts
// storeLayout.ts
export type FixtureKind = /* existing 20 */ | 'produce' | 'fishCase' | 'meatCase' | 'deliCase' | 'cartBay' | 'baskets'
  | 'checkoutLane' | 'baggingTable' | 'cosmetics' | 'pharmacyCounter' | 'medicineShelf' | 'posterWall';
// palette gains an optional third band colour: stripe?: string
```

- Move the per-kind drawing table out of `storeFixtures.ts` into `storeFixtureKinds.ts` (exporting what `buildRoom` needs); `storeFixtures.ts` keeps the room shell and `buildRoom`. The existing room must come out identical (same vertex count for `FAMILYMART_FURUKAWA`).
- New kinds, each recognisable from 3 m: `produce` a sloped stand of fruit and vegetables in crates; `fishCase` and `meatCase` open refrigerated cases with trays (silver/blue fish, red/pink meat) and a price rail; `deliCase` a lit case of fried and boxed dishes; `cartBay` nested trolleys; `baskets` a stack of hand baskets; `checkoutLane` a belt, a till with a screen, a card reader and a low partition; `baggingTable` a long bare table with bag rolls; `cosmetics` a lit low counter with testers and a mirror; `pharmacyCounter` a white counter with a glass screen and a green cross-free plain "薬" board; `medicineShelf` a tall shelf of small boxes; `posterWall` a flat board of coloured posters (non-solid).
- A wall band uses `palette.stripe` as a third colour when present.
- DEV hook: `?room=<stem>` loads `./<stem>Layout.ts` through `import.meta.glob('./*Layout.ts')`, takes its exported `StoreLayout`, and enters an interior built from it (clone the `familymart-work` entrance with that layout); `&at=x,z,heading` works as with `?enter=`. Document in `AGENTS.md`.

- [ ] Tests: for each of the 12 new kinds, `buildRoom` of `tinyLayout()` plus one such fixture has more vertices than without it; `buildRoom(FAMILYMART_FURUKAWA)` vertex count is unchanged from before the move (record the number first); a palette with `stripe` builds.
- [ ] See them fail, implement, see them pass. Screenshot a scratch layout holding one of each new kind (do not commit the scratch layout) and check each is recognisable. `npm test`, `npm run build`, commit "Add the fixtures of a supermarket and a drugstore".

### Tasks 2–5: One layout each

Each task creates `src/explore/<stem>Layout.ts` exporting one `StoreLayout` and `src/explore/<stem>Layout.test.ts`, and nothing else. Follow `familyMartLayout.ts` for style (generate repeated rows with `map`, place signs with a helper). Author the coordinates yourself: start from the zones below, run the validator, look at screenshots through `?room=<stem>` (door view, till view, the store's signature corner, back of the room), and iterate until it validates and reads as that store.

Tests for each: validates with no problems; the listed signature fixture kinds are present in at least the listed numbers; `maxCustomers` and room size as listed; no customer point in the staff area; `buildRoom` under 90 000 triangles; from the door pose `cameraReach` at pitch 0.19 looking into the room gives at least 0.8 m.

| Task | stem / export | Room (w × d × h) | Palette | Must have | maxCustomers |
|---|---|---|---|---|---|
| 2 | `sevenEleven` / `SEVEN_ELEVEN_LAYOUT`, brand `seven` | 11 × 6 × 3.0, narrow | accent `#e85d22`, secondary `#15803d`, stripe `#c8202a` | counter with 1 register along a short wall; a large `oden` and a `hotCase` on it; `coffee`; 2 `gondola` with tight aisles; `openChiller` ×3; `drinkCooler` ×3; `beerCooler`; `iceCream`; `atm`; `copier`; `magazines` at the window; `bins`; `tobacco`; `posterWall`; queue of 3 that blocks neither the door nor an aisle | 5 |
| 3 | `familyMartOwada` / `FAMILYMART_OWADA`, brand `familymart` | 11.5 × 8 × 3.2, station shop | as `FAMILYMART_FURUKAWA` | counter with 2 registers; `hotCase`; `coffee`; grab-and-go wall of `openChiller` ×5 right by the door; 2 short `gondola`; `drinkCooler` ×4; `beerCooler`; `atm`; `tobacco`; `bins`; no `magazines`, `copier` or `iceCream` (commuters do not linger); small staff nook behind a `wall` | 7 |
| 4 | `kansaiSuper` / `KANSAI_SUPER_LAYOUT`, brand `kansai` | 26 × 18 × 3.6, supermarket | accent `#c82828`, secondary `#eab308` | `cartBay` and `baskets` at the door; `produce` ×6 as the first section; `fishCase` ×3 and `meatCase` ×3 along the back wall; `deliCase` ×3; dairy wall of `openChiller` ×6; 5 long `gondola`; `drinkCooler` ×4; `beerCooler`; `iceCream` ×3 as freezer chests; 4 `checkoutLane` in a row near the exit, each a register with customer and staff poses; `baggingTable` ×3 beyond the lanes; queue slots that feed the lanes; a back room behind a `wall` | 14 |
| 5 | `sugi` / `SUGI_LAYOUT`, brand `sugi` | 14.5 × 10 × 3.2, drugstore | accent `#1d4ed8`, secondary `#dc2626` | `cosmetics` ×3 near the door; `pharmacyCounter` at the back with `medicineShelf` ×2 behind it on the staff side; `medicineShelf` ×4 on the floor; 3 `gondola` of daily goods; a small `openChiller` ×2 and `drinkCooler` ×2 food corner; `posterWall` ×2; front counter with 2 registers; `bins` | 7 |

- [ ] (each) Write the test, see it fail, author the layout, validate, screenshot and iterate, see it pass, commit "Lay out the <store> as it is inside".

### Task 6: No two stores alike

**Files:** Test `src/explore/storeLayouts.test.ts`

- [ ] One test over `FAMILYMART_FURUKAWA` and the four new layouts: all ids are distinct; no two share width × depth; no two have the same set of fixture kinds; each of `kansaiSuper` and `sugi` has at least three kinds no convenience store has. A second test: `new StoreNav(KANSAI_SUPER_LAYOUT)` and one path from its door to its farthest browse point finish in under 50 ms each. Commit "Check that every store is its own".
