import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distance, type Point } from '../engine/worldCoords';
import { FAMILYMART_FURUKAWA } from './familyMartLayout';
import { canStandIn, type Fixture, type StoreLayout } from './storeLayout';
import { StoreNav } from './storeNav';
import { StoreStaff } from './storeStaff';
import { advance, headingTo } from './storeWalk';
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

/** A nav that finds no way while `lost`, and remembers what it was asked. */
class FlakyNav extends StoreNav {
  lost = false;
  readonly asked: { who: Point; from: Point; path: Point[] | null }[] = [];

  override path(from: Point, to: Point): Point[] | null {
    const path = this.lost ? null : super.path(from, to);
    this.asked.push({ who: from, from: { x: from.x, z: from.z }, path: path && [...path] });
    return path;
  }
}

test('a clerk who finds no way back mid-stride carries on to the next waypoint and finds the way from there', () => {
  const nav = new FlakyNav(L), s = new StoreStaff(L, nav, seededRandom(5)), post = L.registers[0].staff;
  const plans = () => nav.asked.filter(a => a.who === s.clerk);
  const at = (p: Point) => p.x === s.clerk.x && p.z === s.clerk.z, state = (): string => s.clerk.state;
  for (let t = 0; t < 60 && state() !== 'walking'; t += 0.05) s.update(0.05, 0);
  for (let i = 0; i < 10; i++) s.update(0.05, 0);
  const out = plans().at(-1)!.path!, turnedAt = { x: s.clerk.x, z: s.clerk.z };
  assert.ok(state() === 'walking' && !out.some(at), 'the clerk is between two waypoints on the way to a shelf');

  nav.lost = true;
  s.update(0.05, 1);
  nav.lost = false;
  assert.equal(plans().at(-1)!.path, null);
  assert.equal(state(), 'walking');

  let waited = 0;
  for (; waited < 15 && state() !== 'post'; waited += 0.05) {
    s.update(0.05, 1);
    assert.ok(canStandIn(L, s.clerk, 0.25));
  }
  assert.equal(state(), 'post', `still ${state()} after ${waited} s`);
  assert.ok(at(post));
  const again = plans().at(-1)!;
  assert.ok(again.path && out.some(p => p.x === again.from.x && p.z === again.from.z), 'the way back was found at a waypoint of the way out');
  assert.notDeepEqual(again.from, turnedAt);
});

const COFFEE = L.browse[27], MAGAZINES = L.browse[22], SWEETS = L.browse[0];

/**
 * Runs `s` with her at `her` and `stars` stars for `seconds`, or until `done` says so after a step; gives the seconds it ran.
 * Nobody may leave the ground of `layout` on the way.
 */
function hunt(s: StoreStaff, her: Point | null, stars: number, seconds: number, done: () => boolean = () => false, layout: StoreLayout = L): number {
  for (let t = 0.05; ; t += 0.05) {
    s.pursue(her, stars);
    s.update(0.05, 1);
    for (const m of [s.clerk, s.manager]) assert.ok(canStandIn(layout, m, 0.25), `the ${m.role} is at ${m.x}, ${m.z}`);
    if (done() || t >= seconds) return t;
  }
}

const faces = (m: { x: number; z: number; heading: number }, at: Point) => Math.cos(m.heading - headingTo(m, at)) > Math.cos(0.2);

