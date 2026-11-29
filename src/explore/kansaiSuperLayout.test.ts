import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { distance, type Point } from '../engine/worldCoords';
import { buildEntrances, cameraReach, InteriorScene } from './interiors';
import { KANSAI_SUPER_LAYOUT } from './kansaiSuperLayout';
import { buildRoom } from './storeFixtures';
import { beside, BODY, canStandIn, fixtureRect, validateLayout, type Fixture, type FixtureKind, type Rect } from './storeLayout';
import { StoreNav } from './storeNav';

const layout = KANSAI_SUPER_LAYOUT;
const nav = new StoreNav(layout);
const customerSpots: Point[] = [...layout.browse, ...layout.queue, ...layout.registers.map(r => r.customer)];
const PITCH = 0.19, CAMERA_DISTANCE = 3.0, TIME_LIMIT = 50, RUNS = 5;

function all(kind: FixtureKind): Fixture[] {
  return layout.fixtures.filter(f => f.kind === kind);
}

function inside(rect: Rect, p: Point): boolean {
  return p.x > rect.minX && p.x < rect.maxX && p.z > rect.minZ && p.z < rect.maxZ;
}

/** How far `p` is from the edge of `f`; 0 inside it. */
function away(f: Fixture, p: Point): number {
  const r = fixtureRect(f);
  return Math.hypot(Math.max(r.minX - p.x, 0, p.x - r.maxX), Math.max(r.minZ - p.z, 0, p.z - r.maxZ));
}

/** The back room: east of the partition with the staff door and north of the one the deli stands against. */
function inBackRoom(p: Point): boolean {
  return p.x > 6.8 && p.z < -4.6;
}

/** The quickest of a few runs, in milliseconds, so that a busy machine does not count against the layout. */
function quickest(run: () => void): number {
  let best = Infinity;
  for (let i = 0; i < RUNS; i++) {
    const from = performance.now();
    run();
    best = Math.min(best, performance.now() - from);
  }
  return best;
}

test('the Kansai Super layout is valid and everything can be walked to', () =>
  assert.deepEqual(validateLayout(layout, (a, b) => nav.reachable(a, b)), []));

test('it is the big room of a supermarket in red and yellow', () => {
  assert.equal(layout.id, 'kansai-super');
  assert.equal(layout.brand, 'kansai');
  assert.deepEqual([layout.width, layout.depth, layout.height], [26, 18, 3.6]);
  assert.equal(layout.palette.accent, '#c82828');
  assert.equal(layout.palette.secondary, '#eab308');
  assert.equal(layout.maxCustomers, 14);
});

test('it has what a supermarket has', () => {
  const least: [FixtureKind, number][] = [
    ['cartBay', 1], ['baskets', 1], ['produce', 6], ['fishCase', 3], ['meatCase', 3], ['deliCase', 3], ['openChiller', 6],
    ['drinkCooler', 4], ['beerCooler', 1], ['iceCream', 3], ['baggingTable', 3], ['wall', 1], ['timeClock', 1],
  ];
  for (const [kind, count] of least) assert.ok(all(kind).length >= count, `${all(kind).length} ${kind}`);
  assert.equal(all('gondola').length, 5);
  assert.equal(all('checkoutLane').length, 4);
  for (const g of all('gondola')) assert.ok(Math.max(g.w, g.d) >= 6, `a gondola only ${Math.max(g.w, g.d)} m long`);
});

test('fish and meat line the back wall, trolleys and baskets wait by the door and fruit comes first', () => {
  const { door, depth } = layout;
  for (const f of [...all('fishCase'), ...all('meatCase')]) {
    assert.equal(f.face, '+z');
    assert.ok(fixtureRect(f).minZ <= -depth / 2 + 0.1, `a ${f.kind} stands ${fixtureRect(f).minZ + depth / 2} m off the back wall`);
  }
  for (const f of [...all('cartBay'), ...all('baskets')]) assert.ok(away(f, door) < 4, `the ${f.kind} is ${away(f, door)} m from the door`);
  const nearest = (kind: FixtureKind) => Math.min(...all(kind).map(f => away(f, door)));
  const others: FixtureKind[] = ['fishCase', 'meatCase', 'deliCase', 'openChiller', 'gondola', 'drinkCooler', 'beerCooler', 'iceCream'];
  for (const kind of others) assert.ok(nearest('produce') < nearest(kind), `${kind} is nearer the door than the fruit and vegetables`);
  assert.ok(nearest('produce') < 4.5, `the first fruit is ${nearest('produce')} m from the door`);
});

