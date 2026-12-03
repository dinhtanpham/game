import { distance, type Point } from '../engine/worldCoords';
import { turn } from './people';
import type { Pose, StoreLayout } from './storeLayout';
import type { StoreNav } from './storeNav';
import { advance, headingTo, TURN } from './storeWalk';

/**
 * `post` is the clerk at the till, `working` a stop at a shelf, `backroom` the manager in the office,
 * `scolding` the manager standing in front of her, `chasing` anyone running after her.
 */
export type StaffState = 'post' | 'walking' | 'working' | 'backroom' | 'scolding' | 'chasing';
/** `speed` is the walking pace in m/s, 0 while standing. */
export type StaffMember = { role: 'clerk' | 'manager'; x: number; z: number; heading: number; speed: number; state: StaffState };

const STEP = 0.1;
const CLERK_PACE = 1.6, MANAGER_PACE = 1.2;
const IDLE = 12, RESTOCK = 6, FIRST_OFFICE = 3, OFFICE = 10, ROUND = 3;
/** From this many stars the manager chases her instead of walking up to scold her. */
export const CHASE_STARS = 3;
const ALL_STARS = 5;
const SCOLD_PACE = 1.6, MANAGER_CHASE = 3.2, CLERK_CHASE = 3.0;
const SCOLD_RANGE = 1.3, CHASE_RANGE = 0.7, CATCH_RANGE = 0.9, CATCH_TIME = 0.5, SIGHT = 12;
const REPLAN = 0.5, AROUND = 0.25, AROUND_MAX = 1;

/** `after` is set while it is after her, `replan` counts down to its next look for a way, `near` up while it is close enough to catch her. */
type Walker = { member: StaffMember; pace: number; path: Point[]; to: Pose; timer: number; after: boolean; replan: number; near: number };

function walker(role: StaffMember['role'], at: Pose, state: StaffState, pace: number, timer: number): Walker {
  const member: StaffMember = { role, x: at.x, z: at.z, heading: at.heading, speed: 0, state };
  return { member, pace, path: [], to: at, timer, after: false, replan: 0, near: 0 };
}

/** The staff of one store: a clerk who minds the first till and restocks when nobody waits, and a manager on his rounds. */
export class StoreStaff {
  readonly clerk: StaffMember;
  readonly manager: StaffMember;
  private onTill: Walker;
  private onRounds: Walker;
  private inspected = 0;
  private target: Point | null = null;
  private stars = 0;
  private got = false;
  private stalled = 0;
  private tended = new Set<number>();

  constructor(private layout: StoreLayout, private nav: StoreNav, private random: () => number) {
    this.onTill = walker('clerk', layout.registers[0].staff, 'post', CLERK_PACE, IDLE);
    this.onRounds = walker('manager', layout.office, 'backroom', MANAGER_PACE, FIRST_OFFICE);
    this.clerk = this.onTill.member;
    this.manager = this.onRounds.member;
  }

  /** Whether someone is behind `register` to take payment. */
  staffed(register: number): boolean {
    const cashiers = this.layout.crew?.tills ?? 1;
    return this.tended.has(register) || (register > 0 && register < cashiers) || (register === 0 && this.clerk.state === 'post');
  }

  /** Tells whether she herself stands behind `register`, which is then staffed. */
  tend(register: number, on: boolean): void {
    if (on) this.tended.add(register);
    else this.tended.delete(register);
  }

  /**
   * Tells where she is and how many stars she has, every frame. With 1–2 the manager walks up to scold her, from 3 he
   * chases her, at 5 the clerk leaves the till to chase her too; with none, or with `null`, both go back to their work.
   */
  pursue(target: Point | null, stars: number): void {
    this.target = stars > 0 ? target : null;
    this.stars = this.target ? stars : 0;
    if (this.stars < CHASE_STARS) this.letGo();
  }

  /** Whether a chaser has stayed within 0.9 m of her for half a second; it stays so until her stars drop below 3 or a stall begins. */
  get caught(): boolean {
    return this.got;
  }

  /** Whether the manager is out of the back room and within 12 m of `target`. */
  sees(target: Point): boolean {
    return this.manager.state !== 'backroom' && distance(this.manager, target) <= SIGHT;
  }

  /** The manager and the clerk stand still for that many seconds. */
  stall(seconds: number): void {
    this.stalled = Math.max(this.stalled, seconds);
    this.letGo();
    this.clerk.speed = this.manager.speed = 0;
  }

  /** Moves both on by `dt` seconds; `waiting` is how many customers are queueing or paying. */
  update(dt: number, waiting: number): void {
    const steps = Math.ceil(dt / STEP);
    for (let i = 0; i < steps; i++) this.step(dt / steps, waiting);
  }

  private step(dt: number, waiting: number) {
    if (this.stalled > 0) {
      this.stalled -= dt;
      return;
    }
    const { onTill, onRounds, target, stars } = this, { registers, patrol } = this.layout, chase = stars >= CHASE_STARS;
    if (target && stars >= ALL_STARS) this.follow(onTill, target, CLERK_CHASE, true, dt);
    else {
      if (onTill.after) this.resume(onTill, registers[0].staff);
      this.stepClerk(dt, waiting);
    }
    if (target) this.follow(onRounds, target, chase ? MANAGER_CHASE : SCOLD_PACE, chase, dt);
    else {
      if (onRounds.after) this.resume(onRounds, patrol[this.inspected % patrol.length]);
      this.stepManager(dt);
    }
    for (const w of [onTill, onRounds]) {
      w.replan = Math.max(0, w.replan - dt);
      w.near = target && w.member.state === 'chasing' && distance(w.member, target) <= CATCH_RANGE ? w.near + dt : 0;
      if (w.near >= CATCH_TIME) this.got = true;
    }
  }

  /** Takes `w` towards her at `pace`, to chase her or else to scold her, until it is near enough to stand facing her. */
  private follow(w: Walker, target: Point, pace: number, chase: boolean, dt: number) {
    const m = w.member;
    w.after = true;
    if (distance(m, target) <= (chase ? CHASE_RANGE : SCOLD_RANGE)) {
      m.heading = turn(m.heading, headingTo(m, target), TURN, dt);
      m.speed = 0;
      m.state = chase ? 'chasing' : 'scolding';
      return;
    }
    if (w.replan <= 0) {
      w.replan = REPLAN;
      const path = this.wayTo(m, target);
      if (path) w.path = path;
    }
    advance(m, w.path, pace, dt);
    m.state = chase ? 'chasing' : 'walking';
  }

  /** The way from `from` to `target`, or else to the nearest place around it that can be walked to; null when there is none. */
  private wayTo(from: Point, target: Point): Point[] | null {
    for (let reach = 0; reach <= AROUND_MAX; reach += AROUND) {
      for (let i = 0; i < (reach ? 8 : 1); i++) {
        const angle = i * Math.PI / 4;
        const path = this.nav.path(from, { x: target.x + Math.sin(angle) * reach, z: target.z + Math.cos(angle) * reach });
        if (path) return path;
      }
    }
    return null;
  }

  private resume(w: Walker, to: Pose) {
    w.after = false;
    w.to = to;
    w.member.state = 'walking';
    this.send(w, to);
  }

  private letGo() {
    this.got = false;
    this.onTill.near = this.onRounds.near = 0;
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
    const m = w.member;
    advance(m, w.path, w.pace, dt);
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
