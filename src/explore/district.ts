import type { LngLat } from '../config/locations';
import { insidePolygon, StreetMap } from '../engine/streetMap';
import { distance, nearestOnLine, toWorld, type Point } from '../engine/worldCoords';
import { apartmentObstacles, isApartmentBlock } from './apartmentLayout';
import { hasOwadaDistrict, owadaObstacles } from './owadaDistrict';
import { viaductObstacles } from './viaductLayout';
import { graves, HOME, homeFacing, homeSpawn } from './home';
import { STORE, storeFootprint } from './store';
import { pavement, roadClass, StreetClearance } from './streetClearance';
import type { WorldData } from '../map/mapManager';

export const district = {
  name: 'Suehirochō',
  city: 'Kadoma, Osaka',
  japanese: '末広町 · 古川橋',
  bounds: [toWorld([135.5885, 34.7462]), toWorld([135.6042, 34.7360])],
  dataUrl: 'data/kadoma.geojson',
  landmarks: [
    { name: 'FamilyMart', point: STORE.center },
    { name: 'Nhà', point: homeSpawn },
  ],
};

export type Road = { line: Point[]; width: number; name: string; kind: string; bridge: boolean; sharedLane?: boolean };
export type Footprint = { rings: Point[][]; height: number; variant: number };
export type DistrictData = ReturnType<typeof parseDistrict>;

export { pavement, roadClass } from './streetClearance';

export function parseDistrict(data: WorldData) {
  const roads: Road[] = [];
  const buildings: Footprint[] = [];
  const parks: Point[][][] = [];
  const waterways: Point[][] = [];
  const rails: Point[][] = [];
  const signals: Point[] = [];
  const shops: { name: string; point: Point }[] = [];
  for (const { geometry, properties } of data.features) {
    if (!geometry) continue;
    if (geometry.type === 'Point') {
      const point = toWorld(geometry.coordinates as LngLat);
      if (properties?.kind === 'signal') signals.push(point);
      if (properties?.kind === 'shop') shops.push({ name: String(properties.name), point });
    }
    if (geometry.type === 'LineString') {
      const line = geometry.coordinates.map(point => toWorld(point as LngLat));
      if (line.length < 2) continue;
      if (properties?.kind === 'road') {
        // The mapped centreline passes 1.15 m from the front door on this shared alley.
        const sharedLane = properties.highway === 'residential' && nearestOnLine(HOME.door, line).distance < 1.5;
        roads.push({
          line,
          width: sharedLane ? 2.1 : Number(properties.width) || 4.5,
          name: String(properties.name || ''),
          kind: String(properties.highway || 'residential'),
          bridge: properties.bridge === true,
          sharedLane,
        });
      }
      if (properties?.kind === 'water') waterways.push(line);
      if (properties?.kind === 'rail') rails.push(line);
    }
    if (geometry.type === 'Polygon') {
      const rings = geometry.coordinates.map(ring => {
        const line = ring.map(point => toWorld(point as LngLat));
        if (line.length > 1 && distance(line[0], line.at(-1)!) < 0.001) line.pop();
        return line;
      }).filter(ring => ring.length >= 3);
      if (!rings.length) continue;
      if (properties?.kind === 'building') buildings.push({
        rings,
        height: Number(properties.height) || 6,
        variant: buildings.length,
      });
      if (properties?.kind === 'park') parks.push(rings);
    }
  }
  // Leave room for wall cladding and rounding of the clipped coordinates.
  const clearance = new StreetClearance(roads, 0.04);
  return { roads, buildings: buildings.flatMap(building => clearance.fit(building)), parks, waterways, rails, signals, shops };
}

export async function loadDistrict() {
  const response = await fetch(`${import.meta.env.BASE_URL}${district.dataUrl}`);
  if (!response.ok) throw new Error(`District data: HTTP ${response.status}`);
  const data = parseDistrict(await response.json() as WorldData);
  if (!data.roads.length) throw new Error('District data contains no streets');
  return data;
}

