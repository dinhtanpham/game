import { distance, type Point } from '../engine/worldCoords';
import { turn } from './people';
import type { Pose, StoreLayout } from './storeLayout';
import type { StoreNav } from './storeNav';

/** `post` is the clerk at the till, `working` a stop at a shelf, `backroom` the manager in the office. */
export type StaffState = 'post' | 'walking' | 'working' | 'backroom';
/** `speed` is the walking pace in m/s, 0 while standing. */
export type StaffMember = { role: 'clerk' | 'manager'; x: number; z: number; heading: number; speed: number; state: StaffState };

const STEP = 0.1, TURN = 10;
const CLERK_PACE = 1.6, MANAGER_PACE = 1.2;
const IDLE = 12, RESTOCK = 6, FIRST_OFFICE = 3, OFFICE = 10, ROUND = 3;

function headingTo(from: Point, to: Point): number {
  return Math.atan2(to.x - from.x, from.z - to.z);
}

type Walker = { member: StaffMember; pace: number; path: Point[]; to: Pose; timer: number };

function walker(role: StaffMember['role'], at: Pose, state: StaffState, pace: number, timer: number): Walker {
  return { member: { role, x: at.x, z: at.z, heading: at.heading, speed: 0, state }, pace, path: [], to: at, timer };
}

/** The staff of one store: a clerk who minds the first till and restocks when nobody waits, and a manager on his rounds. */
export class StoreStaff {
  readonly clerk: StaffMember;
  readonly manager: StaffMember;
  private onTill: Walker;
  private onRounds: Walker;
  private inspected = 0;

  constructor(private layout: StoreLayout, private nav: StoreNav, private random: () => number) {
    this.onTill = walker('clerk', layout.registers[0].staff, 'post', CLERK_PACE, IDLE);
    this.onRounds = walker('manager', layout.office, 'backroom', MANAGER_PACE, FIRST_OFFICE);
    this.clerk = this.onTill.member;
    this.manager = this.onRounds.member;
  }

  /** Whether someone is behind `register` to take payment. */
  staffed(register: number): boolean {
    return register === 0 && this.clerk.state === 'post';
  }

  /** Moves both on by `dt` seconds; `waiting` is how many customers are queueing or paying. */
  update(dt: number, waiting: number): void {
    const steps = Math.ceil(dt / STEP);
    for (let i = 0; i < steps; i++) {
      this.stepClerk(dt / steps, waiting);
      this.stepManager(dt / steps);
    }
  }

  private stepClerk(dt: number, waiting: number) {
    const w = this.onTill, c = w.member, { registers, restock } = this.layout, post = registers[0].staff;
    if (waiting > 0 && w.to !== post) this.send(w, post);
    if (!this.arrive(w, dt)) return;
    if (c.state === 'walking') {
      c.state = w.to === post ? 'post' : 'working';
      w.timer = w.to === post ? IDLE : RESTOCK;
    }
    const waited = this.stand(w, dt);
    if (c.state === 'working') {
      if (waited) this.send(w, post);
    } else if (waiting > 0) {
      w.timer = IDLE;
    } else if (waited) {
      this.send(w, restock[Math.floor(this.random() * restock.length)]);
    }
  }

  private stepManager(dt: number) {
    const w = this.onRounds, m = w.member, { office, patrol } = this.layout;
    if (!this.arrive(w, dt)) return;
    if (m.state === 'walking') {
      m.state = w.to === office ? 'backroom' : 'working';
      w.timer = w.to === office ? OFFICE : 4 + this.random() * 3;
      if (w.to !== office) this.inspected++;
    }
    if (!this.stand(w, dt)) return;
    const rest = m.state === 'working' && this.inspected % ROUND === 0;
    this.send(w, rest ? office : patrol[this.inspected % patrol.length]);
  }

  private send(w: Walker, to: Pose) {
    const path = this.nav.path(w.member, to);
    if (path) w.path = path;
    else if (w.path.length) w.path.length = 1;
    else return;
    w.to = to;
    w.member.state = 'walking';
  }

  private arrive(w: Walker, dt: number): boolean {
    const m = w.member, ahead = w.path.find(p => distance(m, p) > 0);
    if (ahead) m.heading = turn(m.heading, headingTo(m, ahead), TURN, dt);
    let reach = w.pace * dt;
    while (w.path.length && reach > 0) {
      const next = w.path[0], gap = distance(m, next);
      if (gap <= reach) {
        m.x = next.x; m.z = next.z;
        w.path.shift();
      } else {
        m.x += (next.x - m.x) * reach / gap; m.z += (next.z - m.z) * reach / gap;
      }
      reach -= gap;
    }
    const there = distance(m, w.to) === 0;
    if (!w.path.length && !there) this.send(w, w.to);
    m.speed = w.path.length ? w.pace : 0;
    return there;
  }

  private stand(w: Walker, dt: number): boolean {
    w.member.heading = turn(w.member.heading, w.to.heading, TURN, dt);
    w.timer -= dt;
    return w.timer <= 0;
  }
}
