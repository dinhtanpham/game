import { distance, type Point } from '../engine/worldCoords';
import { STREET_SITUATIONS, type StreetSituation } from './streetSituations';

/** Someone who has come up to her on the street with a street situation. */
export type Encounter = { situation: StreetSituation };
export type EncounterEvent = { type: 'start'; encounter: Encounter } | { type: 'ignored'; encounter: Encounter };

const FIRST = 25, GAP = 30, GAP_SPREAD = 30, WAIT = 40, REACH_IN = 30, RECENT = 4;

/**
 * When someone stops her on the street, and with what: one at a time, every minute or so, never indoors or while
 * something else holds her (a card, a chase). The game moves the figure up to her and calls `arrived`; a pick or the
 * figure walking off calls `done`.
 */
export class StreetEncounters {
  current: Encounter | null = null;
  private wait = FIRST;
  private age = 0;
  private reached = false;
  private recent: number[] = [];

  constructor(private random: () => number) {
    this.wait = FIRST + random() * GAP_SPREAD;
  }

  update(dt: number, now: { indoors: boolean; busy: boolean; riding: boolean }): EncounterEvent[] {
    const encounter = this.current;
    if (encounter) {
      this.age += dt;
      if (this.age < (this.reached ? WAIT : REACH_IN)) return [];
      this.done();
      return [{ type: 'ignored', encounter }];
    }
    if (now.indoors || now.busy) return [];
    this.wait -= dt;
    if (this.wait > 0) return [];
    const pool = STREET_SITUATIONS.filter(s => (!s.riding || now.riding) && !this.recent.includes(s.id));
    const situation = pool[Math.floor(this.random() * pool.length)];
    if (!situation) return [];
    this.recent = [...this.recent, situation.id].slice(-RECENT);
    this.current = { situation };
    this.age = 0;
    this.reached = false;
    return [{ type: 'start', encounter: this.current }];
  }

  /** The figure has reached her: from now on she has 40 s to answer. */
  arrived(): void {
    if (this.current && !this.reached) {
      this.reached = true;
      this.age = 0;
    }
  }

  /** It is over: answered, ignored, or she went indoors. The next comes a minute or so later. */
  done(): void {
    this.current = null;
    this.wait = GAP + this.random() * GAP_SPREAD;
  }
}

/** One step of a walker from `from` towards `to` at `speed`, sliding along what `canStand` refuses; it stops at `to`. */
export function stepToward(from: Point, to: Point, speed: number, dt: number, canStand: (p: Point) => boolean): Point {
  const gap = distance(from, to), reach = speed * dt;
  if (gap <= reach) return canStand(to) ? { x: to.x, z: to.z } : from;
  const sx = (to.x - from.x) / gap * reach, sz = (to.z - from.z) / gap * reach;
  const full = { x: from.x + sx, z: from.z + sz };
  if (canStand(full)) return full;
  let p = from;
  if (canStand({ x: p.x + sx, z: p.z })) p = { x: p.x + sx, z: p.z };
  if (canStand({ x: p.x, z: p.z + sz })) p = { x: p.x, z: p.z + sz };
  return p;
}
