import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toWorld } from '../engine/worldCoords';
import { STORE } from './store';
import { district, parseDistrict, WalkableDistrict } from './district';

const snapshot = parseDistrict(JSON.parse(readFileSync(new URL('../../public/data/kadoma.geojson', import.meta.url), 'utf8')));

test('the real-map spawn and camera start in a clear street corridor', () => {
  const walkable = new WalkableDistrict(snapshot);
  assert.ok(walkable.canStand(walkable.spawn, 1));
  const fromStore = Math.hypot(walkable.spawn.x - STORE.center.x, walkable.spawn.z - STORE.center.z);
  assert.ok(fromStore > STORE.depth / 2 + 4 && fromStore < 20);
  assert.ok(!walkable.canStand(STORE.center));
  const along = (d: number) => ({
    x: walkable.spawn.x + Math.sin(walkable.facing) * d,
    z: walkable.spawn.z - Math.cos(walkable.facing) * d,
  });
  for (let d = -4.6; d <= 6.5; d += 0.35) assert.ok(walkable.canStand(along(d), 0.4), `blocked at ${d} m`);
});

test('walking respects building walls, footprint holes and the mapped boundary', () => {
  const rectangle = (x: number, z: number, width: number) => [
    { x, z }, { x: x + width, z }, { x: x + width, z: z + width }, { x, z: z + width },
  ];
  const walkable = new WalkableDistrict({
    ...snapshot,
    buildings: [{ rings: [rectangle(0, 0, 8), rectangle(2, 2, 4)], height: 5, variant: 0 }],
  });
  assert.ok(!walkable.canStand({ x: 1, z: 3 }));
  assert.ok(!walkable.canStand({ x: -0.18, z: 3 }));
  assert.ok(walkable.canStand({ x: -0.5, z: 3 }));
  assert.ok(walkable.canStand({ x: 3, z: 3 }));
  assert.ok(!walkable.canStand({ x: district.bounds[0].x - 0.01, z: 0 }));
  assert.ok(!walkable.blockedByWall({ x: 1, z: 3 }, 0.3, 5.1));
});

test('Moriguchi Kadoma Line crosses the canal while nearby open water stays blocked', () => {
  const walkable = new WalkableDistrict(snapshot);
  const bridge = snapshot.roads.find(road => road.bridge && road.name === '守口門真線')!;
  assert.ok(bridge);
  const [a, b] = bridge.line;
  for (let i = 0; i <= 50; i++) {
    const t = i / 50;
    assert.ok(walkable.canStand({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }));
  }
  const canal = toWorld([135.5981098, 34.7424021]);
  assert.ok(!walkable.canStand(canal));
});
