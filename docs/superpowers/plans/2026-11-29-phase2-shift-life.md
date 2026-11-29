# Phase 2: Clock, Shift, Mischief and Stars — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the protagonist a working day: a clock, a call to her 09:00–15:00 shift at FamilyMart Furukawachō, situations in which misbehaving is the rewarded choice, a frustration meter that empties as she vents, wanted stars with a manager who chases her, a payslip, sleep, and a save.

**Architecture:** Everything that decides anything is pure logic, testable in Node: `GameClock`, `Shift`, `Mood`/`Wanted`, the `SITUATIONS` data, `ShiftDirector` (which NPC raises which situation when), and `WorkLife`, which composes them and speaks to the outside only through `LifeEvent`s. `main.ts` and a separate `lifeHud.ts` turn those events into DOM and three.js. The store simulations from phase 1 gain the few hooks the day needs (hold a customer, chase the player).

**Tech Stack:** TypeScript strict, Vite 6, three.js 0.170, `node --test` via `tsx`.

**Spec:** `docs/superpowers/specs/2026-11-29-familymart-shift-life-design.md` (section 6 with 6.4.1, section 11's phase-2 notes; sections 2, 3, 9 bind every task)

## Global Constraints

- No new dependencies. The bicycle mode (`src/main.ts`, `src/gameplay`, `src/ui`) and `src/audio/soundManager.ts` do not change.
- Never a punishment: no path loses money, a job, or the game; pay is never docked; no countdown forces haste. Every situation has at least one misbehaving choice. Ignoring a situation is itself mild mischief.
- Cartoon comedy only. No choice hands alcohol or tobacco to a minor. NPCs have no personal names; the manager is "Quản lý (店長)".
- Numbers from the spec: 1 real second = 1 game minute; day 1 starts 08:00 outside her house; phone call 08:30; shift 09:00–15:00; wage ¥1,200 per game hour punched in; frustration 0–100, 60 each morning, doing right +5…8, misbehaving −10…25, 100 unlocks "Xả hết!" which drops it to 40; a situation every 25–40 s on shift, ignored after 40 s; stars 0–5, one lost per 20 s out of the manager's sight; 1–2 stars the manager comes to scold, 3–5 he chases, at 5 the clerk joins; street chase within about 60 m of the store; caught: "Dạ..." clears the stars and adds 5 frustration, "Cãi lại" removes 15 frustration, leaves 2 stars and gives a 3 s head start.
- The clock and all store logic stand still while a dialog or the map is open.
- New files go flat in `src/explore/`; tests run in Node with no `document`; canvas and DOM code skips itself there.
- Other agents are rebuilding `playerModel.ts` and adding store layouts on sibling branches: do not edit `src/explore/player*.ts`, `storeFixtures.ts`, or `FixtureKind`; in `storeLayout.ts` only add the optional `spots` field named in Task 8.
- UI text is Vietnamese with short Japanese touches. Money is formatted as in `hud.ts` (`¥1,200`).
- `npm test` passes in full and `npm run build` is clean after every task. Commit per task, sentence-style subject, ending with the two Devin footer lines.

## Review Focus

1. Reloading the page mid-shift, or with a corrupt or old save: she resumes (or starts fresh) without an error, never earlier in the day than she was.
2. Leaving the store, sleeping, or resetting (R, map) while a situation is raised or the manager is chasing: nothing is left raised, held or chasing, and no customer is stuck at the till.
3. Doing nothing at all for a whole day: the day still ends, she is not punished, and the next morning starts normally.
4. Mashing F, or picking a choice twice: one choice is applied once.
5. A phone-sized screen: clock, meter, stars, phone card, choice card and payslip do not cover the controls or each other.

---

### Task 1: The clock and the shift

**Files:** Create `src/explore/gameClock.ts`, `src/explore/shift.ts`; Test `src/explore/shift.test.ts`

```ts
// gameClock.ts
export const WAKE = 480, DAY = 1440;
export type ClockState = { day: number; minute: number };
export class GameClock {
  day: number; minute: number;               // minute of the day, fractional
  constructor(state?: ClockState);           // default day 1, 08:00
  tick(dt: number): void;                    // dt real seconds = dt game minutes; rolls into the next day at 1440
  sleep(): void;                             // to 08:00 of the next day; before 08:00, to 08:00 of the same day
  get hour(): number;                        // 0–23
  label(): string;                           // "08:05"
  state(): ClockState;
}
// shift.ts
export const SHIFT = { ping: 510, start: 540, closing: 890, end: 900, wage: 1200 };
export type PaySlip = { day: number; minutes: number; pay: number; late: boolean; leftEarly: boolean };
export type ShiftEvent = { type: 'ping' } | { type: 'ended'; slip: PaySlip } | { type: 'skipped' };
export type ShiftState = { day: number; phase: 'before' | 'working' | 'done'; pinged: boolean; inAt: number; late: boolean };
export class Shift {
  constructor(state?: ShiftState);
  get phase(): ShiftState['phase']; get late(): boolean;
  update(clock: ClockState): ShiftEvent[];
  canPunchIn(clock: ClockState): boolean;    // phase 'before' and 08:30 <= minute < 15:00
  punchIn(clock: ClockState): void;          // late when minute > 09:00
  punchOut(clock: ClockState): PaySlip;      // leaving early; phase becomes 'done'
  remaining(clock: ClockState): number;      // game minutes to 15:00 while working, else 0
  state(): ShiftState;
}
```

`update`: a new `clock.day` first closes yesterday (still `working` → `ended`, paid up to 15:00; still `before` and never punched → `skipped`, unless already emitted) and resets to `before`; then `ping` once when minute >= 510 and phase `before`; at minute >= 900: `working` → `ended` (not `leftEarly`), `before` → `skipped`; both leave phase `done`. `pay = Math.round(minutes * 1200 / 60)`, `minutes` from punch-in to punch-out or 15:00.

- [ ] Tests: clock starts day 1 08:00, `tick(65)` → "09:05"; `tick` across midnight increments `day`; `sleep()` at 16:00 → next day 08:00, at 02:00 → same day 08:00. Shift: `ping` exactly once at 08:30; cannot punch in at 08:00 or 15:00, can at 08:30 and 14:59; punch in 08:50, run to 15:00 → one `ended`, slip `{ minutes: 370, pay: 7400, late: false, leftEarly: false }`; punch in 09:30 → `late`; `punchOut` at 11:00 after 09:00 → `{ minutes: 120, pay: 2400, leftEarly: true }` and no later `ended`; never punching → one `skipped` at 15:00 and none after; sleeping while working (day changes) → `ended` paid to 15:00, then phase `before` on the new day; `state()` round-trips through the constructor mid-shift; calling `update` many times with the same clock emits nothing new.
- [ ] Fail, implement, pass, commit "Keep the time of day and the hours of her shift".

### Task 2: Frustration, stars and the save

**Files:** Create `src/explore/mood.ts`, `src/explore/saveGame.ts`; Test `src/explore/mood.test.ts`

```ts
// mood.ts
export const MOOD = { start: 60, burstTo: 40, skipped: 15, ignored: 5 };
export type MoodState = { value: number; lightDays: number; lightToday: boolean };
export class Mood {
  constructor(state?: MoodState);
  get value(): number; get lightDays(): number;
  newDay(): void;                 // value 60, lightToday false
  endure(by: number): void;       // up, capped at 100
  vent(by: number): boolean;      // down, floored at 0; true the first time in a day it reaches 0 (lightDays + 1)
  get canBurst(): boolean;        // value >= 100
  burst(): boolean;               // when canBurst: value 40, returns true; otherwise false and no change
  state(): MoodState;
}
export class Wanted {
  stars: number;                                  // 0–5
  add(by: number): void; set(to: number): void; clear(): void;
  update(dt: number, seen: boolean): void;        // unseen for 20 s in a row: −1 star and the 20 s start again; seen resets the 20 s
}
// saveGame.ts
export const SAVE_KEY = 'kadoma-life-v1';
export type Save = { v: 1; clock: ClockState; shift: ShiftState; mood: MoodState; yen: number; items: Record<string, number> };
export type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export function loadSave(store: Store): Save | null;      // null when missing, unparsable, another `v`, or any field of the wrong type or out of range; never throws
export function writeSave(store: Store, save: Save): void; // never throws (quota, private mode)
export function clearSave(store: Store): void;
```

- [ ] Tests: mood starts 60; `endure(50)` caps at 100 and `canBurst`; `burst()` → 40 and false when below 100; `vent(70)` from 60 → 0, returns true once, `lightDays` 1; a second `vent` the same day returns false; after `newDay()` reaching 0 again returns true and `lightDays` 2. Wanted: `add(7)` caps at 5; 19 s unseen keeps the stars, 20 s removes one, 60 s removes three; being seen at 19 s restarts the count; never below 0. Save: round-trips through a `Map`-backed store; returns null for `'{'`, for `v: 2`, for a negative `yen`, for `minute: 2000`, for a missing field, and for a store whose `getItem` throws; `writeSave` on a store whose `setItem` throws does not throw.
- [ ] Fail, implement, pass, commit "Track how fed up she is, how wanted she is, and remember it".

### Task 3: The eighteen situations

**Files:** Create `src/explore/situations.ts`; Test `src/explore/situations.test.ts`

```ts
import type { CustomerKind } from './storeCrowd';   // Task 4 adds 'grandpa' and 'kid'; until then type the field as string
export type Who = 'customer' | 'manager' | 'clerk' | 'fryer';
export type Gesture = 'scan' | 'carry' | 'shoo' | 'eat' | 'shout' | 'flee';
export type Choice = {
  label: string; reply: string;                 // the button, and what happens, both Vietnamese
  endure?: number; vent?: number; stars?: number; gesture?: Gesture;
  effect?: 'punchOut' | 'freeForAll';
  handsOver?: 'alcohol' | 'tobacco' | 'tea' | 'candy' | 'nothing';
};
export type Situation = {
  id: number; who: Who; kind?: string; at?: 'till' | 'shelf'; when?: 'late' | 'closing';
  ageCheck?: boolean; minor?: boolean; line: string; right: Choice; wrong: Choice[];
};
export const SITUATIONS: Situation[];
export type Mischief = { id: 'snack' | 'nap' | 'mic' | 'walkout'; label: string; reply: string; vent: number; stars: number; gesture?: Gesture };
export const MISCHIEF: Mischief[];
export const CAUGHT: { line: string; meek: Choice; talkBack: Choice };
```

Write all 18 from spec 6.4 (rows 1–12) and 6.4.1 (rows 13–18), keeping each row's story; lines and replies are short, funny Vietnamese. Mapping: 1, 2, 3, 11 `customer` at `till`; 4, 12 `customer` at `shelf`; 5 `customer` kind `tipsy` at `shelf`; 6 `manager`; 7 `manager` when `closing` (its first wrong choice has `effect: 'punchOut'`); 8 `manager` when `late`; 9 `fryer` (wrong: `gesture: 'eat'`); 10 `clerk`; 11's wrong choice has `effect: 'freeForAll'` and `gesture: 'shout'`; 13 kind `grandpa`, 14 `granny`, 15 `student` (`minor`), 16 `kid` (`minor`), 17 `parent`, all at `till` with `ageCheck`; 18 `manager` with `ageCheck`. Where the spec row gives two ways to misbehave, `wrong` has two entries. Every `right` has `endure` 5–8 and no `vent`/`stars`; every `wrong` has `vent` 10–25 and `stars` 1–2. `ageCheck` choices carry `handsOver`. `MISCHIEF`: snack (eat off the shelf, vent 10, stars 1, gesture eat), nap (vent 12, stars 1), mic (vent 15, stars 2, gesture shout), walkout (vent 10, stars 1). `CAUGHT.meek`: label "Dạ...", `endure: 5`; `CAUGHT.talkBack`: label "Cãi lại", `vent: 15`.

- [ ] Tests: ids are exactly 1..18; every situation has a non-empty `line`, a `right` and at least one `wrong`; the ranges above hold for every choice; every label and reply is non-empty and at most 90 characters; rows 13–18 have `ageCheck` and every one of their choices has `handsOver`; in rows with `minor`, no choice has `handsOver` `'alcohol'` or `'tobacco'`; exactly one situation has `when: 'late'` and one `'closing'`; `effect: 'punchOut'` appears only in row 7; no text contains a capitalised personal name pattern from this list: Tanaka, Sato, Suzuki, Yamada; `MISCHIEF` ids are the four listed, each with `vent` > 0.
- [ ] Fail, implement, pass, commit "Write the eighteen things that happen on her shift".

### Task 4: Customers the day can direct

**Files:** Modify `src/explore/storeCrowd.ts`, `src/explore/storeLife.ts` (figures for the two new kinds only); Test `src/explore/storeCrowd.test.ts` (append)

```ts
export type CustomerKind = 'office' | 'student' | 'granny' | 'worker' | 'parent' | 'tipsy' | 'grandpa' | 'kid';
// WALK_SPEED adds grandpa 0.8, kid 1.3. Arrival shares: office 28, student 18, granny 13, grandpa 10, worker 13, parent 13, tipsy 5, kid 0.
class StoreCrowd {
  invite(kind: CustomerKind): void;   // the next customer to arrive is of this kind; one invitation is kept at a time
  hold(id: number): void;             // that customer stands where it is, timers stopped, until released; unknown ids are ignored
  release(id: number): void;
  sendOut(id: number): void;          // released and leaving now, whatever it was doing; emits no `paid`
  scatter(): void;                    // everyone queueing or paying goes back to browse one more shelf
  freeze(seconds: number): void;      // everybody stands still for that long; arrivals wait
}
```

`storeLife.ts`: a `grandpa` look (grey hair, cardigan, `broad`) and a `kid` look (bright top, short trousers) whose `Person` root is scaled to 0.62 of normal.

- [ ] Tests (append; existing tests unchanged): an invited `kid` is the next `entered`; without an invitation no `kid` ever arrives in 600 s; a held paying customer is still `paying` at the till 60 s later and pays and leaves within 30 s of `release`; while one is held at register 0 the queue behind waits and nobody walks through the held customer's spot; `sendOut` of a held paying customer yields `left` with no `paid` for that id; `scatter()` leaves nobody `queueing` or `paying` in the next step and all of them later pay and leave; during `freeze(5)` no customer's (x, z) changes and nobody enters, afterwards the shop runs on; `hold(999)` does nothing; the run helper's invariants (limit, `shown` standable) hold throughout.
- [ ] Fail, implement, pass, commit "Let the day hold a customer at the till, call one in and send one off".

### Task 5: A manager who comes after her

**Files:** Modify `src/explore/storeStaff.ts`; Test `src/explore/storeStaff.test.ts` (append)

```ts
export type StaffState = 'post' | 'walking' | 'working' | 'backroom' | 'scolding' | 'chasing';
class StoreStaff {
  pursue(target: Point | null, stars: number): void;
  get caught(): boolean;              // a chaser has stayed within 0.9 m of the target for 0.5 s
  sees(target: Point): boolean;       // the manager is not in the back room and within 12 m of the target
  stall(seconds: number): void;       // manager and clerk stand still for that long
  tend(register: number, on: boolean): void;   // the player is behind that till; staffed(register) is then true
}
```

`pursue` is called every frame with her position and the current stars. 0 stars or `null`: both go back to what they were doing (clerk to the till, manager to his rounds). 1–2: the manager walks at 1.6 m/s until within 1.3 m of her, then stands `scolding`, facing her. 3–5: the manager is `chasing` at 3.2 m/s. At 5 the clerk chases too at 3.0 m/s and the till is unstaffed. Chasers re-plan with `nav.path` at most every 0.5 s towards the standable point nearest her; when no path exists they keep the last one. `caught` resets when the stars drop below 3 or a `stall` begins. Movement uses `storeWalk.ts`.

- [ ] Tests (append; existing unchanged): with 2 stars and her standing at a browse pose the manager ends `scolding` within 1.5 m of her inside 30 s and `caught` stays false; with 3 stars and her standing still, `caught` becomes true inside 30 s; with 3 stars and her moving away along the aisles at 3.6 m/s for 20 s she is never caught; at 5 stars the clerk's state is `chasing` and `staffed(0)` is false; back to 0 stars: within 40 s the clerk is `post` again and the manager is back on his rounds (visits a patrol stop); `sees` is false while the manager is `backroom` and true when he stands 5 m from her on the floor; `stall(3)` keeps both in place for 3 s; `tend(1, true)` makes `staffed(1)` true; nobody ever fails `canStandIn(L, m, 0.25)`.
- [ ] Fail, implement, pass, commit "Send the manager after her when she has stars".

### Task 6: Who raises what, and when

**Files:** Create `src/explore/shiftDirector.ts`; Test `src/explore/shiftDirector.test.ts`

```ts
export type Raised = { situation: Situation; customer?: number; at: Point; age: number };
export type DirectorEvent = { type: 'raised'; raised: Raised } | { type: 'ignored'; raised: Raised };
export class ShiftDirector {
  constructor(layout: StoreLayout, crowd: StoreCrowd, staff: StoreStaff, random: () => number);
  get raised(): Raised | null;
  update(dt: number, now: { minute: number; late: boolean }): DirectorEvent[];
  near(player: Point): Raised | null;    // the raised situation when she is within 1.8 m of where it is
  settle(): void;                        // a choice was made: a held customer is released; nothing is raised
  close(): void;                         // she left or the shift ended: as settle, and nothing more is raised until update runs again
}
```

Only one situation is raised at a time. The first comes 8 s after the director starts, each next one 25–40 s after the last was settled or ignored. Choosing: `when: 'late'` first if `now.late` and not yet used; `when: 'closing'` once `now.minute >= 890`; otherwise a random unused one whose character is available now — `customer` at `till`: a customer in state `paying` (of `kind` when given), who is held; `customer` at `shelf`: a standing `browsing` customer (of `kind` when given), held; `manager`: when he is not `backroom`; `clerk`: always; `fryer`: always, at `layout.registers[1].staff`. If the needed `kind` is not in the shop, `crowd.invite(kind)` and choose another now. When every situation has been used, all become unused again. `at` follows the character each update. Not settled within 40 s: `ignored`, and a held customer is `sendOut`. `age` counts seconds since it was raised.

- [ ] Tests (real `StoreCrowd` and `StoreStaff` on `FAMILYMART_FURUKAWA`, seeded): nothing is raised before 8 s; within 60 s one is raised; never two at once over 20 minutes; with `late: true` the first raised has `when === 'late'`; at `minute: 895` the next raised has `when === 'closing'`, and it is raised only once; a raised till customer stays `paying` until `settle()`, then pays and leaves; unsettled for 40 s → one `ignored` event and that customer leaves without `paid`; after `settle()` the next comes no sooner than 25 s and no later than 40 s plus the time for a character to become available (allow 90 s); over 60 minutes with `settle()` 5 s after each raise, at least 12 different situation ids occur and a `kid` and a `grandpa` have each come in; `near` is null from 3 m and the raised one from 1 m; after `close()` `raised` is null and no customer is held.
- [ ] Fail, implement, pass, commit "Decide who makes trouble for her, and when".

### Task 7: Her working life as one object

**Files:** Create `src/explore/workLife.ts`; Test `src/explore/workLife.test.ts`

```ts
export type SpotId = 'exit' | 'shop' | 'rest' | 'clock' | 'nap' | 'mic' | 'snack';
export type LifeEvent =
  | { type: 'toast'; text: string }
  | { type: 'phone'; text: string; route: boolean }
  | { type: 'choice'; title: string; line: string; labels: string[]; pick(index: number): LifeEvent[] }
  | { type: 'slip'; slip: PaySlip; lightDays: number }
  | { type: 'gesture'; gesture: Gesture }
  | { type: 'light' };
export type WorkStore = { layout: StoreLayout; crowd: StoreCrowd; staff: StoreStaff };
export class WorkLife {
  readonly clock: GameClock; readonly shift: Shift; readonly mood: Mood; readonly wanted: Wanted;
  constructor(wallet: WalletState, save: Save | null, random: () => number);
  enterStore(store: WorkStore): void;         // she walked into the work FamilyMart
  leaveStore(): LifeEvent[];                  // she walked out (or was moved out): closes the director; walking out on shift is the `walkout` mischief, once per shift
  update(dt: number, player: Point, paused: boolean): LifeEvent[];
  prompt(player: Point, spot: SpotId | null): string | null;    // what F would do here, or null to fall back to the game's own prompt
  interact(player: Point, spot: SpotId | null): LifeEvent[] | null;   // null: not handled here
  caught(): LifeEvent[];                      // a chaser reached her (in the store or on the street)
  escaped(): LifeEvent[];                     // the street chase gave up: stars cleared
  burst(): LifeEvent[];                       // "Xả hết!"
  sleep(): LifeEvent[];                       // at home
  save(): Save;
}
```

Rules: `update` with `paused` does nothing. Otherwise: tick the clock; apply `Shift.update` (`ping` → phone "Tới ca rồi! Ca 09:00–15:00 ở FamilyMart." with `route: true`; `ended` → pay into the wallet, `slip` event; `skipped` → `mood.vent(15)`, phone with a funny voicemail from the manager, no pay); a new day → `mood.newDay()`; in the store and working: run the director (`raised` → toast naming who wants her; `ignored` → `vent(5)`, 1 star, toast), `staff.pursue(player, stars)`, `wanted.update(dt, staff.sees(player))`, `staff.tend(1, …)` when she stands within 1 m of `registers[1].staff`, and `caught()` when `staff.caught`. Out of the store, `wanted.update(dt, false)`. `prompt`/`interact`: a raised situation within reach wins ("Nói chuyện với …" → a `choice` event whose `pick` applies the choice exactly once: `endure`/`vent`/`stars`, `gesture`, `reply` as a toast, `effect`, `settle()`, and `light` when the meter first reaches 0); spot `clock`: "Bấm thẻ vào ca" when `canPunchIn`, "Bấm thẻ về sớm" while working (→ slip), otherwise no prompt; a late punch-in sets the director's `late`; spots `snack`, `nap`, `mic` only while working, each applying its `MISCHIEF` (snack also adds an `onigiri` to the wallet's items without paying); `nap` moves the clock on 30 game minutes; spot `rest` → `sleep()`. `caught()` → a `choice` of `CAUGHT.meek` (stars 0) and `CAUGHT.talkBack` (stars 2, `staff.stall(3)`). `burst()` when `mood.canBurst`: meter to 40, `crowd.freeze(2)`, `staff.stall(2)`, gesture `shout`, toast; otherwise nothing. `sleep()`: clock to the next morning, toast; an unfinished shift is settled by `Shift.update` on the next `update`. `effect: 'punchOut'` punches out with a slip; `'freeForAll'` calls `crowd.scatter()`. Restoring a `Save` restores clock, shift, mood and wallet; stars are not saved.

