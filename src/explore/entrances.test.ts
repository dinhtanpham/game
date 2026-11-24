import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { distance } from '../engine/worldCoords';
import { parseDistrict, WalkableDistrict } from './district';
import { generatedEntrances } from './entrances';
import * as THREE from 'three';
import { buildEntrances, canStandInside, InteriorScene, nearestEntrance, nearestInteriorSpot } from './interiors';
import { shops } from './shops';

const data = parseDistrict(JSON.parse(readFileSync(new URL('../../public/data/kadoma.geojson', import.meta.url), 'utf8')));
const walkable = new WalkableDistrict(data);
const landmarks = buildEntrances();
const doors = generatedEntrances(data, walkable, landmarks);

test('most buildings get a door she can stand at and leave from', () => {
  assert.ok(doors.length > data.buildings.length * 0.6, doors.length + ' doors for ' + data.buildings.length + ' buildings');
  for (const door of doors) {
    assert.ok(walkable.canStand(door.point, 0.3), door.id + ' door');
    assert.ok(walkable.canStand(door.exitPoint, 0.3), door.id + ' exit');
  }
  assert.equal(new Set(doors.map(door => door.id)).size, doors.length);
});

test('every convenience store chain on the map can be entered', () => {
  const stores = [...landmarks, ...doors].filter(entrance => entrance.kind === 'konbini');
  assert.ok(stores.length >= 12, stores.length + ' stores');
  for (const chain of ['FamilyMart', '7-Eleven', 'Lawson']) assert.ok(stores.some(store => store.name.includes(chain)), chain);
});

test('a surveyed convenience store opens where the map drops her off', () => {
  const fronted = shops.filter(shop => shop.front && shop.kind === 'convenience');
  assert.ok(fronted.length > 0);
  for (const shop of fronted) {
    const door = nearestEntrance(shop.point, doors, 1.6);
    assert.equal(door?.kind, 'konbini', shop.label);
    assert.ok(shop.label.includes(door!.name), shop.label);
    // No house door is left on the store's own wall.
    const [x, z, degrees, width] = shop.front!, yaw = degrees * Math.PI / 180;
    for (const other of doors) {
      if (other.kind !== 'home') continue;
      const dx = other.point.x - x, dz = other.point.z - z;
      const out = dx * Math.sin(yaw) + dz * Math.cos(yaw), along = Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw));
      assert.ok(Math.abs(out - 0.95) > 0.3 || along > width / 2 + 6, other.id + ' beside ' + shop.label);
    }
  }
});

test('generated doors keep clear of the hand-placed entrances', () => {
  for (const door of doors) for (const landmark of landmarks) assert.ok(distance(door.point, landmark.point) >= 4, door.id);
});


test('a generated convenience store has a clear path from its door to the registers', () => {
  const store = doors.find(door => door.kind === 'konbini')!;
  const room = new InteriorScene(new THREE.Scene()).enter(store);
  assert.ok(canStandInside(room, room.spawn));
  assert.equal(nearestInteriorSpot(room, room.spawn)?.id, 'exit');
  const till = room.spots.find(spot => spot.id === 'shop')!.point;
  assert.ok(canStandInside(room, till));
  // Along the front aisle, then down the aisle in front of the counter.
  for (let step = 0; step <= 20; step++) {
    const t = step / 20;
    assert.ok(canStandInside(room, { x: room.spawn.x + (till.x - room.spawn.x) * t, z: room.spawn.z }), 'front aisle ' + step);
    assert.ok(canStandInside(room, { x: till.x, z: room.spawn.z + (till.z - room.spawn.z) * t }), 'counter aisle ' + step);
  }
  assert.ok(!canStandInside(room, { x: -5.4, z: 0 }), 'behind the counter is staff only');
});
