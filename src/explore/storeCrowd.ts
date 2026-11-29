import { distance, type Point } from '../engine/worldCoords';
import { turn } from './people';
import { canStandIn, type Pose, type StoreLayout } from './storeLayout';
import type { StoreNav } from './storeNav';

export type CustomerKind = 'office' | 'student' | 'granny' | 'worker' | 'parent' | 'tipsy';
export type CustomerState = 'entering' | 'browsing' | 'queueing' | 'paying' | 'leaving';
/** `seed` (0–129) picks the look; `speed` is the walking pace in m/s, 0 while standing; `shown` is where to draw after stepping aside. */
export type Customer = {
  id: number; kind: CustomerKind; seed: number;
  x: number; z: number; heading: number; speed: number;
  state: CustomerState; shown: Point;
};
export type CrowdEvent = { type: 'entered' | 'paid' | 'left'; customer: Customer };

export const WALK_SPEED: Record<CustomerKind, number> = { office: 1.5, student: 1.6, granny: 0.8, worker: 1.4, parent: 1.2, tipsy: 0.9 };

const SHARES: [CustomerKind, number][] = [['office', 30], ['student', 20], ['granny', 15], ['worker', 15], ['parent', 15], ['tipsy', 5]];
const RUSH_HOURS = [8, 12, 17, 18];
const STEP = 0.1, TURN = 10, LOOKS = 130, DOOR_CLEAR = 0.8, NEAR = 0.9, ASIDE = 0.28, ASIDE_FOR_HER = 0.45, AHEAD = 0.05;

export function arrivalsPerMinute(hour: number): number {
  const h = Math.floor(hour);
  if (RUSH_HOURS.includes(h)) return 6;
  return h >= 7 && h <= 21 ? 3 : 1;
}

function headingTo(from: Point, to: Point): number {
  return Math.atan2(to.x - from.x, from.z - to.z);
}

type Shopper = { customer: Customer; path: Point[]; timer: number; shelvesLeft: number; browse: number; queue: number; register: number };

/** The customers of one store: they come in at the door, look at a few shelves, queue, pay and leave. */
export class StoreCrowd {
  hour = 10;
  readonly customers: Customer[] = [];
  private shoppers: Shopper[] = [];
  private due = 0;
  private nextId = 1;

  constructor(private layout: StoreLayout, private nav: StoreNav, private random: () => number, private max = layout.maxCustomers) {}

  /** Puts `count` customers at shelves, already browsing. */
  seed(count: number): void {
    for (let i = 0; i < count && this.customers.length < this.max; i++) {
      const shelf = this.freeShelf();
      if (shelf < 0) return;
      const shopper = this.add(this.layout.browse[shelf], 'browsing');
      shopper.browse = shelf;
      shopper.timer = this.lookTime();
    }
  }

  /** Moves everyone on by `dt` seconds; `player` only makes them step aside, `staffed` tells which registers can take payment. */
  update(dt: number, player: Point | null, staffed: (register: number) => boolean): CrowdEvent[] {
    const events: CrowdEvent[] = [];
    const steps = Math.ceil(dt / STEP);
    for (let i = 0; i < steps; i++) this.step(dt / steps, staffed, events);
    for (const c of this.customers) c.shown = this.steppedAside(c, player);
    return events;
  }

  private step(dt: number, staffed: (register: number) => boolean, events: CrowdEvent[]) {
    this.arrive(dt, events);
    this.closeUp();
    for (const s of [...this.shoppers]) {
      this.move(s, dt);
      if (!s.path.length) this.stand(s, dt, staffed, events);
    }
  }

  private arrive(dt: number, events: CrowdEvent[]) {
    const { door, browse } = this.layout;
    if (this.due < 1) this.due += arrivalsPerMinute(this.hour) / 60 * dt;
    if (this.due < 1 || this.customers.length >= this.max || this.customers.some(c => distance(c, door) < DOOR_CLEAR)) return;
    const shelf = this.freeShelf();
    const path = shelf < 0 ? null : this.nav.path(door, browse[shelf]);
    if (!path) return;
    this.due -= 1;
    const shopper = this.add(door, 'entering');
    shopper.browse = shelf;
    shopper.path = path;
    shopper.timer = this.lookTime();
    events.push({ type: 'entered', customer: shopper.customer });
  }

  private closeUp() {
    const { queue } = this.layout;
    for (let slot = 1; slot < queue.length; slot++) {
      const s = this.shoppers.find(o => o.queue === slot);
      if (s && !this.shoppers.some(o => o.queue === slot - 1) && this.walk(s, queue[slot - 1])) s.queue = slot - 1;
    }
  }