- [ ] Tests (seeded, real store objects): a whole day — from 08:00 `update` in 1 s steps: a `phone` with `route` at 08:30; `enterStore`; `interact(clock spot)` at 08:50 → working; a situation is raised and `prompt` near it names it; `interact` gives a `choice`; picking the wrong choice lowers the meter by its `vent`, adds its stars and returns its reply as a toast; picking the same `pick` again changes nothing (Review Focus 4); with 3 stars and her standing still `update` yields a `choice` from `CAUGHT`; `talkBack` leaves 2 stars; run to 15:00 → one `slip` with `pay: 7400` and the wallet up by 7400; `sleep()` then `update` → day 2, 08:00, meter 60. Doing nothing for a whole day (never entering): one phone at 08:30, one voicemail phone at 15:00, meter 45, wallet unchanged, and day 2 starts normally with a new 08:30 phone (Review Focus 3). Wrong choices never lower the wallet: over 3 seeded days of always picking `wrong[0]`, the wallet never decreases and every day pays 7400 unless she punched out early. Reaching 0 emits `light` once per day. `burst()` below 100 returns nothing; at 100 it sets 40. `leaveStore()` while a customer is held releases them (`crowd` has no held customer; they leave) and nothing stays raised; `sleep()` mid-chase clears the stars (Review Focus 2). `save()` then a new `WorkLife` from it mid-shift: same day, minute, phase `working`, meter and wallet (Review Focus 1); a `Save` whose shift day is older than its clock day starts the new day cleanly. `update(…, paused = true)` changes nothing.
- [ ] Fail, implement, pass, commit "Run her day from the phone call to the payslip".

