import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distance, nearestOnLine, toWorld } from '../engine/worldCoords';
import { insidePolygon, StreetMap } from '../engine/streetMap';
import * as THREE from 'three';
import { gossipCorner, graves, homeFootprint, homePoint, homeRack, homeSpawn } from './home';
import { Navigation } from './navigation';
import { STORE, storeFootprint, storeSpawn } from './store';
import { district, parseDistrict, pavement, roadClass, WalkableDistrict } from './district';
import { groundsPoint, planters } from './apartmentLayout';
import { KANSAI_SUPER, OWADA_STATION, SEVEN_ELEVEN } from './owadaDistrict';
import { hasSurveySign, overlapsShopFront, shops } from './shops';
import { stretches } from './route';
import { FENCE_HEIGHT, viaductFence, viaductFootpath, viaductObstacles } from './viaductLayout';
import { BOLLARD_INSET, BOLLARD_SPANS, CHAIN_GAP, plazaEdge, SHOP_WALL, stationObstacles, stationParking, VENDING, VENDING_HEIGHT } from './stationLayout';
import { nearbyStreet, VISIT_RADIUS } from './visitStreet';
import { SHOP_PANEL_OFFSET } from './shopFronts';
import { pavedHalfWidth, StreetClearance } from './streetClearance';

const kadoma = JSON.parse(readFileSync(new URL('../../public/data/kadoma.geojson', import.meta.url), 'utf8'));
const snapshot = parseDistrict(kadoma);
const pavedSpace = new StreetClearance(snapshot.roads);

test('the mapped building footprints leave the carriageways and sidewalks clear', () => {
  assert.ok(snapshot.buildings.length > 6800);
  for (const { rings: [outline], variant } of snapshot.buildings) {
    assert.ok(!pavedSpace.overlaps(outline), `building ${variant} is in the paved corridor`);
  }
  assert.ok(!pavedSpace.overlaps(storeFootprint()));
});

test('a street crossing a building splits the footprint, with its enclosed courtyard intact', () => {
  const box = (x: number, z: number, width: number, depth: number) => [
    { x, z }, { x: x + width, z }, { x: x + width, z: z + depth }, { x, z: z + depth },
  ];
  const road = { line: [{ x: -10, z: 0 }, { x: 10, z: 0 }], width: 5, kind: 'residential', name: '', bridge: false };
  const clearance = new StreetClearance([road]);
  const outline = box(-4, -8, 8, 15), courtyard = box(-1, -7, 2, 2);
  const onSidewalk = box(-1, road.width / 2 + 0.02, 2, 0.2);
  const beyondKerb = box(-1, pavedHalfWidth(road) + 0.1, 2, 0.2);
  assert.ok(clearance.overlaps(onSidewalk));
  assert.ok(!clearance.overlaps(beyondKerb));
  const parts = clearance.fit({ rings: [outline, courtyard], height: 6, variant: 1 });
  assert.equal(parts.length, 2);
  const court = parts.find(part => part.rings.length === 2)!;
  assert.ok(court && insidePolygon({ x: 0, z: -6 }, court.rings[1]));
});

test('a clear sidewalk end between samples takes priority over crossing the road', () => {
  const click = { x: 3.08, z: 2.72 };
  const ends = [{ x: 0, z: 0 }, { x: 3.3, z: 0 }];
  const clear = (p: typeof click) => p.x >= 3.24 || p.z < 0;
  for (const line of [ends, [...ends].reverse()]) {
    const road = { line, name: '', kind: 'residential', width: 5, bridge: false };
    const sidewalk = nearbyStreet(click, [road], clear);
    assert.ok(sidewalk && sidewalk.z > 0 && distance(click, sidewalk) < 0.3);
  }
});

test('the Moriguchi–Kadoma sidewalk fits between the traffic lane and the shop wall', () => {
  const click = toWorld([135.6010405, 34.7425209]);
  const walkable = new WalkableDistrict(snapshot);
  const road = snapshot.roads.find(r => r.name === '守口門真線' && nearestOnLine(click, r.line).distance < 0.1)!;
  const lane = new StreetMap([{ line: road.line, halfWidth: road.width / 2 }], [], VISIT_RADIUS);
  const clear = (p: typeof click) => walkable.canStand(p, VISIT_RADIUS) && !lane.onStreet(p);
  const sidewalk = nearbyStreet(click, [road], clear);
  assert.ok(sidewalk && clear(sidewalk) && distance(click, sidewalk) < 5);
});

