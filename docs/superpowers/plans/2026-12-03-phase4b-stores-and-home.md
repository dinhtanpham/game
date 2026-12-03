# Phase 4b: Every Store Its Own Room, and Her Home — Implementation Plan

> Executed inline with superpowers:executing-plans. Ledger: `.superpowers/sdd/phases-2-4/progress.md`.

**Goal:** Walking into the 7-Eleven, FamilyMart Ōwada, Kansai Super or Sugi Pharmacy opens its own `StoreLayout` room with its own staff, customers and door chime; her home gains a uniform on its hook and a table where eating what she bought eases the meter; the old shared room is gone.

**Spec:** `docs/superpowers/specs/2026-11-29-familymart-shift-life-design.md` section 8 (sections 2, 3, 9 bind every task).

## Global Constraints

- No new dependencies; models in code; signs are approximations. Bicycle mode unchanged.
- She is only a customer in the four new stores: no `WorkLife.enterStore`, no director, no chase there.
- Tests in Node (`src/explore/*.test.ts`); `npm test` and `npm run build` clean after every task; commit per task with the Devin footer.

## Review Focus

1. Every entrance other than home opens a layout room, and no two entrances share a layout.
2. The shop spot of each store lies on no customer's or clerk's usual path and is standable.
3. Extra cashiers in Kansai Super keep every lane's queue moving; customers never wait at an unmanned lane forever.
4. Eating at home never costs money or adds anything; with nothing to eat it says so and changes nothing.
5. Entering and leaving each store repeatedly leaves no meshes, signs, bubbles or markers behind.

### Task 1: What each store's people are like

`StoreLayout` gains optional `crew?: { tills?: number; extra?: { look: 'pharmacist'; at: Pose }[] }`, `shop?: Point`, `mix?: Partial<Record<CustomerKind, number>>`.
- `StoreCrowd` draws kinds from `layout.mix` (shares; missing kinds keep their default share) instead of the fixed shares when present.
- `StoreStaff`: registers `1 … tills-1` are manned by fixed cashiers (`staffed` true) — the clerk still minds register 0.
- Data: Kansai Super `tills: 4`, mix more `parent`/`granny`/`grandpa`; Sugi `tills: 1`, a pharmacist at the pharmacy counter's staff side, mix more `granny`/`parent`; Ōwada mix more `office`/`student`; 7-Eleven mix more `worker`/`tipsy`.
- Tests: a crowd over a mix of only `office` makes only office customers; Kansai Super over 300 s with tills 4: at least 3 different registers are paid at; the fixed cashiers count as staffed.

### Task 2: Each chain's look and sound

- `StoreLife` draws clerk and manager in the brand's uniform (`familymart` teal; `seven` white shirt with orange/green/red bands; `kansai` red apron over white; `sugi` blue polo, manager as pharmacist in white coat), fixed cashiers in the clerk's uniform, `crew.extra` figures; it rings `options.chime(brand)`.
- `SoundManager.chime(brand?)`: a short phrase per brand (FamilyMart keeps today's).
- Tests: `StoreLife` on each layout disposes everything it added; the people count equals customers + 2 + fixed cashiers + extras.

### Task 3: Wire the rooms to their doors; the old room goes

- Entrances `seven-eleven`, `familymart-owada`, `kansai-super`, `sugi-pharmacy` get their layouts; the shop spot is `layout.shop` when given (set for 7-Eleven, Kansai Super, Sugi where `beside(registers[0].customer, 1.1)` is in the way), else as now.
- The generic konbini room branch in `InteriorScene.enter` is removed; an entrance without a layout other than home is a programming error (throws).
- Tests replace "the other places still open on the old room": every entrance except home opens a layout room with an `exit` and a `shop` spot, both standable, and nearest at their own point; layouts are pairwise distinct.

### Task 4: Her home

- Home room: a uniform (teal shirt, black trousers) hangs on a hook by the door; the table gets a spot `eat` "Ăn món đã mua" (radius 1.2).
- `WorkLife.eat()`: takes one food item from the wallet (ids in `FOOD`: onigiri, famichiki, bento, pudding, sushi, wagyu, strawberry, ramen, snacks), `mood.vent(4)`, gesture `eat`, toast naming it; no food → toast "Chưa có gì để ăn. Ghé cửa hàng mua chút gì nhé!", nothing changes. `interact(…, 'eat')` calls it.
- Tests: eating takes exactly one item and never yen; the meter drops by 4 (light at 0 as usual); nothing to eat changes nothing; the home has `eat`, `rest`, `exit` spots, all standable.

### Task 5: Pictures, docs, review, merge

- Screenshots of each store (door view), Kansai lanes, Sugi pharmacy counter, the home with the uniform and the table prompt.
- README: the stores' insides, eating at home. Final whole-branch review of phases 2–4b; one fix pass; then merge `devin/life-phases-2-4` into `main` locally (not pushed), as the human partner asked.