### Task 8: Put the day on screen

**Files:** Create `src/explore/lifeHud.ts`, `src/explore/life.css`; Modify `src/explore/main.ts`, `src/explore/interiors.ts`, `src/explore/storeLayout.ts` (optional `spots`), `src/explore/familyMartLayout.ts` (its `spots`), `src/explore/storeLife.ts` (`mark`), `src/explore/hud.ts` (help text only), `README.md`, `AGENTS.md`; Test `src/explore/storeRoom.test.ts` (append)

```ts
// lifeHud.ts — builds its own elements inside `app`; no-op safe to import in Node (nothing runs at import)
export function makeLifeHud(app: HTMLElement): {
  dialogs: HTMLDialogElement[];                                   // choice and payslip
  setClock(day: number, label: string): void;                     // "Ngày 3 · 09:41"
  setShift(text: string | null): void;                            // "Ca 09:00–15:00 · còn 2h10", or hidden
  setMood(value: number, canBurst: boolean): void;                // the "Uất ức" bar; shows the "Xả hết!" button at 100
  setStars(stars: number): void;                                  // a row of 5, hidden at 0
  phone(text: string, action?: { label: string; run(): void }): void;   // a card that slides in and leaves after 8 s or on tap
  choose(title: string, line: string, labels: string[], pick: (index: number) => void): void;
  slip(slip: PaySlip, lightDays: number): void;                   // payslip: hours, pay, "Trừ lương: ¥0 (quản lý dọa vậy thôi)", "Số ngày nhẹ lòng"
  light(): void;                                                  // "Nhẹ cả người!" celebration
  burst: HTMLButtonElement; mute: HTMLButtonElement; restart: HTMLButtonElement;
};
// storeLayout.ts: StoreLayout gains  spots?: { snack: Point; nap: Point; mic: Point }
// familyMartLayout.ts: spots { snack: (4.9, -1.1), nap: (7.4, -3.5), mic: (-8.2, 2.4) }
// interiors.ts: InteriorSpot['id'] is SpotId; a layout room adds spots `clock` at layout.timeClock (radius 1.0) and, when the layout has `spots`, `snack`, `nap`, `mic` (radius 0.9); the home's `rest` label becomes "Ngủ tới sáng mai"; the home entrance is named "Nhà mình"
// storeLife.ts: mark(at: Point | null): void — a bobbing "!" sprite above that point, hidden for null; disposed with the rest
```

