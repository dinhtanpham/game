import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { distance } from '../engine/worldCoords';
import { buildEntrances, cameraReach, canStandInside, InteriorScene } from './interiors';
import { buildRoom } from './storeFixtures';
import { fixtureRect, validateLayout, type Fixture } from './storeLayout';
import { StoreNav } from './storeNav';
import { SUGI_LAYOUT } from './sugiLayout';

const nav = new StoreNav(SUGI_LAYOUT);
const { fixtures, signs, door, browse, queue, registers } = SUGI_LAYOUT;
const of = (kind: Fixture['kind']) => fixtures.filter(f => f.kind === kind);
const pharmacy = of('pharmacyCounter')[0];
const customers = [door, ...browse, ...queue, ...registers.map(r => r.customer)];

/** Behind the partition that the dispensing counter stands in, east of the wall that closes it off. */
function inStaffArea(p: { x: number; z: number }): boolean {
  const side = of('wall').find(w => w.d > w.w)!;
  return p.x > side.x && p.z < pharmacy.z;
}

test('the drugstore layout is valid and everything can be walked to', () =>
  assert.deepEqual(validateLayout(SUGI_LAYOUT, (a, b) => nav.reachable(a, b)), []));

test('it is the room of the plan', () => {
  const { id, brand, width, depth, height, palette, maxCustomers } = SUGI_LAYOUT;
  assert.deepEqual({ id, brand, width, depth, height, maxCustomers }, { id: 'sugi-pharmacy', brand: 'sugi', width: 14.5, depth: 10, height: 3.2, maxCustomers: 7 });
  assert.equal(palette.accent, '#1d4ed8'); assert.equal(palette.secondary, '#dc2626');
  assert.ok(browse.length >= 2 * maxCustomers, `${browse.length} browse places`);
  assert.ok(queue.length >= 3);
  assert.ok(SUGI_LAYOUT.patrol.length >= 3 && SUGI_LAYOUT.restock.length >= 2);
});

test('it has what a drugstore has', () => {
  assert.ok(of('cosmetics').length >= 3, 'cosmetics');
  assert.equal(of('pharmacyCounter').length, 1);
  assert.equal(of('medicineShelf').filter(inStaffArea).length, 2, 'medicine shelves behind the dispensing counter');
  assert.ok(of('medicineShelf').filter(f => !inStaffArea(f)).length >= 4, 'medicine shelves on the floor');
  assert.equal(of('gondola').length, 3);
  assert.ok(of('openChiller').length >= 2, 'openChiller'); assert.ok(of('drinkCooler').length >= 2, 'drinkCooler');
  assert.ok(of('posterWall').length >= 2, 'posterWall');
  assert.ok(of('posterWall').every(f => f.solid === false && f.y !== undefined && f.face));
  assert.equal(of('register').length, 2); assert.equal(registers.length, 2);
  assert.ok(of('bins').length >= 1, 'bins');
  for (const kind of ['beerCooler', 'tobacco', 'oden', 'hotCase', 'magazines'] as const) assert.equal(of(kind).length, 0, kind);
});

test('cosmetics are the first thing in front of the door', () => {
  const near = of('cosmetics').filter(f => distance(f, door) < 4.5);
  assert.ok(near.length >= 2, `${near.length} cosmetics counters within 4.5 m of the door`);
  assert.ok(near.some(f => f.face === '+z' && f.z < door.z && Math.abs(f.x - door.x) < 2), 'none faces whoever walks in');
});

test('the dispensing counter is at the back under a 薬 board, with the pharmacist and the medicine behind it', () => {
  const rect = fixtureRect(pharmacy), { office, timeClock, staffDoor } = SUGI_LAYOUT;
  assert.equal(pharmacy.face, '+z');
  assert.ok(pharmacy.z < -SUGI_LAYOUT.depth / 4, 'the counter is not at the back');
  const board = signs.find(s => s.text.includes('薬') && s.face === '+z' && s.x > rect.minX && s.x < rect.maxX && Math.abs(s.z - rect.maxZ) < 0.1);
  assert.ok(board, 'no 薬 on the board of the counter');
  assert.ok(board.y > pharmacy.h - 0.3 && board.y < pharmacy.h && board.height <= 0.3);
  assert.ok(inStaffArea(office) && inStaffArea(timeClock) && !inStaffArea(staffDoor));
  assert.ok(office.x > rect.minX && office.x < rect.maxX && office.z < rect.minZ, 'the pharmacist is not behind the counter');
  assert.ok(Math.abs(Math.abs(office.heading) - Math.PI) < 1e-9, 'the pharmacist does not face the customers');
  for (const shelf of of('medicineShelf').filter(inStaffArea)) {
    assert.equal(shelf.face, '+z');
    assert.ok(shelf.z < office.z && fixtureRect(shelf).maxX > rect.minX && fixtureRect(shelf).minX < rect.maxX);
  }
});

