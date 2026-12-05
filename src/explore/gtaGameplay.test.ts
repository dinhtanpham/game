import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import { parseDistrict, WalkableDistrict } from './district';
import { homeSpawn } from './home';
import {
  buildEntrances, buyShopItem, canStandInside, createWallet, InteriorScene,
  nearestEntrance, nearestInteriorSpot, SHOP_CATALOG, totalItems,
} from './interiors';
import { Traffic } from './traffic';
import { CAR_SPEC, createJumpState, stepDrive, stepJump, triggerJump } from './vehicleDrive';

const districtData = parseDistrict(JSON.parse(readFileSync(new URL('../../public/data/kadoma.geojson', import.meta.url), 'utf8')));

test('jumping rises into the air, prevents double-jump mid-air, and lands back on the ground', () => {
  const jump = createJumpState();
  assert.equal(jump.grounded, true);
  assert.equal(triggerJump(jump), true);
  assert.equal(jump.grounded, false);
  assert.equal(triggerJump(jump), false);

  let peak = 0;
  for (let i = 0; i < 60; i++) {
    stepJump(jump, 0.02);
    peak = Math.max(peak, jump.altitude);
  }
  assert.ok(peak > 0.75 && peak < 1.2, `expected jump peak around 0.94 m, got ${peak.toFixed(2)}`);
  assert.equal(jump.grounded, true);
  assert.equal(jump.altitude, 0);
});

test('driving accelerates, turns while moving, brakes with handbrake, and slides along obstacles', () => {
  let state = { point: { x: 0, z: 0 }, heading: 0, speed: 0 };
  const open = () => true;
  for (let i = 0; i < 40; i++) {
    state = stepDrive(state, { throttle: 1, steer: 0.4, handbrake: false }, 0.05, open, CAR_SPEC);
  }
  assert.ok(state.speed > 8, `expected car to accelerate, got ${state.speed.toFixed(2)}`);
  assert.ok(state.heading > 0.5, 'expected car to turn right while moving');

  const speedBeforeBrake = state.speed;
  for (let i = 0; i < 12; i++) {
    state = stepDrive(state, { throttle: 0, steer: 0, handbrake: true }, 0.05, open, CAR_SPEC);
  }
  assert.ok(state.speed < speedBeforeBrake * 0.4, 'handbrake should slow the car sharply');

  // Sliding along a wall at z = -1 while moving diagonally.
  const wall = (p: { x: number; z: number }) => p.z > -1;
  const start = { point: { x: 0, z: -0.95 }, heading: Math.PI / 4, speed: 6 };
  const slid = stepDrive(start, { throttle: 1, steer: 0, handbrake: false }, 0.05, wall, CAR_SPEC);
  assert.ok(slid.point.x > start.point.x, 'car should slide along X when blocked in Z');
  assert.ok(slid.point.z > -1, 'car must stay clear of the wall');
});

test('player can hijack a nearby street vehicle, drive it without self-blocking, and exit safely', () => {
  const scene = new THREE.Scene();
  const walkable = new WalkableDistrict(districtData);
  const traffic = new Traffic(scene, districtData, walkable);
  traffic.update(homeSpawn, [], 1, 0.05);

  // Pick a vehicle near FamilyMart or any spawned vehicle.
  const anyVehicle = (traffic as unknown as { vehicles: { point: { x: number; z: number } }[] }).vehicles[0];
  assert.ok(anyVehicle, 'traffic should spawn vehicles');

  const near = traffic.nearestVehicle(anyVehicle.point, 4);
  assert.ok(near, 'nearestVehicle should find the vehicle right next to the player');

  traffic.enterVehicle(near.vehicle);
  assert.equal(traffic.blocks(near.vehicle.point, 0.3), false, 'driven vehicle should not block its own driver');

  const movedPoint = { x: near.vehicle.point.x + 1, z: near.vehicle.point.z };
  traffic.syncDriven(near.vehicle, movedPoint, 0.5, 5);
  assert.equal(near.vehicle.point.x, movedPoint.x);

  const exitPoint = traffic.exitVehicle(near.vehicle, p => walkable.canStand(p));
  assert.ok(Math.hypot(exitPoint.x - movedPoint.x, exitPoint.z - movedPoint.z) > 0.5, 'exit point should be beside the vehicle');
});

