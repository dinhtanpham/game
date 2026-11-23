import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bikeSpot, bikeStands } from './bikeItem';
import { homeSpawn } from './home';
import { storeSpawn } from './store';

test('the bicycle stands outside home and work, is ridden on demand, and is put away elsewhere', () => {
  assert.equal(bikeSpot(homeSpawn, false), 'home');
  assert.equal(bikeSpot(storeSpawn, false), 'store');
  const between = { x: (homeSpawn.x + storeSpawn.x) / 2, z: (homeSpawn.z + storeSpawn.z) / 2 };
  assert.equal(bikeSpot(between, false), 'stowed');
  for (const point of [homeSpawn, between, storeSpawn]) assert.equal(bikeSpot(point, true), 'ride');
  assert.ok(Math.hypot(bikeStands.home.point.x - homeSpawn.x, bikeStands.home.point.z - homeSpawn.z) < 3);
});
