import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Point } from '../engine/worldCoords';
import { FAMILYMART_FURUKAWA } from './familyMartLayout';
import { arrivalsPerMinute, StoreCrowd, type CrowdEvent } from './storeCrowd';
import { canStandIn } from './storeLayout';
import { StoreNav } from './storeNav';
import { seededRandom } from './surfaces';

const L = FAMILYMART_FURUKAWA;

function crowd() {
  return new StoreCrowd(L, new StoreNav(L), seededRandom(7));
}

function run(c: StoreCrowd, seconds: number, dt: number, player: Point | null, staffed: (register: number) => boolean): CrowdEvent[] {
  const events: CrowdEvent[] = [];
  for (let i = 0; i < Math.round(seconds / dt); i++) {
    events.push(...c.update(dt, player, staffed));
    assert.ok(c.customers.length <= L.maxCustomers, `${c.customers.length} customers`);
    for (const p of c.customers) assert.ok(canStandIn(L, p.shown, 0.25), `customer ${p.id} shown at ${p.shown.x}, ${p.shown.z}`);
  }
  return events;
}

test('customers come in, pay and leave, never through a shelf', () => {
  const events = run(crowd(), 300, 0.05, null, () => true);
  const count = (t: string) => events.filter(e => e.type === t).length;
  assert.ok(count('entered') >= 12, `entered ${count('entered')}`);
  assert.ok(count('paid') >= 8 && count('left') >= 8);
});

test('each customer goes through the states in order', () => {
  const c = crowd(), states = new Map<number, string[]>(), gone: number[] = [];
  for (let i = 0; i < 6000; i++) {
    for (const e of run(c, 0.05, 0.05, null, () => true)) if (e.type === 'left') gone.push(e.customer.id);
    for (const p of c.customers) {
      const seen = states.get(p.id) ?? [];
      if (seen.at(-1) !== p.state) seen.push(p.state);
      states.set(p.id, seen);
    }
  }
  assert.ok(gone.length >= 8, `left ${gone.length}`);
  for (const id of gone) assert.match(states.get(id)!.join(''), /^(entering)?(browsing)+(queueing)+(paying)(leaving)$/, `customer ${id}`);
});

test('nobody pays while no register is staffed, and the shop does not overfill', () => {
  const c = crowd(); const events = run(c, 180, 0.05, null, () => false);
  assert.equal(events.filter(e => e.type === 'paid').length, 0);
  assert.ok(c.customers.length <= 8);
});

test('seeding fills the shop with people already browsing', () => {
  const c = crowd(); c.seed(5);
  assert.equal(c.customers.length, 5);
  assert.ok(c.customers.every(p => p.state === 'browsing'));
});

for (const [name, spot] of [['the door', L.door], ['the head of the queue', L.queue[0]], ['the till', L.registers[0].customer]] as const)
  test(`customers still get served while she stands on ${name}`, () => {
    const events = run(crowd(), 300, 0.05, spot, () => true);
    assert.ok(events.filter(e => e.type === 'left').length >= 8);
  });

test('a five-second step neither overfills the shop nor moves anyone through a shelf', () => {
  const events = run(crowd(), 600, 5, null, () => true);
  assert.ok(events.filter(e => e.type === 'left').length >= 16);
});

test('the rush hours bring twice the customers of a quiet hour', () => {
  assert.equal(arrivalsPerMinute(12), 6); assert.equal(arrivalsPerMinute(10), 3); assert.equal(arrivalsPerMinute(3), 1);
});
