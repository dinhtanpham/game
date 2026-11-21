import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TrafficManager } from './trafficManager';
import { StreetMap } from '../engine/streetMap';
import { streetsFrom, buildingsFrom } from '../map/worldData';
import type { WorldData } from '../map/mapManager';

const avenue = { line: [{ x: 0, z: 0 }, { x: 0, z: -50 }, { x: 0, z: -100 }], halfWidth: 4.5 };
const far = { x: 500, z: 500 };

test('kei cars keep to the left of their direction of travel', () => {
  const traffic = new TrafficManager([avenue]), [north] = traffic.cars;
  for (let i = 0; i < 100; i++) traffic.update(0.05, far);
  // Heading north (-z), the left side is west (-x).
  assert.ok(north.mesh.position.x < -1.5, `x=${north.mesh.position.x}`);
  assert.ok(north.mesh.position.z < -2);
});

test('cars yield to a rider ahead but not to one behind them', () => {
  const traffic = new TrafficManager([avenue]), [car] = traffic.cars;
  for (let i = 0; i < 200; i++) traffic.update(0.05, far);
  const z = car.mesh.position.z;
  for (let i = 0; i < 40; i++) traffic.update(0.05, { x: car.mesh.position.x, z: z - 5 });
  assert.ok(Math.abs(car.mesh.position.z - z) < 0.6, 'stops for the rider in front');
  const stopped = car.mesh.position.z;
  for (let i = 0; i < 40; i++) traffic.update(0.05, { x: car.mesh.position.x, z: stopped + 4 });
  assert.ok(car.mesh.position.z < stopped - 2, 'drives on when the rider is behind');
  const moving = car.mesh.position.z;
  for (let i = 0; i < 40; i++) traffic.update(0.05, { x: car.mesh.position.x + 3.4, z: car.mesh.position.z - 5 });
  assert.ok(car.mesh.position.z < moving - 2, 'passes a rider in the oncoming lane');
});

test('cars turn around at street ends and round bends without jumping', () => {
  const bend = { line: [{ x: 0, z: 0 }, { x: 0, z: -50 }, { x: 40, z: -60 }, { x: 90, z: -60 }], halfWidth: 4.5 };
  const traffic = new TrafficManager([bend]), [car] = traffic.cars;
  let prev = car.mesh.position.clone(), worst = 0;
  for (let i = 0; i < 2400; i++) {
    traffic.update(0.05, far);
    worst = Math.max(worst, car.mesh.position.distanceTo(prev));
    prev = car.mesh.position.clone();
  }
  assert.ok(worst < 0.5, `largest jump ${worst.toFixed(2)}m in one frame`);
});

test('on the real map, cars stay off building footprints', () => {
  const data = JSON.parse(readFileSync(new URL('../../public/data/kadoma.geojson', import.meta.url), 'utf8')) as WorldData;
  const streets = new StreetMap(streetsFrom(data), buildingsFrom(data), 0);
  const traffic = new TrafficManager(streetsFrom(data), streets);
  assert.ok(traffic.cars.length >= 10);
  let samples = 0, inside = 0;
  for (let i = 0; i < 3000; i++) {
    traffic.update(0.05, far);
    if (i % 10) continue;
    for (const car of traffic.cars) {
      if (car.turn) continue;
      const m = car.mesh.position, r = car.mesh.rotation.y, fx = -Math.sin(r), fz = -Math.cos(r);
      const body = [[-0.75, -1.4], [0.75, -1.4], [0.75, 1.4], [-0.75, 1.4]].map(([u, v]) => ({ x: m.x - fz * u + fx * v, z: m.z + fx * u + fz * v }));
      samples++; if (body.some(p => streets.buildingAt(p))) inside++;
    }
  }
  assert.equal(inside, 0, `${inside}/${samples} car bodies inside buildings`);
});
