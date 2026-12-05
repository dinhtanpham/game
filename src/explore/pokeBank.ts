import { CAUGHT, SITUATIONS, type Choice, type Gesture } from './situations';
import { POLICE_CAUGHT, STREET_SITUATIONS } from './streetSituations';

/** Who speaks a line: her, or the other side of a situation. */
export type Speaker = 'her' | 'customer' | 'manager' | 'clerk' | 'passerby' | 'police';
/** How a line is said; the voice follows it. */
export type Tone = 'normal' | 'angry' | 'sarcastic' | 'happy' | 'scared' | 'whisper' | 'shout';
/** One line, spoken in Japanese (`ja`) and shown with its Vietnamese (`vi`). An empty `ja` is shown and not spoken. */
export type Line = { speaker: Speaker; tone: Tone; ja: string; vi: string; kind?: string };
/**
 * One way a situation goes on, in words: up to four lines and her gesture. `effect` and `handsOver` name the choice of
 * its side that it acts out; the numbers and what happens come from that choice, never from the words.
 */
export type Branch = { lines: Line[]; gesture?: Gesture; effect?: Choice['effect']; handsOver?: Choice['handsOver']; choice?: number };
export type Side = 'normal' | 'wild';
export type SituationLines = { openings: Line[]; normal: Branch[]; wild: Branch[] };
/** What Poke writes: the lines of each situation by id, of being caught, of the 08:30 call and of the manager's voicemail. */
export type Bank = {
  situations: Record<number, SituationLines>; caught: SituationLines; ping: Line[][]; voicemail: Line[][];
  street: Record<number, SituationLines>; policeCaught: SituationLines;
  /** What the three neighbours whisper to each other across the lane, a few lines each time; each line names which of them says it in `kind`. */
  gossip: Line[][];
};

export const SPEAKERS: Speaker[] = ['her', 'customer', 'manager', 'clerk', 'passerby', 'police'];
export const TONES: Tone[] = ['normal', 'angry', 'sarcastic', 'happy', 'scared', 'whisper', 'shout'];
const GESTURES: Gesture[] = ['scan', 'carry', 'shoo', 'eat', 'shout', 'flee'];
const MAX_LINES = 4, MAX_JA = 80, MAX_VI = 160, RECENT = 3;
const SAID_FALLBACK = {
  ping: 'Tới ca rồi! Ca 09:00–15:00 ở FamilyMart.',
  voicemail: 'Lời nhắn của Quản lý (店長): “Hôm nay em quên ca à?! Mai nhớ tới nhé!”',
};

type Fields = Record<string, unknown>;
const fields = (value: unknown): value is Fields => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown, max: number) => typeof value === 'string' && value.trim().length > 0 && [...value].length <= max;

function lineOf(value: unknown): Line | string {
  if (!fields(value)) return 'a line is not an object';
  if (!SPEAKERS.includes(value.speaker as Speaker)) return `unknown speaker ${String(value.speaker)}`;
  if (!TONES.includes(value.tone as Tone)) return `unknown tone ${String(value.tone)}`;
  if (!text(value.ja, MAX_JA)) return `ja must be 1–${MAX_JA} characters`;
  if (!text(value.vi, MAX_VI)) return `vi must be 1–${MAX_VI} characters`;
  const line: Line = { speaker: value.speaker as Speaker, tone: value.tone as Tone, ja: value.ja as string, vi: value.vi as string };
  if (typeof value.kind === 'string' && value.kind.length <= 12) line.kind = value.kind;
  return line;
}

function linesOf(value: unknown): Line[] | string {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_LINES) return `a branch needs 1–${MAX_LINES} lines`;
  const lines: Line[] = [];
  for (const raw of value) {
    const read = lineOf(raw);
    if (typeof read === 'string') return read;
    lines.push(read);
  }
  return lines;
}

/** The choices of `side` that `branch` may act out: those with its very `effect` and `handsOver`. */
function matches(choices: Choice[], branch: Pick<Branch, 'effect' | 'handsOver'>): Choice[] {
  return choices.filter(c => (c.effect ?? null) === (branch.effect ?? null) && (c.handsOver ?? null) === (branch.handsOver ?? null));
}

