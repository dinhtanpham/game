import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { StreetMap } from '../engine/streetMap';
import { parseDistrict, viaductPiers, WalkableDistrict } from './district';
import { signalStates, Traffic } from './traffic';

const snapshot = parseDistrict(JSON.parse(readFileSync(new URL('../../public/data/kadoma.geojson', import.meta.url), 'utf8')));

test('crossing approaches never have a green or amber light together', () => {
  for (let time = 0; time < 80; time += 0.25) {
    const [northSouth, eastWest] = signalStates(time);
    assert.ok(northSouth === 2 || eastWest === 2, `both open at ${time} s`);
  }
});

test('viaduct piers stand clear of every carriageway', () => {
  const roads = new StreetMap(snapshot.roads.filter(road => road.width >= 4.5).map(road => ({ line: road.line, halfWidth: road.width / 2 })), [], 0);
  const piers = viaductPiers(snapshot);
  assert.ok(piers.length > 20);
  for (const pier of piers) assert.ok(!roads.onStreet(pier));
});

test('vehicles stay on mapped roads, block the walker and stop for her', () => {
  const walkable = new WalkableDistrict(snapshot);
  const traffic = new Traffic(new THREE.Scene(), snapshot, walkable);
  const roads = new StreetMap(snapshot.roads.map(road => ({ line: road.line, halfWidth: road.width / 2 + 1.5 })), [], 0);
  const moving = traffic.vehicles.filter(vehicle => vehicle.leg);
  assert.ok(moving.length >= 24);
  const far = { x: 1e5, z: 1e5 };
  for (let step = 0; step < 900; step++) traffic.update(far, [], step / 30, 1 / 30);
  for (const { point } of moving) assert.ok(roads.onStreet(point), `off road at ${point.x.toFixed(1)}, ${point.z.toFixed(1)}`);
  assert.ok(moving.some(vehicle => vehicle.speed > 3));

  const car = moving.find(vehicle => vehicle.speed > 3)!;
  assert.ok(traffic.blocks(car.point));
  assert.ok(!traffic.blocks(far));
  // Someone standing ten metres ahead in its lane brings it to a halt before reaching them.
  const person = { x: car.point.x + car.direction.x * 10, z: car.point.z + car.direction.z * 10 };
  for (let step = 0; step < 240; step++) traffic.update(person, [], 30 + step / 30, 1 / 30);
  assert.ok(car.speed < 0.2);
  assert.ok(!traffic.blocks(person, 0.3));
});