`main.ts`: build `WorkLife` from `loadSave(localStorage)` (the wallet starts from the save; day 1 08:00 at home otherwise) and `makeLifeHud`; add the life dialogs to `paused()` and to `WalkInput`'s dialog list; each frame call `life.update(dt, point, paused())` and turn events into HUD calls (`phone` with `route` offers "Chỉ đường" → `navigation.go` to the work FamilyMart; `gesture` → `player.play?.(gesture)` through an optional call, since `play` arrives from another branch; `choice` → `choose`, applying the events `pick` returns); gate `interior.update` on `!paused()`; set `interior.life.crowd.hour` from the clock; call `life.enterStore`/`leaveStore` when she enters or leaves `familymart-work` (every exit path goes through `leaveInterior`); the prompt and F ask `life.prompt`/`life.interact` first and fall back to the existing behaviour (`shop`, `exit`); the old +¥500 rest is removed; show the raised situation with `interior.life.mark`; HUD setters every frame (cheap, change-checked); save every 5 s and after `slip`, `sleep` and a pick; `restart` asks for confirmation, clears the save and reloads; `mute` toggles `sound.muted`; R still only moves her home. DEV: `?clock=HH:MM` sets the time; `walkLife` exposes the `WorkLife`. Help dialog: add the shift, F on "!" and the meter. `life.css` follows `walk.css` (same fonts, colours, radii) and keeps every new element clear of the joystick, the jump and run buttons, the minimap and the prompt on a 390 × 844 portrait and a 844 × 390 landscape screen.