test('the four lanes stand in a row near the way out, each with its own till, customer and cashier', () => {
  const { door, registers } = layout, lanes = all('checkoutLane');
  assert.equal(registers.length, 4);
  for (const lane of lanes) {
    assert.equal(lane.face, '-x');
    assert.equal(lane.z, lanes[0].z);
    assert.ok(lane.d > lane.w, 'customers walk along a lane towards the door wall');
    assert.ok(lane.z > 0 && away(lane, door) < 16, `a lane is ${away(lane, door)} m from the door`);
  }
  registers.forEach(({ customer, staff }, i) => {
    const lane = lanes.find(f => away(f, customer) < 0.6);
    assert.ok(lane, `registers[${i}].customer stands at no lane`);
    const rect = fixtureRect(lane);
    assert.ok(customer.x < rect.minX && customer.z > rect.minZ && customer.z < rect.maxZ, `registers[${i}].customer is not on the customer side`);
    assert.ok(staff.x > rect.maxX && staff.z > rect.minZ && staff.z < rect.maxZ && away(lane, staff) < 0.6, `registers[${i}].staff is not behind the lane`);
    assert.ok(Math.sin(customer.heading) > 0.9 && Math.sin(staff.heading) < -0.9, `registers[${i}] do not face each other over the lane`);
    assert.equal(registers.filter(r => away(lane, r.customer) < 0.6).length, 1, 'two registers share a lane');
  });
  const xs = lanes.map(f => fixtureRect(f)).sort((a, b) => a.minX - b.minX);
  for (let i = 1; i < xs.length; i++) assert.ok(xs[i].minX - xs[i - 1].maxX >= 1.2, `${xs[i].minX - xs[i - 1].maxX} m between two lanes`);
  for (const table of all('baggingTable')) assert.ok(fixtureRect(table).minZ > fixtureRect(lanes[0]).maxZ + 1.2, 'a bagging table crowds the lanes');
});

test('there are places to look at goods all over the shop, each in front of something', () => {
  const { browse, maxCustomers } = layout;
  assert.ok(browse.length >= 30 && browse.length >= 2 * maxCustomers, `${browse.length} browse places`);
  const sections: FixtureKind[] = ['produce', 'fishCase', 'meatCase', 'deliCase', 'openChiller', 'gondola', 'drinkCooler', 'beerCooler', 'iceCream'];
  for (const kind of sections) assert.ok(browse.some(p => all(kind).some(f => away(f, p) < 0.7)), `nobody looks at the ${kind}`);
  for (const kind of ['produce', 'fishCase', 'meatCase', 'deliCase', 'gondola'] as const) {
    for (const f of all(kind)) assert.ok(browse.some(p => away(f, p) < 0.7), `nobody looks at the ${kind} at ${f.x}, ${f.z}`);
  }
  const solids = layout.fixtures.filter(f => f.solid !== false);
  browse.forEach((p, i) => {
    const ahead = { x: p.x + Math.sin(p.heading) * 0.8, z: p.z - Math.cos(p.heading) * 0.8 };
    assert.ok(solids.some(f => f.kind !== 'wall' && inside(fixtureRect(f), ahead)), `browse[${i}] looks at nothing`);
  });
});

test('customers cannot be sent into the back room, where the staff clock in', () => {
  assert.ok(customerSpots.every(p => !inBackRoom(p)));
  assert.ok(!inBackRoom(layout.door) && !inBackRoom(layout.staffDoor));
  assert.ok(inBackRoom(layout.timeClock) && inBackRoom(layout.office));
  assert.ok([...layout.patrol, ...layout.restock, ...layout.registers.map(r => r.staff)].every(p => !inBackRoom(p)));
});

test('the queue feeds the lanes and leaves the cross aisle, the door and the lanes free', () => {
  const { queue, door, registers } = layout, lanes = all('checkoutLane').map(fixtureRect);
  const shelvesEnd = Math.max(...all('gondola').map(f => fixtureRect(f).maxZ)), lanesStart = Math.min(...lanes.map(r => r.minZ));
  assert.ok(queue.length >= 5, `${queue.length} queue slots`);
  for (const [i, slot] of queue.entries()) {
    assert.ok(slot.z - BODY - shelvesEnd >= 1.8, `queue[${i}] leaves ${slot.z - BODY - shelvesEnd} m of the cross aisle`);
    assert.ok(slot.z + BODY <= lanesStart, `queue[${i}] stands between the lanes`);
    assert.ok(distance(slot, door) > 4, `queue[${i}] is ${distance(slot, door)} m from the door`);
    if (i) assert.ok(distance(slot, queue[i - 1]) <= 1, `queue[${i}] is ${distance(slot, queue[i - 1])} m behind the one before`);
  }
  assert.ok(distance(queue[0], registers[0].customer) < 3, `the head of the queue is ${distance(queue[0], registers[0].customer)} m from the first till`);
  for (const [i, { customer }] of registers.entries()) {
    const way = nav.path(queue[0], customer);
    assert.ok(way, `no way from the head of the queue to registers[${i}]`);
  }
});