test('surveyed shop entrances are reachable and the storefronts share their mapped wall', () => {
  const walkable = new WalkableDistrict(snapshot);
  const nav = new Navigation(new THREE.Scene(), stretches(snapshot.roads, p => walkable.inside(p, 0.3)), p => walkable.canStand(p, 0.3));
  for (const shop of shops) {
    assert.ok(walkable.canStand(shop.point, 0.4), shop.name);
    nav.go(homeSpawn, shop.point);
    assert.deepEqual(nav.route.at(-1), shop.point, shop.name);
    if (!shop.front) continue;
    const [x, z, degrees, width] = shop.front;
    const yaw = degrees * Math.PI / 180;
    const at = (along: number, out: number) => ({
      x: x + along * Math.cos(yaw) + out * Math.sin(yaw),
      z: z - along * Math.sin(yaw) + out * Math.cos(yaw),
    });
    for (const along of [-width * .45, 0, width * .45]) {
      const wall = at(along, 0);
      assert.ok(walkable.blockedByWall(wall, .12) && overlapsShopFront(wall, 0), shop.name);
    }
    const half = width / 2;
    assert.ok(!pavedSpace.overlaps([at(-half, 0), at(half, 0), at(half, SHOP_PANEL_OFFSET), at(-half, SHOP_PANEL_OFFSET)]), shop.name);
    assert.ok(hasSurveySign(shop.name, shop.pin), shop.name);
  }
});

test('the game starts on the lane outside her house, facing the front door', () => {
  const walkable = new WalkableDistrict(snapshot);
  assert.ok(walkable.canStand(walkable.spawn, 1));
  assert.ok(homeFootprint(snapshot), 'her house is a mapped building');
  const shared = snapshot.roads.filter(road => road.sharedLane);
  assert.equal(shared.length, 1);
  assert.equal(pavement(shared[0]), 0);
  const narrowTrack = snapshot.roads.find(road => road.kind === 'track' && road.width < 3)!;
  assert.ok(pavement(narrowTrack) > 0);
  assert.ok(!pavedSpace.overlaps([homePoint(-2.25, 0), homePoint(2.25, 0), homePoint(2.25, 0.062), homePoint(-2.25, 0.062)]));
  const along = (d: number) => ({
    x: walkable.spawn.x + Math.sin(walkable.facing) * d,
    z: walkable.spawn.z - Math.cos(walkable.facing) * d,
  });
  assert.ok(insidePolygon(along(3), homeFootprint(snapshot)!));
  for (let d = -2.2; d <= 1.2; d += 0.2) assert.ok(walkable.canStand(along(d), 0.4), `blocked at ${d} m`);
  for (const spot of [homeRack.point, gossipCorner]) assert.ok(walkable.canStand(spot, 0.3));
  assert.ok(!walkable.canStand(STORE.center) && walkable.canStand(storeSpawn, 1));
});

test('the graveyard across the lane is solid and stays off the streets', () => {
  const walkable = new WalkableDistrict(snapshot), stones = graves(snapshot);
  assert.ok(stones.length > 40, `${stones.length} headstones`);
  for (const stone of stones) {
    assert.ok(!walkable.canStand(stone));
    assert.ok(Math.hypot(stone.x - gossipCorner.x, stone.z - gossipCorner.z) > 1.6);
  }
});

test('apartment planters sit off the road and the garden entrances stay open', () => {
  const walkable = new WalkableDistrict(snapshot);
  for (const { point } of planters) {
    assert.ok(snapshot.roads.every(({ line, width }) => nearestOnLine(point, line).distance > width / 2 + 0.31));
    assert.ok(!walkable.canStand(point));
  }
  for (const entry of [groundsPoint(-25, 47.7), groundsPoint(43.3, -15.2), groundsPoint(58.7, -16.9)]) {
    assert.ok(walkable.canStand(entry));
  }
  assert.ok(!walkable.canStand(groundsPoint(7.6, 0)));
});

