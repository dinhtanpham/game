import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { distance, type Point } from '../engine/worldCoords';
import { FAMILYMART_FURUKAWA } from './familyMartLayout';
import { FAMILYMART_OWADA } from './familyMartOwadaLayout';
import { buildEntrances, cameraReach, canStandInside, InteriorScene } from './interiors';
import { buildRoom } from './storeFixtures';
import { fixtureRect, validateLayout, type Fixture } from './storeLayout';
import { StoreNav } from './storeNav';

const nav = new StoreNav(FAMILYMART_OWADA);
const { fixtures, signs, door, browse, queue, registers, staffDoor, timeClock, office, width, depth } = FAMILYMART_OWADA;
const of = (kind: Fixture['kind'], layout = FAMILYMART_OWADA) => layout.fixtures.filter(f => f.kind === kind);
const counter = of('counter')[0], counterRect = fixtureRect(counter);
const customers = [door, ...browse, ...queue, ...registers.map(r => r.customer)];

/** Behind the line of the counter and the partition, east of the wall that closes the nook off. */
function inStaffArea(p: Point): boolean {
  const side = of('wall').find(w => w.d > w.w)!;
  return p.x > side.x && p.z < counterRect.maxZ;
}

test('the station FamilyMart layout is valid and everything can be walked to', () =>
  assert.deepEqual(validateLayout(FAMILYMART_OWADA, (a, b) => nav.reachable(a, b)), []));

test('it is the room of the plan, about half the floor of the roadside shop and in the same colours', () => {
  const { id, brand, height, maxCustomers, patrol, restock } = FAMILYMART_OWADA;
  assert.deepEqual({ id, brand, width, depth, height, maxCustomers }, { id: 'familymart-owada', brand: 'familymart', width: 11.5, depth: 8, height: 3.2, maxCustomers: 7 });
  assert.deepEqual(FAMILYMART_OWADA.palette, FAMILYMART_FURUKAWA.palette);
  assert.ok(width * depth < 0.55 * FAMILYMART_FURUKAWA.width * FAMILYMART_FURUKAWA.depth);
  assert.ok(browse.length >= 2 * maxCustomers, `${browse.length} browse places`);
  assert.ok(queue.length >= 3);
  assert.ok(patrol.length >= 3 && restock.length >= 2);
});

test('it has what a station FamilyMart has, and nothing to linger at', () => {
  for (const kind of ['hotCase', 'coffee', 'beerCooler', 'atm', 'tobacco', 'bins', 'timeClock'] as const) assert.equal(of(kind).length, 1, kind);
  assert.equal(of('register').length, 2); assert.equal(registers.length, 2);
  assert.equal(of('openChiller').length, 5); assert.equal(of('drinkCooler').length, 4);
  assert.equal(of('gondola').length, 2);
  for (const kind of ['magazines', 'copier', 'iceCream'] as const) assert.equal(of(kind).length, 0, kind);
  const longest = Math.max(...of('gondola', FAMILYMART_FURUKAWA).map(f => Math.max(f.w, f.d)));
  for (const shelf of of('gondola')) assert.ok(Math.max(shelf.w, shelf.d) <= 0.6 * longest, 'a shelf is not short');
});

test('the wall of food to take away starts right by the door', () => {
  const chillers = of('openChiller').map(fixtureRect).sort((a, b) => b.maxZ - a.maxZ);
  assert.ok(of('openChiller').every(f => f.face === '-x' && f.h > 1.7));
  assert.ok(chillers.every(r => Math.abs(r.maxX - width / 2) < 0.05), 'a chiller is off the east wall');
  assert.ok(chillers[0].maxZ > depth / 2 - 0.2, 'the run does not start at the front wall');
  chillers.slice(1).forEach((r, i) => assert.ok(Math.abs(r.maxZ - chillers[i].minZ) < 1e-9, `a gap after chiller ${i}`));
  assert.ok(chillers[0].maxZ - chillers[4].minZ >= 5.5, 'the run is short');
  assert.ok(chillers[0].minX - door.x < 3 && chillers[0].minX - door.x > 1.5, `the run is ${chillers[0].minX - door.x} m east of the door`);
  assert.ok(browse.filter(p => p.x > door.x && distance(p, { x: chillers[0].minX, z: p.z }) < 1).length >= 4, 'few places to stand at the chillers');
});

