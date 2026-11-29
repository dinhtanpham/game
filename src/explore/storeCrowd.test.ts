import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distance, type Point } from '../engine/worldCoords';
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

test('no two standing customers share a place', () => {
  const c = crowd(); c.hour = 12; c.seed(8);
  for (let i = 0; i < 6000; i++) {
    run(c, 0.05, 0.05, null, register => register === 0);
    const standing = c.customers.filter(p => p.speed === 0);
    standing.forEach((a, n) => {
      for (const b of standing.slice(n + 1)) assert.ok(distance(a, b) >= 0.6, `customers ${a.id} and ${b.id} are ${distance(a, b)} m apart`);
    });
  }
});

/** A crowd of one standing customer in a copy of the shop, where `block` puts a box on a point and `clear` takes the boxes away. */
function oneStanding(seed: number) {
  const layout = { ...L, fixtures: [...L.fixtures] };
  const c = new StoreCrowd(layout, new StoreNav(layout), seededRandom(seed)); c.seed(1);
  const p = c.customers[0];
  return {
    c, p,
    toRight: (by: number) => ({ x: p.x + Math.cos(p.heading) * by, z: p.z + Math.sin(p.heading) * by }),
    block: (at: Point) => { layout.fixtures.push({ kind: 'crates', x: at.x, z: at.z, w: 0.2, d: 0.2, h: 1 }); },
    clear: () => { layout.fixtures.length = L.fixtures.length; },
  };
}

test('a customer steps aside only when someone is near, and then away from her or not at all', () => {
  let away = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const { c, p, toRight, block, clear } = oneStanding(seed);
    run(c, 0.05, 0.05, null, () => true);
    assert.deepEqual(p.shown, { x: p.x, z: p.z });
    for (const [side, name] of [[1, 'right'], [-1, 'left']] as const) {
      const her = toRight(side * 0.3), from = `with her on the ${name} of the customer at ${p.x}, ${p.z}`;
      run(c, 0.05, 0.05, her, () => true);
      assert.equal(p.speed, 0);
      if (canStandIn(L, toRight(-side * 0.45))) {
        assert.ok(distance(p.shown, her) >= 0.5, `${from} the gap is ${distance(p.shown, her)} m`);
        away++;
      }
      assert.ok(distance(p.shown, her) >= distance(p, her) - 1e-9, `${from} it is drawn ${distance(p.shown, her)} m from her, closer than it stands`);
      assert.ok(distance(p, p.shown) <= 0.45 + 1e-9, `stepped ${distance(p, p.shown)} m aside`);
      assert.ok(canStandIn(L, p.shown, 0.25));

      block(toRight(-side * 0.45));
      run(c, 0.05, 0.05, her, () => true);
      assert.deepEqual(p.shown, { x: p.x, z: p.z }, `${from} and the other side blocked`);
      clear();
    }
  }
  assert.ok(away >= 20, `${away} sidesteps had room`);
});

test('a customer with her right behind steps left, right when the left is blocked, and stays when both are', () => {
  const { c, p, toRight, block } = oneStanding(7);
  const her = { x: p.x - Math.sin(p.heading) * 0.3, z: p.z + Math.cos(p.heading) * 0.3 };
  const shownAt = (at: Point) => { run(c, 0.05, 0.05, her, () => true); assert.ok(distance(p.shown, at) < 1e-9, `shown at ${p.shown.x}, ${p.shown.z}`); };
  shownAt(toRight(-0.45));
  block(toRight(-0.45));
  shownAt(toRight(0.45));
  block(toRight(0.45));
  shownAt(p);
});

test('a smaller limit keeps the shop emptier', () => {
  const c = new StoreCrowd(L, new StoreNav(L), seededRandom(7), 3);
  c.hour = 12;
  let most = 0;
  for (let i = 0; i < 6000; i++) {
    c.update(0.05, null, () => true);
    most = Math.max(most, c.customers.length);
  }
  assert.equal(most, 3);
});

test('people in the queue face the one ahead, and the first faces the till', () => {
  const c = crowd(); c.seed(6);
  const standingIn = (slot: number) => c.customers.find(p => p.state === 'queueing' && p.speed === 0 && distance(p, L.queue[slot]) === 0);
  const faces = (slot: number, at: Point) => {
    const heading = standingIn(slot)!.heading, wanted = Math.atan2(at.x - L.queue[slot].x, L.queue[slot].z - at.z);
    assert.ok(Math.cos(heading - wanted) > Math.cos(0.2), `slot ${slot} faces ${heading}, not ${wanted}`);
  };
  run(c, 60, 0.05, null, () => false);
  const second = standingIn(1);
  assert.ok(standingIn(0) && second, 'two customers stand in the queue');
  run(c, 0.05, 0.05, null, () => true);
  run(c, 10, 0.05, null, () => false);
  assert.equal(standingIn(0), second, 'the second customer has moved up');
  faces(0, L.registers[0].customer);
  faces(1, L.queue[0]);
});
