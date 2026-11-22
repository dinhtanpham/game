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

test('cars stop at a red signal mapped part-way along a road', () => {
  const road = { line: [{ x: 0, z: 0 }, { x: 0, z: -100 }, { x: 0, z: -200 }], width: 6, name: '', kind: 'residential', bridge: false };
  const data = { ...snapshot, roads: [road], signals: [{ x: 0, z: -100 }], buildings: [], waterways: [], rails: [], shops: [] };
  const traffic = new Traffic(new THREE.Scene(), data, new WalkableDistrict(data));
  const far = { x: 1e5, z: 1e5 };
  let crossed = 0;
  for (let step = 0; step < 34 * 3 * 30; step++) {
    const time = step / 30, before = traffic.vehicles.map(({ point }) => point.z);
    traffic.update(far, [], time, 1 / 30);
    const red = signalStates(time)[0] === 2 && signalStates(time - 4)[0] === 2;
    traffic.vehicles.forEach(({ leg, point }, i) => {
      const passed = leg && (before[i] + 100) * (point.z + 100) < 0;
      if (passed) crossed++;
      assert.ok(!passed || !red, `ran the red light at ${time.toFixed(1)} s`);
    });
  }
  assert.ok(crossed > 5);
});

test('cars stop at a red signalled junction reached over a short link', () => {
  const road = (line: number[][]) => ({ line: line.map(([x, z]) => ({ x, z })), width: 6, name: '', kind: 'residential', bridge: false });
  const data = {
    ...snapshot, signals: [{ x: 0, z: -106 }], buildings: [], waterways: [], rails: [], shops: [],
    roads: [road([[0, 0], [0, -94], [0, -106], [0, -200]]), road([[0, -94], [60, -94]]), road([[-80, -106], [0, -106], [80, -106]])],
  };
  const traffic = new Traffic(new THREE.Scene(), data, new WalkableDistrict(data));
  const far = { x: 1e5, z: 1e5 };
  let entered = 0;
  for (let step = 0; step < 34 * 4 * 30; step++) {
    const time = step / 30, before = traffic.vehicles.map(({ leg }) => leg);
    traffic.update(far, [], time, 1 / 30);
    const red = signalStates(time)[0] === 2 && signalStates(time - 4)[0] === 2;
    traffic.vehicles.forEach(({ leg }, i) => {
      const link = before[i];
      if (!link || leg === link || link.edge.length > 13 || !link.forward) return;
      entered++;
      assert.ok(!red, `entered the junction on red at ${time.toFixed(1)} s`);
    });
  }
  assert.ok(entered > 3);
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
