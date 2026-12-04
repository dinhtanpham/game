import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distance, type Point } from '../engine/worldCoords';
import { FAMILYMART_FURUKAWA } from './familyMartLayout';
import { ShiftDirector, type DirectorEvent, type Raised } from './shiftDirector';
import { SITUATIONS, type Situation } from './situations';
import { StoreCrowd, type CrowdEvent } from './storeCrowd';
import { tinyLayout } from './storeLayoutFixture';
import { StoreNav } from './storeNav';
import { StoreStaff } from './storeStaff';
import { seededRandom } from './surfaces';

const L = FAMILYMART_FURUKAWA;
const DT = 0.1, SLACK = 1e-6;
const CALM = { minute: 600, late: false };

const NAV = new StoreNav(L);

/** A store with nobody in it yet and its director, who takes the rows with the ids of `used` as used already. */
function shop(seed = 11, used: number[] = []) {
  const crowd = new StoreCrowd(L, NAV, seededRandom(seed)), staff = new StoreStaff(L, NAV, seededRandom(seed + 1));
  return { crowd, staff, director: new ShiftDirector(L, crowd, staff, seededRandom(seed + 2), used), time: 0, visits: [] as CrowdEvent[] };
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

const ANYTIME = SITUATIONS.filter(row => !row.when);
const idsOf = (rows: Situation[]) => rows.map(row => row.id);
const BY_CUSTOMERS = idsOf(ANYTIME.filter(row => row.who === 'customer')), NEEDING_A_KIND = ANYTIME.filter(row => row.kind);

/** One shift from 09:00 to 15:00 in a shop that opens with four customers; she settles everything after 5 s. Gives the rows raised, in order. */
function workShift(s: Shop, late = false): number[] {
  const raised: number[] = [];
  let settleAt = Infinity;
  s.crowd.seed(4);
  for (let second = 0; second < 360; second++) {
    run(s, 1, { minute: 540 + second, late }, ([e]) => {
      if (s.time >= settleAt) { s.director.settle(); settleAt = Infinity; }
      if (e?.type === 'raised') { raised.push(e.raised.situation.id); settleAt = s.time + 5; }
      return false;
    });
  }
  s.director.close();
  return raised;
}

/** Whether a customer in the shop could raise `row` right now. */
function couldRaise(s: Shop, row: Situation): boolean {
  return s.crowd.customers.some(c => (!row.kind || c.kind === row.kind) && (
    row.at === 'shelf' ? c.state === 'browsing' && c.speed === 0 && atShelf(c) : c.state === 'paying' && atTill(c)
  ));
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

test('in a shop with a single till a pass through the rows ends without the fryer, and the rows come again', () => {
  const tiny = tinyLayout(), nav = new StoreNav(tiny), fryer = ANYTIME.find(row => row.who === 'fryer')!;
  const crowd = new StoreCrowd(tiny, nav, seededRandom(3)), staff = new StoreStaff(tiny, nav, seededRandom(4));
  const director = new ShiftDirector(tiny, crowd, staff, seededRandom(5), idsOf(ANYTIME.filter(row => row !== fryer)));
  const raised: number[] = [];
  for (let t = 0; t < 300; t += DT) {
    staff.update(DT, crowd.customers.filter(c => c.state === 'queueing' || c.state === 'paying').length);
    crowd.update(DT, null, r => staff.staffed(r));
    for (const e of director.update(DT, CALM)) {
      if (e.type !== 'raised') continue;
      raised.push(e.raised.situation.id);
      director.settle();
    }
  }
  assert.ok(raised.length >= 3, `${raised.length} situations in 300 s`);
  assert.ok(!raised.includes(fryer.id), `raised ${raised}`);
});

test('while the manager is busy with her a late arrival and closing time wait, and the others carry on', () => {
  const her = { x: -1.2, z: 2.6 };
  for (const stars of [1, 3]) {
    for (const [now, when] of [[{ minute: 560, late: true }, 'late'], [{ minute: 880, late: false }, 'closing']] as const) {
      const s = shop(), raised: Situation[] = [];
      for (let t = 0; t < 20; t += 1) {
        s.staff.pursue(her, stars);
        run(s, 1);
      }
      assert.equal(s.staff.manager.state, stars === 1 ? 'scolding' : 'chasing');
      for (let t = 0; t < 200; t += 1) {
        s.staff.pursue(her, stars);
        run(s, 1, now, ([e]) => {
          if (e?.type !== 'raised') return false;
          raised.push(e.raised.situation);
          s.director.settle();
          return false;
        });
      }
      assert.ok(raised.length >= 3, `${raised.length} situations while he was ${s.staff.manager.state}`);
      assert.deepEqual(raised.filter(row => row.when || row.who === 'manager'), []);
      s.staff.pursue(null, 0);
      assert.equal(nextRaised(s, 60, now).situation.when, when);
    }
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

test('customers go first: the staff and the fryer raise something only when no customer can', () => {
  const s = shop();
  let byStaff = 0, byCustomers = 0;
  run(s, 1800, CALM, ([e]) => {
    if (e?.type !== 'raised') return false;
    const used = new Set(s.director.used);
    assert.ok(used.has(e.raised.situation.id));
    if (e.raised.situation.who === 'customer') byCustomers++;
    else {
      byStaff++;
      for (const row of ANYTIME) {
        if (row.who === 'customer' && !used.has(row.id)) assert.ok(!couldRaise(s, row), `situation ${e.raised.situation.id} came up though ${row.id} could`);
      }
    }
    s.director.settle();
    return false;
  });
  assert.ok(byStaff >= 8 && byCustomers >= 20, `${byStaff} by the staff, ${byCustomers} by customers`);
});

test('the director calls in ahead the kind of customer a row still to come needs, and nobody once none does', () => {
  const kid = ANYTIME.find(row => row.kind === 'kid')!;
  const forKid = shop(11, idsOf(NEEDING_A_KIND.filter(row => row !== kid)));
  run(forKid, 7.8);
  assert.deepEqual(forKid.visits.map(e => e.type), []);
  run(forKid, 120, CALM, () => forKid.visits.length > 0);
  assert.deepEqual(forKid.visits.map(e => `${e.type} ${e.customer.kind}`), ['entered kid']);

  const forNobody = shop(11, idsOf(NEEDING_A_KIND));
  run(forNobody, 300, CALM, ([e]) => { if (e?.type === 'raised' && e.raised.situation.who !== 'clerk') forNobody.director.settle(); return false; });
  const entered = forNobody.visits.filter(e => e.type === 'entered').map(e => e.customer.kind);
  assert.ok(entered.length >= 8 && !entered.includes('kid'), `${entered} came in`);
});

test('the rows used are handed from one shift to the next, without those for a late arrival and closing time', () => {
  const first = shop(31), early = workShift(first, true), used = first.director.used;
  assert.deepEqual(early.slice(0, 1).map(id => SITUATIONS[id - 1].when), ['late']);
  assert.deepEqual([...used].sort((a, b) => a - b), early.filter(id => !SITUATIONS[id - 1].when).sort((a, b) => a - b));

  const second = shop(33, [...used, 7, 8, 99]), later = workShift(second, true);
  assert.deepEqual(later.slice(0, 1).map(id => SITUATIONS[id - 1].when), ['late']);
  assert.ok(later.filter(id => SITUATIONS[id - 1].when === 'closing').length <= 1, `the second shift raised ${later}`);
  assert.ok(!second.director.used.includes(7) && !second.director.used.includes(8), 'the late and closing rows are not kept as used');
  const both = [...early, ...later].filter(id => !SITUATIONS[id - 1].when), once = both.slice(0, ANYTIME.length);
  assert.ok(both.length > 12, `only ${both.length} situations in two shifts`);
  assert.equal(new Set(once).size, once.length, `a row came twice among ${once}`);
  assert.ok(second.director.used.every(id => ANYTIME.some(row => row.id === id)), `used ${second.director.used}`);
});

test('over forty shifts in a row every age check comes up in at least eight, and the usual customers still come in', () => {
  const shifts = new Map<number, number>(), kinds = new Map<string, number>(), all: number[] = [];
  let used: number[] = [];
  for (let day = 0; day < 40; day++) {
    const s = shop(100 + day * 7, used), raised = workShift(s);
    for (const id of new Set(raised)) shifts.set(id, (shifts.get(id) ?? 0) + 1);
    for (const e of s.visits) if (e.type === 'entered') kinds.set(e.customer.kind, (kinds.get(e.customer.kind) ?? 0) + 1);
    all.push(...raised.filter(id => !SITUATIONS[id - 1].when));
    used = s.director.used;
  }
  for (const id of [13, 14, 15, 16, 17]) assert.ok((shifts.get(id) ?? 0) >= 8, `situation ${id} came up in ${shifts.get(id) ?? 0} of 40 shifts`);
  for (let from = 0; from < all.length; from += ANYTIME.length) {
    const pass = all.slice(from, from + ANYTIME.length);
    assert.equal(new Set(pass).size, pass.length, `a row came twice in one pass: ${pass}`);
  }
  assert.ok((kinds.get('office') ?? 0) >= 60 && (kinds.get('worker') ?? 0) >= 30, `came in: ${[...kinds].map(([kind, n]) => `${kind} ${n}`)}`);
});

test('a situation of the manager or the clerk goes with them as they walk', () => {
  const s = shop(11, BY_CUSTOMERS);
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

test('when the store is rebuilt the director carries on with its new people, and holds none of them', () => {
  const s = shop(), late = { minute: 560, late: true };
  assert.equal(nextRaised(s, 60, late).situation.when, 'late');
  s.director.settle();
  const raised = raisedBy(s, 'till'), left = customer(s, raised), old = s.crowd, used = s.director.used;
  assert.ok(used.includes(raised.situation.id));

  s.crowd = new StoreCrowd(L, NAV, seededRandom(41));
  s.staff = new StoreStaff(L, NAV, seededRandom(42));
  s.crowd.seed(4);
  s.director.rebind(s.crowd, s.staff);
  assert.equal(s.director.raised, null);
  assert.deepEqual(s.director.used, used);
  for (let t = 0; t < 20; t += DT) old.update(DT, null, () => true);
  assert.equal(left.state, 'paying', 'the customer of the old store was left as it was');

  const rebuilt = s.time, inside = [...s.crowd.customers], seen = [...used];
  s.visits.length = 0;
  for (let i = used.length; i < ANYTIME.length; i++) {
    const settled = i === used.length ? rebuilt : s.time, next = nextRaised(s, 150, late);
    assert.ok(s.time - settled > 25 - SLACK, `the next came ${s.time - settled} s later`);
    if (i === used.length) assert.ok(s.time - rebuilt < 40 + DT + SLACK, `the first came ${s.time - rebuilt} s after the store was rebuilt`);
    assert.equal(next.situation.when, undefined);
    assert.ok(!seen.includes(next.situation.id), `situation ${next.situation.id} came again after ${seen}`);
    if (next.customer !== undefined) assert.ok(s.crowd.customers.some(c => c.id === next.customer));
    seen.push(next.situation.id);
    s.director.settle();
  }
  for (let t = 0; t < 180; t += DT) s.visits.push(...s.crowd.update(DT, null, () => true));
  for (const p of inside) assert.ok(visitOf(s.visits, p.id).includes('left'), `customer ${p.id} is still ${p.state}`);
});

test('rebuilding the store while nothing is raised leaves the timer running, and the new manager is the one who speaks', () => {
  const s = shop(11, BY_CUSTOMERS), old = s.staff.manager;
  run(s, 5);
  s.crowd = new StoreCrowd(L, NAV, seededRandom(41));
  s.staff = new StoreStaff(L, NAV, seededRandom(42));
  for (let t = 0; t < 12; t += DT) s.staff.update(DT, 0);
  s.director.rebind(s.crowd, s.staff);
  s.director.rebind(s.crowd, s.staff);
  let raised = nextRaised(s, 60);
  assert.ok(s.time > 8 - SLACK && s.time < 8 + DT + SLACK, `raised at ${s.time} s`);
  for (let i = 0; i < 4 && raised.situation.who !== 'manager'; i++) {
    s.director.settle();
    raised = nextRaised(s, 90);
  }
  const { manager } = s.staff;
  old.x += 10;
  assert.equal(raised.situation.who, 'manager');
  assert.ok(distance(manager, old) > 1, 'the two managers stand apart');
  run(s, 3);
  assert.deepEqual(raised.at, { x: manager.x, z: manager.z });
});

test('rebinding the director to the very crowd it has lets a held customer go', () => {
  const s = shop(), raised = raisedBy(s, 'till'), c = customer(s, raised);
  s.visits.length = 0;
  s.staff = new StoreStaff(L, NAV, seededRandom(42));
  s.director.rebind(s.crowd, s.staff);
  assert.equal(s.director.raised, null);
  for (let t = 0; t < 60; t += DT) s.visits.push(...s.crowd.update(DT, null, () => true));
  assert.deepEqual(visitOf(s.visits, c.id), ['paid', 'left']);
});

test('a customer called in before the store was rebuilt is called in again', () => {
  const s = shop(11, idsOf(NEEDING_A_KIND.filter(row => row.kind !== 'kid')));
  run(s, DT);
  s.crowd = new StoreCrowd(L, NAV, seededRandom(41));
  s.staff = new StoreStaff(L, NAV, seededRandom(42));
  s.director.rebind(s.crowd, s.staff);
  run(s, 120, CALM, () => s.visits.length > 0);
  assert.deepEqual(s.visits.map(e => `${e.type} ${e.customer.kind}`), ['entered kid']);
});

test('the same seeds give the same shift', () => {
  const shifts = [shop(5), shop(5)].map(s => run(s, 600, CALM, ([e]) => {
    if (e?.type === 'raised' && e.raised.situation.id % 2) s.director.settle();
    return false;
  }).map(e => `${e.type} ${e.raised.situation.id} ${e.raised.customer}`));
  assert.ok(shifts[0].length > 10, `${shifts[0].length} events`);
  assert.deepEqual(shifts[0], shifts[1]);
});
