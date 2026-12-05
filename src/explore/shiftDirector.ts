import { distance, type Point } from '../engine/worldCoords';
import { SHIFT } from './shift';
import { SITUATIONS, type Situation } from './situations';
import type { CustomerKind, StoreCrowd } from './storeCrowd';
import type { StoreLayout } from './storeLayout';
import type { StoreStaff } from './storeStaff';

/** A situation waiting for her: `customer` is the id of the one held for it, `at` where its character is now, `age` the seconds since it came up. */
export type Raised = { situation: Situation; customer?: number; at: Point; age: number };
export type DirectorEvent = { type: 'raised'; raised: Raised } | { type: 'ignored'; raised: Raised };

const FIRST = 8, GAP = 15, GAP_SPREAD = 12, IGNORED = 40, REACH = 1.8, ON_SPOT = 0.05;

const ANYTIME = SITUATIONS.filter(s => !s.when);

const spot = (p: Point): Point => ({ x: p.x, z: p.z });

/**
 * Decides which character of a store raises which situation for her, and when, one at a time; customers go before
 * the staff. It moves nobody: it only holds the customer of a situation where it stands, and calls in the kinds of
 * customer still needed. The situations for a late arrival and for closing time come once.
 */
export class ShiftDirector {
  private current: Raised | null = null;
  private wait = FIRST;
  private spent = new Set<number>();
  private toldRows = new Set<number>();
  private called: { after: number; guest: number | null } | null = null;
  private rows: Situation[];

  /** `used` are the ids of the situations of earlier shifts that are not to come again yet. */
  constructor(
    private layout: StoreLayout, private crowd: StoreCrowd, private staff: StoreStaff, private random: () => number,
    used: Iterable<number> = [], told: Iterable<number> = [],
  ) {
    this.rows = ANYTIME.filter(s => s.who !== 'fryer' || layout.registers.length > 1);
    for (const id of used) if (ANYTIME.some(s => s.id === id)) this.spent.add(id);
    for (const id of told) if (SITUATIONS.some(s => s.id === id && s.when)) this.toldRows.add(id);
  }

  /** The ids of the situations used so far, to hand to the director of the next shift; those kept for a late arrival or closing time are not among them. */
  get used(): number[] {
    return [...this.spent];
  }

  /** The ids of the rows for a late arrival or closing time already told this shift. */
  get told(): number[] {
    return [...this.toldRows];
  }

  get raised(): Raised | null {
    return this.current;
  }

  /** Moves on by `dt` seconds, after the store has; `now.minute` is the minute of the day, `now.late` whether she punched in late. */
  update(dt: number, now: { minute: number; late: boolean }): DirectorEvent[] {
    const raised = this.current;
    this.watchDoor();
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
    this.inviteAhead();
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

  /**
   * The store was rebuilt while she was out: from now on the director works with its new `crowd` and `staff`.
   * Anything raised ends without a word to an old crowd, and a customer held in a crowd that stays is released;
   * the rows used and the timer stay as they are.
   */
  rebind(crowd: StoreCrowd, staff: StoreStaff): void {
    if (crowd === this.crowd) this.settle();
    else if (this.current) this.rest();
    this.crowd = crowd;
    this.staff = staff;
    this.called = null;
  }

  private rest() {
    this.current = null;
    this.wait = GAP + this.random() * GAP_SPREAD;
  }

  private choose(now: { minute: number; late: boolean }): Raised | null {
    const fresh = (when: Situation['when']) => SITUATIONS.find(s => s.when === when && !this.toldRows.has(s.id));
    const due = (now.late ? fresh('late') : undefined) ?? (now.minute >= SHIFT.closing ? fresh('closing') : undefined);
    const first = due && this.raise(due);
    if (first) return first;
    const unused = this.unused();
    for (const rows of [unused.filter(s => s.who === 'customer'), unused.filter(s => s.who !== 'customer')]) {
      while (rows.length) {
        const raised = this.raise(rows.splice(Math.floor(this.random() * rows.length), 1)[0]);
        if (raised) return raised;
      }
    }
    return null;
  }

  /** The situations for any time that this store can raise and that have not come up yet; all of them again once every one has. */
  private unused(): Situation[] {
    if (this.rows.every(s => this.spent.has(s.id))) this.spent.clear();
    return this.rows.filter(s => !this.spent.has(s.id));
  }

  /** Raises `s` when its character is there for it now. */
  private raise(s: Situation): Raised | null {
    const found = this.character(s);
    if (!found) return null;
    if (found.customer !== undefined) this.crowd.hold(found.customer);
    (s.when ? this.toldRows : this.spent).add(s.id);
    return this.current = { situation: s, ...found, age: 0 };
  }

  /** Calls in the kind of customer that a situation still to come needs, one such guest at a time. */
  private inviteAhead() {
    if (this.called) return;
    const kinds = this.unused().flatMap(s => (s.kind ? [s.kind as CustomerKind] : []));
    if (!kinds.length) return;
    this.crowd.invite(kinds[Math.floor(this.random() * kinds.length)]);
    this.called = { after: Math.max(0, ...this.crowd.customers.map(c => c.id)), guest: null };
  }

  /** Notes who came in on the last call, and forgets the call once that guest has left. */
  private watchDoor() {
    const call = this.called, { customers } = this.crowd;
    if (!call) return;
    if (call.guest === null) call.guest = customers.find(c => c.id > call.after)?.id ?? null;
    else if (!customers.some(c => c.id === call.guest)) this.called = null;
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