test('with one or two stars the manager walks up to her, scolds her to her face and never catches her', () => {
  for (const [stars, her] of [[2, SWEETS], [1, COFFEE], [2, MAGAZINES]] as const) {
    const s = staff(), m = s.manager, at = `with ${stars} stars and her at ${her.x}, ${her.z}`;
    const never = () => {
      assert.equal(s.caught, false, at);
      assert.notEqual(m.state, 'chasing', at);
      assert.equal(s.clerk.state, 'post', at);
      if (m.state === 'walking') assert.ok(m.speed === 1.6 || m.speed === 0, `${at} he walks at ${m.speed} m/s`);
      return false;
    };
    const took = hunt(s, her, stars, 30, () => never() || m.state === 'scolding');
    assert.equal(m.state, 'scolding', `${at} he is ${m.state} after ${took} s`);
    hunt(s, her, stars, 10, never);
    assert.equal(m.state, 'scolding', at);
    assert.equal(m.speed, 0);
    assert.ok(distance(m, her) <= 1.3 && distance(m, her) > 0.6, `${at} he stands ${distance(m, her)} m from her`);
    assert.ok(faces(m, her), `${at} he looks along ${m.heading}`);

    const behind = { x: m.x - Math.sin(m.heading) * 0.5, z: m.z + Math.cos(m.heading) * 0.5 }, stood = { x: m.x, z: m.z };
    assert.ok(!faces(m, behind));
    hunt(s, behind, stars, 2, never);
    assert.equal(m.state, 'scolding', at);
    assert.deepEqual({ x: m.x, z: m.z }, stood);
    assert.ok(faces(m, behind), `${at} and then behind him he looks along ${m.heading}`);
  }
});

test('with one or two stars the manager follows her when she walks off', () => {
  const s = staff(), m = s.manager;
  hunt(s, SWEETS, 2, 30, () => m.state === 'scolding');
  hunt(s, MAGAZINES, 2, 1);
  assert.equal(m.state, 'walking');
  hunt(s, MAGAZINES, 2, 30, () => m.state === 'scolding');
  assert.ok(distance(m, MAGAZINES) <= 1.3);
});

test('with three stars the manager runs her down when she stands still', () => {
  for (const her of [SWEETS, COFFEE, MAGAZINES]) {
    const s = staff(), m = s.manager, at = `with her at ${her.x}, ${her.z}`;
    const took = hunt(s, her, 3, 30, () => {
      assert.equal(m.state, 'chasing', at);
      assert.ok(m.speed === 3.2 || m.speed === 0, `${at} he runs at ${m.speed} m/s`);
      assert.equal(s.clerk.state, 'post', at);
      return s.caught;
    });
    assert.equal(s.caught, true, `${at} she is free after ${took} s`);
    assert.ok(distance(m, her) <= 0.9 && distance(m, her) > 0.3, `${at} he stands ${distance(m, her)} m from her`);
    assert.ok(faces(m, her), `${at} he looks along ${m.heading}`);
  }
});

/**
 * Her, running away from the manager of `s` along the aisles at 3.6 m/s: from the sweets, each time to the shelf more
 * than 3 m off that she reaches the longest before he could.
 */
function runner(s: StoreStaff) {
  const nav = new StoreNav(L), her = { x: SWEETS.x, z: SWEETS.z, heading: 0, speed: 0 };
  const seconds = (from: Point, shelf: Point, pace: number) => nav.path(from, shelf)!.reduce((sum, p, i, way) => sum + distance(i ? way[i - 1] : from, p), 0) / pace;
  let way: Point[] = [];
  return {
    her,
    run(dt: number) {
      if (!way.length) {
        const shelves = L.browse.filter(shelf => distance(shelf, her) > 3).map(shelf => ({ shelf, lead: seconds(s.manager, shelf, 3.2) - seconds(her, shelf, 3.6) }));
        way = nav.path(her, shelves.reduce((best, next) => (next.lead > best.lead ? next : best)).shelf)!;
      }
      advance(her, way, 3.6, dt);
    },
  };
}

test('she is caught only after half a second next to a chaser in one go', () => {
  const s = staff(), m = s.manager;
  hunt(s, SWEETS, 3, 30, () => distance(m, SWEETS) <= 0.9);
  hunt(s, SWEETS, 3, 0.25);
  assert.equal(s.caught, false);
  hunt(s, COFFEE, 3, 0.1);
  assert.ok(distance(m, SWEETS) <= 0.9);
  hunt(s, SWEETS, 3, 0.3);
  assert.equal(s.caught, false);
  hunt(s, SWEETS, 3, 0.3);
  assert.equal(s.caught, true);

  s.stall(1);
  hunt(s, SWEETS, 3, 1.25);
  assert.equal(s.caught, false);
  hunt(s, SWEETS, 3, 0.5);
  assert.equal(s.caught, true);
});