  private move(s: Shopper, dt: number) {
    const c = s.customer, ahead = s.path.find(p => distance(c, p) > 0);
    if (ahead) c.heading = turn(c.heading, headingTo(c, ahead), TURN, dt);
    let reach = WALK_SPEED[c.kind] * dt;
    while (s.path.length && reach > 0) {
      const next = s.path[0], gap = distance(c, next);
      if (gap <= reach) {
        c.x = next.x; c.z = next.z;
        s.path.shift();
      } else {
        c.x += (next.x - c.x) * reach / gap; c.z += (next.z - c.z) * reach / gap;
      }
      reach -= gap;
    }
    c.speed = s.path.length ? WALK_SPEED[c.kind] : 0;
  }

  private stand(s: Shopper, dt: number, staffed: (register: number) => boolean, events: CrowdEvent[]) {
    const c = s.customer, { door, browse, queue, registers } = this.layout;
    if (c.state === 'entering' || c.state === 'browsing') {
      c.state = 'browsing';
      c.heading = turn(c.heading, browse[s.browse].heading, TURN, dt);
      s.timer -= dt;
      if (s.timer <= 0) this.leaveShelf(s);
    } else if (c.state === 'queueing') {
      c.heading = turn(c.heading, headingTo(c, s.queue > 0 ? queue[s.queue - 1] : registers[0].customer), TURN, dt);
      if (s.queue !== 0) return;
      const register = registers.findIndex((_, i) => staffed(i) && !this.shoppers.some(o => o.register === i));
      if (register < 0 || !this.walk(s, registers[register].customer)) return;
      s.queue = -1;
      s.register = register;
      s.timer = 3 + this.random() * 2;
      c.state = 'paying';
    } else if (c.state === 'paying') {
      c.heading = turn(c.heading, registers[s.register].customer.heading, TURN, dt);
      s.timer -= dt;
      if (s.timer > 0 || !this.walk(s, door)) return;
      s.register = -1;
      c.state = 'leaving';
      events.push({ type: 'paid', customer: c });
    } else {
      this.customers.splice(this.customers.indexOf(c), 1);
      this.shoppers.splice(this.shoppers.indexOf(s), 1);
      events.push({ type: 'left', customer: c });
    }
  }

  private leaveShelf(s: Shopper) {
    const { browse, queue } = this.layout;
    const slot = s.shelvesLeft > 0 ? -1 : queue.findIndex((_, i) => !this.shoppers.some(o => o.queue === i));
    if (slot >= 0) {
      if (!this.walk(s, queue[slot])) return;
      s.browse = -1;
      s.queue = slot;
      s.customer.state = 'queueing';
      return;
    }
    const shelf = this.freeShelf();
    if (shelf >= 0 && this.walk(s, browse[shelf])) {
      s.browse = shelf;
      s.shelvesLeft = Math.max(0, s.shelvesLeft - 1);
    }
    s.timer = this.lookTime();
  }

  private walk(s: Shopper, to: Point): boolean {
    const path = this.nav.path(s.customer, to);
    if (path) s.path = path;
    return path !== null;
  }

  private add(at: Pose, state: CustomerState): Shopper {
    const customer: Customer = {
      id: this.nextId++, kind: this.kind(), seed: Math.floor(this.random() * LOOKS),
      x: at.x, z: at.z, heading: at.heading, speed: 0, state, shown: { x: at.x, z: at.z },
    };
    const shopper: Shopper = { customer, path: [], timer: 0, shelvesLeft: Math.floor(this.random() * 3), browse: -1, queue: -1, register: -1 };
    this.customers.push(customer);
    this.shoppers.push(shopper);
    return shopper;
  }

  private kind(): CustomerKind {
    let pick = this.random() * 100;
    for (const [kind, share] of SHARES) {
      if (pick < share) return kind;
      pick -= share;
    }
    return SHARES[0][0];
  }

  private lookTime(): number {
    return 3 + this.random() * 4;
  }

  private freeShelf(): number {
    const free = this.layout.browse.map((_, i) => i).filter(i => !this.shoppers.some(s => s.browse === i));
    return free.length ? free[Math.floor(this.random() * free.length)] : -1;
  }

  private steppedAside(c: Customer, player: Point | null): Point {
    let nearest = player;
    for (const other of this.customers) {
      if (other !== c && (!nearest || distance(c, other) < distance(c, nearest))) nearest = other;
    }
    const gap = nearest ? distance(c, nearest) : Infinity;
    if (nearest && gap < NEAR) {
      const shift = (nearest === player ? ASIDE_FOR_HER : ASIDE) * Math.min(1, 2 * (1 - gap / NEAR));
      const rightX = Math.cos(c.heading), rightZ = Math.sin(c.heading);
      const toRight = (nearest.x - c.x) * rightX + (nearest.z - c.z) * rightZ;
      const away = toRight < -AHEAD ? 1 : -1;
      for (const side of [away, -away]) {
        const aside = { x: c.x + rightX * side * shift, z: c.z + rightZ * side * shift };
        if (canStandIn(this.layout, aside)) return aside;
      }
    }
    return { x: c.x, z: c.z };
  }
}