test('the counter is on the back wall, not on the west wall as at Furukawacho, with two tills side by side', () => {
  assert.equal(of('counter', FAMILYMART_FURUKAWA)[0].face, '+x');
  assert.equal(counter.face, '+z');
  assert.ok(counter.w > counter.d && counterRect.maxZ < -depth / 4, 'the counter is not along the back');
  const tills = of('register'), [first, second] = registers;
  for (const till of tills) {
    assert.ok(till.solid === false && till.y === counter.h && till.face === '+z');
    assert.ok(till.x > counterRect.minX && till.x < counterRect.maxX && till.z > counterRect.minZ && till.z < counterRect.maxZ, 'a till is off the counter');
  }
  assert.ok(Math.abs(tills[0].x - tills[1].x) <= 2 && tills[0].z === tills[1].z, 'the tills are not side by side');
  registers.forEach((r, i) => {
    assert.ok(tills.some(till => till.x === r.customer.x && till.x === r.staff.x), `nobody stands at till ${i}`);
    assert.ok(r.customer.z > counterRect.maxZ && r.customer.z < counterRect.maxZ + 0.7 && r.customer.heading === 0);
    assert.ok(r.staff.z < counterRect.minZ && Math.abs(r.staff.heading) === Math.PI);
  });
  assert.ok(distance(queue[0], first.customer) < distance(queue[0], second.customer), 'the till that is staffed is the far one');
  const hot = of('hotCase')[0];
  assert.ok(hot.solid === false && hot.y === counter.h && hot.x > counterRect.minX && hot.x < counterRect.maxX);
  const tobacco = of('tobacco')[0];
  assert.ok(tobacco.solid === false && tobacco.z < counterRect.minZ && tobacco.x > counterRect.minX && tobacco.x < counterRect.maxX);
});

test('the staff nook is behind a wall and customers cannot be sent into it', () => {
  assert.ok(of('wall').length >= 2);
  assert.ok(customers.every(p => !inStaffArea(p)));
  assert.ok(inStaffArea(office) && inStaffArea(timeClock) && registers.every(r => inStaffArea(r.staff)) && !inStaffArea(staffDoor));
  const partition = of('wall').find(w => w.w > w.d)!, hidden = fixtureRect(partition);
  assert.ok(office.x > hidden.minX && office.x < hidden.maxX && timeClock.x > hidden.minX && timeClock.x < hidden.maxX, 'the nook is not behind the wall');
  const clock = of('timeClock')[0];
  assert.ok(clock.solid === false && distance(clock, timeClock) < 1);
  const gap = counterRect.minX - hidden.maxX;
  assert.ok(gap >= 0.9 && gap <= 1.2, `the way in is ${gap} m wide`);
  const closed = { ...FAMILYMART_OWADA, fixtures: [...fixtures, { kind: 'wall' as const, x: hidden.maxX + gap / 2, z: partition.z, w: gap, d: partition.d, h: 3.2 }] };
  const shut = new StoreNav(closed);
  assert.equal(shut.reachable(staffDoor, office), false, 'there is another way in than the staff door');
  assert.ok(customers.every(p => shut.reachable(door, p)), 'a customer has to go through the staff door');
});

