import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { FAMILYMART_FURUKAWA } from './familyMartLayout';
import { buildEntrances, InteriorScene } from './interiors';
import { Person } from './people';
import { StoreLife } from './storeLife';
import { seededRandom } from './surfaces';

test('a look can be broad-shouldered and carry accessories', () => {
  const slim = new Person(3, false, ['#111', '#222', '#333', '', '#444']);
  const broad = new Person(3, false, ['#111', '#222', '#333', '', '#444', 'broad']);
  const before = broad.parts.length;
  broad.accessory('#f00', [0, 1.2, -0.1], [0.03, 0.2, 0.01]);
  assert.equal(broad.parts.length, before + 1);
  const hips = (p: Person) => p.parts[0].object.scale.x;
  assert.ok(hips(broad) > hips(slim));
});

test('the shop fills with people who move, and stays within its limit', () => {
  const root = new THREE.Group();
  const life = new StoreLife(root, FAMILYMART_FURUKAWA, { random: seededRandom(3) });
  assert.equal(life.crowd.customers.length, 4);
  let rang = 0;
  const ringing = new StoreLife(new THREE.Group(), FAMILYMART_FURUKAWA, { random: seededRandom(3), chime: () => rang++ });
  for (let t = 0; t < 120; t += 0.05) {
    life.update(FAMILYMART_FURUKAWA.door, t, 0.05);
    ringing.update(FAMILYMART_FURUKAWA.door, t, 0.05);
  }
  assert.ok(life.crowd.customers.length <= 8);
  assert.ok(rang >= 3 && rang <= 16, `chimes ${rang}`);   // có chuông, nhưng không dày hơn 8 s một lần
});

test('a software renderer gets half the customers', () => {
  const life = new StoreLife(new THREE.Group(), FAMILYMART_FURUKAWA, { software: true, random: seededRandom(3) });
  for (let t = 0; t < 180; t += 0.05) {
    life.update(FAMILYMART_FURUKAWA.door, t, 0.05);
    assert.ok(life.crowd.customers.length <= 4);
  }
});

test('everyone in the shop is drawn, and disposing gives the root back as it was', () => {
  const root = new THREE.Group(), lamp = new THREE.Object3D();
  root.add(lamp);
  const life = new StoreLife(root, FAMILYMART_FURUKAWA, { random: seededRandom(3) });
  const drawn = () => root.children.filter((child): child is THREE.InstancedMesh => child instanceof THREE.InstancedMesh);
  for (let t = 0; t < 120; t += 0.05) {
    life.update(FAMILYMART_FURUKAWA.door, t, 0.05);
    for (const mesh of drawn()) assert.ok(mesh.count <= mesh.instanceMatrix.count);
  }
  const balls = Math.max(...drawn().map(mesh => mesh.count));
  assert.ok(balls >= (life.crowd.customers.length + 2) * 15, `${balls} balls`);   // mỗi người ít nhất 15 khối cầu
  life.dispose();
  assert.deepEqual(root.children, [lamp]);
});

// Review Focus 4
test('going in and out leaves nothing behind', () => {
  const scene = new THREE.Scene(), interior = new InteriorScene(scene);
  const fm = buildEntrances().find(e => e.id === 'familymart-work')!;
  const baseline = interior.root.children.length;
  for (let i = 0; i < 5; i++) {
    interior.enter(fm);
    for (let t = 0; t < 20; t += 0.05) interior.update({ x: 0, z: 3 }, t, 0.05);
    assert.ok(interior.life);
    if (i % 2) interior.enter(buildEntrances()[0]); // vào thẳng nơi khác mà không leave
    interior.leave();
    assert.equal(interior.life, null);
    assert.equal(interior.root.children.length, baseline);
  }
});