/** Where the elevated Keihan Main Line stands on piers: every 16 m along each track, never in a carriageway. */
export function viaductPiers(data: { rails: Point[][]; roads: Road[] }) {
  const roads = new StreetMap(data.roads.filter(road => roadClass(road) !== 'path').map(road => ({
    line: road.line, halfWidth: road.width / 2 + pavement(road) + 1.2,
  })), [], 0);
  const piers: Point[] = [];
  for (const line of data.rails) {
    let next = 8;
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i], length = distance(a, b);
      for (; next < length; next += 16) {
        const pier = { x: a.x + (b.x - a.x) * next / length, z: a.z + (b.z - a.z) * next / length };
        if (!roads.onStreet(pier) && !piers.some(other => distance(other, pier) < 5)) piers.push(pier);
      }
      next -= length;
    }
  }
  return piers;
}

type Wall = { a: Point; b: Point; dx: number; dz: number; lengthSq: number };
type Collider = { rings: Point[][]; edges: Wall[]; height: number };
const CELL = 12;

export class WalkableDistrict {
  private cells = new Map<number, Collider[]>();
  private water: StreetMap;
  private bridges: StreetMap;
  readonly spawn: Point;
  readonly facing: number;

  constructor(data: DistrictData) {
    const square = ({ x, z }: Point, half: number) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => ({ x: x + i * half, z: z + j * half }));
    const apartmentGrounds = data.buildings.some(({ rings }) => isApartmentBlock(rings[0])) ? apartmentObstacles() : [];
    const owada = hasOwadaDistrict(data) ? owadaObstacles() : [];
    const buildings = [...data.buildings, { rings: [storeFootprint()], height: STORE.height },
      ...apartmentGrounds, ...owada,
      ...viaductObstacles(data),
      ...graves(data).map(stone => ({ rings: [square(stone, 0.4)], height: 1 })),
      ...viaductPiers(data).map(({ x, z }) => ({ rings: [[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => ({ x: x + i * 0.65, z: z + j * 0.65 }))], height: 6 }))];
    for (const { rings, height } of buildings) {
      const edges = rings.flatMap(ring => ring.map((a, i) => {
        const b = ring[(i + 1) % ring.length];
        const dx = b.x - a.x, dz = b.z - a.z;
        return { a, b, dx, dz, lengthSq: dx * dx + dz * dz };
      }).filter(edge => edge.lengthSq > 0));
      const collider = { rings, edges, height };
      const xs = rings[0].map(p => p.x);
      const zs = rings[0].map(p => p.z);
      for (let i = Math.floor((Math.min(...xs) - 1) / CELL); i <= Math.floor((Math.max(...xs) + 1) / CELL); i++) {
        for (let j = Math.floor((Math.min(...zs) - 1) / CELL); j <= Math.floor((Math.max(...zs) + 1) / CELL); j++) {
          const key = i * 65536 + j;
          const cell = this.cells.get(key);
          if (cell) cell.push(collider);
          else this.cells.set(key, [collider]);
        }
      }
    }
    this.water = new StreetMap(data.waterways.map(line => ({ line, halfWidth: 2.65 })), [], 0);
    this.bridges = new StreetMap(data.roads.filter(road => road.bridge).map(road => ({
      line: road.line, halfWidth: road.width / 2 + pavement(road),
    })), [], 0);
    // Start on the lane outside her house, facing the front door.
    this.spawn = homeSpawn;
    this.facing = homeFacing;
  }

  blockedByWall(point: Point, radius: number, elevation = 0) {
    const cell = this.cells.get(Math.floor(point.x / CELL) * 65536 + Math.floor(point.z / CELL));
    if (!cell) return false;
    for (const { rings, edges, height } of cell) {
      if (height < elevation) continue;
      if (insidePolygon(point, rings[0]) && !rings.slice(1).some(ring => insidePolygon(point, ring))) return true;
      for (const { a, dx, dz, lengthSq } of edges) {
        const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.z - a.z) * dz) / lengthSq));
        const x = point.x - a.x - t * dx, z = point.z - a.z - t * dz;
        if (x * x + z * z < radius * radius) return true;
      }
    }
    return false;
  }

  /** Within the edges of the district, which she cannot walk past. */
  inside(point: Point, radius = 0.29) {
    const [min, max] = district.bounds;
    return point.x > min.x + radius && point.x < max.x - radius
      && point.z > min.z + radius && point.z < max.z - radius;
  }

  canStand(point: Point, radius = 0.29) {
    return this.inside(point, radius)
      && (!this.water.onStreet(point) || this.bridges.onStreet(point)) && !this.blockedByWall(point, radius);
  }
}