test('the clerk at the till does not catch her below five stars', () => {
  const s = staff(), her = { x: L.registers[0].staff.x, z: L.registers[0].staff.z - 0.8 };
  assert.ok(canStandIn(L, her));
  hunt(s, her, 4, 3, () => {
    assert.equal(s.clerk.state, 'post');
    assert.equal(s.caught, false);
    return false;
  });
  assert.ok(distance(s.manager, her) > 0.9);
  hunt(s, her, 5, 1);
  assert.equal(s.caught, true);
});

test('with three stars she is never caught while she keeps running away along the aisles at 3.6 m/s', () => {
  const s = staff(), m = s.manager, { her, run } = runner(s);
  let ran = 0, closest = Infinity;
  for (let t = 0; t < 20; t += 0.05) {
    const from = { x: her.x, z: her.z };
    run(0.05);
    ran += distance(from, her);
    hunt(s, her, 3, 0.05);
    closest = Math.min(closest, distance(m, her));
    assert.equal(s.caught, false, `caught after ${t} s`);
    assert.equal(m.state, 'chasing');
  }
  assert.ok(ran > 65, `she ran ${ran} m`);
  assert.ok(closest < 5, `he never came nearer than ${closest} m`);
});

test('at five stars the clerk leaves the till to chase her too, and not at four', () => {
  const s = staff();
  hunt(s, MAGAZINES, 4, 2);
  assert.equal(s.manager.state, 'chasing');
  assert.equal(s.clerk.state, 'post');
  assert.equal(s.staffed(0), true);
  hunt(s, MAGAZINES, 5, 0.05);
  assert.equal(s.clerk.state, 'chasing');
  assert.equal(s.clerk.speed, 3);
  assert.equal(s.staffed(0), false);
  const took = hunt(s, MAGAZINES, 5, 30, () => distance(s.clerk, MAGAZINES) <= 0.9);
  assert.ok(distance(s.clerk, MAGAZINES) <= 0.9, `the clerk is ${distance(s.clerk, MAGAZINES)} m from her after ${took} s`);
  assert.equal(s.caught, true);
  hunt(s, MAGAZINES, 4, 0.05);
  assert.equal(s.clerk.state, 'walking');
});

test('the clerk alone can catch her at five stars', () => {
  const s = staff(), her = { x: -6.3, z: -2.5 };
  const took = hunt(s, her, 5, 30, () => s.caught);
  assert.ok(took < 3 && distance(s.manager, her) > 5, `caught after ${took} s with the manager ${distance(s.manager, her)} m away`);
  assert.ok(distance(s.clerk, her) <= 0.9);
});

for (const [name, her, stars] of [['she has no stars left', MAGAZINES, 0], ['she is gone', null, 5]] as const)
  test(`when ${name} the clerk goes back to the till and the manager to his rounds`, () => {
    const s = staff(), post = L.registers[0].staff;
    hunt(s, MAGAZINES, 5, 10);
    assert.deepEqual([s.clerk.state, s.manager.state], ['chasing', 'chasing']);
    assert.equal(s.caught, true);
    let stop = -1;
    const took = hunt(s, her, stars, 40, () => {
      assert.equal(s.caught, false);
      for (const m of [s.clerk, s.manager]) assert.ok(m.state !== 'chasing' && m.state !== 'scolding', `the ${m.role} is still ${m.state}`);
      if (s.manager.state === 'working') stop = L.patrol.findIndex(p => distance(p, s.manager) < 0.2);
      return s.clerk.state === 'post' && stop >= 0;
    });
    assert.equal(s.clerk.state, 'post', `the clerk is ${s.clerk.state} after ${took} s`);
    assert.equal(distance(s.clerk, post), 0);
    assert.equal(s.staffed(0), true);
    assert.ok(stop >= 0, `the manager is ${s.manager.state} at ${s.manager.x}, ${s.manager.z} after ${took} s`);
    const visited = new Set<number>(); let office = false;
    for (let t = 0; t < 240; t += 0.05) {
      hunt(s, her, stars, 0.05);
      if (s.manager.state === 'working') L.patrol.forEach((p, i) => { if (distance(p, s.manager) < 0.2) visited.add(i); });
      office ||= s.manager.state === 'backroom';
    }
    assert.equal(visited.size, L.patrol.length);
    assert.equal(office, true);
  });

