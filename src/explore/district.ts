import { FAMILY_MART, type LngLat } from '../config/locations';
import { insidePolygon, StreetMap } from '../engine/streetMap';
import { distance, toWorld, type Point } from '../engine/worldCoords';
import { familyMartFootprint } from '../entities/familyMart';
import type { WorldData } from '../map/mapManager';

export const district = {
  name: 'Furukawachō',
  city: 'Kadoma, Osaka',
  japanese: '古川町',
  origin: [135.5986938, 34.7442579] as LngLat,
  bounds: [toWorld([135.5885, 34.7462]), toWorld([135.6032, 34.7360])],
  dataUrl: '/data/kadoma.geojson',
  landmarks: [
    { name: 'FamilyMart', point: toWorld(FAMILY_MART) },
  ],
};

export type Road = { line: Point[]; width: number; name: string; kind: string; bridge: boolean };
export type Footprint = { rings: Point[][]; height: number; variant: number };
export type DistrictData = ReturnType<typeof parseDistrict>;

export function roadClass(road: Road) {
  if (['primary', 'secondary', 'tertiary'].includes(road.kind)) return 'main';
  if (['path', 'footway', 'steps', 'pedestrian'].includes(road.kind)) return 'path';
  return 'local';
}

export function pavement(road: Road) {
  return roadClass(road) === 'main' ? 1.65 : roadClass(road) === 'local' && road.kind !== 'service' ? 0.52 : 0;
}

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
      if (properties?.kind === 'road') roads.push({
        line,
        width: Number(properties.width) || 4.5,
        name: String(properties.name || ''),
        kind: String(properties.highway || 'residential'),
        bridge: properties.bridge === true,
      });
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
  return { roads, buildings, parks, waterways, rails, signals, shops };
}

export async function loadDistrict() {
  const response = await fetch(district.dataUrl);
  if (!response.ok) throw new Error(`District data: HTTP ${response.status}`);
  const data = parseDistrict(await response.json() as WorldData);
  if (!data.roads.length) throw new Error('District data contains no streets');
  return data;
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
    const buildings = [...data.buildings, { rings: [familyMartFootprint()], height: 5.8 }];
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
    const roads = new StreetMap(data.roads.map(road => ({ line: road.line, halfWidth: road.width / 2 })), []);
    const origin = roads.nearest(toWorld(district.origin));
    this.spawn = origin.point;
    this.facing = Math.atan2(origin.tangent.x, -origin.tangent.z);
    for (const offset of [0, 1, -1, 2, -2, 3, -3, 5, -5]) {
      const point = { x: origin.point.x + origin.tangent.x * offset, z: origin.point.z + origin.tangent.z * offset };
      if (this.canStand(point)) {
        this.spawn = point;
        break;
      }
    }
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

  canStand(point: Point, radius = 0.29) {
    const [min, max] = district.bounds;
    return point.x > min.x + radius && point.x < max.x - radius
      && point.z > min.z + radius && point.z < max.z - radius
      && (!this.water.onStreet(point) || this.bridges.onStreet(point)) && !this.blockedByWall(point, radius);
  }
}