test('shoppers go through a lane only to pay, and leave it by the end nearer the door', () => {
  const { door, browse, queue, registers } = layout, lanes = all('checkoutLane'), spots: Point[] = [door, ...browse, ...queue];
  const west = Math.min(...lanes.map(f => f.x)), east = Math.max(...lanes.map(f => f.x)), row = lanes[0].z;
  const between = (from: Point, to: Point) => {
    let at = from;
    for (const next of nav.path(from, to) ?? []) {
      const x = at.x + (next.x - at.x) * (row - at.z) / (next.z - at.z);
      if ((at.z - row) * (next.z - row) < 0 && x > west && x < east) return true;
      at = next;
    }
    return false;
  };
  for (const [i, from] of spots.entries()) {
    for (const to of spots.slice(i + 1)) assert.ok(!between(from, to), `the way from ${from.x}, ${from.z} to ${to.x}, ${to.z} cuts through the lanes`);
  }
  for (const [i, { customer }] of registers.entries()) {
    const way = nav.path(customer, door);
    assert.ok(way && way.every(p => p.z >= customer.z), `the way out from registers[${i}] turns back into the shop`);
  }
});

test('the aisles between the shelves are wide enough', () => {
  const shelves = all('gondola').map(fixtureRect).sort((a, b) => a.minX - b.minX);
  for (let i = 1; i < shelves.length; i++) {
    assert.ok(shelves[i].minX - shelves[i - 1].maxX >= 1.2, `${shelves[i].minX - shelves[i - 1].maxX} m between two shelves`);
  }
  for (const p of customerSpots) assert.ok(canStandIn(layout, p, 0.4), `no room to turn at ${p.x}, ${p.z}`);
});

test('the signs are plain Japanese words that name every section', () => {
  const texts = layout.signs.map(s => s.text);
  for (const word of ['野菜', '鮮魚', '精肉', 'お惣菜', 'レジ', 'ドリンク', '20歳未満']) assert.ok(texts.some(t => t.includes(word)), word);
  for (const text of texts) assert.doesNotMatch(text, /関西|スーパー|kansai|super|[A-Za-z]{4,}/i);
  assert.ok(layout.signs.filter(s => Math.abs(s.x) < 12.9 && Math.abs(s.z) < 8.9 && s.y > 2.2).length >= 5, 'category boards hang over the aisles');
  for (const s of layout.signs) assert.ok(s.y + s.height / 2 < layout.height - 0.2 && s.y - s.height / 2 > 0.5, `${s.text} hangs at ${s.y}`);
});

test('the room is drawn within the triangle budget', () => {
  const triangles = buildRoom(layout).getAttribute('position').count / 3;
  assert.ok(triangles < 90000, `${triangles} triangles`);
});

test('the camera has room behind someone who has just walked in', () => {
  const work = buildEntrances().find(e => e.id === 'familymart-work')!;
  const room = new InteriorScene(new THREE.Scene()).enter({ ...work, id: 'room-kansaiSuper', name: layout.id, layout });
  const { heading } = layout.door;
  const behind = { x: -Math.sin(heading) * Math.cos(PITCH), y: Math.sin(PITCH), z: Math.cos(heading) * Math.cos(PITCH) };
  assert.deepEqual(room.spawn, beside(layout, layout.door, 0.8));
  assert.ok(distance(room.spawn, layout.door) > 0.7, 'she comes in on top of the customers');
  for (const from of [layout.door, room.spawn]) {
    const { reach } = cameraReach(room, { x: from.x, y: 1.32, z: from.z }, behind, CAMERA_DISTANCE);
    assert.ok(reach >= 0.8, `the camera is ${reach} m behind ${from.x}, ${from.z}`);
  }
});

// Review Focus 2
test('the big room is quick to find a way through', () => {
  const { door, browse } = layout;
  const farthest = browse.reduce((far, p) => (distance(p, door) > distance(far, door) ? p : far));
  const building = quickest(() => new StoreNav(layout));
  let way: Point[] | null = null;
  const finding = quickest(() => { way = nav.path(door, farthest); });
  assert.ok(way, 'no way to the farthest shelf');
  assert.ok(distance(farthest, door) > 20, `the farthest shelf is only ${distance(farthest, door)} m away`);
  assert.ok(building < TIME_LIMIT, `building the grid took ${building} ms`);
  assert.ok(finding < TIME_LIMIT, `the way to the farthest shelf took ${finding} ms`);
});
