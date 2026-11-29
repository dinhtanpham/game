import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distance, type Point } from '../engine/worldCoords';
import { FAMILYMART_FURUKAWA } from './familyMartLayout';
import { ShiftDirector, type DirectorEvent, type Raised } from './shiftDirector';
import { StoreCrowd, type CrowdEvent } from './storeCrowd';
import { tinyLayout } from './storeLayoutFixture';
import { StoreNav } from './storeNav';
import { StoreStaff } from './storeStaff';
import { seededRandom } from './surfaces';

const L = FAMILYMART_FURUKAWA;
const DT = 0.1, SLACK = 1e-6;
const CALM = { minute: 600, late: false };

function shop(seed = 11) {
  const nav = new StoreNav(L);
  const crowd = new StoreCrowd(L, nav, seededRandom(seed)), staff = new StoreStaff(L, nav, seededRandom(seed + 1));
  return { crowd, staff, director: new ShiftDirector(L, crowd, staff, seededRandom(seed + 2)), time: 0, visits: [] as CrowdEvent[] };
}
type Shop = ReturnType<typeof shop>;

/** Runs the store and then the director for `seconds`, or until `done` is true of a step; gives everything the director told. */
function run(s: Shop, seconds: number, now = CALM, done: (told: DirectorEvent[]) => boolean = () => false): DirectorEvent[] {
  const all: DirectorEvent[] = [];
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    const waiting = s.crowd.customers.filter(c => c.state === 'queueing' || c.state === 'paying').length;
    s.staff.update(DT, waiting);
    s.visits.push(...s.crowd.update(DT, null, r => s.staff.staffed(r)));
    s.time += DT;
    const told = s.director.update(DT, now);
    assert.ok(told.length <= 1, `${told.length} events in one step`);
    all.push(...told);
    if (done(told)) break;
  }
  return all;
}

/** Runs until the next situation is raised, and gives it. */
function nextRaised(s: Shop, within: number, now = CALM): Raised {
  const last = run(s, within, now, told => told.some(e => e.type === 'raised')).at(-1);
  assert.ok(last?.type === 'raised', `nothing was raised within ${within} s`);
  assert.equal(s.director.raised, last.raised);
  return last.raised;
}

/** Settles whatever comes up until a customer raises something at `where`, and gives that. */
function raisedBy(s: Shop, where: 'till' | 'shelf'): Raised {
  for (let i = 0; i < 40; i++) {
    const raised = nextRaised(s, 300);
    if (raised.customer !== undefined && raised.situation.at === where) return raised;
    s.director.settle();
  }
  assert.fail(`no customer raised anything at the ${where}`);
}

const customer = (s: Shop, raised: Raised) => s.crowd.customers.find(c => c.id === raised.customer)!;
const visitOf = (events: CrowdEvent[], id: number | undefined) => events.filter(e => e.customer.id === id).map(e => e.type);
const atTill = (p: Point) => L.registers.some(r => distance(p, r.customer) === 0);
const atShelf = (p: Point) => L.browse.some(b => distance(p, b) === 0);

test('nothing is raised before 8 s, and the first situation comes right then', () => {
  const s = shop();
  assert.deepEqual(run(s, 7.8), []);
  assert.equal(s.director.raised, null);
  const raised = nextRaised(s, 60);
  assert.ok(s.time > 8 - SLACK && s.time < 8 + DT + SLACK, `raised at ${s.time} s`);
  assert.equal(raised.age, 0);
});

test('only one situation is raised at a time over 20 minutes, each ignored after 40 s and followed 25 to 40 s later', () => {
  const s = shop();
  let open: Raised | null = null, raises = 0, since = 0, ended = -1;
  run(s, 1200, CALM, ([e]) => {
    if (e?.type === 'raised') {
      assert.equal(open, null, `a second one was raised at ${s.time} s`);
      assert.equal(e.raised.situation.when, undefined);
      if (ended >= 0) assert.ok(s.time - ended > 25 - SLACK, `raised ${s.time - ended} s after the last one ended`);
      open = e.raised; raises++; since = s.time;
    } else if (e) {
      assert.equal(e.raised, open);
      assert.ok(Math.abs(s.time - since - 40) < DT + SLACK, `ignored after ${s.time - since} s`);
      assert.ok(Math.abs(e.raised.age - 40) < DT + SLACK, `ignored at the age of ${e.raised.age} s`);
      open = null; ended = s.time;
    }
    assert.equal(s.director.raised, open);
    return false;
  });
  assert.ok(raises >= 12, `${raises} situations in 20 minutes`);
});