test('walking respects building walls, footprint holes and the mapped boundary', () => {
  const rectangle = (x: number, z: number, width: number) => [
    { x, z }, { x: x + width, z }, { x: x + width, z: z + width }, { x, z: z + width },
  ];
  const walkable = new WalkableDistrict({
    ...snapshot,
    buildings: [{ rings: [rectangle(0, 0, 8), rectangle(2, 2, 4)], height: 5, variant: 0 }],
  });
  assert.ok(!walkable.canStand({ x: 1, z: 3 }));
  assert.ok(!walkable.canStand({ x: -0.18, z: 3 }));
  assert.ok(walkable.canStand({ x: -0.5, z: 3 }));
  assert.ok(walkable.canStand({ x: 3, z: 3 }));
  assert.ok(!walkable.canStand({ x: district.bounds[0].x - 0.01, z: 0 }));
  assert.ok(!walkable.blockedByWall({ x: 1, z: 3 }, 0.3, 5.1));
});

test('Moriguchi Kadoma Line crosses the canal while nearby open water stays blocked', () => {
  const walkable = new WalkableDistrict(snapshot);
  const bridge = snapshot.roads.find(road => road.bridge && road.name === '守口門真線')!;
  assert.ok(bridge);
  const [a, b] = bridge.line;
  for (let i = 0; i <= 50; i++) {
    const t = i / 50;
    assert.ok(walkable.canStand({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }));
  }
  const canal = toWorld([135.5981098, 34.7424021]);
  assert.ok(!walkable.canStand(canal));
});

test('Ōwada corridor landmarks stay solid while surrounding streets and rotary lanes stay open', () => {
  const walkable = new WalkableDistrict(snapshot);
  assert.ok(walkable.inside(KANSAI_SUPER) && walkable.inside(OWADA_STATION));
  assert.ok(walkable.canStand(KANSAI_SUPER, 0.4), 'KANSAI_SUPER destination should be standable');
  assert.ok(walkable.canStand(OWADA_STATION, 0.4), 'OWADA_STATION destination should be standable');
  const nav = new Navigation(new THREE.Scene(), snapshot.roads, p => walkable.canStand(p, 0.35));
  nav.go(homeSpawn, KANSAI_SUPER, 'Kansai Super');
  assert.deepEqual(nav.route.at(-1), KANSAI_SUPER, 'Navigation should route all the way to the Kansai Super entrance');
  assert.ok(!walkable.canStand(SEVEN_ELEVEN.center));
  assert.ok(!walkable.canStand({ x: 358, z: 113 }));
  // Road outside 7-Eleven, rotary loop, and walkway in front of Sugi Pharmacy / FamilyMart stay open.
  for (const spot of [
    { x: 5.3, z: 181.6 },
    { x: 368.5, z: 103.5 },
    { x: 372.7, z: 112.0 },
    { x: 359.5, z: 94.5 },
    { x: 165.0, z: 162.0 },
  ]) {
    assert.ok(walkable.canStand(spot, 0.35), `blocked at (${spot.x}, ${spot.z})`);
  }
});

