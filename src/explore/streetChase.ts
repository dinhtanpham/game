import { distance, type Point } from '../engine/worldCoords';
import { turn } from './people';

export type ChaseState = 'idle' | 'chasing' | 'caught' | 'gaveUp';

const SPEED = 4.6, CATCH_RANGE = 0.9, CATCH_TIME = 0.5, LEASH = 60, GIVE_UP = 25, STEP = 0.05;

/** The manager running after her out on the street: straight at her, sliding along walls, until he catches her or gives up. */
export class StreetChase {
  readonly runner = { x: 0, z: 0, heading: 0, speed: 0 };
  private home: Point = { x: 0, z: 0 };
  private running = false;
  private time = 0;
  private close = 0;
  private still = 0;

  get active(): boolean {
    return this.running;
  }

  /** He comes out at `from` after her, and gives up more than 60 m from `home`. */
  start(from: Point, home: Point): void {
    Object.assign(this.runner, { x: from.x, z: from.z, speed: 0 });
    this.home = { x: home.x, z: home.z };
    this.running = true;
    this.time = this.close = this.still = 0;
  }

  stop(): void {
    this.running = false;
    this.runner.speed = 0;
  }

  /** He stands where he is for `seconds`, as when she talked back. */
  stall(seconds: number): void {
    this.still = Math.max(this.still, seconds);
  }

  /** Moves him on by `dt` seconds towards her at `player`; `canStand` tells where he may run. */
  update(dt: number, player: Point, canStand: (p: Point) => boolean): ChaseState {
    if (!this.running) return 'idle';
    for (let left = dt; left > 1e-9; left -= STEP) {
      const state = this.step(Math.min(STEP, left), player, canStand);
      if (state !== 'chasing') {
        this.stop();
        return state;
      }
    }
    return 'chasing';
  }

  private step(dt: number, player: Point, canStand: (p: Point) => boolean): ChaseState {
    const r = this.runner;
    this.time += dt;
    if (this.time >= GIVE_UP || distance(r, this.home) > LEASH) return 'gaveUp';
    if (this.still > 0) {
      this.still -= dt;
      r.speed = 0;
    } else {
      const gap = distance(r, player);
      if (gap > CATCH_RANGE * 0.7) {
        const sx = (player.x - r.x) / gap * SPEED * dt, sz = (player.z - r.z) / gap * SPEED * dt;
        const from = { x: r.x, z: r.z };
        const full = { x: r.x + sx, z: r.z + sz };
        if (canStand(full)) Object.assign(r, full);
        else {
          if (canStand({ x: r.x + sx, z: r.z })) r.x += sx;
          if (canStand({ x: r.x, z: r.z + sz })) r.z += sz;
        }
        const moved = Math.hypot(r.x - from.x, r.z - from.z);
        r.speed = moved / dt;
        if (moved > 1e-4) r.heading = turn(r.heading, Math.atan2(r.x - from.x, from.z - r.z), 12, dt);
      } else r.speed = 0;
    }
    this.close = distance(r, player) <= CATCH_RANGE ? this.close + dt : 0;
    return this.close >= CATCH_TIME ? 'caught' : 'chasing';
  }
}
