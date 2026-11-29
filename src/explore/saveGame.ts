import { DAY, type ClockState } from './gameClock';
import type { MoodState } from './mood';
import type { ShiftState } from './shift';

export const SAVE_KEY = 'kadoma-life-v1';

/** What is remembered between visits: the clock, the shift, the mood and the wallet. */
export type Save = { v: 1; clock: ClockState; shift: ShiftState; mood: MoodState; yen: number; items: Record<string, number> };
/** The part of `localStorage` the save needs. */
export type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const PHASES: unknown[] = ['before', 'working', 'done'];

type Fields = Record<string, unknown>;

function fields(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function count(value: unknown, min = 0): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min;
}
function within(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && value >= min && value <= max;
}
function minuteOfDay(value: unknown): value is number {
  return typeof value === 'number' && value >= 0 && value < DAY;
}

function clockOf(value: unknown): ClockState | null {
  if (!fields(value) || !count(value.day, 1) || !minuteOfDay(value.minute)) return null;
  return { day: value.day, minute: value.minute };
}
function shiftOf(value: unknown, today: number): ShiftState | null {
  if (!fields(value) || !count(value.day, 1) || value.day > today || !PHASES.includes(value.phase)) return null;
  if (typeof value.pinged !== 'boolean' || !minuteOfDay(value.inAt) || typeof value.late !== 'boolean') return null;
  return { day: value.day, phase: value.phase as ShiftState['phase'], pinged: value.pinged, inAt: value.inAt, late: value.late };
}
function moodOf(value: unknown): MoodState | null {
  if (!fields(value) || !within(value.value, 0, 100) || !count(value.lightDays) || typeof value.lightToday !== 'boolean') return null;
  return { value: value.value, lightDays: value.lightDays, lightToday: value.lightToday };
}
function itemsOf(value: unknown): Record<string, number> | null {
  if (!fields(value)) return null;
  const items: Record<string, number> = {};
  for (const [id, held] of Object.entries(value)) {
    if (!count(held)) return null;
    items[id] = held;
  }
  return items;
}

/** The save in `store`, or null when there is none, it cannot be read, it is of another version, or any field is of the wrong type or out of range. Never throws. */
export function loadSave(store: Store): Save | null {
  try {
    const data: unknown = JSON.parse(store.getItem(SAVE_KEY) ?? 'null');
    if (!fields(data) || data.v !== 1 || !count(data.yen)) return null;
    const clock = clockOf(data.clock), mood = moodOf(data.mood), items = itemsOf(data.items);
    const shift = clock && shiftOf(data.shift, clock.day);
    return clock && shift && mood && items ? { v: 1, clock, shift, mood, yen: data.yen, items } : null;
  } catch {
    return null;
  }
}

/** Writes `save` to `store`. Never throws: a full or forbidden store just keeps no save. */
export function writeSave(store: Store, save: Save): void {
  try {
    store.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {}
}

/** Forgets the save, to play again from the start. Never throws. */
export function clearSave(store: Store): void {
  try {
    store.removeItem(SAVE_KEY);
  } catch {}
}
