# Poke Voices — Implementation Plan

> Executed inline with superpowers:executing-plans. Ledger: `.superpowers/sdd/poke-voices/progress.md` (worktree `.worktrees/poke-voices`, branch `devin/poke-voices`).

**Goal:** Situation cards with two buttons, Normal / Phá cách; every line of a situation spoken in Japanese by its character, in the tone of the line, with a subtitle; the lines drawn at random from a bank that Poke grows by daily PRs.

**Spec:** `docs/superpowers/specs/2026-12-04-poke-voices-design.md`

## Global Constraints

- No dependencies, no server, no API key. Bike mode unchanged.
- Numbers and consequences always come from `SITUATIONS`/`CAUGHT`; a bank entry only supplies words, tones and a gesture, and names (by `effect`/`handsOver`) which choice of its side it acts out.
- Tests in Node; `npm test` and `npm run build` clean after each task; commit per task; ledger line per task.

## Tasks

1. **Bank format and loader** — `src/explore/pokeBank.ts` (types `Speaker`, `Tone`, `Line`, `Branch`, `SituationLines`, `Bank`; `loadBank(raw): { bank, problems }` drops bad entries with a reason; `drawLines(bank, id, side, recent, random)`; `matchChoice(situation, side, branch)`), `src/explore/pokeBank.test.ts`. Rules: speaker/tone enums, 1–4 lines, `ja` 1–80 chars, `vi` 1–160 chars, gesture enum, effect/handsOver must match a choice of that side; unknown situation ids dropped.
2. **The bank** — `src/explore/pokeLines.json`: 18 situations × (≥2 openings, ≥3 normal, ≥3 wild), caught (≥3 meek, ≥3 talkBack), ping ≥3, voicemail ≥3. Test: the shipped bank loads with no problems and meets those counts; no line hands drink or tobacco to the minors' rows in words either way is guarded by the choice match.
3. **Two buttons in WorkLife** — `ask()`/`caught()` give a `choice` with labels `['Normal', 'Phá cách']` and `speech` (the opening); `pick` applies the matched choice's numbers once and returns a `speech` event with the branch's lines plus its gesture; phone ping / voicemail return `speech` too. Update workLife tests.
4. **Voice and subtitles** — `src/explore/voice.ts`: `voiceFor(speaker, tone, kind?) → { pitch, rate, volume }` (pure, tested) and a `Speaker` class queuing `speechSynthesis` utterances (`ja-JP`, one voice per speaker when the machine has several), muted with the game; subtitles in `lifeHud` (name, Japanese, Vietnamese), clear of the controls. main.ts wiring.
5. **Poke's instructions** — `docs/poke/prompt.md` (what to paste into Poke's chat: persona, rules, format, daily schedule, PR rules), `scripts/check-poke.mjs`? (no: `npm test` covers it). README section.
6. **Pictures, review, merge to main, push.**
