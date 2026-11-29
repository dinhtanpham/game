import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { FAMILYMART_FURUKAWA } from './familyMartLayout';
import { Solid } from './solid';
import { fixtureDrawings, Stand } from './storeFixtureKinds';
import { buildRoom } from './storeFixtures';
import { fixtureRect, type Face, type Fixture, type FixtureKind, type StoreLayout } from './storeLayout';
import { tinyLayout } from './storeLayoutFixture';

const NEW_KINDS: FixtureKind[] = [
  'produce', 'fishCase', 'meatCase', 'deliCase', 'cartBay', 'baskets',
  'checkoutLane', 'baggingTable', 'cosmetics', 'pharmacyCounter', 'medicineShelf', 'posterWall',
];
const FACES: Face[] = ['+x', '-x', '+z', '-z'];

function vertices(layout: StoreLayout): number {
  return buildRoom(layout).getAttribute('position').count;
}

function vertexColours(layout: StoreLayout, color: string): number {
  const { r, g, b } = new THREE.Color(color), colors = buildRoom(layout).getAttribute('color');
  let count = 0;
  for (let i = 0; i < colors.count; i++) {
    if (colors.getX(i) === Math.fround(r) && colors.getY(i) === Math.fround(g) && colors.getZ(i) === Math.fround(b)) count++;
  }
  return count;
}

test('the supermarket and the drugstore have their kinds of fixture', () => {
  for (const kind of NEW_KINDS) assert.ok(kind in fixtureDrawings, `there is no ${kind}`);
  assert.equal(Object.keys(fixtureDrawings).length, 20 + NEW_KINDS.length);
});

// Review Focus 1
test('every kind of fixture draws something, whichever way it faces', () => {
  const tiny = tinyLayout(), bare = vertices(tiny);
  for (const kind of Object.keys(fixtureDrawings) as FixtureKind[]) {
    for (const face of FACES) {
      const room = { ...tiny, fixtures: [...tiny.fixtures, { kind, x: 2, z: 0, w: 1.2, d: 0.8, h: 1.4, face }] };
      assert.ok(vertices(room) > bare, `a ${kind} facing ${face} draws nothing`);
    }
  }
});

test('each new kind keeps to its footprint and its height, whichever way it faces', () => {
  const { palette } = tinyLayout(), spill = 0.08;
  for (const kind of NEW_KINDS) {
    for (const face of FACES) {
      for (const [w, d, h] of [[2.4, 0.9, 1.3], [0.7, 1.9, 2]]) {
        const fixture: Fixture = { kind, x: 3, z: -2, w, d, h, y: 0.5, face }, rect = fixtureRect(fixture), solid = new Solid();
        fixtureDrawings[kind](new Stand(solid, fixture), palette, 97);
        const drawn = solid.build();
        drawn.computeBoundingBox();
        const { min, max } = drawn.boundingBox!, at = `a ${w} × ${d} × ${h} ${kind} facing ${face}`;
        assert.ok(min.x >= rect.minX - spill && max.x <= rect.maxX + spill, `${at} spans x ${min.x} to ${max.x}`);
        assert.ok(min.z >= rect.minZ - spill && max.z <= rect.maxZ + spill, `${at} spans z ${min.z} to ${max.z}`);
        assert.ok(min.y > 0.5 - 1e-6 && max.y <= 0.5 + h + spill, `${at} spans y ${min.y} to ${max.y}`);
        assert.ok(max.y > 0.5 + h * 0.8, `${at} is only ${max.y - 0.5} m tall`);
      }
    }
  }
});

test('the work FamilyMart is drawn as it was before the kinds moved to their own file', () => {
  assert.equal(vertices(FAMILYMART_FURUKAWA), 115776);
});

test('a palette with a stripe puts a third band on the four walls', () => {
  const tiny = tinyLayout(), stripe = '#c8202a', striped = { ...tiny, palette: { ...tiny.palette, stripe } };
  assert.equal(vertexColours(tiny, stripe), 0);
  assert.equal(vertexColours(striped, stripe), 4 * 36);
  assert.equal(vertices(striped), vertices(tiny) + 4 * 36);
});
