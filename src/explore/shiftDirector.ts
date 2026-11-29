import { distance, type Point } from '../engine/worldCoords';
import { SHIFT } from './shift';
import { SITUATIONS, type Situation } from './situations';
import type { CustomerKind, StoreCrowd } from './storeCrowd';
import type { StoreLayout } from './storeLayout';
import type { StoreStaff } from './storeStaff';

/** A situation waiting for her: `customer` is the id of the one held for it, `at` where its character is now, `age` the seconds since it came up. */
export type Raised = { situation: Situation; customer?: number; at: Point; age: number };
export type DirectorEvent = { type: 'raised'; raised: Raised } | { type: 'ignored'; raised: Raised };

const FIRST = 8, GAP = 25, GAP_SPREAD = 15, IGNORED = 40, REACH = 1.8, ON_SPOT = 0.05;

const spot = (p: Point): Point => ({ x: p.x, z: p.z });

/**
 * Decides which character of a store raises which situation for her, and when, one at a time. It moves nobody:
 * it only holds the customer of a situation where it stands. Those for a late arrival and for closing time come once.
 */
export class ShiftDirector {
  private current: Raised | null = null;
  private wait = FIRST;
  private used = new Set<number>();

  constructor(private layout: StoreLayout, private crowd: StoreCrowd, private staff: StoreStaff, private random: () => number) {}

  get raised(): Raised | null {
    return this.current;
  }

  /** Moves on by `dt` seconds, after the store has; `now.minute` is the minute of the day, `now.late` whether she punched in late. */
  update(dt: number, now: { minute: number; late: boolean }): DirectorEvent[] {
    const raised = this.current;
    if (raised) {
      if (raised.customer !== undefined && !this.crowd.customers.some(c => c.id === raised.customer && c.state !== 'leaving')) {
        this.rest();
        return [];
      }
      raised.age += dt;
      raised.at = this.where(raised);
      if (raised.age < IGNORED) return [];
      if (raised.customer !== undefined) this.crowd.sendOut(raised.customer);
      this.rest();
      return [{ type: 'ignored', raised }];
    }
    this.wait -= dt;
    if (this.wait > 0) return [];
    const next = this.choose(now);
    return next ? [{ type: 'raised', raised: next }] : [];
  }

  /** The raised situation when she is within 1.8 m of where it is. */
  near(player: Point): Raised | null {
    return this.current && distance(player, this.current.at) <= REACH ? this.current : null;
  }

  /** A choice was made: a held customer is released and nothing is raised. */
  settle(): void {
    const raised = this.current;
    if (!raised) return;
    if (raised.customer !== undefined) this.crowd.release(raised.customer);
    this.rest();
  }

  /** She left or the shift ended: as `settle`, and nothing more is raised until `update` runs again. */
  close(): void {
    this.settle();
  }

  private rest() {
    this.current = null;
    this.wait = GAP + this.random() * GAP_SPREAD;
  }

  private choose(now: { minute: number; late: boolean }): Raised | null {
    const fresh = (when: Situation['when']) => SITUATIONS.find(s => s.when === when && !this.used.has(s.id));
    const due = (now.late ? fresh('late') : undefined) ?? (now.minute >= SHIFT.closing ? fresh('closing') : undefined);
    if (due) return this.raise(due);
    const anytime = SITUATIONS.filter(s => !s.when);
    if (anytime.every(s => this.used.has(s.id))) for (const s of anytime) this.used.delete(s.id);
    const unused = anytime.filter(s => !this.used.has(s.id));
    while (unused.length) {
      const raised = this.raise(unused.splice(Math.floor(this.random() * unused.length), 1)[0]);
      if (raised) return raised;
    }
    return null;
  }

  /** Raises `s` when its character is there for it now; otherwise calls in the kind of customer it needs, if none is in the shop. */
  private raise(s: Situation): Raised | null {
    const found = this.character(s);
    if (!found) {
      if (s.kind && !this.crowd.customers.some(c => c.kind === s.kind)) this.crowd.invite(s.kind as CustomerKind);
      return null;
    }
    if (found.customer !== undefined) this.crowd.hold(found.customer);
    this.used.add(s.id);
    return this.current = { situation: s, ...found, age: 0 };
  }

  private character(s: Situation): { customer?: number; at: Point } | null {
    const { clerk, manager } = this.staff, { registers, browse } = this.layout;
    if (s.who === 'clerk') return { at: spot(clerk) };
    if (s.who === 'manager') {
      const busy = manager.state === 'scolding' || manager.state === 'chasing' || (manager.state === 'backroom' && !s.when);
      return busy ? null : { at: spot(manager) };
    }
    if (s.who === 'fryer') return registers.length > 1 ? { at: spot(registers[1].staff) } : null;
    const customer = this.crowd.customers.find(c => (!s.kind || c.kind === s.kind) && (
      s.at === 'shelf'
        ? c.state === 'browsing' && c.speed === 0 && browse.some(b => distance(c, b) <= ON_SPOT)
        : c.state === 'paying' && registers.some(r => distance(c, r.customer) === 0)
    ));
    return customer ? { customer: customer.id, at: spot(customer) } : null;
  }

  private where(raised: Raised): Point {
    const { who } = raised.situation;
    if (who === 'clerk' || who === 'manager') return spot(this.staff[who]);
    const customer = this.crowd.customers.find(c => c.id === raised.customer);
    return customer ? spot(customer) : raised.at;
  }
}
