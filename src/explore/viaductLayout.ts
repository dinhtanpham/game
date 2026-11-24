import { insidePolygon } from '../engine/streetMap';
import { distance, nearestOnLine, type Point } from '../engine/worldCoords';
import type { Road } from './district';
import { StreetClearance } from './streetClearance';
type Lot = { rails: Point[][]; roads: Road[]; buildings: { rings: Point[][] }[] };

/** The stretch of the Keihan viaduct between FamilyMart Kadoma Furukawachō and the streets south of her home. */
export const VIADUCT_REACH = { west: -370, east: 58 };
/** Where the space under the tracks is walled in as rental storage rather than fenced. */
export const STORAGE = { west: -300, east: -150 };
export const FENCE_HEIGHT = 2.2, BAY = 4;
const SETBACK = 2.7, UNDER_DECK = 2.35;

/** The outermost rails as lines of points one bay apart: `north` and `south` of the four tracks. */
export function viaductSides(data: Pick<Lot, 'rails'>) {
  const covers = (line: Point[]) => Math.min(...line.map(p => p.x)) < VIADUCT_REACH.west && Math.max(...line.map(p => p.x)) > VIADUCT_REACH.east;
  const tracks = data.rails.filter(covers);
  const north: Point[] = [], south: Point[] = [];
  const spine = tracks[0];
  if (!spine) return { north, south };
  let next = 0;
  for (let i = 1; i < spine.length; i++) {
    const a = spine[i - 1], b = spine[i], length = distance(a, b);
    if (length < 0.05) continue;
    const dx = (b.x - a.x) / length, dz = (b.z - a.z) / length;
    for (; next < length; next += BAY) {
      const p = { x: a.x + dx * next, z: a.z + dz * next };
      if (p.x < VIADUCT_REACH.west || p.x > VIADUCT_REACH.east) continue;
      // Across the tracks, pointing south.
      const across = dx > 0 ? { x: -dz, z: dx } : { x: dz, z: -dx };
      const offsets = tracks.map(track => {
        const q = nearestOnLine(p, track).point;
        return (q.x - p.x) * across.x + (q.z - p.z) * across.z;
      });
      const edge = (offset: number) => ({ x: p.x + across.x * offset, z: p.z + across.z * offset });
      north.push(edge(Math.min(...offsets)));
      south.push(edge(Math.max(...offsets)));
    }
    next -= length;
  }
  const westward = (a: Point, b: Point) => a.x - b.x;
  return { north: north.sort(westward), south: south.sort(westward) };
}

/** `line` moved `by` metres to its right when walked west to east, which is south here. */
export function shifted(line: Point[], by: number) {
  return line.map((p, i) => {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], length = distance(a, b) || 1;
    return { x: p.x - (b.z - a.z) / length * by, z: p.z + (b.x - a.x) / length * by };
  });
}

function fenceRing(a: Point, b: Point) {
  const length = distance(a, b), nx = -(b.z - a.z) / length * 0.1, nz = (b.x - a.x) / length * 0.1;
  return [{ x: a.x + nx, z: a.z + nz }, { x: b.x + nx, z: b.z + nz },
    { x: b.x - nx, z: b.z - nz }, { x: a.x - nx, z: a.z - nz }];
}

/**
 * Bays of the fence that closes off the space under the tracks, open wherever a street passes beneath. `storage` bays
 * are the cream panel wall of the rental storage units.
 */
export function viaductFence(data: Lot) {
  const { north, south } = viaductSides(data);
  if (!north.length) return [];
  const streetSpace = new StreetClearance(data.roads, 0.1);
  const walls = data.buildings.map(({ rings }) => rings[0]);
  const clear = (p: Point) => !walls.some(ring => insidePolygon(p, ring));
  const prefectural = data.roads.filter(road => road.kind === 'secondary');
  const roadside = (p: Point) => prefectural.some(({ line }) => nearestOnLine(p, line).distance < 9);
  const bays: { a: Point; b: Point; side: 'north' | 'south'; storage: boolean }[] = [];
  const run = (line: Point[], side: 'north' | 'south') => {
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i];
      const length = distance(a, b);
      if (length < 0.05 || length > BAY * 1.5 || streetSpace.overlaps(fenceRing(a, b))) continue;
      const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
      if (![a, mid, b].every(clear)) continue;
      bays.push({ a, b, side, storage: side === 'north' && mid.x > STORAGE.west && mid.x < STORAGE.east });
    }
  };
  // The north fence steps in under the deck where the road leaves no room beside it.
  const tight = shifted(north, UNDER_DECK), wide = shifted(north, -SETBACK);
  run(north.map((p, i) => roadside(wide[i]) && p.x < -130 ? tight[i] : wide[i]), 'north');
  run(shifted(south, SETBACK), 'south');
  return bays;
}

/** The fence as thin solid walls. */
export function viaductObstacles(data: Lot) {
  return viaductFence(data).map(({ a, b }) => ({ rings: [fenceRing(a, b)], height: FENCE_HEIGHT }));
}

/** The brick-red footpath along the south side of the viaduct from the canal streets to FamilyMart. */
export function viaductFootpath(data: Pick<Lot, 'rails'>) {
  return shifted(viaductSides(data).south, 5.2).filter(p => p.x > -336 && p.x < -134);
}
