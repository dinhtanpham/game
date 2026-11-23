import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distance } from '../engine/worldCoords';
import { parseDistrict } from './district';
import { homeSpawn } from './home';
import { guidance, RoadGraph } from './route';
import { storeSpawn } from './store';

const snapshot = parseDistrict(JSON.parse(readFileSync(new URL('../../public/data/kadoma.geojson', import.meta.url), 'utf8')));
const line = (...points: number[][]) => ({ line: points.map(([x, z]) => ({ x, z })) });

test('the route takes the shorter way round a block', () => {
  const graph = new RoadGraph([line([0, 0], [100, 0], [100, 100]), line([0, 0], [0, 30], [70, 30], [70, 100], [100, 100]), line([500, 500], [600, 500])]);
  const route = graph.route({ x: 2, z: 1 }, { x: 99, z: 98 });
  assert.deepEqual(route.map(({ x, z }) => [x, z]), [[2, 0], [100, 0], [100, 98]]);
  const guide = guidance(route, { x: 40, z: 1 });
  assert.deepEqual([guide.turn, Math.round(guide.ahead), Math.round(guide.remaining)], ['right', 60, 158]);
  assert.equal(guidance(route, { x: 100, z: 20 }).turn, 'straight');
});

test('a place off the street network is reached from the nearest connected street', () => {
  const graph = new RoadGraph([line([0, 0], [100, 0]), line([0, 0], [0, -80]), line([300, 300], [320, 300])]);
  assert.deepEqual(graph.route({ x: 50, z: 4 }, { x: 310, z: 290 }).at(-1), { x: 100, z: 0 });
  assert.deepEqual(graph.route({ x: 50, z: 4 }, { x: 60, z: -3 }), [{ x: 50, z: 0 }, { x: 60, z: 0 }]);
});

test('home and the FamilyMart are joined by a walkable street route', () => {
  const route = new RoadGraph(snapshot.roads).route(homeSpawn, storeSpawn);
  let length = 0;
  for (let i = 1; i < route.length; i++) length += distance(route[i - 1], route[i]);
  const direct = distance(homeSpawn, storeSpawn);
  assert.ok(distance(route[0], homeSpawn) < 8 && distance(route.at(-1)!, storeSpawn) < 25);
  assert.ok(length > direct && length < direct * 1.7, `${length.toFixed(0)} m for ${direct.toFixed(0)} m as the crow flies`);
});
