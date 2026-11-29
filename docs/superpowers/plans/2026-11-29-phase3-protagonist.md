# Phase 3: A Prettier Protagonist — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the walking game's protagonist in code so she matches the reference picture closely and moves like a person, without changing how the rest of the game drives her.

**Architecture:** `PlayerModel` keeps its public API and skeleton (joint positions, limb lengths, scale), so walking, jumping and the bicycle's hand/foot reach keep working. Geometry moves into focused builder modules; named work animations are pure functions of time in `playerActions.ts`, blended over the base pose.

**Tech Stack:** TypeScript strict, three.js 0.170 (procedural geometry and canvas textures only), `node --test` via `tsx`.

**Spec:** `docs/superpowers/specs/2026-11-29-familymart-shift-life-design.md` (section 7; sections 2, 3, 9 bind every task)

**Reference picture:** `/home/tanpham/test/game/public/textures/avatar-main-charactor.png` (read-only; front view, A-pose). Do not copy it into the repo or use it as a texture.

## Global Constraints

- No new dependencies and no model files; everything is built in code.
- Public API of `PlayerModel` is unchanged: `root`, `heading`, `visible` (get/set), `pose(point, speed, elapsed, dt, stance, hold, pedals, altitude)` with stances `'walk' | 'ride' | 'jump'`. One addition: `play(action: PlayerAction | null): void`.
- Skeleton is unchanged: root scale 0.97; shoulders at ±0.145, 1.335; hips at ±0.082, 0.873; upper arm 0.273, forearm 0.24; thigh 0.395, shin 0.45. The riding pose (hands on the grips, feet on the pedals) must still fit.
- Only files under `src/explore/` whose names start with `player` change, plus `AGENTS.md` if a command is added. `src/explore/main.ts` gets only a DEV-only viewing hook inside the existing `import.meta.env.DEV` block.
- New files go flat in `src/explore/`. Tests run in Node with no `document`: `PlayerModel` cannot be constructed there, so tests cover the pure modules.
- Cost: at most 40 draw calls and 30 000 triangles for the whole model; static parts that share a bone and a material are merged.
- Looks, from the reference: about 7.5 heads tall, slim; oval face with a soft chin; thin round metal glasses; black hair with a centre parting swept back into a low ponytail, wisps at the temples; petrol-teal crew-neck T-shirt with hemmed short sleeves, white "FamilyMart Staff" on her right chest and a green/white/blue badge on her left, tucked in; high-waisted wide straight black trousers with waistband, button, belt loops, pockets and front creases; cream trainers with tan soles, laces and panels; hands with fingers; no gaps at elbows and knees.
- `npm test` passes in full and `npm run build` is clean after every task. Commit after every task, sentence-style subject, ending with the two Devin footer lines.

## Review Focus

1. Riding the bicycle (press E): hands reach the grips and feet the pedals as before.
2. The camera coming close (`cameraDistance <= 0.8` hides her): nothing of the new model is left visible when hidden.
3. Running and jumping: hair, glasses and hands stay attached and do not poke through the body.
4. `software` rendering (`?quality=low`): she is still readable at low resolution without shadows.
5. An action played while riding or jumping does not break those poses (actions apply only in stance `walk`).

---

### Task 1: Proportions and the action library (pure)

**Files:** Create `src/explore/playerProportions.ts`, `src/explore/playerActions.ts`; Test `src/explore/playerActions.test.ts`

**Interfaces — Produces:**

```ts
// playerProportions.ts — the skeleton constants above, plus HEAD_HEIGHT and HEIGHT so that HEIGHT / HEAD_HEIGHT is 7.5 ± 0.3
export const RIG: { scale: number; shoulder: [number, number]; hip: [number, number]; upperArm: number; forearm: number; thigh: number; shin: number };
export const HEAD_HEIGHT: number, HEIGHT: number;
// playerActions.ts
export type PlayerAction = 'scan' | 'carry' | 'shoo' | 'eat' | 'shout' | 'flee';
export type ActionPose = {
  arms: [number, number]; armsOut: [number, number]; elbows: [number, number];   // radians, [left, right]
  head: [pitch: number, yaw: number]; torso: [pitch: number, yaw: number]; mouth: number;   // mouth 0..1 open
  weight: number;   // 0..1 how much the action overrides the base pose
};
export const ACTIONS: Record<PlayerAction, { duration: number; loop: boolean }>;
export function actionPose(action: PlayerAction, t: number): ActionPose;
```

Durations: scan 1.2 s, shoo 1.6 s, eat 2.4 s, shout 1.8 s (one-shots); carry and flee loop with a 1 s period.

