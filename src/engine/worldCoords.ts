import { MercatorCoordinate } from 'maplibre-gl';
import { HOME, EARTH_METERS, type LngLat } from '../config/locations';
export interface Point { x: number; z: number }
export const LONGITUDE_METERS = EARTH_METERS * Math.cos(HOME[1] * Math.PI / 180);
export function toWorld(p: LngLat): Point {
  return { x: (p[0] - HOME[0]) * LONGITUDE_METERS, z: (HOME[1] - p[1]) * EARTH_METERS };
}
export function toLngLat(p: Point): LngLat {
  return [HOME[0] + p.x / LONGITUDE_METERS, HOME[1] - p.z / EARTH_METERS];
}
export function mercatorOrigin() { return MercatorCoordinate.fromLngLat(HOME, 0); }
export function distance(a: Point, b: Point) { return Math.hypot(a.x - b.x, a.z - b.z); }
export function nearestOnLine(p: Point, line: Point[]) {
  let best = { point: line[0], distance: Infinity, index: 0, t: 0 };
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1];
    const dx = b.x - a.x, dz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    const point = { x: a.x + t * dx, z: a.z + t * dz };
    const d = distance(p, point);
    if (d < best.distance) best = { point, distance: d, index: i, t };
  }
  return best;
}
/** The point `ahead` meters further along `line` from the nearest projection of `p`. */
export function pointAlong(p: Point, line: Point[], ahead: number): Point {
  const near = nearestOnLine(p, line);
  let from = near.point, left = ahead;
  for (let i = near.index + 1; i < line.length; i++) {
    const step = distance(from, line[i]);
    if (step >= left) return { x: from.x + (line[i].x - from.x) * left / step, z: from.z + (line[i].z - from.z) * left / step };
    left -= step; from = line[i];
  }
  return line[line.length - 1];
}
/** Meters left along `line` from the nearest projection of `p` to its last point. */
export function remainingAlong(p: Point, line: Point[]): number {
  const near = nearestOnLine(p, line);
  let total = distance(near.point, line[near.index + 1] ?? near.point);
  for (let i = near.index + 1; i < line.length - 1; i++) total += distance(line[i], line[i + 1]);
  return total;
}
