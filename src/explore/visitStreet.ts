import { distance, nearestOnLine, type Point } from '../engine/worldCoords';
import type { Road } from './district';

/** Find a clear curb or pedestrian lane near a map click. Evaluate only when a visit is requested. */
export function nearbyStreet(target: Point, roads: Road[], clear: (p: Point) => boolean) {
  let closest: Point | undefined, best = 45;
  for (const road of roads) {
    const hit = nearestOnLine(target, road.line);
    const curb = road.width / 2 + 0.65;
    if (hit.distance > best + curb) continue;
    const a = road.line[hit.index], b = road.line[hit.index + 1];
    const length = distance(a, b);
    if (length < 0.01) continue;
    const tx = (b.x - a.x) / length, tz = (b.z - a.z) / length;
    const pedestrian = ['footway', 'pedestrian', 'path', 'steps'].includes(road.kind);
    for (const offset of pedestrian ? [0] : [-curb, curb]) {
      for (const along of [0, 2, -2, 4, -4]) {
        const t = Math.min(length, Math.max(0, hit.t * length + along));
        const p = { x: a.x + tx * t + tz * offset, z: a.z + tz * t - tx * offset };
        const d = distance(p, target);
        if (d < best && clear(p)) { best = d; closest = p; }
      }
    }
  }
  return closest;
}
