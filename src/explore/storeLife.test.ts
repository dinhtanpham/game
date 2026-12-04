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

test('whoever waits at the till gets the clerk back within 15 seconds, and the early customers are all gone in the end', () => {
  const life = new StoreLife(new THREE.Group(), FAMILYMART_FURUKAWA, { random: seededRandom(3) });
  const early = new Set<number>();
  let unserved = 0;
  for (let t = 0; t < 300; t += 0.05) {
    life.update(FAMILYMART_FURUKAWA.door, t, 0.05);
    if (t < 60) for (const customer of life.crowd.customers) early.add(customer.id);
    const waiting = life.crowd.customers.some(c => c.state === 'queueing' || c.state === 'paying');
    unserved = waiting && !life.staff.staffed(0) ? unserved + 0.05 : 0;
    assert.ok(unserved <= 15, `at ${t} s customers have waited ${unserved} s at a till with nobody behind it`);
  }
  assert.ok(early.size >= 4, `${early.size} early customers`);
  assert.deepEqual(life.crowd.customers.filter(c => early.has(c.id)), []);
});

test('the chime rings once for her as she walks in', () => {
  let rang = 0;
  const life = new StoreLife(new THREE.Group(), FAMILYMART_FURUKAWA, { random: seededRandom(3), chime: () => rang++ });
  assert.equal(rang, 0);
  life.update(FAMILYMART_FURUKAWA.door, 0, 0.05);
  assert.equal(rang, 1);
  for (let t = 0.05; t < 7.9; t += 0.05) life.update(FAMILYMART_FURUKAWA.door, t, 0.05);
  assert.equal(rang, 1);
});

test('the clerk stays at the till while she stands there, and goes to the shelves when she does not', () => {
  const empty = { ...FAMILYMART_FURUKAWA, maxCustomers: 0 };
  const postedFor = (player: { x: number; z: number }) => {
    const life = new StoreLife(new THREE.Group(), empty, { random: seededRandom(3) });
    assert.equal(life.crowd.customers.length, 0);
    for (let t = 0; t < 60; t += 0.05) {
      life.update(player, t, 0.05);
      if (life.staff.clerk.state !== 'post') return t;
    }
    return 60;
  };
  const till = empty.registers[0].customer;
  const shopSpot = new InteriorScene(new THREE.Scene()).enter(buildEntrances().find(e => e.id === 'familymart-work')!).spots.find(s => s.id === 'shop')!;
  assert.equal(postedFor(till), 60);
  assert.equal(postedFor(shopSpot.point), 60);
  assert.equal(postedFor({ x: till.x + 1.5, z: till.z }), 60);
  assert.ok(postedFor({ x: till.x + 1.7, z: till.z }) < 20);
  assert.ok(postedFor(empty.door) < 20);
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

test('each store draws its own staff: fixed cashiers and extras come with them, and nothing stays after dispose', async () => {
  const { KANSAI_SUPER_LAYOUT } = await import('./kansaiSuperLayout');
  const { SUGI_LAYOUT } = await import('./sugiLayout');
  const { SEVEN_ELEVEN_LAYOUT } = await import('./sevenElevenLayout');
  const { FAMILYMART_OWADA } = await import('./familyMartOwadaLayout');
  for (const layout of [FAMILYMART_FURUKAWA, SEVEN_ELEVEN_LAYOUT, FAMILYMART_OWADA, KANSAI_SUPER_LAYOUT, SUGI_LAYOUT]) {
    const root = new THREE.Group(), before = root.children.length;
    const brands: string[] = [];
    const life = new StoreLife(root, layout, { random: seededRandom(4), chime: brand => brands.push(brand ?? '') });
    life.update(layout.door, 0, 0.05);
    const crew = 2 + Math.max(0, (layout.crew?.tills ?? 1) - 1) + (layout.crew?.extra?.length ?? 0);
    assert.equal(life.drawn, life.crowd.customers.length + crew, layout.id);
    assert.deepEqual(brands, [layout.brand], layout.id);
    life.dispose();
    assert.equal(root.children.length, before, layout.id);
  }
});

test('the clerk greets her aloud as she comes in, then customers only now and again, never twice in 25 s', () => {
  const said: { moment: string; at: number }[] = [];
  let now = 0;
  const life = new StoreLife(new THREE.Group(), FAMILYMART_FURUKAWA, { random: seededRandom(3), greet: moment => said.push({ moment, at: now }) });
  for (now = 0; now < 300; now += 0.05) life.update(FAMILYMART_FURUKAWA.door, now, 0.05);
  assert.equal(said[0]?.moment, 'welcome');
  assert.ok(said[0].at < 0.1);
  assert.ok(said.length >= 2 && said.length <= 12, `${said.length} greetings in 300 s`);
  for (let i = 1; i < said.length; i++) assert.ok(said[i].at - said[i - 1].at >= 25 - 1e-9, `greetings ${said[i - 1].at} and ${said[i].at}`);
});