test('customers cannot be sent to the pharmacist\'s side', () => {
  assert.ok(customers.every(p => !inStaffArea(p)));
  const closed = { ...SUGI_LAYOUT, fixtures: [...fixtures, { kind: 'wall' as const, x: SUGI_LAYOUT.staffDoor.x, z: pharmacy.z, w: 1.6, d: 0.2, h: 3.2 }] };
  const shut = new StoreNav(closed);
  assert.equal(shut.reachable(SUGI_LAYOUT.staffDoor, SUGI_LAYOUT.office), false, 'there is another way in than the staff door');
  assert.ok(customers.every(p => shut.reachable(door, p)), 'a customer has to go through the staff door');
});

test('the aisles are wide enough and the queue keeps out of the way', () => {
  const shelves = of('gondola').map(fixtureRect).sort((a, b) => a.minX - b.minX);
  shelves.slice(1).forEach((shelf, i) => assert.ok(shelf.minX - shelves[i].maxX >= 1.2 - 1e-9, `aisle ${i}`));
  assert.ok(queue.every(p => distance(p, door) > 3), 'the queue stands at the door');
  assert.ok(queue.every(p => browse.every(b => distance(p, b) >= 0.8)), 'the queue stands on a browsing place');
  const tall = fixtures.filter(f => f.solid !== false && (f.y ?? 0) + f.h > 1.7).map(fixtureRect);
  assert.ok(tall.every(r => r.maxZ < door.z || r.minX > door.x + 1 || r.maxX < door.x - 1), 'something tall stands behind the door pose');
});

test('signs are generic words and name no chain', () => {
  assert.ok(signs.length >= 8);
  for (const { text } of signs) assert.doesNotMatch(text, /スギ|すぎ|杉|sugi|[A-Za-z]{4,}/i, text);
  for (const text of ['薬', '化粧品', 'レジ', '日用品', 'ドリンク']) assert.ok(signs.some(s => s.text.includes(text)), text);
  for (const s of signs) {
    assert.ok(Math.abs(s.x) <= SUGI_LAYOUT.width / 2 && Math.abs(s.z) <= SUGI_LAYOUT.depth / 2 && s.y + s.height / 2 < SUGI_LAYOUT.height, s.text);
  }
});

test('the room is drawn within its walls and within the budget', () => {
  const g = buildRoom(SUGI_LAYOUT); g.computeBoundingBox();
  const triangles = g.getAttribute('position').count / 3, { min, max } = g.boundingBox!;
  assert.ok(triangles < 90000, `${triangles} triangles`);
  assert.ok(max.x <= 7.5 && min.x >= -7.5 && max.z <= 5.3 && min.z >= -5.3 && max.y <= 3.5, 'something is drawn outside the room');
});

test('she walks in beside the door with the camera behind her, and shops beside the first till', () => {
  const work = buildEntrances().find(e => e.id === 'familymart-work')!;
  const room = new InteriorScene(new THREE.Scene()).enter({ ...work, id: 'room-sugi', layout: SUGI_LAYOUT });
  const pitch = 0.19, behind = { x: -Math.sin(door.heading) * Math.cos(pitch), y: Math.sin(pitch), z: Math.cos(door.heading) * Math.cos(pitch) };
  for (const at of [door, room.spawn]) {
    const { reach } = cameraReach(room, { x: at.x, y: 1.32, z: at.z }, behind, 3.0);
    assert.ok(reach >= 0.8, `the camera is ${reach} m behind (${at.x}, ${at.z})`);
  }
  const till = room.spots.find(s => s.id === 'shop')!.point;
  assert.ok(canStandInside(room, room.spawn) && distance(room.spawn, door) >= 0.7);
  assert.ok(canStandInside(room, till) && distance(till, registers[0].customer) >= 1);
  assert.ok([...queue, ...registers.map(r => r.customer)].every(p => distance(p, till) >= 0.7), 'her place at the till is in the way');
});
