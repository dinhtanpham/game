import * as THREE from 'three';
import { box } from './playerBike';
import { distance, type Point } from '../engine/worldCoords';
import type { Street, StreetMap } from '../engine/streetMap';

/** One direction of travel along a street, with how far left of the centerline the car keeps at each metre. */
interface Course { line: Point[]; at: number[]; lane: number[]; length: number }
interface Car { mesh: THREE.Group; courses: [Course, Course]; dir: 0 | 1; s: number; offset: number; speed: number; cruise: number; wait: number }

const HALF_W = 0.75, HALF_L = 1.4;
const STEP = 1;

function course(line: Point[], halfWidth: number, streets?: StreetMap): Course {
  const at = [0];
  for (let i = 1; i < line.length; i++) at.push(at[i - 1] + distance(line[i - 1], line[i]));
  const length = at[at.length - 1], keepLeft = halfWidth * 0.5, raw: number[] = [];
  for (let s = 0; s <= length; s += STEP) {
    const { point, dir } = sample({ line, at, lane: [], length }, s);
    // Japanese narrow streets: keep left, but drift toward the centre where a building crowds the lane.
    let best = 0;
    for (let k = 10; k >= 0; k--) {
      const offset = keepLeft * k / 10;
      if (!streets || !footprint(point, dir, offset).some(p => streets.buildingAt(p))) { best = offset; break; }
    }
    raw.push(best);
  }
  // Take the tightest clearance within a car length either way so the car eases over before a pinch point.
  const lane = raw.map((_, i) => Math.min(...raw.slice(Math.max(0, i - 4), i + 5)));
  return { line, at, lane, length };
}

function sample(c: Course, s: number) {
  let i = 1;
  while (i < c.line.length - 1 && c.at[i] < s) i++;
  const a = c.line[i - 1], b = c.line[i], len = c.at[i] - c.at[i - 1] || 1, t = Math.max(0, Math.min(1, (s - c.at[i - 1]) / len));
  return { point: { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, dir: { x: (b.x - a.x) / len, z: (b.z - a.z) / len } };
}

/** Left of travel is (dir.z, -dir.x) in world x/z (x east, z south). */
export function laneCenter(point: Point, dir: Point, offset: number): Point {
  return { x: point.x + dir.z * offset, z: point.z - dir.x * offset };
}

function footprint(point: Point, dir: Point, offset: number): Point[] {
  const c = laneCenter(point, dir, offset);
  return [[-HALF_W, -HALF_L], [HALF_W, -HALF_L], [HALF_W, HALF_L], [-HALF_W, HALF_L], [0, -HALF_L], [0, HALF_L]]
    .map(([u, v]) => ({ x: c.x + dir.z * u + dir.x * v, z: c.z - dir.x * u + dir.z * v }));
}

export class TrafficManager {
  group = new THREE.Group();
  readonly cars: Car[] = [];
  constructor(roads: Street[], streets?: StreetMap) {
    const lanes = roads.filter(r => r.halfWidth >= 2.5 && r.line.length > 2 && r.line.reduce((n, p, i) => n + (i ? distance(p, r.line[i - 1]) : 0), 0) > 80);
    lanes.slice(0, 16).forEach((road, i) => {
      const mesh = new THREE.Group();
      box(mesh, [1.5, 0.9, 2.8], [0, 0.7, 0], ['#e9d6a1', '#d3e1de', '#f4eee1', '#a1bcc2', '#ddaa9a'][i % 5]);
      box(mesh, [1.4, 0.65, 1.6], [0, 1.45, 0.15], '#e5ebe3');
      box(mesh, [1.42, 0.4, 0.05], [0, 1.48, -0.68], '#70969e');
      for (const x of [-0.78, 0.78]) for (const z of [-0.85, 0.85]) box(mesh, [0.13, 0.45, 0.45], [x, 0.35, z], '#4d5550');
      box(mesh, [0.5, 0.18, 0.03], [0, 0.55, -1.42], '#f1d46a');
      this.group.add(mesh);
      const courses: [Course, Course] = [course(road.line, road.halfWidth, streets), course(road.line.slice().reverse(), road.halfWidth, streets)];
      const car: Car = { mesh, courses, dir: (i % 2) as 0 | 1, s: 0, offset: 0, speed: 0, cruise: 2.5 + i % 3, wait: 0 };
      this.cars.push(car);
      this.place(car, 1);
    });
  }
  update(dt: number, player: Point) {
    for (const car of this.cars) {
      const c = car.courses[car.dir], { point, dir } = sample(c, car.s);
      // Yield only to a rider in front of the car, not one passing behind or beside it.
      const rx = player.x - point.x, rz = player.z - point.z, ahead = rx * dir.x + rz * dir.z, side = Math.abs(rx * dir.z - rz * dir.x);
      const blocked = ahead > -1 && ahead < 9 && side < 2.6;
      const target = blocked || car.wait > 0 ? 0 : Math.min(car.cruise, Math.max(1.2, (c.length - car.s) * 0.4));
      car.speed += (target - car.speed) * Math.min(1, dt * (target < car.speed ? 4 : 1.2));
      car.wait = Math.max(0, car.wait - dt);
      car.s += car.speed * dt;
      if (car.s >= c.length) {
        // The street ends at the edge of the neighbourhood: pause, then turn around into the other lane.
        car.dir = car.dir ? 0 : 1; car.s = 0; car.speed = 0; car.wait = 1.5; car.offset = -car.offset;
      }
      this.place(car, Math.min(1, dt * 3));
    }
  }
  private place(car: Car, ease: number) {
    const c = car.courses[car.dir], { point, dir } = sample(c, car.s);
    const drift = (c.lane[Math.min(c.lane.length - 1, Math.round(car.s / STEP))] - car.offset) * ease;
    car.offset += Math.max(-ease * 0.6, Math.min(ease * 0.6, drift));
    const p = laneCenter(point, dir, car.offset);
    car.mesh.position.set(p.x, 0, p.z);
    const heading = -Math.atan2(dir.x, -dir.z), delta = Math.atan2(Math.sin(heading - car.mesh.rotation.y), Math.cos(heading - car.mesh.rotation.y));
    car.mesh.rotation.y += delta * ease;
  }
}
