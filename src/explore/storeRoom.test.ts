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
  assert.deepEqual(room.spots.slice(0, 2).map(s => s.point), [room.spawn, beside(FAMILYMART_FURUKAWA, FAMILYMART_FURUKAWA.registers[0].customer, 1.1)]);
  assert.equal(canStandInside(room, { x: -2.6, z: -1.3 }), false);   // giữa kệ 1
  assert.equal(nearestInteriorSpot(room, FAMILYMART_FURUKAWA.registers[0].customer)?.id, 'shop');
  assert.equal(nearestInteriorSpot(room, room.spawn)?.id, 'exit');
});

// Review Focus 5 (phase 1) and 1–2 (phase 4b)
test('every place but home opens on a room of its own, with a door out and a till to shop at', () => {
  const interior = new InteriorScene(new THREE.Scene()), layouts = new Set();
  for (const e of buildEntrances().filter(e => e.kind !== 'home')) {
    const room = interior.enter(e);
    assert.ok(room.layout, e.id);
    layouts.add(room.layout);
    for (const id of ['exit', 'shop'] as const) {
      const spot = room.spots.find(s => s.id === id);
      assert.ok(spot, `${e.id} ${id}`);
      assert.equal(canStandInside(room, spot.point), true, `${e.id} ${id}`);
      assert.equal(nearestInteriorSpot(room, spot.point)?.id, id, `${e.id} ${id}`);
    }
    assert.equal(canStandInside(room, room.spawn), true, e.id);
    const shop = room.spots.find(s => s.id === 'shop')!.point, { queue, registers } = room.layout;
    for (const q of [...queue, ...registers.map(r => r.customer)]) assert.ok(distance(shop, q) >= 0.6, `${e.id} shop spot on a customer's place`);
    for (const r of registers) assert.ok(distance(shop, r.staff) >= 0.6, `${e.id} shop spot on a clerk's place`);
    interior.leave();
    assert.equal(interior.root.children.length, 1, `${e.id} left something behind`);
  }
  assert.equal(layouts.size, buildEntrances().filter(e => e.kind !== 'home').length);
});