test('when she came late the manager says so first, and only once', () => {
  const s = shop(), late = { minute: 560, late: true };
  const first = nextRaised(s, 60, late);
  assert.equal(first.situation.when, 'late');
  assert.equal(first.situation.who, 'manager');
  assert.deepEqual(first.at, { x: s.staff.manager.x, z: s.staff.manager.z });
  assert.equal(first.customer, undefined);
  for (let i = 0; i < 20; i++) {
    s.director.settle();
    assert.equal(nextRaised(s, 300, late).situation.when, undefined);
  }
});

test('from 14:30 the next situation is the one for closing time, and it is raised only once', () => {
  const s = shop(), closing = { minute: 895, late: false };
  assert.equal(nextRaised(s, 60).situation.when, undefined);
  s.director.settle();
  assert.equal(nextRaised(s, 90, closing).situation.when, 'closing');
  let again = 0, raises = 0;
  run(s, 1200, closing, ([e]) => {
    if (e?.type !== 'raised') return false;
    raises++;
    if (e.raised.situation.when) again++;
    s.director.settle();
    return false;
  });
  assert.ok(raises > 20, `${raises} situations afterwards`);
  assert.equal(again, 0);
});

test('closing time begins at 14:30 and not a minute sooner', () => {
  const s = shop();
  let early = 0;
  run(s, 300, { minute: 869, late: false }, ([e]) => {
    if (e?.type !== 'raised') return false;
    if (e.raised.situation.when) early++;
    s.director.settle();
    return false;
  });
  assert.equal(early, 0);
  if (s.director.raised) s.director.settle();
  assert.equal(nextRaised(s, 90, { minute: 870, late: false }).situation.when, 'closing');
});

test('the manager brings up a late arrival and closing time even from the back room', () => {
  for (const [now, when] of [[{ minute: 560, late: true }, 'late'], [{ minute: 880, late: false }, 'closing']] as const) {
    const s = shop();
    for (let t = 0; t < 240 && (t < 30 || s.staff.manager.state !== 'backroom'); t += DT) s.staff.update(DT, 0);
    assert.equal(s.staff.manager.state, 'backroom');
    s.director = new ShiftDirector(L, s.crowd, s.staff, seededRandom(1));
    const raised = nextRaised(s, 60, now);
    assert.ok(s.time < 8 + DT + SLACK, `raised after ${s.time} s`);
    assert.equal(raised.situation.when, when);
    assert.equal(s.staff.manager.state, 'backroom');
    assert.deepEqual(raised.at, { x: L.office.x, z: L.office.z });
  }
});

test('late and near closing time at once, the late arrival is brought up first and closing time next', () => {
  const s = shop(), both = { minute: 892, late: true };
  assert.equal(nextRaised(s, 60, both).situation.when, 'late');
  s.director.settle();
  assert.equal(nextRaised(s, 90, both).situation.when, 'closing');
  s.director.settle();
  assert.equal(nextRaised(s, 90, both).situation.when, undefined);
});

test('a customer who raises something at the till stays paying until it is settled, then pays and leaves', () => {
  const s = shop(), raised = raisedBy(s, 'till'), c = customer(s, raised), at = { x: c.x, z: c.z };
  assert.equal(c.state, 'paying');
  assert.ok(atTill(c), `the customer stands at ${c.x}, ${c.z}`);
  assert.deepEqual(raised.at, at);
  s.visits.length = 0;
  assert.deepEqual(run(s, 30), []);
  assert.equal(s.director.raised, raised);
  assert.ok(Math.abs(raised.age - 30) < SLACK, `its age is ${raised.age} s`);
  assert.deepEqual({ state: c.state, x: c.x, z: c.z, speed: c.speed }, { state: 'paying', ...at, speed: 0 });
  assert.deepEqual(visitOf(s.visits, c.id), []);

  s.director.settle();
  assert.equal(s.director.raised, null);
  run(s, 24);
  assert.deepEqual(visitOf(s.visits, c.id), ['paid', 'left']);
});

test('a situation left alone for 40 s is ignored once, and its customer leaves without paying', () => {
  const s = shop(), raised = raisedBy(s, 'till'), c = customer(s, raised);
  s.visits.length = 0;
  const told = run(s, 39.8);
  assert.deepEqual(told, []);
  assert.deepEqual(run(s, 24), [{ type: 'ignored', raised }]);
  assert.equal(s.director.raised, null);
  assert.deepEqual(visitOf(s.visits, c.id), ['left']);
});

