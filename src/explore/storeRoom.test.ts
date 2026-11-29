import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { FAMILYMART_FURUKAWA } from './familyMartLayout';
import { buildEntrances, canStandInside, InteriorScene, nearestInteriorSpot } from './interiors';
import { buildRoom } from './storeFixtures';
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
  assert.deepEqual(room.spawn, { x: -2.9, z: 4.9 });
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
