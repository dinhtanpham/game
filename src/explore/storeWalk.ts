import { distance, type Point } from '../engine/worldCoords';
import { turn } from './people';

/** How fast someone in a store turns, as the rate given to `turn`. */
export const TURN = 10;

/** The heading that looks from `from` towards `to`. */
export function headingTo(from: Point, to: Point): number {
  return Math.atan2(to.x - from.x, from.z - to.z);
}

/**
 * Walks `body` along `path` for `dt` seconds at `pace` m/s, turning it to face the way.
 * The points it reaches are taken off `path`; its `speed` is `pace` while there is further to go, and 0 after.
 */
export function advance(body: Point & { heading: number; speed: number }, path: Point[], pace: number, dt: number): void {
  const ahead = path.find(p => distance(body, p) > 0);
  if (ahead) body.heading = turn(body.heading, headingTo(body, ahead), TURN, dt);
  let reach = pace * dt;
  while (path.length && reach > 0) {
    const next = path[0], gap = distance(body, next);
    if (gap <= reach) {
      body.x = next.x; body.z = next.z;
      path.shift();
    } else {
      body.x += (next.x - body.x) * reach / gap; body.z += (next.z - body.z) * reach / gap;
    }
    reach -= gap;
  }
  body.speed = path.length ? pace : 0;
}