- [ ] Tests (append to `storeRoom.test.ts`): the work FamilyMart room has spots `clock`, `snack`, `nap`, `mic`, all standable and each returned by `nearestInteriorSpot` at its own point; the old rooms have none of them; the home entrance's name is "Nhà mình" and its `rest` label "Ngủ tới sáng mai"; `StoreLife.mark` adds nothing that survives `dispose` (in Node it is a no-op).
- [ ] Fail, implement, pass.
- [ ] Screenshots with `scripts/screenshot.mjs` into `/tmp/phase2/`, opened and checked: street at start (clock, meter); `?clock=08:29` after 5 s (phone card with "Chỉ đường"); in the store on shift with a "!" raised (drive it through `walkLife` in a scratch copy of the screenshot script that evaluates page script before the picture); the choice card; stars with the manager chasing; the payslip; the same choice card at 390 × 844 and 844 × 390 (a scratch copy with another window size). Describe each in the report.
- [ ] README ("Explore on foot": her day, the meter, the stars; replace the +¥500 line), `AGENTS.md` (`?clock=`, `walkLife`). `npm test`, `npm run build`, commit "Show her day: the clock, the phone, the choices, the stars and the payslip".

### Task 9: The chase spills onto the street

**Files:** Create `src/explore/streetChase.ts`; Modify `src/explore/main.ts`; Test `src/explore/streetChase.test.ts`