test('the aisles are wide enough and the queue keeps out of the way', () => {
  for (const gondola of of('gondola')) {
    const shelf = fixtureRect(gondola);
    for (const other of fixtures.filter(f => f !== gondola && f.solid !== false).map(fixtureRect)) {
      const apartX = Math.max(other.minX - shelf.maxX, shelf.minX - other.maxX), apartZ = Math.max(other.minZ - shelf.maxZ, shelf.minZ - other.maxZ);
      assert.ok(Math.max(apartX, apartZ) >= 1.2 - 1e-9, `an aisle of ${Math.max(apartX, apartZ)} m`);
    }
  }
  assert.ok(queue.every(p => distance(p, door) > 1.8), 'the queue stands at the door');
  assert.ok(queue.every(p => Math.abs(p.x - door.x) > 1), 'the queue stands in the way of whoever walks in');
  assert.ok(queue.every(p => browse.every(b => distance(p, b) >= 0.8)), 'the queue stands on a browsing place');
  assert.ok(queue.every(p => distance(p, staffDoor) >= 1), 'the queue stands in the staff door');
  queue.slice(1).forEach((p, i) => assert.ok(distance(p, queue[i]) <= 0.9, `queue slot ${i + 1} is far from the one before`));
  const tall = fixtures.filter(f => f.solid !== false && (f.y ?? 0) + f.h > 1.7).map(fixtureRect);
  assert.ok(tall.every(r => r.maxZ < door.z || r.minX > door.x + 1 || r.maxX < door.x - 1), 'something tall stands behind the door pose');
});

test('the signs are where the goods are, with the band of the chain behind the counter', () => {
  for (const text of ['20歳以上', '20歳未満', 'ドリンク', 'お弁当', 'ファミチキ', 'たばこ', 'ATM']) assert.ok(signs.some(s => s.text.includes(text)), text);
  assert.equal(signs.filter(s => s.text.includes('20歳以上')).length, 2);
  const band = signs.find(s => s.text === 'FamilyMart')!, tobacco = of('tobacco')[0];
  assert.deepEqual(band, { ...FAMILYMART_FURUKAWA.signs.find(s => s.text === 'FamilyMart')!, x: band.x, z: band.z, width: band.width, face: '+z' });
  assert.ok(band.z < -depth / 2 + 0.1 && band.y - band.height / 2 >= tobacco.y! + tobacco.h, 'the band is not on the back wall over the tobacco');
  assert.ok(band.x - band.width / 2 >= counterRect.minX && band.x + band.width / 2 <= counterRect.maxX, 'the band is not behind the counter');
  const alcohol = signs.find(s => s.text.includes('20歳未満'))!, beer = fixtureRect(of('beerCooler')[0]);
  assert.ok(alcohol.x > beer.minX && alcohol.x < beer.maxX && Math.abs(alcohol.z - beer.maxZ) < 0.1);
  for (const s of signs) {
    assert.ok(Math.abs(s.x) <= width / 2 && Math.abs(s.z) <= depth / 2 && s.y + s.height / 2 < FAMILYMART_OWADA.height, s.text);
  }
});

test('the room is drawn within its walls and within the budget', () => {
  const g = buildRoom(FAMILYMART_OWADA); g.computeBoundingBox();
  const triangles = g.getAttribute('position').count / 3, { min, max } = g.boundingBox!;
  assert.ok(triangles < 90000, `${triangles} triangles`);
  assert.ok(max.x <= 6.05 && min.x >= -6.05 && max.z <= 4.3 && min.z >= -4.3 && max.y <= 3.5, 'something is drawn outside the room');
});

test('she walks in beside the door with the camera behind her, and shops beside the first till', () => {
  const work = buildEntrances().find(e => e.id === 'familymart-work')!;
  const room = new InteriorScene(new THREE.Scene()).enter({ ...work, id: 'room-familyMartOwada', layout: FAMILYMART_OWADA });
  const pitch = 0.19, behind = { x: -Math.sin(door.heading) * Math.cos(pitch), y: Math.sin(pitch), z: Math.cos(door.heading) * Math.cos(pitch) };
  for (const at of [door, room.spawn]) {
    const { reach } = cameraReach(room, { x: at.x, y: 1.32, z: at.z }, behind, 3.0);
    assert.ok(reach >= 0.8, `the camera is ${reach} m behind (${at.x}, ${at.z})`);
  }
  const till = room.spots.find(s => s.id === 'shop')!.point;
  assert.ok(canStandInside(room, room.spawn) && distance(room.spawn, door) >= 0.7);
  assert.ok(browse.every(p => distance(p, room.spawn) >= 0.8), 'she walks in onto a browsing place');
  assert.ok(canStandInside(room, till) && distance(till, registers[0].customer) >= 1);
  assert.ok([...browse, ...queue, ...registers.map(r => r.customer)].every(p => distance(p, till) >= 0.7), 'her place at the till is in the way');
});
