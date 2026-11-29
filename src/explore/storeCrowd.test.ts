import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distance, type Point } from '../engine/worldCoords';
import { FAMILYMART_FURUKAWA } from './familyMartLayout';
import { arrivalsPerMinute, StoreCrowd, WALK_SPEED, type CrowdEvent, type Customer } from './storeCrowd';
import { canStandIn } from './storeLayout';
import { StoreNav } from './storeNav';
import { FlakyNav } from './storeNavFixture';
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

const firstTill = (register: number) => register === 0;

/** Runs `c` until a customer stands paying at the first till, and gives that customer. */
function payingAtTill(c: StoreCrowd) {
  const till = L.registers[0].customer;
  for (let t = 0; t < 120; t += 0.05) {
    run(c, 0.05, 0.05, null, firstTill);
    const paying = c.customers.find(p => p.state === 'paying' && p.speed === 0 && distance(p, till) === 0);
    if (paying) return paying;
  }
  assert.fail('nobody came to pay within 120 s');
}

const eventsOf = (events: CrowdEvent[], id: number) => events.filter(e => e.customer.id === id).map(e => e.type);

/** Runs `c` until a customer comes in at the door, and gives that customer. */
function firstIn(c: StoreCrowd) {
  for (let t = 0; t < 60; t += 0.05) {
    const entered = run(c, 0.05, 0.05, null, firstTill).find(e => e.type === 'entered');
    if (entered) return entered.customer;
  }
  assert.fail('nobody came in within 60 s');
}

test('grandpas walk slowly and children quickly', () => {
  assert.equal(WALK_SPEED.grandpa, 0.8);
  assert.equal(WALK_SPEED.kid, 1.3);
});

test('an invited kid is the next customer to come in, and only that one', () => {
  const c = crowd(); c.invite('kid');
  const entered = run(c, 120, 0.05, null, () => true).filter(e => e.type === 'entered');
  assert.ok(entered.length >= 3, `entered ${entered.length}`);
  assert.deepEqual(entered.map(e => e.customer.kind === 'kid'), entered.map((_, i) => i === 0));
});

test('only the last invitation is kept', () => {
  const c = crowd(); c.invite('kid'); c.invite('tipsy');
  const entered = run(c, 120, 0.05, null, () => true).filter(e => e.type === 'entered');
  assert.equal(entered[0].customer.kind, 'tipsy');
  assert.ok(entered.every(e => e.customer.kind !== 'kid'));
});

test('without an invitation no kid ever comes in, and grandpas do', () => {
  const c = crowd(); c.hour = 12; c.seed(8);
  const kinds = new Set(c.customers.map(p => p.kind));
  for (const e of run(c, 600, 0.05, null, () => true)) kinds.add(e.customer.kind);
  assert.ok(!kinds.has('kid'));
  assert.ok(kinds.has('grandpa'));
});

test('a customer held at the till stays there paying, and pays and leaves once released', () => {
  const c = crowd(), p = payingAtTill(c), at = { x: p.x, z: p.z };
  c.hold(p.id);
  const held = run(c, 60, 0.05, null, firstTill);
  assert.ok(c.customers.includes(p));
  assert.equal(p.state, 'paying');
  assert.deepEqual({ x: p.x, z: p.z }, at);
  assert.equal(p.speed, 0);
  assert.deepEqual(eventsOf(held, p.id), []);
  c.release(p.id);
  assert.deepEqual(eventsOf(run(c, 30, 0.05, null, firstTill), p.id), ['paid', 'left']);
});

test('while a customer is held at the first till the queue behind waits, and nobody walks through that spot', () => {
  const c = crowd(); c.hour = 12; c.seed(6);
  const p = payingAtTill(c);
  c.hold(p.id);
  for (let i = 0; i < 1200; i++) {
    const events = run(c, 0.05, 0.05, null, firstTill);
    assert.ok(events.every(e => e.type !== 'paid'));
    for (const other of c.customers) {
      if (other === p) continue;
      assert.notEqual(other.state, 'paying', `customer ${other.id} went to pay`);
      assert.ok(distance(other, p) >= 0.6, `customer ${other.id} is ${distance(other, p)} m from the held one`);
    }
  }
  const waiting = c.customers.filter(o => o.state === 'queueing' && o.speed === 0);
  assert.ok(waiting.length >= 2, `${waiting.length} wait in the queue`);
  assert.ok(waiting.some(o => distance(o, L.queue[0]) === 0));
  c.release(p.id);
  const after = run(c, 30, 0.05, null, firstTill);
  assert.ok(after.some(e => e.type === 'paid' && e.customer !== p), 'the queue moves again');
});

