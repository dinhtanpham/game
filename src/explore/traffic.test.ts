import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { StreetMap } from '../engine/streetMap';
import { parseDistrict, viaductPiers, WalkableDistrict } from './district';
import { LATE, signalStates, Traffic } from './traffic';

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
    // Wrong-way cyclists ignore the lights; every driver, however hurried, stops once the red has settled.
    traffic.vehicles.forEach(({ leg, point, rogue }, i) => {
      const passed = leg && !rogue && (before[i] + 100) * (point.z + 100) < 0;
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
    traffic.vehicles.forEach(({ leg, rogue }, i) => {
      const link = before[i];
      if (rogue || !link || leg === link || link.edge.length > 13 || !link.forward) return;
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

test('Osaka drivers in a hurry run the late amber but never meet crossing traffic', () => {
  // The cross street only goes green after every late runner has had to stop.
  for (let time = 0; time < 80; time += 0.1) {
    const [northSouth, eastWest] = signalStates(time), [lateNorthSouth, lateEastWest] = signalStates(time - LATE);
    assert.ok(lateNorthSouth === 2 || eastWest === 2, `late runner meets green cross traffic at ${time.toFixed(1)} s`);
    assert.ok(lateEastWest === 2 || northSouth === 2);
  }
  const road = { line: [{ x: 0, z: 0 }, { x: 0, z: -100 }, { x: 0, z: -200 }], width: 6, name: '', kind: 'residential', bridge: false };
  const data = { ...snapshot, roads: [road], signals: [{ x: 0, z: -100 }], buildings: [], waterways: [], rails: [], shops: [] };
  const traffic = new Traffic(new THREE.Scene(), data, new WalkableDistrict(data));
  const far = { x: 1e5, z: 1e5 };
  assert.ok(traffic.vehicles.some(({ wild }) => wild) && traffic.vehicles.some(({ wild, rogue }) => !wild && !rogue));
  let late = 0;
  for (let step = 0; step < 34 * 6 * 30; step++) {
    const time = step / 30, before = traffic.vehicles.map(({ point }) => point.z);
    traffic.update(far, [], time, 1 / 30);
    const state = signalStates(time)[0];
    traffic.vehicles.forEach(({ leg, point, wild, rogue }, i) => {
      if (rogue || !leg || (before[i] + 100) * (point.z + 100) >= 0) return;
      if (wild && state !== 0) late++;
      // However late, a driver is through the junction before the cross street opens.
      assert.ok(signalStates(time)[1] !== 0, `a driver was still crossing at ${time.toFixed(1)} s, with the cross street on green`);
      // Careful drivers already over the line when amber shows may finish crossing, but none start on red.
      if (!wild) assert.ok(state !== 2 || signalStates(time - 2.5)[0] !== 2, `a careful driver ran the red at ${time.toFixed(1)} s`);
    });
  }
  assert.ok(late > 0, 'no driver took the late amber');
});

test('wrong-way cyclists ride the right-hand edge against the traffic and ignore red lights', () => {
  const road = { line: [{ x: 0, z: 0 }, { x: 0, z: -100 }, { x: 0, z: -200 }], width: 6, name: '', kind: 'residential', bridge: false };
  const data = { ...snapshot, roads: [road], signals: [{ x: 0, z: -100 }], buildings: [], waterways: [], rails: [], shops: [] };
  const traffic = new Traffic(new THREE.Scene(), data, new WalkableDistrict(data));
  const cyclists = traffic.vehicles.filter(({ rogue }) => rogue), cars = traffic.vehicles.filter(({ rogue, leg }) => leg && !rogue);
  assert.ok(cyclists.length >= 3);
  const far = { x: 1e5, z: 1e5 };
  let onRed = 0;
  for (let step = 0; step < 34 * 4 * 30; step++) {
    const time = step / 30, before = cyclists.map(({ point }) => point.z);
    traffic.update(far, [], time, 1 / 30);
    const red = signalStates(time)[0] === 2 && signalStates(time - 4)[0] === 2;
    cyclists.forEach(({ point }, i) => { if (red && (before[i] + 100) * (point.z + 100) < 0) onRed++; });
  }
  assert.ok(onRed > 0, 'no cyclist crossed on red');
  // Left-hand traffic: northbound cars keep to the west side, so a northbound wrong-way cyclist is on the east edge.
  // Cars turning round at the two dead ends are between sides.
  for (const { point, direction } of cars) assert.ok(point.x * direction.z > 0.3 || point.z > -8 || point.z < -192, 'a car left its side of the road');
  // A cyclist may be pulled in a little past the edge line to let a car by.
  for (const { point, direction } of cyclists) {
    assert.ok(point.x * direction.z < -2 && Math.abs(point.x) < 3.4, `cyclist at x ${point.x.toFixed(1)}`);
  }
});

test('a wrong-way cyclist pulls in to the kerb rather than riding through an oncoming car', () => {
  const road = { line: [{ x: 0, z: 0 }, { x: 0, z: -150 }, { x: 0, z: -300 }], width: 4.5, name: '', kind: 'residential', bridge: false };
  const data = { ...snapshot, roads: [road], signals: [], buildings: [], waterways: [], rails: [], shops: [] };
  const traffic = new Traffic(new THREE.Scene(), data, new WalkableDistrict(data));
  const cyclists = traffic.vehicles.filter(({ rogue }) => rogue), cars = traffic.vehicles.filter(({ rogue, leg }) => leg && !rogue);
  const far = { x: 1e5, z: 1e5 };
  let met = 0, pulledIn = 0;
  for (let step = 0; step < 150 * 30; step++) {
    traffic.update(far, [], step / 30, 1 / 30);
    // Vehicles are scattered along the street to begin with, some of them on top of each other.
    if (step > 10 * 30) for (const cyclist of cyclists) for (const car of cars) {
      // Head-on meetings along the street, away from the dead ends where cars turn round.
      if (cyclist.direction.x * car.direction.x + cyclist.direction.z * car.direction.z > -0.95 || cyclist.ghost > 0 || Math.min(cyclist.point.z, car.point.z) < -290 || Math.max(cyclist.point.z, car.point.z) > -10) continue;
      const beside = Math.abs(cyclist.point.z - car.point.z) < car.kind.length / 2 + cyclist.kind.length / 2;
      if (!beside) continue;
      met++;
      if (cyclist.dodge! > 0.1) pulledIn++;
      const clear = Math.abs(cyclist.point.x - car.point.x) - car.kind.width / 2 - cyclist.kind.width / 2;
      assert.ok(clear > 0, `cyclist overlaps a ${car.kind.width} m wide car by ${(-clear).toFixed(2)} m`);
    }
  }
  assert.ok(met > 100 && pulledIn > 0, `${met} frames beside a car, ${pulledIn} pulled in`);
});