```ts
export type ChaseState = 'idle' | 'chasing' | 'caught' | 'gaveUp';
export class StreetChase {
  readonly runner: { x: number; z: number; heading: number; speed: number };
  get active(): boolean;
  start(from: Point, home: Point): void;
  stop(): void;
  update(dt: number, player: Point, canStand: (p: Point) => boolean): ChaseState;
}
```

The manager runs straight at her at 4.6 m/s, sliding along walls the way the player's own movement does (try the full step, then each axis). `caught` when within 0.9 m for 0.5 s; `gaveUp` when he is more than 60 m from `home`, or after 25 s; both end the chase (`active` false, later updates `idle`).

`main.ts`: when she leaves `familymart-work` with 3 or more stars, 2 s later `start` at the entrance's exit point; draw the manager with a `Person` in the manager's look through the street's `people.update([...])`; `caught` → `life.caught()`; `gaveUp` → `life.escaped()` and a toast "Quản lý bỏ cuộc rồi!"; entering any building, sleeping or resetting stops it. A tall translucent yellow pillar stands on the work FamilyMart's entrance marker while `shift.canPunchIn`.

- [ ] Tests: standing still she is caught within 5 s from 10 m; running away at 5.55 m/s in open ground she is never caught and the state becomes `gaveUp` within 25 s; walking at 2.02 m/s she is caught; with a wall between them (a `canStand` that blocks a strip) the runner never enters the blocked strip; after `gaveUp` or `stop()` the state stays `idle` until `start`; more than 60 m from `home` → `gaveUp`.
- [ ] Fail, implement, pass. Screenshot the street chase (scratch script: give stars, leave the store, wait 4 s) and the pillar at `?clock=08:40`. `npm test`, `npm run build`, commit "Let the manager chase her out onto the street".