/** A card's two ways out: a situation's own, or the two answers to being caught. */
type Ways = { right: Choice; wrong: Choice[] };
const CAUGHT_WAYS: Ways = { right: CAUGHT.meek, wrong: [CAUGHT.talkBack] };
const POLICE_WAYS: Ways = { right: POLICE_CAUGHT.meek, wrong: [POLICE_CAUGHT.talkBack] };

function choicesOf(ways: Ways, side: Side): Choice[] {
  return side === 'normal' ? [ways.right] : ways.wrong;
}

function branchOf(value: unknown, choices: Choice[]): Branch | string {
  if (!fields(value)) return 'a branch is not an object';
  const lines = linesOf(value.lines);
  if (typeof lines === 'string') return lines;
  if (value.gesture !== undefined && !GESTURES.includes(value.gesture as Gesture)) return `unknown gesture ${String(value.gesture)}`;
  const branch: Branch = { lines };
  if (value.gesture !== undefined) branch.gesture = value.gesture as Gesture;
  if (value.effect !== undefined && value.effect !== null) branch.effect = value.effect as Branch['effect'];
  if (value.handsOver !== undefined && value.handsOver !== null) branch.handsOver = value.handsOver as Branch['handsOver'];
  if (value.choice !== undefined) {
    if (!Number.isInteger(value.choice) || (value.choice as number) < 0 || (value.choice as number) >= choices.length) return `no choice ${String(value.choice)} on its side`;
    branch.choice = value.choice as number;
    if (!matches([choices[branch.choice]], branch).length) return `choice ${branch.choice} has another effect or handsOver`;
  }
  if (!matches(choices, branch).length) return `no choice of its side has effect ${branch.effect ?? 'none'} and handsOver ${branch.handsOver ?? 'none'}`;
  return branch;
}

function entryOf(value: unknown, of: Ways, where: string, problems: string[]): SituationLines {
  const entry: SituationLines = { openings: [], normal: [], wild: [] };
  if (!fields(value)) {
    problems.push(`${where}: not an object`);
    return entry;
  }
  (Array.isArray(value.openings) ? value.openings : []).forEach((raw, i) => {
    const read = lineOf(raw);
    if (typeof read === 'string') problems.push(`${where}.openings[${i}]: ${read}`);
    else entry.openings.push(read);
  });
  for (const side of ['normal', 'wild'] as const) {
    (Array.isArray(value[side]) ? value[side] : []).forEach((raw, i) => {
      const read = branchOf(raw, choicesOf(of, side));
      if (typeof read === 'string') problems.push(`${where}.${side}[${i}]: ${read}`);
      else entry[side].push(read);
    });
  }
  return entry;
}

function saidOf(value: unknown, where: string, problems: string[]): Line[][] {
  const said: Line[][] = [];
  (Array.isArray(value) ? value : []).forEach((raw, i) => {
    const lines = linesOf(raw);
    if (typeof lines === 'string') problems.push(`${where}[${i}]: ${lines}`);
    else said.push(lines);
  });
  return said;
}

/** Reads Poke's bank: whatever does not follow the format, or would act out no choice of its side, is left out with a reason. */
export function loadBank(raw: unknown): { bank: Bank; problems: string[] } {
  const problems: string[] = [];
  const empty = (): SituationLines => ({ openings: [], normal: [], wild: [] });
  const bank: Bank = { situations: {}, caught: empty(), ping: [], voicemail: [], street: {}, policeCaught: empty(), gossip: [] };
  if (!fields(raw)) return { bank, problems: ['the bank is not an object'] };
  for (const [id, value] of Object.entries(fields(raw.situations) ? raw.situations : {})) {
    const situation = SITUATIONS.find(s => String(s.id) === id);
    if (!situation) problems.push(`situations.${id}: no such situation`);
    else bank.situations[situation.id] = entryOf(value, situation, `situations.${id}`, problems);
  }
  for (const [id, value] of Object.entries(fields(raw.street) ? raw.street : {})) {
    const situation = STREET_SITUATIONS.find(s => String(s.id) === id);
    if (!situation) problems.push(`street.${id}: no such street situation`);
    else bank.street[situation.id] = entryOf(value, situation, `street.${id}`, problems);
  }
  if (raw.caught !== undefined) bank.caught = entryOf(raw.caught, CAUGHT_WAYS, 'caught', problems);
  if (raw.policeCaught !== undefined) bank.policeCaught = entryOf(raw.policeCaught, POLICE_WAYS, 'policeCaught', problems);
  bank.ping = saidOf(raw.ping, 'ping', problems);
  bank.voicemail = saidOf(raw.voicemail, 'voicemail', problems);
  bank.gossip = saidOf(raw.gossip, 'gossip', problems);
  return { bank, problems };
}