test('the manager sees her from the shop floor within 12 m, and not from the back room', () => {
  const s = staff(), m = s.manager;
  assert.equal(m.state, 'backroom');
  assert.equal(s.sees(L.office), false);
  assert.equal(s.sees(L.timeClock), false);
  hunt(s, null, 0, 60, () => m.state === 'working');
  assert.equal(m.state, 'working');
  assert.equal(s.sees({ x: m.x - 5, z: m.z }), true);
  assert.equal(s.sees({ x: m.x - 11.9, z: m.z }), true);
  assert.equal(s.sees({ x: m.x - 12.1, z: m.z }), false);
});

test('stalling keeps both where they are for that long, and lets her go', () => {
  const s = staff(), her = { x: 1.9, z: 2.2 };
  hunt(s, her, 5, 30, () => s.caught);
  assert.equal(s.caught, true);
  hunt(s, COFFEE, 5, 1);
  const before = [s.clerk, s.manager].map(m => ({ ...m, speed: 0 }));
  assert.ok(s.clerk.speed > 0 && s.manager.speed > 0, 'both are running');
  s.stall(3);
  assert.equal(s.caught, false);
  for (let i = 0; i < 58; i++) {
    hunt(s, COFFEE, 5, 0.05);
    assert.deepEqual([s.clerk, s.manager], before);
  }
  assert.equal(s.caught, false);
  hunt(s, COFFEE, 5, 0.5);
  for (const [i, m] of [s.clerk, s.manager].entries()) assert.ok(m.speed > 0 && distance(m, before[i]) > 0.5, `the ${m.role} runs again`);
});

test('she is let go when the stars drop below three', () => {
  const s = staff();
  hunt(s, MAGAZINES, 3, 30, () => s.caught);
  assert.equal(s.caught, true);
  hunt(s, MAGAZINES, 3, 1);
  assert.equal(s.caught, true);
  s.pursue(MAGAZINES, 2);
  assert.equal(s.caught, false);
  hunt(s, MAGAZINES, 2, 5);
  assert.equal(s.caught, false);
  assert.equal(s.manager.state, 'scolding');
});

test('a till she tends is staffed', () => {
  const s = staff();
  assert.equal(s.staffed(1), false);
  s.tend(1, true);
  assert.equal(s.staffed(1), true);
  assert.equal(s.staffed(0), true);
  s.tend(1, false);
  assert.equal(s.staffed(1), false);
  hunt(s, MAGAZINES, 5, 1);
  assert.equal(s.staffed(0), false);
  s.tend(0, true);
  assert.equal(s.staffed(0), true);
});

test('chasers plan their way at most every half second', () => {
  const nav = new FlakyNav(L), s = new StoreStaff(L, nav, seededRandom(5)), { her, run } = runner(s);
  const planned = new Map<Point, number[]>([[s.clerk, []], [s.manager, []]]);
  for (let t = 0, asked = 0; t < 12; t += 0.05) {
    run(0.05);
    hunt(s, her, 5, 0.05);
    for (const { who } of nav.asked.slice(asked)) planned.get(who)!.push(t);
    asked = nav.asked.length;
  }
  for (const [who, times] of planned) {
    const role = who === s.clerk ? 'clerk' : 'manager';
    assert.ok(times.length >= 20, `the ${role} planned ${times.length} times`);
    times.forEach((t, i) => { if (i) assert.ok(t - times[i - 1] > 0.45, `the ${role} planned at ${times[i - 1]} s and again at ${t} s`); });
  }

  hunt(s, her, 0, 1);
  const before = nav.asked.length;
  hunt(s, her, 5, 0.05);
  assert.deepEqual(nav.asked.slice(before).map(a => a.who), [s.clerk, s.manager], 'both plan at once when the chase is on again');
});