- [ ] Write tests: `HEIGHT / HEAD_HEIGHT` is within 7.2–7.8; `RIG` equals the constants in Global Constraints; for every action and t sampled every 0.02 s over its duration: all angles are finite and within ±π, `mouth` and `weight` within 0..1, consecutive samples differ by at most 0.35 rad (no jumps); one-shots have `weight` 0 at t = 0 and at t = duration; looping ones are periodic (`actionPose(a, t)` equals `actionPose(a, t + 1)` within 1e-6); `shout` reaches `mouth > 0.8`; `eat` brings the right hand up (`arms[1] < -1`) at some t; `shoo` swings `armsOut[1]` through at least 0.6 rad.
- [ ] Run them and see them fail; implement; run and see them pass; commit "Give her proportions and work gestures as plain numbers".

### Task 2: Head, face, glasses and hair

**Files:** Create `src/explore/playerHead.ts`; Modify `src/explore/playerModel.ts`

**Interfaces — Produces:** `export function buildHead(materials): { group: THREE.Group; lids: THREE.Object3D[]; jaw: THREE.Object3D; ponytail: THREE.Object3D[] }` — `lids` rotate about x to close the eyes, `jaw` opens the mouth, `ponytail` is a chain of 3 links from the nape.

- [ ] Build: a sculpted head (deformed sphere or lathe: narrower jaw, soft chin, cheeks), a real nose, upper and lower lips, eyeballs with iris, pupil and highlight set into shallow sockets, upper lids, brows, lashes, ears; thin round glasses with bridge and temples; hair as a centre-parted cap swept back, volume at the back, wisps at the temples, a tie and a three-link ponytail. Replace the old head, hair and glasses in `PlayerModel`; keep `faceTexture` only if a skin-tone gradient still needs it.
- [ ] In `pose`: blink every 3–6 s for 0.12 s; the ponytail links lag behind head movement and swing with gait and jumps.
- [ ] Add the DEV-only viewing hook: `?look=front|side|back|face` freezes her in a relaxed stand outside her house, hides the HUD (`#app` hidden) and places the camera 2.6 m away at chest height on that side (`face`: 0.7 m from the head). Document it in `AGENTS.md`.
- [ ] Screenshot `?look=face` and `?look=front` (see `AGENTS.md`; use `scripts/screenshot.mjs`, without `quality=low`), open them beside the reference picture and iterate until the face reads as the same person. `npm test`, `npm run build`, commit "Sculpt her face, glasses and hair".

### Task 3: Body, clothes, hands and shoes

**Files:** Create `src/explore/playerBody.ts`; Modify `src/explore/playerModel.ts`

**Interfaces — Produces:** `export function buildBody(materials): { torso: THREE.Group; arm(side: -1 | 1): { upper: THREE.Group; fore: THREE.Group }; leg(side: -1 | 1): { thigh: THREE.Group; shin: THREE.Group } }` attached to the existing joints.

- [ ] Build: torso with sloped shoulders, a slight bust and a waist; crew-neck collar; sleeve hems; the chest print (text and badge) as a canvas texture on the shirt front; shirt tucked into a waistband with button, belt loops, pocket lines and a pressed crease down each wide straight leg; trainers with sole, toe cap, laces, side panels and heel tab; hands with a palm, four fingers and a thumb, slightly curled; spheres at elbows and knees so no gap opens when they bend.
- [ ] Merge static meshes per bone and material; check the draw-call and triangle budget with `walkInfo()` (DEV) before and after, and record the numbers in the commit body.
- [ ] Screenshot `?look=front`, `side`, `back`; compare with the reference; iterate. Also screenshot her riding (DEV: `walkActions.toggleBike()` via `scripts/screenshot.mjs` is not possible, so add `&ride=1` to the DEV hook to mount the bicycle) and check hands on grips, feet on pedals. `npm test`, `npm run build`, commit "Dress her as in the picture, down to her fingers and laces".

### Task 4: Idle life and work gestures

**Files:** Modify `src/explore/playerModel.ts`

- [ ] `play(action)`: starts `action` at t = 0 (null stops it); one-shots end by themselves; in `pose`, when the stance is `walk`, blend `actionPose(action, t)` over the base pose by its `weight` (arms, elbows, head, torso, jaw); stances `ride` and `jump` ignore actions. `flee` also raises the running arm swing.
- [ ] Idle when standing still: chest rises with breathing (about 0.25 Hz), weight shifts from leg to leg every few seconds, the head makes small turns.
- [ ] Extend the DEV hook with `&act=<action>` to play an action on a loop for screenshots; screenshot each action once at its peak and check it reads as the gesture. `npm test`, `npm run build`, commit "Let her breathe, shift her weight and act out her shift".

### Task 5: Pictures for the author

- [ ] With the final model, save `front.png`, `side.png`, `back.png`, `face.png`, `ride.png` and one per action under `/tmp/phase3/` (full quality). Write `/tmp/phase3/README.md` listing each with one line on what it shows and any difference from the reference you could not close. Do not commit them.
