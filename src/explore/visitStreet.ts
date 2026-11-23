import { distance, type Point } from '../engine/worldCoords';
import { pavement, roadClass, type Road } from './district';

// Leave room for the walker's collision radius even when the carriageway is empty.
export const VISIT_RADIUS = 0.4;

/** Find a clear curb or pedestrian lane near a map click. Evaluate only when a visit is requested. */
export function nearbyStreet(target: Point, roads: Road[], clear: (p: Point) => boolean) {
  let closest: Point | undefined, best = 45;
  for (const road of roads) {
    const path = roadClass(road) === 'path';
    const half = road.width / 2;
    const inner = half + VISIT_RADIUS + 0.001;
    const outer = half + Math.max(pavement(road), 0.65);
    const bands = path ? [[-half, half]] : [[-outer, -inner], [inner, outer]];
    for (let i = 1; i < road.line.length; i++) {
      const a = road.line[i - 1], b = road.line[i], length = distance(a, b);
      if (length < 0.01) continue;
      const tx = (b.x - a.x) / length, tz = (b.z - a.z) / length;
      const dx = target.x - a.x, dz = target.z - a.z;
      const along = dx * tx + dz * tz, across = dx * tz - dz * tx;
      if (along < -best || along > length + best || Math.abs(across) > best + outer) continue;

      // Project onto the whole sidewalk, then search its width and length if a wall or vehicle blocks it.
      const t = Math.max(0, Math.min(length, along));
      const consider = (s: number, offset: number) => {
        const d = Math.hypot(s - along, offset - across);
        if (d >= best) return;
        const p = { x: a.x + tx * s + tz * offset, z: a.z + tz * s - tx * offset };
        if (clear(p)) { best = d; closest = p; }
      };
      for (const [lo, hi] of bands) {
        const projected = Math.max(lo, Math.min(hi, across));
        const slices = Math.ceil((hi - lo) / 0.2);
        const crossSection = (s: number) => {
          const nearest = Math.hypot(s - along, projected - across);
          if (nearest >= best) return;
          consider(s, projected);
          if (nearest >= best) return;
          for (let slice = 0; slice <= slices; slice++) {
            consider(s, lo + (hi - lo) * slice / slices);
          }
        };
        crossSection(t);
        if (Math.hypot(t - along, projected - across) >= best) continue;
        // A bend or the end of a street may fall between the regular half-metre samples.
        crossSection(0);
        crossSection(length);
        for (let step = 0.5; step < best && (t - step > 0 || t + step < length); step += 0.5) {
          if (t - step > 0) crossSection(t - step);
          if (t + step < length) crossSection(t + step);
        }
      }
    }
  }
  return closest;
}