test('a chaser who finds no way keeps the one he had', () => {
  const nav = new FlakyNav(L), s = new StoreStaff(L, nav, seededRandom(5)), m = s.manager;
  hunt(s, COFFEE, 3, 2);
  nav.lost = true;
  const from = { x: m.x, z: m.z };
  hunt(s, COFFEE, 3, 3);
  assert.equal(m.state, 'chasing');
  assert.ok(distance(m, from) > 8, `he ran ${distance(m, from)} m on`);
  hunt(s, COFFEE, 3, 30, () => s.caught);
  assert.equal(s.caught, true);
  nav.lost = false;
});

/** Two stacks of crates with a gap between them that she fits into, where no way of the staff leads. */
const NOOK: Fixture[] = [{ kind: 'crates', x: 1.6, z: 3.3, w: 0.4, d: 1.0, h: 1 }, { kind: 'crates', x: 2.7, z: 3.3, w: 0.4, d: 1.0, h: 1 }];
const IN_NOOK = { x: 2.15, z: 3.3 };

test('when she stands where no way leads, a chaser comes to the nearest place that one does', () => {
  const nook: StoreLayout = { ...L, fixtures: [...L.fixtures, ...NOOK] };
  const nav = new StoreNav(nook), her = IN_NOOK;
  assert.ok(canStandIn(nook, her));
  assert.equal(nav.path(nook.staffDoor, her), null);
  for (const stars of [2, 3]) {
    const s = new StoreStaff(nook, nav, seededRandom(5));
    const took = hunt(s, her, stars, 30, () => (stars < 3 ? s.manager.state === 'scolding' : s.caught), nook);
    assert.ok(took < 30 && distance(s.manager, her) <= (stars < 3 ? 1.3 : 0.9), `with ${stars} stars he is ${distance(s.manager, her)} m from her after ${took} s`);
  }
});

test('a chaser who finds no way back stops chasing all the same, and goes back once there is a way', () => {
  const nook: StoreLayout = { ...L, fixtures: [...L.fixtures, ...NOOK] };
  const nav = new FlakyNav(nook), s = new StoreStaff(nook, nav, seededRandom(5)), m = s.manager;
  hunt(s, IN_NOOK, 3, 30, () => s.caught && m.speed === 0, nook);
  hunt(s, IN_NOOK, 3, 1, () => false, nook);
  assert.ok(s.caught && m.state === 'chasing' && distance(m, IN_NOOK) > 0.7, 'he stands at the end of his way');
  nav.lost = true;
  hunt(s, null, 0, 1, () => false, nook);
  assert.equal(m.state, 'walking');
  assert.equal(m.speed, 0);
  nav.lost = false;
  hunt(s, null, 0, 40, () => m.state === 'working', nook);
  assert.ok(nook.patrol.some(p => distance(p, m) === 0), `he is ${m.state} at ${m.x}, ${m.z}`);
});

test('a pursuit of nobody, or with no stars, changes nothing', () => {
  const plain = staff(), told = staff();
  for (let t = 0; t < 240; t += 0.05) {
    const waiting = t % 60 < 20 ? 1 : 0;
    plain.update(0.05, waiting);
    told.pursue(t % 2 < 1 ? null : MAGAZINES, t % 2 < 1 ? 4 : 0);
    told.update(0.05, waiting);
    assert.deepEqual([told.clerk, told.manager], [plain.clerk, plain.manager]);
    assert.equal(told.caught, false);
  }
});
