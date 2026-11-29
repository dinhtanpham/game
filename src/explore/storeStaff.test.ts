import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FAMILYMART_FURUKAWA } from './familyMartLayout';
import { canStandIn } from './storeLayout';
import { StoreNav } from './storeNav';
import { StoreStaff } from './storeStaff';
import { seededRandom } from './surfaces';

const L = FAMILYMART_FURUKAWA;

function staff() {
  return new StoreStaff(L, new StoreNav(L), seededRandom(5));
}

test('the clerk stays at the till while anyone is waiting', () => {
  const s = staff(); for (let t = 0; t < 120; t += 0.05) { s.update(0.05, 2); assert.equal(s.staffed(0), true); }
  assert.equal(s.staffed(1), false);
});
test('with nobody waiting the clerk goes to restock a shelf', () => {
  const s = staff(); const seen = new Set<string>();
  for (let t = 0; t < 60; t += 0.05) { s.update(0.05, 0); seen.add(s.clerk.state); }
  assert.ok(seen.has('working'));
});
// Review Focus 3
test('a customer arriving while the clerk restocks is served within 15 seconds', () => {
  const s = staff(); let t = 0;
  while (s.clerk.state !== 'working' && t < 60) { s.update(0.05, 0); t += 0.05; }
  assert.equal(s.clerk.state, 'working');
  let waited = 0; while (!s.staffed(0) && waited < 30) { s.update(0.05, 1); waited += 0.05; }
  assert.ok(waited < 15, `waited ${waited}`);
});
test('the manager inspects every stop, returns to the office, and never walks through anything', () => {
  const s = staff(); const visited = new Set<number>(); let office = false;
  for (let t = 0; t < 240; t += 0.05) {
    s.update(0.05, 1);
    for (const m of [s.clerk, s.manager]) assert.ok(canStandIn(L, m, 0.25));
    if (s.manager.state === 'working') L.patrol.forEach((p, i) => { if (Math.hypot(p.x - s.manager.x, p.z - s.manager.z) < 0.2) visited.add(i); });
    office ||= t > 30 && s.manager.state === 'backroom';
  }
  assert.equal(visited.size, L.patrol.length); assert.equal(office, true);
});
