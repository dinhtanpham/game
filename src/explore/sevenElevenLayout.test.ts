import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { distance, type Point } from '../engine/worldCoords';
import { buildEntrances, cameraReach, canStandInside, InteriorScene } from './interiors';
import { SEVEN_ELEVEN_LAYOUT } from './sevenElevenLayout';
import { buildRoom } from './storeFixtures';
import { BODY, fixtureRect, validateLayout, type Fixture, type Rect } from './storeLayout';
import { StoreNav } from './storeNav';

const nav = new StoreNav(SEVEN_ELEVEN_LAYOUT);
const { fixtures, signs, door, browse, queue, registers, width, depth } = SEVEN_ELEVEN_LAYOUT;
const of = (kind: Fixture['kind']) => fixtures.filter(f => f.kind === kind);
const counter = fixtureRect(of('counter')[0]), partition = of('wall').find(w => w.d > 2)!;
const customers = [door, ...browse, ...queue, ...registers.map(r => r.customer)];
const till = registers[0].customer, waiting = [till, ...queue];

/** Behind the partition of the back room, or on the clerk's side of the counter. */
function inStaffArea(p: Point): boolean {
  return p.x < partition.x || p.x > counter.minX;
}

/** How far apart two footprints are along x, where they stand side by side. */
function gap(a: Rect, b: Rect): number {
  return Math.max(a.minX, b.minX) - Math.min(a.maxX, b.maxX);
}

test('the 7-Eleven layout is valid and everything can be walked to', () =>
  assert.deepEqual(validateLayout(SEVEN_ELEVEN_LAYOUT, (a, b) => nav.reachable(a, b)), []));

test('it is the narrow room of the plan, with the three colours round its walls', () => {
  const { id, brand, height, palette, maxCustomers, patrol, restock } = SEVEN_ELEVEN_LAYOUT;
  assert.deepEqual({ id, brand, width, depth, height, maxCustomers }, { id: 'seven-eleven', brand: 'seven', width: 11, depth: 6, height: 3, maxCustomers: 5 });
  assert.deepEqual([palette.accent, palette.secondary, palette.stripe], ['#e85d22', '#15803d', '#c8202a']);
  assert.ok(browse.length >= 2 * maxCustomers, `${browse.length} browse places`);
  assert.equal(queue.length, 3);
  assert.ok(patrol.length >= 3 && restock.length >= 2);
});

test('it has what a 7-Eleven has', () => {
  for (const kind of ['hotCase', 'coffee', 'beerCooler', 'iceCream', 'atm', 'copier', 'magazines', 'bins', 'tobacco', 'posterWall', 'timeClock'] as const)
    assert.ok(of(kind).length >= 1, kind);
  assert.equal(of('register').length, 1); assert.equal(registers.length, 1);
  assert.equal(of('gondola').length, 2);
  assert.equal(of('openChiller').length, 3); assert.equal(of('drinkCooler').length, 3);
  assert.ok(of('posterWall').every(f => f.solid === false && f.y !== undefined && f.face));
  assert.equal(of('steamer').length, 0);
  assert.ok(fixtureRect(of('magazines')[0]).maxZ > depth / 2 - 0.01 && of('magazines')[0].face === '-z', 'the magazines are not at the window');
});

test('the counter runs along a short wall with one till, a large pot of oden and a hot case on it and the coffee beside it', () => {
  const top = of('counter')[0].h, pots = of('oden').map(fixtureRect), register = of('register')[0];
  assert.ok(counter.maxZ - counter.minZ > 3 && counter.maxX - counter.minX < 1 && counter.minX > width / 2 - 2.2);
  for (const f of [...of('oden'), ...of('hotCase'), register]) {
    const r = fixtureRect(f);
    assert.ok(f.solid === false && f.y === top && f.face === '-x', `${f.kind} does not sit on the counter`);
    assert.ok(r.minX >= counter.minX && r.maxX <= counter.maxX && r.minZ >= counter.minZ && r.maxZ <= counter.maxZ, `${f.kind} hangs over the counter`);
  }
  const pot = { min: Math.min(...pots.map(r => r.minZ)), max: Math.max(...pots.map(r => r.maxZ)) };
  assert.ok(pot.max - pot.min >= 1, `the pot of oden is ${pot.max - pot.min} m long`);
  assert.ok(Math.abs(pot.max - pot.min - pots.reduce((sum, r) => sum + r.maxZ - r.minZ, 0)) < 1e-9, 'the pans of the pot do not stand edge to edge');
  assert.ok(Math.min(Math.abs(pot.min - register.z), Math.abs(pot.max - register.z)) < 0.5, 'the oden is not by the till');
  assert.ok(Math.abs(till.z - register.z) < 1e-9 && Math.abs(registers[0].staff.z - register.z) < 1e-9);
  assert.ok(till.x < counter.minX && registers[0].staff.x > counter.maxX);
  const coffee = fixtureRect(of('coffee')[0]);
  assert.ok(Math.abs(coffee.minX - counter.minX) < 1e-9 && Math.min(Math.abs(coffee.maxZ - counter.minZ), Math.abs(coffee.minZ - counter.maxZ)) < 0.1, 'the coffee is not by the counter');
  assert.ok(signs.some(s => s.text.includes('おでん')) && signs.some(s => s.text.includes('レジ')) && signs.some(s => s.text.includes('20歳')));
});