test('home and stores are enterable, walkable inside, and support purchasing items with yen', () => {
  const entrances = buildEntrances();
  assert.ok(entrances.some(e => e.kind === 'home'), 'home entrance should exist');
  assert.ok(entrances.some(e => e.id === 'familymart-work'), 'FamilyMart entrance should exist');

  const atHome = nearestEntrance(homeSpawn, entrances);
  assert.equal(atHome?.kind, 'home');

  const scene = new THREE.Scene();
  const interior = new InteriorScene(scene);

  // Enter home and verify spawn & exit spot.
  const homeRoom = interior.enter(atHome!);
  assert.equal(canStandInside(homeRoom, homeRoom.spawn), true);
  assert.equal(canStandInside(homeRoom, { x: 10, z: 10 }), false);
  assert.equal(nearestInteriorSpot(homeRoom, homeRoom.spawn)?.id, 'exit');

  // Enter FamilyMart and verify checkout spot + shopping wallet.
  const fm = entrances.find(e => e.id === 'familymart-work')!;
  const shopRoom = interior.enter(fm);
  assert.equal(canStandInside(shopRoom, shopRoom.spawn), true);
  const checkoutSpot = shopRoom.spots.find(s => s.id === 'shop')!;
  assert.equal(nearestInteriorSpot(shopRoom, checkoutSpot.point)?.id, 'shop');

  const wallet = createWallet(400);
  const onigiri = SHOP_CATALOG.konbini[0]; // 160 yen
  const bento = SHOP_CATALOG.konbini[2];   // 540 yen
  assert.equal(buyShopItem(wallet, onigiri).ok, true);
  assert.equal(wallet.yen, 240);
  assert.equal(totalItems(wallet), 1);
  assert.equal(buyShopItem(wallet, bento).ok, false, 'cannot buy item costing more than remaining yen');
  assert.equal(wallet.yen, 240);

  interior.leave();
  assert.equal(interior.active, null);
});

test('every building entrance and exit point sits on walkable ground', () => {
  const walkable = new WalkableDistrict(districtData);
  const entrances = buildEntrances();
  for (const entrance of entrances) {
    assert.equal(walkable.canStand(entrance.point), true, `entrance ${entrance.id} point should be standable`);
    assert.equal(walkable.canStand(entrance.exitPoint), true, `entrance ${entrance.id} exitPoint should be standable`);
  }
});

test('exitVehicle finds a standable spot even when all four cardinal sides are blocked', () => {
  const scene = new THREE.Scene();
  const walkable = new WalkableDistrict(districtData);
  const traffic = new Traffic(scene, districtData, walkable);
  traffic.update(homeSpawn, [], 1, 0.05);
  const v = (traffic as unknown as { vehicles: { point: { x: number; z: number } }[] }).vehicles[0];
  const near = traffic.nearestVehicle(v.point, 4)!;
  traffic.enterVehicle(near.vehicle);
  const customStand = (p: { x: number; z: number }) =>
    Math.hypot(p.x - near.vehicle.point.x, p.z - near.vehicle.point.z) >= 1.9;
  const exit = traffic.exitVehicle(near.vehicle, customStand);
  assert.equal(customStand(exit), true, 'exit point must satisfy canStand when cardinal spots are blocked');
});

test('driving into another vehicle fast is a crash: the car bounces back slower, and a touch at walking pace is no crash', async () => {
  const { crashBounce, CRASH_SPEED } = await import('./vehicleDrive');
  const hit = crashBounce(12);
  assert.ok(hit.crash && hit.speed < 0 && Math.abs(hit.speed) < 12 * 0.5, JSON.stringify(hit));
  assert.ok(crashBounce(-9).speed > 0, 'reversing into one bounces forward');
  const touch = crashBounce(CRASH_SPEED - 0.5);
  assert.deepEqual(touch, { crash: false, speed: 0 });
  assert.ok(crashBounce(30).shake! > crashBounce(6).shake!);
});
