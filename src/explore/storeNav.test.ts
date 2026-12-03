import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canStandIn } from './storeLayout';
import { tinyLayout } from './storeLayoutFixture';
import { StoreNav } from './storeNav';

test('a path goes round the shelf and every step is clear', () => {
  const layout = tinyLayout(), nav = new StoreNav(layout);
  const from = { x: -2, z: 0 }, to = { x: 2, z: 0 };
  const path = nav.path(from, to)!;
  assert.deepEqual(path.at(-1), to);
  let last = from, length = 0;
  for (const p of path) {
    for (let t = 0; t <= 1; t += 0.05) assert.ok(canStandIn(layout, { x: last.x + (p.x - last.x) * t, z: last.z + (p.z - last.z) * t }, 0.28));
    length += Math.hypot(p.x - last.x, p.z - last.z); last = p;
  }
  assert.ok(length > 4 && length < 8, `detour length ${length}`);
});

test('a walled-off point is unreachable', () => {
  const layout = tinyLayout();
  layout.fixtures.push({ kind: 'wall', x: 1.5, z: 0, w: 0.16, d: 6, h: 3 });
  const nav = new StoreNav(layout);
  assert.equal(nav.path({ x: -2, z: 0 }, { x: 2.5, z: 0 }), null);
  assert.equal(nav.reachable({ x: -2, z: 0 }, { x: -2, z: 2 }), true);
});

test('a point inside a shelf has no path', () => assert.equal(new StoreNav(tinyLayout()).path({ x: -2, z: 0 }, { x: 0, z: 0 }), null));