test('a customer held in the queue or at a shelf keeps its place to itself, and shops on once released', () => {
  for (const state of ['queueing', 'browsing'] as const) {
    const c = crowd(); c.hour = 12; c.seed(6);
    run(c, 40, 0.05, null, () => false);
    const p = c.customers.find(o => o.state === state && o.speed === 0 && (state === 'browsing' || distance(o, L.queue[1]) === 0));
    assert.ok(p, `nobody stands ${state}`);
    const at = { x: p.x, z: p.z };
    c.hold(p.id);
    for (let i = 0; i < 1200; i++) {
      run(c, 0.05, 0.05, null, firstTill);
      assert.equal(p.state, state);
      assert.deepEqual({ x: p.x, z: p.z }, at);
      for (const other of c.customers) {
        if (other !== p && other.speed === 0) assert.ok(distance(other, p) >= 0.6, `customer ${other.id} stands ${distance(other, p)} m from the held one`);
      }
    }
    c.release(p.id);
    assert.deepEqual(eventsOf(run(c, 120, 0.05, null, firstTill), p.id), ['paid', 'left'], `held ${state}`);
  }
});

test('a held customer who is sent out leaves without paying', () => {
  const c = crowd(), p = payingAtTill(c);
  c.hold(p.id);
  run(c, 5, 0.05, null, firstTill);
  c.sendOut(p.id);
  assert.equal(p.state, 'leaving');
  const events = run(c, 30, 0.05, null, firstTill);
  assert.deepEqual(eventsOf(events, p.id), ['left']);
  assert.ok(!c.customers.includes(p));
  assert.ok(run(c, 120, 0.05, null, firstTill).some(e => e.type === 'paid'), 'the till serves the next one');
});

test('customers sent out leave from whatever they were doing', () => {
  for (const seed of [3, 7, 11]) {
    const c = new StoreCrowd(L, new StoreNav(L), seededRandom(seed)); c.hour = 12; c.seed(6);
    run(c, 25 + seed, 0.05, null, firstTill);
    const sent = c.customers.map(p => ({ id: p.id, state: p.state }));
    assert.ok(new Set(sent.map(s => s.state)).size >= 3, `seed ${seed} has customers ${sent.map(s => s.state).join(', ')}`);
    for (const { id } of sent) c.sendOut(id);
    const events = run(c, 40, 0.05, null, firstTill);
    for (const { id, state } of sent) assert.deepEqual(eventsOf(events, id), ['left'], `seed ${seed}: customer ${id}, who was ${state}`);
  }
});

test('sending out the head of the queue lets the next one move up at once', () => {
  const c = crowd(); c.hour = 12; c.seed(6);
  run(c, 40, 0.05, null, () => false);
  const standingIn = (slot: number) => c.customers.find(p => p.state === 'queueing' && p.speed === 0 && distance(p, L.queue[slot]) === 0);
  const head = standingIn(0), second = standingIn(1);
  assert.ok(head && second, 'two customers stand in the queue');
  c.sendOut(head.id);
  run(c, 2, 0.05, null, () => false);
  assert.ok(c.customers.includes(head), 'the one sent out is still on the way to the door');
  assert.equal(standingIn(0), second);
});

test('a walking customer who is held stops, and walks on once released', () => {
  const c = crowd(), walker = firstIn(c);
  run(c, 0.5, 0.05, null, firstTill);
  assert.ok(walker.speed > 0);
  c.hold(walker.id);
  assert.equal(walker.speed, 0);
  const at = { x: walker.x, z: walker.z };
  run(c, 10, 0.05, null, firstTill);
  assert.deepEqual({ x: walker.x, z: walker.z, speed: walker.speed, state: walker.state }, { ...at, speed: 0, state: 'entering' });
  c.release(walker.id);
  run(c, 0.05, 0.05, null, firstTill);
  assert.ok(walker.speed > 0 && distance(walker, at) > 0);
});

test('a customer sent out where no way to the door is found turns back at the next waypoint and leaves by the door', () => {
  const nav = new FlakyNav(L), c = new StoreCrowd(L, nav, seededRandom(7)), walker = firstIn(c);
  const way = nav.asked.at(-1)!.path!, shelf = way.at(-1)!;
  run(c, 1, 0.05, null, firstTill);
  assert.ok(walker.speed > 0 && !way.some(p => distance(walker, p) === 0), 'the customer is between two waypoints on the way to a shelf');

  nav.lost = true;
  c.sendOut(walker.id);
  nav.lost = false;
  assert.equal(walker.state, 'leaving');

  const left = run(c, 30, 0.05, null, firstTill).filter(e => e.customer === walker);
  assert.deepEqual(left.map(e => e.type), ['left']);
  assert.equal(distance(walker, L.door), 0);
  const back = nav.asked.find(a => a.who === walker && a.path)!;
  assert.ok(way.some(p => p !== shelf && p.x === back.from.x && p.z === back.from.z), 'the way out was found at a waypoint before the shelf');
});