test('a customer who raises something at a shelf stands there looking until it is settled', () => {
  const s = shop(), raised = raisedBy(s, 'shelf'), c = customer(s, raised), at = { x: c.x, z: c.z };
  assert.deepEqual({ state: c.state, speed: c.speed }, { state: 'browsing', speed: 0 });
  assert.ok(atShelf(c), `the customer stands at ${c.x}, ${c.z}`);
  run(s, 30);
  assert.deepEqual({ state: c.state, x: c.x, z: c.z, speed: c.speed }, { state: 'browsing', ...at, speed: 0 });
  s.visits.length = 0;
  s.director.settle();
  run(s, 120);
  assert.deepEqual(visitOf(s.visits, c.id), ['paid', 'left']);
});

test('a situation whose customer was sent out by something else just ends, with nothing ignored', () => {
  const s = shop(), raised = raisedBy(s, 'till');
  s.crowd.sendOut(raised.customer!);
  assert.deepEqual(run(s, DT), []);
  assert.equal(s.director.raised, null);
  const ended = s.time, next = run(s, 60);
  assert.deepEqual(next.map(e => e.type), ['raised']);
  assert.ok(s.time - ended > 25 - SLACK - DT, `the next came after ${s.time - ended} s`);

  s.director.settle();
  const again = raisedBy(s, 'shelf'), gone = customer(s, again);
  s.crowd.sendOut(gone.id);
  for (let t = 0; t < 60 && s.crowd.customers.includes(gone); t += DT) s.crowd.update(DT, null, () => true);
  assert.ok(!s.crowd.customers.includes(gone) && s.director.raised === again);
  assert.deepEqual(run(s, DT), []);
  assert.equal(s.director.raised, null);
});

test('while the shop stands frozen nobody caught between two shelves raises anything', () => {
  const s = shop();
  let shelves = 0;
  for (let i = 0; i < 240; i++) {
    s.crowd.freeze(3);
    run(s, 5, CALM, ([e]) => {
      if (e?.type !== 'raised') return false;
      const c = customer(s, e.raised);
      if (e.raised.situation.at === 'shelf') {
        shelves++;
        assert.ok(L.browse.some(b => distance(b, c) <= 0.05), `customer ${c.id} was stopped at ${c.x}, ${c.z}`);
      }
      s.director.settle();
      return false;
    });
  }
  assert.ok(shelves >= 5, `${shelves} situations at a shelf`);
});

test('the manager raises nothing while he is scolding or chasing her', () => {
  const her = { x: -1.2, z: 2.6 };
  for (const stars of [1, 3]) {
    const s = shop(), states = new Set<string>();
    let his = 0;
    const pursued = (seconds: number, now: { minute: number; late: boolean }) => {
      for (let t = 0; t < seconds; t += 1) {
        s.staff.pursue(her, stars);
        run(s, 1, now, ([e]) => {
          if (e?.type !== 'raised') return false;
          const state = s.staff.manager.state;
          states.add(state);
          if (e.raised.situation.who === 'manager') {
            his++;
            assert.ok(state !== 'scolding' && state !== 'chasing', `situation ${e.raised.situation.id} while he is ${state}`);
          }
          s.director.settle();
          return false;
        });
      }
    };
    pursued(600, CALM);
    assert.ok(states.has(stars === 1 ? 'scolding' : 'chasing'), `he was ${[...states]}`);
    if (s.director.raised) s.director.settle();
    pursued(120, { minute: 880, late: true });
    assert.equal(his, 0);
    s.staff.pursue(null, 0);
    assert.equal(nextRaised(s, 60, { minute: 880, late: true }).situation.when, 'late');
  }
});

test('in a shop with a single till the fryer never rings, and nothing breaks', () => {
  const tiny = tinyLayout();
  for (let seed = 1; seed <= 8; seed++) {
    const nav = new StoreNav(tiny), crowd = new StoreCrowd(tiny, nav, seededRandom(seed)), staff = new StoreStaff(tiny, nav, seededRandom(seed + 1));
    const director = new ShiftDirector(tiny, crowd, staff, seededRandom(seed + 2)), raised: string[] = [];
    for (let t = 0; t < 120; t += DT) {
      staff.update(DT, crowd.customers.filter(c => c.state === 'queueing' || c.state === 'paying').length);
      crowd.update(DT, null, r => staff.staffed(r));
      for (const e of director.update(DT, CALM)) {
        if (e.type !== 'raised') continue;
        raised.push(e.raised.situation.who);
        director.settle();
      }
    }
    assert.ok(raised.length >= 3, `${raised.length} situations with seed ${seed}`);
    assert.ok(!raised.includes('fryer'), `the fryer rang with seed ${seed}`);
  }
});

test('after one is settled the next comes no sooner than 25 s and no later than 90 s', () => {
  const s = shop();
  nextRaised(s, 60);
  for (let i = 0; i < 8; i++) {
    run(s, 5);
    s.director.settle();
    const settled = s.time;
    nextRaised(s, 90);
    assert.ok(s.time - settled > 25 - SLACK, `the next came after ${s.time - settled} s`);
  }
});

