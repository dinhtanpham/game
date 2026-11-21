import { type Point } from './worldCoords';

/** `guide` streets (the assisted route) stay rideable even where a building footprint overlaps them. */
export interface Street { line: Point[]; halfWidth: number; guide?: boolean }
interface Segment { a: Point; b: Point; reach: number; guide: boolean }
interface Nearest { point: Point; distance: number; tangent: Point }

const CELL = 24;
const key = (i: number, j: number) => `${i},${j}`;

function project(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x, dz = b.z - a.z, lengthSq = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / lengthSq));
  const point = { x: a.x + t * dx, z: a.z + t * dz }, length = Math.sqrt(lengthSq);
  return { point, distance: Math.hypot(p.x - point.x, p.z - point.z), tangent: { x: dx / length, z: dz / length } };
}

export function insidePolygon(p: Point, polygon: Point[]) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    if ((a.z > p.z) !== (b.z > p.z) && p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}

/** Where the bike may ride: within each street's paved width (plus a curb margin) and never inside a building footprint. */
export class StreetMap {
  private segments = new Map<string, Segment[]>();
  private buildings = new Map<string, Point[][]>();
  private all: Segment[] = [];

  constructor(streets: Street[], buildings: Point[][], margin = 1.2) {
    for (const street of streets) for (let i = 0; i < street.line.length - 1; i++) {
      const a = street.line[i], b = street.line[i + 1], segment = { a, b, reach: street.halfWidth + margin, guide: !!street.guide };
      this.all.push(segment);
      this.insert(this.segments, segment, Math.min(a.x, b.x) - segment.reach, Math.min(a.z, b.z) - segment.reach, Math.max(a.x, b.x) + segment.reach, Math.max(a.z, b.z) + segment.reach);
    }
    for (const polygon of buildings) {
      const xs = polygon.map(p => p.x), zs = polygon.map(p => p.z);
      this.insert(this.buildings, polygon, Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs));
    }
  }

  private insert<T>(grid: Map<string, T[]>, item: T, minX: number, minZ: number, maxX: number, maxZ: number) {
    for (let i = Math.floor(minX / CELL); i <= Math.floor(maxX / CELL); i++) for (let j = Math.floor(minZ / CELL); j <= Math.floor(maxZ / CELL); j++) {
      const cell = grid.get(key(i, j));
      if (cell) cell.push(item); else grid.set(key(i, j), [item]);
    }
  }

  private cell<T>(grid: Map<string, T[]>, p: Point) { return grid.get(key(Math.floor(p.x / CELL), Math.floor(p.z / CELL))) ?? []; }

  onStreet(p: Point) { return this.cell(this.segments, p).some(s => project(p, s.a, s.b).distance <= s.reach); }

  buildingAt(p: Point) { return this.cell(this.buildings, p).find(polygon => insidePolygon(p, polygon)); }

  /** A move is allowed onto paved street, out of a building the bike already overlaps, but never into a building. */
  canMove(from: Point, to: Point, guided = false) {
    const here = this.cell(this.segments, to).filter(s => project(to, s.a, s.b).distance <= s.reach);
    if (!here.length) return false;
    if (guided && here.some(s => s.guide)) return true;
    const inside = this.cell(this.buildings, from).filter(polygon => insidePolygon(from, polygon));
    return !this.cell(this.buildings, to).some(polygon => !inside.includes(polygon) && insidePolygon(to, polygon));
  }

  nearest(p: Point): Nearest {
    const local = this.cell(this.segments, p);
    let best: Nearest = { point: p, distance: Infinity, tangent: { x: 0, z: -1 } };
    for (const s of local.length ? local : this.all) {
      const candidate = project(p, s.a, s.b);
      if (candidate.distance < best.distance) best = candidate;
    }
    return best;
  }
}
