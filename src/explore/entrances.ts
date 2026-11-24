import * as THREE from 'three';
import { distance, type Point } from '../engine/worldCoords';
import type { DistrictData, WalkableDistrict } from './district';
import type { BuildingEntrance } from './interiors';
import { overlapsShopFront, shops } from './shops';
import { Solid } from './solid';

/** Convenience-store chains by the names used in the map data, with their sign colours. */
const CHAINS = [
  { match: /ファミリーマート|familymart/i, label: 'FamilyMart', accent: '#16a34a', secondary: '#1a88cf' },
  { match: /セブン|7-eleven|seven/i, label: '7-Eleven', accent: '#e85d22', secondary: '#15803d' },
  { match: /ローソン|lawson/i, label: 'Lawson', accent: '#1d6fd1', secondary: '#f4f6f8' },
];
const chainOf = (name: string) => CHAINS.find(({ match }) => match.test(name));

const CELL = 16;
const cellKey = (x: number, z: number) => Math.floor(x / CELL) * 65536 + Math.floor(z / CELL);

function inside({ x, z }: Point, ring: Point[]) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) hit = !hit;
  }
  return hit;
}

/**
 * A door for every building that has one: the middle of the wall nearest a street, where she can stand
 * outside it. Buildings holding a convenience store open as that store; the rest are homes.
 */
export function generatedEntrances(data: DistrictData, walkable: WalkableDistrict, fixed: BuildingEntrance[]): BuildingEntrance[] {
  const streets = new Map<number, Point[]>();
  for (const { line } of data.roads) {
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i], steps = Math.max(1, Math.ceil(distance(a, b) / 4));
      for (let step = 0; step <= steps; step++) {
        const point = { x: a.x + (b.x - a.x) * step / steps, z: a.z + (b.z - a.z) * step / steps };
        const key = cellKey(point.x, point.z);
        if (!streets.has(key)) streets.set(key, []);
        streets.get(key)!.push(point);
      }
    }
  }
  const toStreet = (point: Point) => {
    let best = Infinity;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      for (const other of streets.get(cellKey(point.x + i * CELL, point.z + j * CELL)) ?? []) best = Math.min(best, distance(point, other));
    }
    return best;
  };

  const doors: (BuildingEntrance & { ring: Point[] })[] = [];
  data.buildings.forEach(({ rings }, index) => {
    const ring = rings[0];
    let best: { point: Point; exitPoint: Point; exitHeading: number; score: number } | null = null;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length], length = distance(a, b);
      if (length < 1.5) continue;
      const middle = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
      let nx = (b.z - a.z) / length, nz = -(b.x - a.x) / length;
      if (inside({ x: middle.x + nx * 0.4, z: middle.z + nz * 0.4 }, ring)) { nx = -nx; nz = -nz; }
      const point = { x: middle.x + nx * 0.95, z: middle.z + nz * 0.95 }, exitPoint = { x: middle.x + nx * 1.5, z: middle.z + nz * 1.5 };
      if (!walkable.canStand(point, 0.3) || !walkable.canStand(exitPoint, 0.3)) continue;
      const score = toStreet(exitPoint) - Math.min(length, 6) * 0.25;
      if (!best || score < best.score) best = { point, exitPoint, exitHeading: Math.atan2(nx, -nz), score };
    }
    if (!best || fixed.some(entrance => distance(entrance.point, best!.point) < 4)) return;
    doors.push({
      id: 'house-' + index, kind: 'home', name: 'Nhà dân', point: best.point, exitPoint: best.exitPoint,
      exitHeading: best.exitHeading, accent: '#b45309', secondary: '#f1e7d6', ring,
    });
  });

  // A surveyed convenience store is entered at its own signed front, where the map drops her off.
  for (const [index, { name, label, front }] of shops.entries()) {
    const chain = chainOf(name + ' ' + label);
    if (!chain || !front) continue;
    const [x, z, degrees] = front, yaw = degrees * Math.PI / 180, nx = Math.sin(yaw), nz = Math.cos(yaw);
    const point = { x: x + nx * 0.95, z: z + nz * 0.95 }, exitPoint = { x: x + nx * 1.5, z: z + nz * 1.5 };
    if (!walkable.canStand(point, 0.3) || !walkable.canStand(exitPoint, 0.3) || fixed.some(entrance => distance(entrance.point, point) < 4)) continue;
    // The store replaces the door of the building it fronts, and any door beside it.
    const within = { x: x - nx * 0.5, z: z - nz * 0.5 };
    for (let i = doors.length - 1; i >= 0; i--) {
      if (distance(doors[i].point, point) < 4 || inside(within, doors[i].ring)) doors.splice(i, 1);
    }
    doors.push({
      id: 'konbini-shop-' + index, kind: 'konbini', name: chain.label, point, exitPoint,
      exitHeading: Math.atan2(nx, -nz), accent: chain.accent, secondary: chain.secondary, ring: [],
    });
  }

  // Every other convenience store on the map takes over the door of the building it is in (or the nearest one).
  const stores = [
    ...data.shops.map(shop => ({ name: shop.name ?? '', at: shop.point as Point })),
    ...shops.map(shop => ({ name: shop.name + ' ' + shop.label, at: shop.pin })),
  ].filter(({ name }) => chainOf(name));
  for (const { name, at } of stores) {
    const chain = chainOf(name)!;
    const taken = (entrance: BuildingEntrance) => entrance.kind === 'konbini' && distance(entrance.point, at) < 40;
    if (fixed.some(taken) || doors.some(taken)) continue;
    let door = doors.find(candidate => candidate.kind === 'home' && inside(at, candidate.ring));
    if (!door) {
      let nearest = 30;
      for (const candidate of doors) {
        const d = distance(candidate.point, at);
        if (candidate.kind === 'home' && d < nearest) { nearest = d; door = candidate; }
      }
    }
    if (!door) continue;
    Object.assign(door, { id: door.id.replace('house', 'konbini'), kind: 'konbini', name: chain.label, accent: chain.accent, secondary: chain.secondary });
  }
  return doors.map(({ ring: _ring, ...entrance }) => entrance);
}

