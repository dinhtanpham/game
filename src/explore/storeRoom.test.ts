import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { distance } from '../engine/worldCoords';
import { FAMILYMART_FURUKAWA } from './familyMartLayout';
import { buildEntrances, cameraReach, canStandInside, InteriorScene, nearestInteriorSpot, type ActiveInterior } from './interiors';
import { buildRoom } from './storeFixtures';
import { beside, fixtureRect } from './storeLayout';
import { makeSigns } from './storeSigns';

test('the room geometry is coloured, fits the room and is not wasteful', () => {
  const g = buildRoom(FAMILYMART_FURUKAWA); g.computeBoundingBox();
  assert.ok(g.getAttribute('color'));
  assert.ok(g.boundingBox!.max.x <= 9.3 && g.boundingBox!.min.x >= -9.3 && g.boundingBox!.max.z <= 5.8 && g.boundingBox!.max.y <= 3.5);
  assert.ok(g.getAttribute('position').count / 3 < 60000);
});

test('signs are skipped where there is no canvas', () => assert.equal(makeSigns(FAMILYMART_FURUKAWA), null));

test('the work FamilyMart opens on its own layout with a till to shop at', () => {
  const interior = new InteriorScene(new THREE.Scene());
  const fm = buildEntrances().find(e => e.id === 'familymart-work')!;
  const room = interior.enter(fm);
  assert.equal(room.layout, FAMILYMART_FURUKAWA);
  assert.deepEqual(room.spawn, beside(FAMILYMART_FURUKAWA, FAMILYMART_FURUKAWA.door, 0.8));
  assert.ok(distance(room.spawn, FAMILYMART_FURUKAWA.door) >= 0.7, `she comes in ${distance(room.spawn, FAMILYMART_FURUKAWA.door)} m from the door pose`);
  assert.equal(canStandInside(room, room.spawn), true);
  assert.deepEqual(room.spots.map(s => s.point), [room.spawn, beside(FAMILYMART_FURUKAWA, FAMILYMART_FURUKAWA.registers[0].customer, 0.7)]);
  assert.equal(canStandInside(room, { x: -2.6, z: -1.3 }), false);   // giữa kệ 1
  assert.equal(nearestInteriorSpot(room, FAMILYMART_FURUKAWA.registers[0].customer)?.id, 'shop');
  assert.equal(nearestInteriorSpot(room, room.spawn)?.id, 'exit');
});

// Review Focus 5
test('the other places still open on the old room', () => {
  const interior = new InteriorScene(new THREE.Scene());
  for (const e of buildEntrances().filter(e => e.id !== 'familymart-work')) {
    const room = interior.enter(e);
    assert.equal(room.layout, undefined, e.id);
    assert.equal(canStandInside(room, room.spawn), true, e.id);
    assert.ok(room.spots.some(s => s.id === 'exit'), e.id);
    assert.equal(room.spots.some(s => s.id === 'shop'), e.kind !== 'home', e.id);
  }
});

const PITCH = 0.19, CAMERA_DISTANCE = 3.0;

function enter(id: string): ActiveInterior {
  return new InteriorScene(new THREE.Scene()).enter(buildEntrances().find(e => e.id === id)!);
}

/** The way the eye goes from her head when the camera looks along `yaw`. */
function behind(yaw: number, pitch = PITCH) {
  return { x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: Math.cos(yaw) * Math.cos(pitch) };
}

function eyeAt(room: ActiveInterior, anchor: { x: number; y: number; z: number }, yaw: number) {
  const direction = behind(yaw), reach = cameraReach(room, anchor, direction, CAMERA_DISTANCE);
  return { x: anchor.x + direction.x * reach, y: anchor.y + direction.y * reach, z: anchor.z + direction.z * reach };
}

test('the camera stays on her side of the back-room partition', () => {
  const eye = eyeAt(enter('familymart-work'), { x: 3.95, y: 1.32, z: -2.8 }, -Math.PI / 2);
  assert.ok(eye.x > 3.95 && eye.x < 6.12, `eye at x ${eye.x}`);
});

test('the camera is never inside a fixture taller than the eye', () => {
  const room = enter('familymart-work'), solids = FAMILYMART_FURUKAWA.fixtures.filter(f => f.solid !== false);
  let anchors = 0;
  for (let x = -8.5; x < 6.12; x += 0.5) {
    for (let z = -5; z <= 5; z += 0.5) {
      if (!canStandInside(room, { x, z })) continue;
      anchors++;
      for (let i = 0; i < 16; i++) {
        const yaw = i * Math.PI / 8, eye = eyeAt(room, { x, y: 1.32, z }, yaw);
        for (const f of solids) {
          const r = fixtureRect(f), inside = eye.x > r.minX && eye.x < r.maxX && eye.z > r.minZ && eye.z < r.maxZ;
          assert.ok(!inside || (f.y ?? 0) + f.h <= eye.y, `from ${x}, ${z} looking along ${yaw} the eye is inside a ${f.kind}`);
        }
      }
    }
  }
  assert.ok(anchors > 200, `${anchors} places to stand`);
});

test('the camera of an old room reaches as far as it always did', () => {
  const room = enter('seven-eleven'), { bounds } = room;
  const before = (anchor: { x: number; y: number; z: number }, direction: { x: number; y: number; z: number }, max: number) => {
    for (let d = 0.25; d < max + 0.01; d += 0.15) {
      const x = anchor.x + direction.x * d, y = anchor.y + direction.y * d, z = anchor.z + direction.z * d;
      if (x < bounds.minX + 0.15 || x > bounds.maxX - 0.15 || z < bounds.minZ + 0.15 || z > bounds.maxZ - 0.15 || y > 2.85) return Math.max(0.45, d - 0.18);
    }
    return max;
  };
  const reaches = new Set<number>();
  for (const anchor of [{ x: 0, y: 1.32, z: 3.05 }, { x: 2.3, y: 1.32, z: -0.4 }, { x: -4.5, y: 1.32, z: -3 }, { x: 4.4, y: 1.6, z: 3.9 }]) {
    for (const pitch of [-0.12, PITCH, 0.66]) {
      for (let i = 0; i < 8; i++) {
        const direction = behind(i * Math.PI / 4, pitch), reach = cameraReach(room, anchor, direction, CAMERA_DISTANCE);
        assert.equal(reach, before(anchor, direction, CAMERA_DISTANCE));
        reaches.add(reach);
      }
    }
  }
  assert.ok(reaches.has(CAMERA_DISTANCE) && reaches.has(0.45) && reaches.size > 4, `${reaches.size} different reaches`);
});
