import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { StreetMap } from './streetMap';
import { PlayerBike } from '../entities/playerBike';
import type { InputManager } from './inputManager';
import { streetsFrom, buildingsFrom } from '../map/worldData';
import type { WorldData } from '../map/mapManager';

const street = { line: [{ x: 0, z: 0 }, { x: 100, z: 0 }], halfWidth: 2.5 };
const shop = [{ x: 40, z: -3 }, { x: 50, z: -3 }, { x: 50, z: -10 }, { x: 40, z: -10 }, { x: 40, z: -3 }];

test('riding is limited to the paved width plus a curb margin', () => {
  const streets = new StreetMap([street], []);
  assert.ok(streets.onStreet({ x: 10, z: 3.6 }));
  assert.ok(!streets.onStreet({ x: 10, z: 4 }));
  assert.ok(!streets.onStreet({ x: 104, z: 0 }));
});

test('buildings block entry, but a bike already overlapping one can leave', () => {
  const streets = new StreetMap([street], [shop]);
  assert.ok(!streets.canMove({ x: 45, z: -2 }, { x: 45, z: -3.2 }));
  assert.ok(streets.canMove({ x: 45, z: -3.2 }, { x: 45, z: -2 }));
  assert.ok(streets.canMove({ x: 30, z: -3.2 }, { x: 31, z: -3.2 }));
});

const input = (throttle: number, steer: number) => ({ throttle, steer, sprint: false }) as unknown as InputManager;

test('steering into a wall slides along the street instead of stopping dead or passing through', () => {
  const streets = new StreetMap([street], [shop]), bike = new PlayerBike();
  bike.position = { x: 30, z: -1 }; bike.heading = Math.PI / 2 - 0.4; bike.speed = 5;
  for (let i = 0; i < 400; i++) bike.update(0.02, input(1, 0), streets, [], false);
  assert.ok(bike.position.x > 52, 'the bike keeps moving along the street');
  assert.equal(streets.buildingAt(bike.position), undefined);
  assert.ok(streets.onStreet(bike.position));
});

test('free roaming on the real Furukawacho snapshot never leaves the streets or enters a building', () => {
  const data = JSON.parse(readFileSync(new URL('../../public/data/kadoma.geojson', import.meta.url), 'utf8')) as WorldData;
  const streets = new StreetMap(streetsFrom(data), buildingsFrom(data)), bike = new PlayerBike();
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let steer = 0;
  for (let i = 0; i < 6000; i++) {
    if (i % 40 === 0) steer = Math.floor(random() * 3) - 1;
    bike.update(0.033, input(1, steer), streets, [], false);
    assert.ok(streets.onStreet(bike.position), `left the street at ${JSON.stringify(bike.position)}`);
    assert.equal(streets.buildingAt(bike.position), undefined, `entered a building at ${JSON.stringify(bike.position)}`);
  }
});
