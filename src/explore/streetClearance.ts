import clipping, { type Path } from 'clipper-lib';
import { distance, type Point } from '../engine/worldCoords';
import type { Footprint, Road } from './district';

const CELL = 24;
const ARC_STEPS = 12;
const SCALE = 1000; // Clip with millimetre precision in integer coordinates.
export const KERB_EDGE = 0.125;

export function roadClass(road: Road) {
  if (['primary', 'secondary', 'tertiary'].includes(road.kind)) return 'main';
  if (['path', 'footway', 'steps', 'pedestrian'].includes(road.kind)) return 'path';
  return 'local';
}

export function pavement(road: Road) {
  const kind = roadClass(road);
  if (kind === 'main') return 1.65;
  return kind === 'local' && road.kind !== 'service' && !road.sharedLane ? 0.52 : 0;
}

export function pavedHalfWidth(road: Road) {
  const kerb = pavement(road);
  return road.width / 2 + (kerb ? kerb + KERB_EDGE : 0);
}

type Bounds = { left: number; right: number; top: number; bottom: number };
type Strip = { bounds: Bounds; polygon: Path };

function bounds(ring: Point[]): Bounds {
  return {
    left: Math.min(...ring.map(p => p.x)), right: Math.max(...ring.map(p => p.x)),
    top: Math.min(...ring.map(p => p.z)), bottom: Math.max(...ring.map(p => p.z)),
  };
}

function cellKeys({ left, right, top, bottom }: Bounds) {
  const keys: number[] = [];
  for (let x = Math.floor(left / CELL); x <= Math.floor(right / CELL); x++) {
    for (let z = Math.floor(top / CELL); z <= Math.floor(bottom / CELL); z++) keys.push(x * 65536 + z);
  }
  return keys;
}

function asPath(ring: Point[]) {
  return ring.map(({ x, z }) => ({ X: Math.round(x * SCALE), Y: Math.round(z * SCALE) }));
}

/** Space reserved for the road surface, including the sidewalk and its rounded joins. */
export class StreetClearance {
  private cells = new Map<number, Strip[]>();

  constructor(roads: Road[], margin = 0) {
    for (const road of roads) {
      // Some separate footways enter buildings such as stations. Reserve the sidewalks that are part of a street.
      if (roadClass(road) === 'path') continue;
      // Circumscribe the rounded ends so the cuts cover the rendered kerb at every angle.
      const radius = (pavedHalfWidth(road) + margin) / Math.cos(Math.PI / (2 * ARC_STEPS));
      for (let i = 1; i < road.line.length; i++) {
        const a = road.line[i - 1], b = road.line[i];
        if (distance(a, b) < 0.05) continue;
        const heading = Math.atan2(b.z - a.z, b.x - a.x);
        const ring: Point[] = [];
        for (const [end, start] of [[b, heading - Math.PI / 2], [a, heading + Math.PI / 2]] as const) {
          for (let j = 0; j <= ARC_STEPS; j++) {
            const angle = start + j * Math.PI / ARC_STEPS;
            ring.push({ x: end.x + radius * Math.cos(angle), z: end.z + radius * Math.sin(angle) });
          }
        }
        const strip = { bounds: bounds(ring), polygon: asPath(ring) };
        for (const key of cellKeys(strip.bounds)) {
          const cell = this.cells.get(key);
          if (cell) cell.push(strip);
          else this.cells.set(key, [strip]);
        }
      }
    }
  }

  private nearby(ring: Point[]) {
    const box = bounds(ring);
    const strips = new Set<Strip>();
    for (const key of cellKeys(box)) {
      for (const strip of this.cells.get(key) ?? []) {
        const other = strip.bounds;
        if (other.left < box.right && other.right > box.left && other.top < box.bottom && other.bottom > box.top) strips.add(strip);
      }
    }
    return Array.from(strips, strip => strip.polygon);
  }

  overlaps(ring: Point[]) {
    const candidates = this.nearby(ring);
    if (!candidates.length) return false;
    return this.intersects(ring, candidates);
  }

  private intersects(ring: Point[], candidates: Path[]) {
    const clipper = new clipping.Clipper();
    clipper.AddPath(asPath(ring), clipping.PolyType.ptSubject, true);
    clipper.AddPaths(candidates, clipping.PolyType.ptClip, true);
    const overlap: Path[] = [];
    clipper.Execute(clipping.ClipType.ctIntersection, overlap, clipping.PolyFillType.pftEvenOdd, clipping.PolyFillType.pftNonZero);
    return overlap.length > 0;
  }

  fit(footprint: Footprint): Footprint[] {
    const candidates = this.nearby(footprint.rings[0]);
    if (!candidates.length || !this.intersects(footprint.rings[0], candidates)) return [footprint];
    const clipper = new clipping.Clipper();
    clipper.StrictlySimple = true;
    clipper.AddPaths(footprint.rings.map(asPath), clipping.PolyType.ptSubject, true);
    clipper.AddPaths(candidates, clipping.PolyType.ptClip, true);
    const remainder = new clipping.PolyTree();
    clipper.Execute(clipping.ClipType.ctDifference, remainder, clipping.PolyFillType.pftEvenOdd, clipping.PolyFillType.pftNonZero);
    return clipping.JS.PolyTreeToExPolygons(remainder)
      // A cut can leave a sliver that would otherwise be rendered as a full-height wall.
      .filter(({ outer, holes }) => clipping.JS.AreaOfPolygons([outer, ...holes], SCALE) >= 1)
      .map(({ outer, holes }) => ({
        ...footprint,
        rings: [outer, ...holes].map(ring => ring.map(({ X, Y }) => ({ x: X / SCALE, z: Y / SCALE }))),
      }));
  }
}