test('scattering sends everyone in line back to a shelf, and they all pay and leave later', () => {
  const c = crowd(); c.hour = 12; c.seed(8);
  const inLine = () => c.customers.filter(p => p.state === 'queueing' || p.state === 'paying');
  for (let t = 0; t < 120 && inLine().length < 4; t += 0.05) run(c, 0.05, 0.05, null, firstTill);
  const scattered = inLine();
  assert.ok(scattered.length >= 4, `${scattered.length} in line`);
  c.scatter();
  run(c, 0.05, 0.05, null, firstTill);
  assert.deepEqual(scattered.map(p => p.state), scattered.map(() => 'browsing'));
  const events = run(c, 300, 0.05, null, firstTill);
  for (const p of scattered) assert.deepEqual(eventsOf(events, p.id), ['paid', 'left'], `customer ${p.id}`);
});

test('a held customer scatters only when released', () => {
  const c = crowd(), p = payingAtTill(c), at = { x: p.x, z: p.z };
  c.hold(p.id);
  c.scatter();
  run(c, 5, 0.05, null, firstTill);
  assert.equal(p.state, 'paying');
  assert.deepEqual({ x: p.x, z: p.z }, at);
  c.release(p.id);
  run(c, 0.05, 0.05, null, firstTill);
  assert.equal(p.state, 'browsing');
  assert.deepEqual(eventsOf(run(c, 300, 0.05, null, firstTill), p.id), ['paid', 'left']);
});

test('a scattered customer who finds no free shelf before paying leaves and does not come back', () => {
  const few = { ...L, browse: L.browse.slice(0, 3) };
  const c = new StoreCrowd(few, new StoreNav(few), seededRandom(4)); c.hour = 12;
  const atShelves = () => c.customers.filter(p => p.state === 'entering' || p.state === 'browsing').length;
  let payer: Customer | undefined;
  for (let t = 0; t < 120 && !payer; t += 0.05) {
    run(c, 0.05, 0.05, null, firstTill);
    if (atShelves() === few.browse.length) payer = c.customers.find(p => p.state === 'paying');
  }
  assert.ok(payer, 'somebody pays while every shelf is taken');
  c.scatter();
  const states: string[] = [payer.state], events: CrowdEvent[] = [];
  for (let t = 0; t < 60 && c.customers.includes(payer); t += 0.05) {
    events.push(...run(c, 0.05, 0.05, null, firstTill));
    if (states.at(-1) !== payer.state) states.push(payer.state);
  }
  assert.deepEqual(states, ['paying', 'leaving']);
  assert.deepEqual(eventsOf(events, payer.id), ['paid', 'left']);
});

test('while the shop is frozen nobody moves or comes in, and afterwards it runs on', () => {
  const c = crowd(); c.hour = 12; c.seed(5);
  run(c, 20, 0.05, null, firstTill);
  assert.ok(c.customers.some(p => p.speed > 0), 'somebody is walking');
  const before = c.customers.map(p => ({ id: p.id, x: p.x, z: p.z, state: p.state }));
  c.freeze(5);
  for (let i = 0; i < 98; i++) {
    assert.deepEqual(run(c, 0.05, 0.05, null, firstTill), []);
    assert.deepEqual(c.customers.map(p => ({ id: p.id, x: p.x, z: p.z, state: p.state })), before);
    assert.ok(c.customers.every(p => p.speed === 0));
  }
  const after = run(c, 120, 0.05, null, firstTill);
  for (const type of ['entered', 'paid', 'left']) assert.ok(after.some(e => e.type === type), `nobody ${type} after the freeze`);
});

test('arrivals wait out a freeze', () => {
  const c = crowd(); c.hour = 12;
  c.freeze(60);
  assert.deepEqual(run(c, 59, 0.05, null, () => true), []);
  assert.equal(c.customers.length, 0);
  assert.ok(run(c, 30, 0.05, null, () => true).some(e => e.type === 'entered'));
});

test('holding, releasing or sending out a customer who is not there does nothing', () => {
  const plain = crowd(), poked = crowd();
  for (const c of [plain, poked]) { c.seed(4); run(c, 30, 0.05, null, firstTill); }
  poked.hold(999); poked.sendOut(998); poked.release(997);
  for (let i = 0; i < 1200; i++) {
    const events = run(plain, 0.05, 0.05, null, firstTill);
    assert.deepEqual(run(poked, 0.05, 0.05, null, firstTill), events);
    assert.deepEqual(poked.customers, plain.customers);
  }
});