test('no sign names a chain', () => {
  for (const { text } of signs) assert.doesNotMatch(text, /7|seven|eleven|セブン|イレブン|ナナ|family|ファミ|lawson|ローソン/i);
});

test('customers cannot be sent into the back room or behind the counter', () => {
  const { staffDoor, timeClock, office } = SEVEN_ELEVEN_LAYOUT;
  assert.ok(customers.every(p => !inStaffArea(p)));
  assert.ok(inStaffArea(timeClock) && inStaffArea(office) && inStaffArea(registers[0].staff) && !inStaffArea(staffDoor));
  assert.ok(of('crates').length >= 1 && of('crates').every(inStaffArea) && of('timeClock').every(inStaffArea));
  const shut = new StoreNav({ ...SEVEN_ELEVEN_LAYOUT, fixtures: [...fixtures, { kind: 'wall', x: partition.x, z: staffDoor.z, w: partition.w, d: 1.2, h: 3 }] });
  assert.equal(shut.reachable(staffDoor, office), false, 'there is another way into the back room than the staff door');
});

test('the aisles are tight but wide enough to pass', () => {
  const shelves = [...of('gondola'), ...of('iceCream')].map(fixtureRect);
  const rows = [of('gondola')[0], of('gondola')[1]].map(fixtureRect).sort((a, b) => a.minX - b.minX);
  const coolers = of('drinkCooler').map(fixtureRect), back = [...of('openChiller'), ...of('beerCooler')].map(fixtureRect);
  const front = [...of('magazines'), ...of('atm')].map(fixtureRect);
  const aisles = [
    Math.min(...coolers.map(c => gap(c, rows[0]))), gap(rows[0], rows[1]),
    Math.min(...shelves.map(s => s.minZ)) - Math.max(...back.map(b => b.maxZ)),
    Math.min(...front.map(f => f.minZ)) - Math.max(...shelves.map(s => s.maxZ)),
  ];
  for (const clear of aisles) assert.ok(clear >= 1.2 - 1e-9 && clear <= 1.45, `an aisle is ${clear} m wide`);
});

test('a full queue blocks neither the door nor an aisle', () => {
  const row = Math.max(...[...of('gondola'), ...of('iceCream')].map(f => fixtureRect(f).maxX));
  const back = Math.max(...[...of('beerCooler'), ...of('openChiller')].map(f => fixtureRect(f).maxZ));
  for (const p of waiting) {
    assert.ok(distance(p, door) > 2, `someone waits ${distance(p, door)} m from the door`);
    assert.ok(p.x - BODY - row >= 1.2, `${p.x - BODY - row} m is left to pass someone who waits`);
    assert.ok(p.z - BODY - back >= 1, `${p.z - BODY - back} m is left to get by to the coffee machine`);
  }
  const people = waiting.map((p): Fixture => ({ kind: 'crates', x: p.x, z: p.z, w: 2 * BODY, d: 2 * BODY, h: 1.6 }));
  const crowded = new StoreNav({ ...SEVEN_ELEVEN_LAYOUT, fixtures: [...fixtures, ...people] });
  for (const p of [...browse, registers[0].staff, ...SEVEN_ELEVEN_LAYOUT.restock]) {
    assert.ok(crowded.reachable(p === registers[0].staff ? SEVEN_ELEVEN_LAYOUT.staffDoor : door, p), `the queue cuts off ${p.x}, ${p.z}`);
  }
});

test('the room is cheap to draw', () => {
  const triangles = buildRoom(SEVEN_ELEVEN_LAYOUT).getAttribute('position').count / 3;
  assert.ok(triangles > 10000 && triangles < 90000, `${triangles} triangles`);
});

test('she walks in beside the door with the camera behind her, and shops by the till out of the queue', () => {
  const work = buildEntrances().find(e => e.id === 'familymart-work')!;
  const room = new InteriorScene(new THREE.Scene()).enter({ ...work, id: 'room-sevenEleven', name: SEVEN_ELEVEN_LAYOUT.id, layout: SEVEN_ELEVEN_LAYOUT });
  const pitch = 0.19, behind = { x: -Math.sin(door.heading) * Math.cos(pitch), y: Math.sin(pitch), z: Math.cos(door.heading) * Math.cos(pitch) };
  assert.equal(door.heading, 0);
  for (const from of [door, room.spawn]) {
    const { reach } = cameraReach(room, { x: from.x, y: 1.32, z: from.z }, behind, 3);
    assert.ok(reach >= 0.8, `the camera is ${reach} m behind her at ${from.x}, ${from.z}`);
  }
  assert.ok(canStandInside(room, room.spawn) && distance(room.spawn, door) >= 0.7);
  const aisle = of('gondola').map(fixtureRect).sort((a, b) => a.minX - b.minX);
  assert.ok(room.spawn.x > aisle[0].maxX + BODY && room.spawn.x < aisle[1].minX - BODY, 'she does not look down the middle aisle as she comes in');
  const shop = room.spots.find(s => s.id === 'shop')!.point;
  assert.ok(waiting.every(p => distance(p, shop) >= 1) && browse.every(p => distance(p, shop) >= 0.7), 'she shops where somebody else stands');
});