/** Glass doors and the chain's sign band on the wall at each generated convenience-store door that has no surveyed front. */
export function storeFronts(entrances: BuildingEntrance[]) {
  const group = new THREE.Group(), solid = new Solid(), signs = new Map<string, THREE.Material>();
  for (const { kind, name, point, exitPoint, accent, secondary } of entrances) {
    if (kind !== 'konbini' || overlapsShopFront(point, 0.2)) continue;
    const reach = distance(point, exitPoint), nx = (exitPoint.x - point.x) / reach, nz = (exitPoint.z - point.z) / reach;
    const turn = Math.atan2(nx, nz);
    const at = (out: number, y: number): [number, number, number] => [point.x + nx * (out - 0.95), y, point.z + nz * (out - 0.95)];
    solid.box([2.0, 2.3, 0.06], at(0.05, 1.15), '#b9dcec', [0, turn, 0]);
    for (const side of [-1, 0, 1]) solid.box([0.07, 2.3, 0.1], [at(0.06, 1.15)[0] + side * nz, 1.15, at(0.06, 1.15)[2] - side * nx], '#5d6368');
    solid.box([3.4, 0.5, 0.14], at(0.09, 2.7), '#f8f9fa', [0, turn, 0]);
    solid.box([3.4, 0.12, 0.16], at(0.1, 2.52), accent, [0, turn, 0]);
    solid.box([3.4, 0.06, 0.16], at(0.1, 2.42), secondary, [0, turn, 0]);
    solid.box([1.7, 0.02, 1.0], at(0.6, 0.03), accent, [0, turn, 0]);
    if (!signs.has(name)) {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 64;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#f8f9fa';
      ctx.fillRect(0, 0, 256, 64);
      ctx.fillStyle = accent;
      ctx.font = '800 40px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(name, 128, 34, 240);
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      signs.set(name, new THREE.MeshBasicMaterial({ map }));
    }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.44), signs.get(name));
    sign.position.set(...at(0.17, 2.72));
    sign.rotation.y = turn;
    group.add(sign);
  }
  group.add(new THREE.Mesh(solid.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })));
  return group;
}

/** Door rings for the generated entrances: only the few nearest her are drawn. */
export class NearbyDoorMarkers {
  group = new THREE.Group();
  private rings: THREE.Mesh[] = [];
  private since = Infinity;

  constructor(private entrances: BuildingEntrance[], count = 10) {
    const geometry = new THREE.RingGeometry(0.4, 0.56, 24).rotateX(-Math.PI / 2);
    for (let i = 0; i < count; i++) {
      const ring = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthWrite: false }));
      ring.visible = false;
      this.rings.push(ring);
      this.group.add(ring);
    }
  }

  update(point: Point, dt: number) {
    this.since += dt;
    if (this.since < 0.4) return;
    this.since = 0;
    const near = this.entrances.filter(entrance => Math.abs(entrance.point.x - point.x) < 26 && Math.abs(entrance.point.z - point.z) < 26)
      .sort((a, b) => distance(a.point, point) - distance(b.point, point));
    this.rings.forEach((ring, i) => {
      const entrance = near[i];
      ring.visible = Boolean(entrance);
      if (!entrance) return;
      ring.position.set(entrance.point.x, 0.08, entrance.point.z);
      (ring.material as THREE.MeshBasicMaterial).color.set(entrance.kind === 'home' ? '#f8d08a' : '#22c55e');
    });
  }
}
