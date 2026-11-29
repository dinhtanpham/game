import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distance, type Point } from '../engine/worldCoords';
import { FAMILYMART_FURUKAWA } from './familyMartLayout';
import { FAMILYMART_OWADA } from './familyMartOwadaLayout';
import { KANSAI_SUPER_LAYOUT } from './kansaiSuperLayout';
import { SEVEN_ELEVEN_LAYOUT } from './sevenElevenLayout';
import { type FixtureKind, type StoreLayout } from './storeLayout';
import { StoreNav } from './storeNav';
import { SUGI_LAYOUT } from './sugiLayout';

const CONVENIENCE_STORES = [FAMILYMART_FURUKAWA, SEVEN_ELEVEN_LAYOUT, FAMILYMART_OWADA];
const OTHER_STORES = [KANSAI_SUPER_LAYOUT, SUGI_LAYOUT];
const STORES = [...CONVENIENCE_STORES, ...OTHER_STORES];
const OWN_KINDS = 3, TIME_LIMIT = 50, RUNS = 5;

function kinds(layout: StoreLayout): FixtureKind[] {
  return [...new Set(layout.fixtures.map(f => f.kind))].sort();
}

function quickest(run: () => void): number {
  let best = Infinity;
  for (let i = 0; i < RUNS; i++) {
    const from = performance.now();
    run();
    best = Math.min(best, performance.now() - from);
  }
  return best;
}

test('no two stores are alike: each has its own id, its own floor and its own mix of fixtures', () => {
  STORES.forEach((a, i) => {
    for (const b of STORES.slice(i + 1)) {
      assert.notEqual(a.id, b.id);
      assert.ok(a.width !== b.width || a.depth !== b.depth, `${a.id} and ${b.id} are both ${a.width} × ${a.depth} m`);
      assert.notDeepEqual(kinds(a), kinds(b), `${a.id} and ${b.id} have the same kinds of fixture`);
    }
  });
  const inConvenienceStores = new Set(CONVENIENCE_STORES.flatMap(kinds));
  for (const store of OTHER_STORES) {
    const own = kinds(store).filter(kind => !inConvenienceStores.has(kind));
    assert.ok(own.length >= OWN_KINDS, `${store.id} has only ${own.length} kinds no convenience store has: ${own.join(', ')}`);
  }
});

test('the biggest room is quick to lay a grid over and to cross', () => {
  const { door, browse } = KANSAI_SUPER_LAYOUT;
  const farthest = browse.reduce((far, p) => (distance(p, door) > distance(far, door) ? p : far));
  let nav = new StoreNav(KANSAI_SUPER_LAYOUT);
  const building = quickest(() => { nav = new StoreNav(KANSAI_SUPER_LAYOUT); });
  let way: Point[] | null = null;
  const crossing = quickest(() => { way = nav.path(door, farthest); });
  assert.ok(way, 'there is no way from the door to the farthest shelf');
  assert.ok(building < TIME_LIMIT, `laying the grid took ${building} ms`);
  assert.ok(crossing < TIME_LIMIT, `the way to the farthest shelf took ${crossing} ms`);
});
