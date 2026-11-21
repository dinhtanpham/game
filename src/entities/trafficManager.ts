import * as THREE from 'three';
import { box } from './playerBike';
import { distance, type Point } from '../engine/worldCoords';
import type { Street, StreetMap } from '../engine/streetMap';

/** One direction of travel along a street, as the lane centre sampled every metre. */
interface Course { pts: Point[]; length: number }
interface Car { mesh: THREE.Group; courses: [Course, Course]; dir: 0 | 1; s: number; speed: number; cruise: number; wait: number; turn?: { from: Point; rotation: number } }

const HALF_W = 0.75, HALF_L = 1.4, STEP = 1, TURN = 1.5;

/** Left of travel is (dir.z, -dir.x) in world x/z (x east, z south). */
export function laneCenter(point: Point, dir: Point, offset: number): Point {
  return { x: point.x + dir.z * offset, z: point.z - dir.x * offset };
}

function footprint(c: Point, dir: Point): Point[] {
  return [[-HALF_W, -HALF_L], [HALF_W, -HALF_L], [HALF_W, HALF_L], [-HALF_W, HALF_L], [0, -HALF_L], [0, HALF_L], [-HALF_W, 0], [HALF_W, 0]]
    .map(([u, v]) => ({ x: c.x + dir.z * u + dir.x * v, z: c.z - dir.x * u + dir.z * v }));
}