test('home keeps its own room', () => {
  const room = new InteriorScene(new THREE.Scene()).enter(buildEntrances().find(e => e.kind === 'home')!);
  assert.equal(room.layout, undefined);
  assert.ok(room.spots.some(s => s.id === 'rest'));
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
  const direction = behind(yaw), { reach, lift } = cameraReach(room, anchor, direction, CAMERA_DISTANCE);
  return { x: anchor.x + direction.x * reach, y: anchor.y + direction.y * reach + lift, z: anchor.z + direction.z * reach, reach, lift };
}

test('the camera stays on her side of the back-room partition', () => {
  const eye = eyeAt(enter('familymart-work'), { x: 3.95, y: 1.32, z: -2.8 }, -Math.PI / 2);
  assert.ok(eye.x > 3.95 && eye.x < 6.12, `eye at x ${eye.x}`);
});

test('the camera stops before a tall fixture and lifts over a low one, which never brings it closer', () => {
  const room = enter('familymart-work'), solids = FAMILYMART_FURUKAWA.fixtures.filter(f => f.solid !== false);
  const top = (f: (typeof solids)[number]) => (f.y ?? 0) + f.h;
  const tallOnly = { ...room, layout: { ...FAMILYMART_FURUKAWA, fixtures: solids.filter(f => top(f) > 1.7) } }, bare = { ...room, layout: undefined };
  let cases = 0, close = 0, closeToWalls = 0, lifted = 0;
  for (let x = -8.5; x < 6.12; x += 0.5) {
    for (let z = -5; z <= 5; z += 0.5) {
      if (!canStandInside(room, { x, z })) continue;
      for (let i = 0; i < 16; i++) {
        const yaw = i * Math.PI / 8, anchor = { x, y: 1.32, z }, eye = eyeAt(room, anchor, yaw), from = `from ${x}, ${z} looking along ${yaw}`;
        cases++;
        if (eye.reach < 0.8) close++;
        if (eyeAt(bare, anchor, yaw).reach < 0.8) closeToWalls++;
        if (eye.lift > 0) lifted++;
        assert.ok(eye.lift >= 0 && eye.y <= 2.85, `${from} the eye is lifted by ${eye.lift} to ${eye.y}`);
        assert.equal(eye.reach, eyeAt(tallOnly, anchor, yaw).reach, `${from} a low fixture shortens the reach`);
        for (const f of solids) {
          const r = fixtureRect(f);
          const within = (margin: number) => eye.x > r.minX - margin && eye.x < r.maxX + margin && eye.z > r.minZ - margin && eye.z < r.maxZ + margin;
          if (top(f) > 1.7) assert.ok(!within(0) || top(f) <= eye.y, `${from} the eye is inside a ${f.kind}`);
          else assert.ok(!within(0.15) || eye.y >= top(f) + 0.25 - 1e-9, `${from} the eye is ${eye.y - top(f)} m over a ${f.kind}`);
        }
      }
    }
  }
  assert.ok(cases > 3200 && lifted > 0, `${cases} cases, ${lifted} lifted`);
  assert.ok(closeToWalls <= cases * 0.02, `the outer walls alone bring the camera closer than 0.8 m in ${closeToWalls} of ${cases} cases`);
  assert.ok(close <= cases * 0.06, `the camera is closer than 0.8 m in ${close} of ${cases} cases`);
});

test('the camera of the home, a room without a layout, reaches as far as it always did', () => {
  const room = enter('home'), { bounds } = room;
  const before = (anchor: { x: number; y: number; z: number }, direction: { x: number; y: number; z: number }, max: number) => {
    for (let d = 0.25; d < max + 0.01; d += 0.15) {
      const x = anchor.x + direction.x * d, y = anchor.y + direction.y * d, z = anchor.z + direction.z * d;
      if (x < bounds.minX + 0.15 || x > bounds.maxX - 0.15 || z < bounds.minZ + 0.15 || z > bounds.maxZ - 0.15 || y > 2.85) return Math.max(0.45, d - 0.18);
    }
    return max;
  };
  const reaches = new Set<number>();
  for (const anchor of [{ x: 0, y: 1.32, z: 2.45 }, { x: 1.4, y: 1.32, z: 0.8 }, { x: -2.6, y: 1.32, z: 0.6 }, { x: 2.8, y: 1.6, z: 3.2 }]) {
    for (const pitch of [-0.12, PITCH, 0.66]) {
      for (let i = 0; i < 8; i++) {
        const direction = behind(i * Math.PI / 4, pitch), { reach, lift } = cameraReach(room, anchor, direction, CAMERA_DISTANCE);
        assert.equal(reach, before(anchor, direction, CAMERA_DISTANCE));
        assert.equal(lift, 0);
        reaches.add(reach);
      }
    }
  }
  assert.ok(reaches.has(CAMERA_DISTANCE) && reaches.has(0.45) && reaches.size > 4, `${reaches.size} different reaches`);
});

test('the work FamilyMart has her time clock, and a snack shelf, crates and a microphone to misbehave at', () => {
  const room = enter('familymart-work'), { timeClock, spots } = FAMILYMART_FURUKAWA;
  assert.ok(spots, 'the layout names its spots');
  const at = { clock: timeClock, snack: spots.snack, nap: spots.nap, mic: spots.mic };
  for (const [id, point] of Object.entries(at)) {
    const spot = room.spots.find(s => s.id === id);
    assert.ok(spot, id);
    assert.deepEqual(spot.point, { x: point.x, z: point.z }, id);
    assert.equal(canStandInside(room, spot.point), true, id);
    assert.equal(nearestInteriorSpot(room, spot.point)?.id, id, id);
  }
  assert.equal(room.spots.find(s => s.id === 'clock')!.radius, 1.0);
  for (const id of ['snack', 'nap', 'mic']) assert.equal(room.spots.find(s => s.id === id)!.radius, 0.9, id);
});

test('the old rooms have no time clock and nothing to misbehave at, and home is "Nhà mình" with a bed to sleep in', () => {
  const interior = new InteriorScene(new THREE.Scene());
  for (const e of buildEntrances().filter(e => e.id !== 'familymart-work')) {
    const room = interior.enter(e);
    for (const id of ['clock', 'snack', 'nap', 'mic']) assert.equal(room.spots.some(s => s.id === id), false, `${e.id} ${id}`);
  }
  const home = buildEntrances().find(e => e.id === 'home')!;
  assert.equal(home.name, 'Nhà mình');
  assert.equal(interior.enter(home).spots.find(s => s.id === 'rest')?.label, 'Ngủ tới sáng mai');
});

test('the "!" over a situation leaves nothing behind when the store is left', () => {
  const interior = new InteriorScene(new THREE.Scene());
  interior.enter(buildEntrances().find(e => e.id === 'familymart-work')!);
  const before = new Set(interior.root.children);
  interior.life!.mark({ x: 0, z: 0 });
  interior.life!.mark(null);
  interior.life!.mark({ x: 1, z: 1 });
  interior.leave();
  assert.ok(interior.root.children.every(child => before.has(child) || child.type === 'PointLight'));
  assert.equal(interior.root.children.length, 1);
});

test('home has a bed, a table to eat at and a door, each a place to stand', () => {
  const room = enter('home');
  for (const id of ['exit', 'rest', 'eat'] as const) {
    const spot = room.spots.find(s => s.id === id);
    assert.ok(spot, id);
    assert.equal(canStandInside(room, spot.point), true, id);
    assert.equal(nearestInteriorSpot(room, spot.point)?.id, id, id);
  }
  assert.equal(room.spots.find(s => s.id === 'eat')!.label, 'Ăn món đã mua');
});