/** Draws from the bank at random, never one of the last three of the same list again while there are others. */
export class PokeDeck {
  private recent = new Map<string, number[]>();

  constructor(private bank: Bank, private random: () => number) {}

  /** What the character of situation `id` says first. */
  opening(id: number): Line {
    const situation = SITUATIONS.find(s => s.id === id)!;
    const speaker: Speaker = situation.who === 'fryer' ? 'her' : situation.who;
    return this.draw(`open ${id}`, this.bank.situations[id]?.openings ?? []) ?? { speaker, tone: 'normal', ja: '', vi: situation.line };
  }

  /** What the passer-by or the officer of street situation `id` says first, and how it goes on along `side`. */
  streetOpening(id: number): Line {
    const situation = STREET_SITUATIONS.find(s => s.id === id)!;
    return this.draw(`street open ${id}`, this.bank.street[id]?.openings ?? []) ?? { speaker: situation.who, tone: 'normal', ja: '', vi: situation.line };
  }

  street(id: number, side: Side): { branch: Branch; choice: Choice } {
    return this.along(`street ${side} ${id}`, this.bank.street[id]?.[side] ?? [], choicesOf(STREET_SITUATIONS.find(s => s.id === id)!, side));
  }

  /** The officer's words when the police catch her, and how it goes on. */
  policeOpening(): Line {
    return this.draw('open police', this.bank.policeCaught.openings) ?? { speaker: 'police', tone: 'angry', ja: '', vi: POLICE_CAUGHT.line };
  }

  policeCaught(side: Side): { branch: Branch; choice: Choice } {
    return this.along(`${side} police`, this.bank.policeCaught[side], choicesOf(POLICE_WAYS, side));
  }

  /** How situation `id` goes on along `side`, with the choice whose numbers apply. */
  branch(id: number, side: Side): { branch: Branch; choice: Choice } {
    const situation = SITUATIONS.find(s => s.id === id)!;
    return this.along(`${side} ${id}`, this.bank.situations[id]?.[side] ?? [], choicesOf(situation, side));
  }

  /** The manager's words when he catches her, and how it goes on. */
  caughtOpening(): Line {
    return this.draw('open caught', this.bank.caught.openings) ?? { speaker: 'manager', tone: 'angry', ja: '', vi: CAUGHT.line };
  }

  caught(side: Side): { branch: Branch; choice: Choice } {
    return this.along(`${side} caught`, this.bank.caught[side], choicesOf(CAUGHT_WAYS, side));
  }

  /** One whispered talk of the neighbours, or none when the bank has none. */
  gossip(): Line[] {
    return this.draw('gossip', this.bank.gossip) ?? [];
  }

  /** The lines of the 08:30 call or of the voicemail. */
  said(kind: 'ping' | 'voicemail'): Line[] {
    return this.draw(kind, this.bank[kind]) ?? [{ speaker: 'manager', tone: 'normal', ja: '', vi: SAID_FALLBACK[kind] }];
  }

  private along(key: string, branches: Branch[], choices: Choice[]): { branch: Branch; choice: Choice } {
    const branch = this.draw(key, branches);
    if (branch) {
      if (branch.choice !== undefined) return { branch, choice: choices[branch.choice] };
      const fit = matches(choices, branch);
      return { branch, choice: fit[Math.floor(this.random() * fit.length)] };
    }
    const choice = choices[Math.floor(this.random() * choices.length)];
    return { branch: { lines: [{ speaker: 'her', tone: 'normal', ja: '', vi: choice.reply }], gesture: choice.gesture }, choice };
  }

  private draw<T>(key: string, list: T[]): T | null {
    if (!list.length) return null;
    const recent = this.recent.get(key) ?? [];
    const fresh = list.map((_, i) => i).filter(i => !recent.includes(i));
    const pool = fresh.length ? fresh : list.map((_, i) => i);
    const index = pool[Math.floor(this.random() * pool.length)];
    const keep = Math.min(RECENT, list.length - 1);
    this.recent.set(key, keep > 0 ? [...recent, index].slice(-keep) : []);
    return list[index];
  }
}