test('station-front furniture is solid, and the coin-park cars stand clear of streets, footways and buildings', () => {
  const walkable = new WalkableDistrict(snapshot);
  const drivable = snapshot.roads.filter(road => roadClass(road) !== 'path');
  const streets = new StreetMap(drivable.map(road => ({ line: road.line, halfWidth: road.width / 2 })), [], 0);
  // Vehicles keep within a quarter of the road width of the centre line, plus half a truck.
  const swept = new StreetMap(drivable.map(road => ({ line: road.line, halfWidth: road.width / 4 + 1 })), [], 0);
  for (const { rings: [ring] } of stationObstacles()) {
    const centre = { x: (ring[0].x + ring[2].x) / 2, z: (ring[0].z + ring[2].z) / 2 };
    assert.ok(!walkable.canStand(centre, 0.3));
    for (const corner of ring) assert.ok(!swept.onStreet(corner), `furniture in a lane at (${corner.x}, ${corner.z})`);
  }
  // Chains between the plaza bollards are solid; the one open span and both ends of the row are the ways through.
  for (let span = 1; span <= BOLLARD_SPANS; span++) {
    const middle = plazaEdge((span - 0.5) / BOLLARD_SPANS, BOLLARD_INSET);
    assert.equal(walkable.canStand(middle, 0.3), span === CHAIN_GAP, `chain span ${span}`);
  }
  for (const t of [-0.04, 1.03]) assert.ok(walkable.canStand(plazaEdge(t, BOLLARD_INSET), 0.3));
  // The camera traces walls at its own height, so a machine taller than her must still count up there.
  assert.ok(walkable.blockedByWall(VENDING[0], 0.25, VENDING_HEIGHT - 0.1));
  for (const { point } of stationParking) {
    assert.ok(walkable.canStand(point, 1), `car inside a wall at (${point.x}, ${point.z})`);
    assert.ok(!streets.onStreet(point), `car on a street at (${point.x}, ${point.z})`);
  }
  // The walk past both shop doors, the crossing to the bookshop and the path beside the bicycle rack stay open.
  for (const spot of [{ x: 360.6, z: 93 }, { x: 374.2, z: 92.6 }, { x: 381.5, z: 91.5 }, { x: 344.5, z: 98 }, { x: 382.6, z: 102 }, { x: 335, z: 95 }]) {
    assert.ok(walkable.canStand(spot, 0.4), `blocked at (${spot.x}, ${spot.z})`);
  }
});

test('the Ōwada FamilyMart and pharmacy facade follows the building behind the kerb', () => {
  const { a, b } = SHOP_WALL;
  const length = distance(a, b);
  const front = (p: typeof a) => ({ x: p.x - (b.z - a.z) * 0.025 / length, z: p.z + (b.x - a.x) * 0.025 / length });
  assert.ok(!pavedSpace.overlaps([a, b, front(b), front(a)]));
  const walkable = new WalkableDistrict(snapshot);
  for (const t of [0.1, 0.5, 0.9]) assert.ok(walkable.blockedByWall({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, 0.03));
});

test('the viaduct fence is solid but leaves every street beneath the tracks and the footpath beside them open', () => {
  const walkable = new WalkableDistrict(snapshot), bays = viaductFence(snapshot);
  const drivable = snapshot.roads.filter(road => roadClass(road) !== 'path');
  const streets = new StreetMap(drivable.map(road => ({ line: road.line, halfWidth: road.width / 2 })), [], 0);
  assert.ok(bays.filter(bay => bay.storage).length > 30 && bays.filter(bay => bay.side === 'south').length > 60);
  const obstacles = viaductObstacles(snapshot);
  assert.equal(obstacles.length, bays.length);
  for (const { rings: [wall] } of obstacles) assert.ok(!pavedSpace.overlaps(wall), 'fence on pavement');
  for (const { a, b } of bays) {
    const middle = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    assert.ok(!walkable.canStand(middle, 0.3), `fence passable at (${middle.x}, ${middle.z})`);
    assert.ok(walkable.blockedByWall(middle, 0.25, FENCE_HEIGHT - 0.2));
    for (const post of [a, middle, b]) assert.ok(!streets.onStreet(post), `fence on a street at (${post.x}, ${post.z})`);
  }
  const path = viaductFootpath(snapshot);
  assert.ok(path.length > 45);
  for (const step of path) assert.ok(walkable.canStand(step, 0.4), `footpath blocked at (${step.x}, ${step.z})`);
  // Streets that pass under the tracks, and the junction beside the shop, can still be walked.
  for (const road of drivable) {
    for (let i = 1; i < road.line.length; i++) {
      const a = road.line[i - 1], b = road.line[i];
      for (let s = 0; s <= 1; s += 0.25) {
        const spot = { x: a.x + (b.x - a.x) * s, z: a.z + (b.z - a.z) * s };
        if (bays.some(bay => distance(bay.a, spot) < 12)) assert.ok(!walkable.blockedByWall(spot, 0.3), `street walled off at (${spot.x}, ${spot.z})`);
      }
    }
  }
});