function along(line: Point[], at: number[], s: number) {
  let i = 1;
  while (i < line.length - 1 && at[i] < s) i++;
  const a = line[i - 1], b = line[i], len = at[i] - at[i - 1] || 1, t = Math.max(0, Math.min(1, (s - at[i - 1]) / len));
  return { point: { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, dir: { x: (b.x - a.x) / len, z: (b.z - a.z) / len } };
}

function heading(c: Course, s: number): Point {
  const i = Math.max(0, Math.min(c.pts.length - 2, Math.floor(s / STEP)));
  const a = c.pts[Math.max(0, i - 1)], b = c.pts[Math.min(c.pts.length - 1, i + 2)], len = distance(a, b) || 1;
  return { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
}

function position(c: Course, s: number): Point {
  const i = Math.max(0, Math.min(c.pts.length - 2, Math.floor(s / STEP))), t = Math.max(0, Math.min(1, s / STEP - i));
  const a = c.pts[i], b = c.pts[i + 1];
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
}

/**
 * Japanese narrow streets: keep left, drifting toward the centre (or past it) where a building crowds the lane.
 * Returns undefined when a car body cannot pass somewhere along the street, so no car is put on it.
 */
function course(line: Point[], halfWidth: number, streets?: StreetMap): Course | undefined {
  const at = [0];
  for (let i = 1; i < line.length; i++) at.push(at[i - 1] + distance(line[i - 1], line[i]));
  const length = at[at.length - 1], keepLeft = halfWidth * 0.5, clear = (ps: Point[]) => !streets || !ps.some(p => streets.buildingAt(p));
  const samples: { point: Point; dir: Point }[] = [], raw: number[] = [];
  for (let s = 0; s < length + STEP; s += STEP) {
    const sample = along(line, at, Math.min(s, length));
    let best: number | undefined;
    for (let k = 10; k >= -10 && best === undefined; k--) {
      const offset = keepLeft * k / 10;
      if (clear(footprint(laneCenter(sample.point, sample.dir, offset), sample.dir))) best = offset;
    }
    if (best === undefined) return undefined;
    samples.push(sample); raw.push(best);
  }
  // Ease over before a pinch point instead of swerving at it.
  const lane = raw.map((_, i) => { const w = raw.slice(Math.max(0, i - 4), i + 5); return w.reduce((a, b) => a + b, 0) / w.length; });
  const c: Course = { pts: samples.map((p, i) => laneCenter(p.point, p.dir, lane[i])), length: (samples.length - 1) * STEP };
  for (let s = 0; s <= c.length; s += STEP / 2) if (!clear(footprint(position(c, s), heading(c, s)))) return undefined;
  return c;
}

const rotationOf = (dir: Point) => -Math.atan2(dir.x, -dir.z);
const smooth = (t: number) => t * t * (3 - 2 * t);

export class TrafficManager {
  group = new THREE.Group();
  readonly cars: Car[] = [];
  constructor(roads: Street[], streets?: StreetMap) {
    const drivable = roads.filter(r => r.halfWidth >= 2.5 && r.line.length > 2 && r.line.reduce((n, p, i) => n + (i ? distance(p, r.line[i - 1]) : 0), 0) > 80);
    for (const road of drivable) {
      if (this.cars.length >= 16) break;
      const forward = course(road.line, road.halfWidth, streets), back = forward && course(road.line.slice().reverse(), road.halfWidth, streets);
      if (!forward || !back) continue;
      const i = this.cars.length, mesh = new THREE.Group();
      box(mesh, [1.5, 0.9, 2.8], [0, 0.7, 0], ['#e9d6a1', '#d3e1de', '#f4eee1', '#a1bcc2', '#ddaa9a'][i % 5]);
      box(mesh, [1.4, 0.65, 1.6], [0, 1.45, 0.15], '#e5ebe3');
      box(mesh, [1.42, 0.4, 0.05], [0, 1.48, -0.68], '#70969e');
      for (const x of [-0.78, 0.78]) for (const z of [-0.85, 0.85]) box(mesh, [0.13, 0.45, 0.45], [x, 0.35, z], '#4d5550');
      box(mesh, [0.5, 0.18, 0.03], [0, 0.55, -1.42], '#f1d46a');
      this.group.add(mesh);
      const car: Car = { mesh, courses: [forward, back], dir: (i % 2) as 0 | 1, s: 0, speed: 0, cruise: 2.5 + i % 3, wait: 0 };
      this.cars.push(car);
      this.place(car);
    }
  }
  update(dt: number, player: Point) {
    for (const car of this.cars) {
      const c = car.courses[car.dir], dir = heading(c, car.s), m = car.mesh.position;
      // Yield only to a rider in front of the car, in its own lane.
      const rx = player.x - m.x, rz = player.z - m.z, ahead = rx * dir.x + rz * dir.z, side = Math.abs(rx * dir.z - rz * dir.x);
      const blocked = ahead > -1 && ahead < 9 && side < 1.8;
      const target = blocked || car.wait > 0 ? 0 : Math.min(car.cruise, Math.max(1.2, (c.length - car.s) * 0.4));
      car.speed += (target - car.speed) * Math.min(1, dt * (target < car.speed ? 4 : 1.2));
      car.wait = Math.max(0, car.wait - dt);
      car.s += car.speed * dt;
      if (car.s >= c.length) {
        // The street ends at the edge of the neighbourhood: pause and swing around into the other lane.
        car.turn = { from: { x: m.x, z: m.z }, rotation: car.mesh.rotation.y };
        car.dir = car.dir ? 0 : 1; car.s = 0; car.speed = 0; car.wait = TURN;
      }
      this.place(car);
    }
  }
  private place(car: Car) {
    const c = car.courses[car.dir];
    let p = position(c, car.s), rotation = rotationOf(heading(c, car.s));
    if (car.turn) {
      const k = smooth(1 - car.wait / TURN), { from } = car.turn;
      p = { x: from.x + (p.x - from.x) * k, z: from.z + (p.z - from.z) * k };
      rotation = car.turn.rotation + Math.atan2(Math.sin(rotation - car.turn.rotation), Math.cos(rotation - car.turn.rotation)) * k;
      if (car.wait <= 0) car.turn = undefined;
    }
    car.mesh.position.set(p.x, 0, p.z);
    car.mesh.rotation.y = rotation;
  }
}