test('over an hour every character has its turn, and a kid and a grandpa are called in', () => {
  const s = shop(), ids = new Set<number>(), who = new Set<string>();
  let settleAt = Infinity;
  run(s, 3600, CALM, ([e]) => {
    if (s.time >= settleAt) { s.director.settle(); settleAt = Infinity; }
    if (e?.type !== 'raised') return false;
    const { situation, at } = e.raised, c = customer(s, e.raised), about = `situation ${situation.id} at ${s.time} s`;
    ids.add(situation.id); who.add(situation.who);
    settleAt = s.time + 5;
    assert.equal(situation.when, undefined, about);
    assert.equal(c !== undefined, situation.who === 'customer', about);
    if (c) {
      assert.deepEqual(at, { x: c.x, z: c.z }, about);
      if (situation.kind) assert.equal(c.kind, situation.kind, about);
      if (situation.at === 'till') assert.ok(c.state === 'paying' && atTill(c), about);
      else assert.ok(c.state === 'browsing' && atShelf(c), about);
    } else if (situation.who === 'fryer') {
      assert.deepEqual(at, { x: L.registers[1].staff.x, z: L.registers[1].staff.z }, about);
    } else {
      const member = s.staff[situation.who as 'clerk' | 'manager'];
      assert.deepEqual(at, { x: member.x, z: member.z }, about);
      if (situation.who === 'manager') assert.notEqual(member.state, 'backroom', about);
    }
    return false;
  });
  assert.ok(ids.size >= 12, `only situations ${[...ids].sort((a, b) => a - b)} came up`);
  assert.deepEqual([...who].sort(), ['clerk', 'customer', 'fryer', 'manager']);
  const entered = new Set(s.visits.filter(e => e.type === 'entered').map(e => e.customer.kind));
  assert.ok(entered.has('kid') && entered.has('grandpa'), `only ${[...entered]} came in`);
});

test('a situation of the manager or the clerk goes with them as they walk', () => {
  const s = shop();
  let followed = 0;
  for (let i = 0; i < 12 && followed < 2; i++) {
    const raised = nextRaised(s, 300), { who } = raised.situation;
    if (who === 'manager' || who === 'clerk') {
      const member = s.staff[who], from = { ...raised.at };
      run(s, 39, CALM, () => { assert.deepEqual(raised.at, { x: member.x, z: member.z }); return false; });
      if (distance(from, raised.at) > 1) followed++;
    }
    s.director.settle();
  }
  assert.equal(followed, 2);
});

test('she is near a situation within 1.8 m of it, and not from 3 m', () => {
  const s = shop();
  assert.equal(s.director.near({ x: 0, z: 0 }), null);
  const raised = nextRaised(s, 60), { x, z } = raised.at;
  assert.equal(s.director.near({ x: x + 3, z }), null);
  assert.equal(s.director.near({ x, z: z - 1.9 }), null);
  assert.equal(s.director.near({ x: x + 1, z }), raised);
  assert.equal(s.director.near({ x, z: z + 1.7 }), raised);
  s.director.settle();
  assert.equal(s.director.near({ x, z }), null);
});

test('closing lets a held customer go and leaves nothing raised, whenever and however often it is called', () => {
  const s = shop();
  s.director.close();
  s.director.close();
  assert.equal(s.director.raised, null);

  const raised = raisedBy(s, 'till'), c = customer(s, raised), inside = [...s.crowd.customers];
  s.visits.length = 0;
  s.director.close();
  s.director.close();
  assert.equal(s.director.raised, null);
  assert.equal(s.director.near(raised.at), null);
  const closed = s.time;
  nextRaised(s, 90);
  assert.ok(s.time - closed > 25 - SLACK, `the next came ${s.time - closed} s after closing`);
  s.director.close();
  for (let t = 0; t < 180; t += DT) s.visits.push(...s.crowd.update(DT, null, () => true));
  assert.deepEqual(visitOf(s.visits, c.id), ['paid', 'left']);
  for (const p of inside) assert.ok(visitOf(s.visits, p.id).includes('left'), `customer ${p.id} is still ${p.state}`);
  assert.equal(s.director.raised, null);
});

test('the same seeds give the same shift', () => {
  const shifts = [shop(5), shop(5)].map(s => run(s, 600, CALM, ([e]) => {
    if (e?.type === 'raised' && e.raised.situation.id % 2) s.director.settle();
    return false;
  }).map(e => `${e.type} ${e.raised.situation.id} ${e.raised.customer}`));
  assert.ok(shifts[0].length > 10, `${shifts[0].length} events`);
  assert.deepEqual(shifts[0], shifts[1]);
});
