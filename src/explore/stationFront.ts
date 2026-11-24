import * as THREE from 'three';
import { insidePolygon } from '../engine/streetMap';
import { distance, type Point } from '../engine/worldCoords';
import type { DistrictData } from './district';
import shops from './shops.json';
import { Solid } from './solid';
import { BIKE_PARK_WALL, BOLLARD_INSET, BOLLARD_SPANS, CHAIN_GAP, CORNER_PLANTER, plazaEdge, RACK, SHOP_SPLIT, SHOP_WALL, VENDING, VENDING_HEIGHT, WALL_BIKES } from './stationLayout';
import cells from './stationFrontAtlas.json';
import { leafTexture, photo, seededRandom, Surface } from './surfaces';

type Vec = [number, number, number];
type Cell = keyof typeof cells;
const white = new THREE.Color(0xffffff);
const rad = (degrees: number) => degrees * Math.PI / 180;

/** A wall seen from outside: 'at' runs left to right along it, up, and out towards the viewer. */
function wall(a: Point, b: Point, towards: Point) {
  const length = distance(a, b);
  let tx = (b.x - a.x) / length, tz = (b.z - a.z) / length;
  let nx = -tz, nz = tx, from = a;
  if ((towards.x - a.x) * nx + (towards.z - a.z) * nz < 0) { nx = -nx; nz = -nz; }
  // Left to right for someone facing the wall.
  if (tx * nz - tz * nx < 0) { from = b; tx = -tx; tz = -tz; }
  return {
    length, yaw: Math.atan2(nx, nz),
    at: (along: number, y: number, out: number): Vec => [from.x + tx * along + nx * out, y, from.z + tz * along + nz * out],
  };
}

/**
 * The block in front of Keihan Ōwada Station as it stood in November 2025: FamilyMart Ōwada Ekimae, Sugi Pharmacy and
 * its brick prescription counter, the coin parks, bicycle racks and paved plaza, and the grey flats over Kōriyama Books.
 * Everything is drawn from one baked atlas so the lettering does not depend on fonts installed on the player's device.
 */
export function addStationFront(scene: THREE.Scene, data: DistrictData) {
  const solid = new Solid(), signs = new Surface(), ground = new Surface();
  const random = seededRandom(60225);
  const leaves: { matrix: THREE.Matrix4; color: THREE.Color }[] = [];
  const dummy = new THREE.Object3D();

  /** A flat picture facing 'yaw', centred on 'at'. */
  function board(name: Cell, at: Vec, yaw: number, width: number, height: number) {
    const [u0, v0, u1, v1] = cells[name];
    const tx = Math.cos(yaw) * width / 2, tz = -Math.sin(yaw) * width / 2, [x, y, z] = at;
    signs.quad([x - tx, y - height / 2, z - tz], [x + tx, y - height / 2, z + tz], [x + tx, y + height / 2, z + tz],
      [x - tx, y + height / 2, z - tz], white, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
  }
  /** Repeats pictures side by side along a wall between two heights. */
  function clad(face: ReturnType<typeof wall>, from: number, to: number, y0: number, y1: number, tile: number, pick: (i: number) => Cell, out = 0.018) {
    const count = Math.max(1, Math.round((to - from) / tile)), step = (to - from) / count;
    for (let i = 0; i < count; i++) {
      const [u0, v0, u1, v1] = cells[pick(i)];
      signs.quad(face.at(from + i * step, y0, out), face.at(from + (i + 1) * step, y0, out), face.at(from + (i + 1) * step, y1, out),
        face.at(from + i * step, y1, out), white, [[u0 + .001, v0 + .001], [u1 - .001, v0 + .001], [u1 - .001, v1 - .001], [u0 + .001, v1 - .001]]);
    }
  }
  const building = (p: Point) => data.buildings.find(b => insidePolygon(p, b.rings[0]));
  function faces(p: Point) {
    const ring = building(p)?.rings[0] ?? [];
    const centre = { x: ring.reduce((s, q) => s + q.x, 0) / (ring.length || 1), z: ring.reduce((s, q) => s + q.z, 0) / (ring.length || 1) };
    return ring.map((a, i) => {
      const b = ring[(i + 1) % ring.length], mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
      const length = distance(a, b) || 1, nx = -(b.z - a.z) / length, nz = (b.x - a.x) / length;
      const sign = (mid.x - centre.x) * nx + (mid.z - centre.z) * nz < 0 ? -1 : 1;
      return { mid, length, face: wall(a, b, { x: mid.x + nx * sign * 4, z: mid.z + nz * sign * 4 }) };
    }).filter(f => f.length > 1.2);
  }
  function pole(p: Point, height: number, color = '#8a8f92', radius = 0.045) {
    solid.rod([p.x, 0, p.z], [p.x, height, p.z], radius, color, 6);
  }
  function bike(p: Point, heading: number, color: string) {
    const c = Math.cos(heading), s = Math.sin(heading);
    const q = (along: number, y: number): Vec => [p.x + s * along, y, p.z + c * along];
    for (const along of [-0.52, 0.52]) {
      solid.add(new THREE.TorusGeometry(0.31, 0.022, 4, 12), '#22262a',
        new THREE.Matrix4().makeRotationY(heading + Math.PI / 2).setPosition(...q(along, 0.33)));
    }
    solid.rod(q(-0.52, 0.33), q(-0.12, 0.84), 0.02, color, 4);
    solid.rod(q(-0.12, 0.84), q(0.4, 0.62), 0.02, color, 4);
    solid.rod(q(0.4, 0.62), q(0.52, 0.33), 0.02, color, 4);
    solid.rod(q(0.4, 0.62), q(0.36, 1.02), 0.018, '#b9bdc0', 4);
    solid.box([0.2, 0.05, 0.12], q(-0.14, 0.88), '#2a2624', [0, heading, 0]);
    solid.box([0.3, 0.2, 0.26], q(0.62, 0.86), '#b9b7ad', [0, heading, 0]);
  }
  function tree(p: Point, height: number, color: THREE.Color | null) {
    solid.rod([p.x, 0, p.z], [p.x, height * 0.62, p.z], 0.09, '#5b4638', 6);
    if (!color) {
      for (let i = 0; i < 5; i++) {
        const a = i * 1.26;
        solid.rod([p.x, height * (0.42 + i * 0.04), p.z], [p.x + Math.cos(a) * 1.1, height * 0.95, p.z + Math.sin(a) * 1.1], 0.03, '#5b4638', 4);
      }
      return;
    }
    for (let i = 0; i < 7; i++) {
      dummy.position.set(p.x + (random() - .5) * 1.1, height * (0.62 + random() * 0.3), p.z + (random() - .5) * 1.1);
      dummy.rotation.set((random() - .5) * 0.5, random() * Math.PI, 0, 'YXZ');
      dummy.scale.set(2.5 + random() * 0.9, 2.1 + random() * 0.7, 1);
      dummy.updateMatrix();
      leaves.push({ matrix: dummy.matrix.clone(), color: color.clone().multiplyScalar(0.85 + random() * 0.3) });
    }
  }
  function shrub(p: Point) {
    for (let i = 0; i < 3; i++) {
      dummy.position.set(p.x, 0.75, p.z);
      dummy.rotation.set(0, i * Math.PI / 3 + random(), 0);
      dummy.scale.set(1.5, 0.95, 1);
      dummy.updateMatrix();
      leaves.push({ matrix: dummy.matrix.clone(), color: new THREE.Color().setHSL(0.24 + random() * 0.05, 0.3, 0.7 + random() * 0.2) });
    }
  }
  const brick = new THREE.Color('#b9968a'), tactile = new THREE.Color('#d7b23a'), tarmac = new THREE.Color('#4f5052');
  const paint = new THREE.Color('#e8e6dc'), orange = new THREE.Color('#e0782c');

  // 1. Sugi Pharmacy (west) and FamilyMart Ōwada Ekimae (east) share the single-storey building on the street.
  const shop = wall(SHOP_WALL.a, SHOP_WALL.b, SHOP_WALL.outside);
  const split = SHOP_SPLIT, top = 3.7;
  clad(shop, 0.15, split, 0.04, 2.6, 2.56, i => i === 3 ? 'sugiDoor' : 'sugiWindow');
  clad(shop, split, shop.length - 0.1, 0.04, 2.6, 2.36, () => 'fmWindow');
  solid.box([split, 1.15, 0.3], shop.at(split / 2, 3.15, -0.148), '#f4f3ec', [0, shop.yaw, 0]);
  board('sugiFascia', shop.at(5, 3.15, 0.025), shop.yaw, 9.6, 1.1);
  solid.box([3.7, 2.5, 0.7], shop.at(11.2, 4.05, -0.335), '#d3202c', [0, shop.yaw, 0]);
  board('sugiKusuri', shop.at(11.2, 4.05, 0.025), shop.yaw, 3.6, 2.4);
  solid.box([2.9, 2.1, 0.2], shop.at(14.0, 3.85, -0.085), '#fbfbf6', [0, shop.yaw, 0]);
  board('sugiDrug', shop.at(14.0, 3.85, 0.025), shop.yaw, 2.8, 2.0);
  solid.box([shop.length - split, 1.15, 0.3], shop.at((split + shop.length) / 2, 3.15, -0.148), '#f4f3ec', [0, shop.yaw, 0]);
  clad(shop, split, shop.length, 2.6, top, 0.8, () => 'fmBand');
  board('fmLogo', shop.at(21.6, 3.15, 0.025), shop.yaw, 5.3, 1.0);
  for (const f of faces({ x: 366, z: 85 })) {
    if (f.mid.x < 377.5 || f.mid.z > 89.2) continue;
    clad(f.face, 0, f.length, 2.6, top, 0.8, () => 'fmBand', 0.07);
    // The door is on the cut corner facing the station.
    clad(f.face, 0.1, f.length - 0.1, 0.04, 2.6, 2.4, () => f.length < 4 ? 'fmDoor' : 'fmWindow');
    if (f.length > 5) board('fmLogo', f.face.at(f.length / 2, 3.15, 0.1), f.face.yaw, 5, 1.0);
  }
  // Roof pylon over the corner, a red postbox, recycling bins and banners at the door.
  const corner = shop.at(shop.length - 1.2, 0, -1.3);
  for (const [dx, dz] of [[-0.5, -0.5], [0.5, 0.5]]) solid.rod([corner[0] + dx, 3, corner[2] + dz], [corner[0], 5.6, corner[2]], 0.05, '#c9ccc8', 5);
  solid.box([1.5, 1.5, 1.5], [corner[0], 6.3, corner[2]], '#f4f4f0', [0, shop.yaw, 0]);
  for (const turn of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const yaw = shop.yaw + turn;
    board('fmPylon', [corner[0] + Math.sin(yaw) * 0.76, 6.3, corner[2] + Math.cos(yaw) * 0.76], yaw, 1.5, 1.5);
  }
  const post = shop.at(shop.length - 0.35, 0, 0.23);
  pole({ x: post[0], z: post[2] }, 0.85, '#b8241f', 0.07);
  solid.box([0.5, 0.62, 0.42], [post[0], 1.15, post[2]], '#c9241f', [0, shop.yaw, 0]);
  board('post', shop.at(shop.length - 0.35, 1.15, 0.45), shop.yaw, 0.46, 0.46);
  for (let i = 0; i < 3; i++) {
    solid.box([0.44, 0.86, 0.36], shop.at(19.3 + i * 0.5, 0.43, 0.2), '#eef0ea', [0, shop.yaw, 0]);
    solid.box([0.44, 0.12, 0.38], shop.at(19.3 + i * 0.5, 0.92, 0.2), i === 2 ? '#3a78c2' : '#3aa35a', [0, shop.yaw, 0]);
  }
  const side = shop.yaw + Math.PI / 2;
  pole({ x: shop.at(21.4, 0, 0.3)[0], z: shop.at(21.4, 0, 0.3)[2] }, 2.1, '#4f8f5a', 0.03);
  board('pBoard', shop.at(21.4, 1.55, 0.3), side, 0.5, 1.1);
  for (const [along, name] of [[1.0, 'flagRed'], [2.1, 'flagRed'], [14.9, 'flagRed'], [15.9, 'flagOden'], [26.1, 'flagGreen']] as [number, Cell][]) {
    pole({ x: shop.at(along, 0, 0.28)[0], z: shop.at(along, 0, 0.28)[2] }, 2.3, '#d9dbd6', 0.014);
    board(name, shop.at(along, 1.4, 0.28), side, 0.46, 1.8);
  }
  for (const along of [16.6, 17.5]) solid.add(new THREE.ConeGeometry(0.15, 0.62, 8), '#e2572b', new THREE.Matrix4().setPosition(...shop.at(along, 0.31, 0.2)));
  solid.box([0.5, 1.7, 0.36], shop.at(6.3, 0.85, 0.26), '#eceee8', [0, shop.yaw, 0]);
  solid.box([0.9, 0.08, 0.44], shop.at(6.3, 1.95, 0.24), '#b53028', [0, shop.yaw, 0]);
  solid.box([0.46, 0.95, 0.34], shop.at(9.2, 0.48, 0.25), '#2f8f5a', [0, shop.yaw, 0]);
  const paints = ['#c9ccd0', '#3d5a7a', '#8a3b34', '#e9e6dc', '#38604a'];
  for (const { from, count, step, turn } of WALL_BIKES) {
    for (let i = 0; i < count; i++) {
      const at = shop.at(from + i * step, 0, 0.25);
      bike({ x: at[0], z: at[2] }, shop.yaw + Math.PI / 2 + turn, paints[(i + count) % paints.length]);
    }
  }

  // 2. The brown brick building beside Sugi, with the prescription counter on its ground floor.
  for (const f of faces({ x: 346, z: 78 })) {
    const south = f.mid.z > 89;
    for (let floor = 0; floor < 3; floor++) {
      clad(f.face, 0, f.length, floor * 3, floor * 3 + 3, 3.6, i => south && floor === 0 && i === 0 ? 'brickGround' : 'brickUpper');
    }
    if (south) {
      board('rxShop', f.face.at(f.length - 0.2, 3.6, 0.65), f.face.yaw + Math.PI / 2, 1.3, 0.65);
      board('rxVertical', f.face.at(f.length + 0.15, 4.4, 0.55), f.face.yaw + Math.PI / 2, 0.85, 2.8);
    } else if (f.mid.x > 349 && f.length > 8) {
      board('rxBoard', f.face.at(1.8, 6.3, 0.08), f.face.yaw, 3.0, 1.9);
    }
  }

  // 3. Coin park west of the brick building: tariff board, pole sign, drinks machines and the fenced bicycle park.
  ground.polygon([[{ x: 328.7, z: 93.0 }, { x: 342.2, z: 92.1 }, { x: 341.7, z: 70.4 }, { x: 328.6, z: 71.4 }]], 0.034, tarmac);
  for (let i = 0; i < 6; i++) {
    ground.strip({ x: 328.9, z: 74 + i * 2.7 }, { x: 333.8, z: 73.7 + i * 2.7 }, 0.12, 0.05, orange);
    if (i < 5) ground.strip({ x: 336.9, z: 72.3 + i * 2.7 }, { x: 341.6, z: 72 + i * 2.7 }, 0.12, 0.05, orange);
  }
  for (const x of [328.9, 331.0]) pole({ x, z: 92.1 }, 3.2, '#2a57a8', 0.05);
  board('park800', [329.95, 2.2, 92.12], rad(0), 2.1, 2.1);
  board('park800', [329.95, 2.2, 92.08], rad(180), 2.1, 2.1);
  pole({ x: 332.2, z: 92.2 }, 5.2, '#8d9296', 0.07);
  for (const yaw of [rad(90), rad(-90)]) board('fpark', [332.2 + Math.sin(yaw) * 0.03, 4.3, 92.2], yaw, 0.75, 1.9);
  VENDING.forEach(({ x, z }, i) => {
    solid.box([1.0, VENDING_HEIGHT, 0.7], [x, VENDING_HEIGHT / 2, z], i ? '#d0242c' : '#1d4fb0');
    board(i ? 'vendRed' : 'vendBlue', [x, VENDING_HEIGHT / 2, z + 0.36], 0, 1.0, VENDING_HEIGHT);
    board(i ? 'vendBoss' : 'vendYellow', [x + (i ? 0.51 : -0.51), VENDING_HEIGHT / 2, z], rad(i ? 90 : -90), 0.7, VENDING_HEIGHT);
  });
  const fence = BIKE_PARK_WALL;
  solid.box([fence.width, 0.75, 0.16], [fence.x, 0.375, fence.z], '#b9b5ab');
  for (const side of [-1, 1]) pole({ x: fence.x + side * fence.width / 2, z: fence.z }, 1.9, '#9aa39b', 0.025);
  board('bikePark', [fence.x, fence.height - 0.5, fence.z + 0.07], 0, 2.4, 0.95);
  for (let i = 0; i < 6; i++) bike({ x: 339.9 + i * 0.42, z: fence.z - 1.3 }, 0.1, paints[i % paints.length]);
  const clinic = faces({ x: 320, z: 88 }).find(f => f.mid.x > 326 && f.length > 5);
  if (clinic) board('clinic', clinic.face.at(clinic.length / 2, 4.7, 0.07), clinic.face.yaw, 3.6, 1.05);

  // 4. Grey flats with red balcony ends above Kōriyama Books, and the paved corner in front of them.
  for (const f of faces({ x: 326, z: 112 })) {
    if (f.mid.z > 104 && f.mid.x < 331) continue;
    for (let floor = 1; floor < 6; floor++) clad(f.face, 0, f.length, floor * 3, floor * 3 + 3, 4.2, () => 'koriUpper');
    // The bookshop keeps the corner by the crossing; the barber and capsule-toy machines fill the rest of the frontage.
    const books = shops.find(shop => shop.label === 'Koriyama Shoten')?.front;
    if (f.mid.z < 104 && books) {
      const start = f.face.at(0, 0, 0), east = Math.hypot(books[0] - start[0], books[1] - start[2]) + books[3] / 2;
      if (f.length - east > 2) clad(f.face, east, f.length, 0.04, 3.4, 6.4, () => 'koriShops', 0.07);
    }
  }
  const cornerPlaza = [{ x: 334.3, z: 99.5 }, { x: 341.2, z: 98.6 }, { x: 341.5, z: 104.2 }, { x: 334.7, z: 105.2 }];
  ground.polygon([cornerPlaza], 0.036, brick);
  const planter = CORNER_PLANTER;
  solid.box([planter.width, 0.5, planter.depth], [planter.x, 0.25, planter.z], '#8f8a80', [0, planter.yaw, 0]);
  for (const dx of [-1.2, 0, 1.2]) shrub({ x: planter.x + dx, z: planter.z - dx * Math.sin(planter.yaw) });

  // 5. Brick-paved edge of the rotary: chained bollards, autumn trees, green lamps, signs and the zebra crossing.
  const edge = plazaEdge;
  ground.polygon([[edge(0, 0), edge(1, 0), { x: 383.2, z: 101.6 }, { x: 374.6, z: 104.4 }, { x: 369.2, z: 101.9 }, { x: 351.2, z: 103.0 }, { x: 349.0, z: 101.1 }]], 0.036, brick);
  ground.strip(edge(0.02, 1.5), edge(0.98, 1.5), 0.3, 0.046, tactile);
  ground.polygon([[{ x: 374.9, z: 104.6 }, { x: 383.3, z: 101.9 }, { x: 384.6, z: 118.4 }, { x: 371.6, z: 119.3 }, { x: 374.9, z: 114.4 }]], 0.036, brick);
  for (let i = 0; i <= BOLLARD_SPANS; i++) {
    const p = edge(i / BOLLARD_SPANS, BOLLARD_INSET);
    solid.rod([p.x, 0, p.z], [p.x, 0.78, p.z], 0.055, '#6b4a3a', 6);
    solid.ball([0.15, 0.15, 0.15], [p.x, 0.82, p.z], '#6b4a3a');
    if (i && i !== CHAIN_GAP) {
      const q = edge((i - 1) / BOLLARD_SPANS, BOLLARD_INSET);
      solid.rod([q.x, 0.62, q.z], [(p.x + q.x) / 2, 0.47, (p.z + q.z) / 2], 0.014, '#4a3a32', 4);
      solid.rod([(p.x + q.x) / 2, 0.47, (p.z + q.z) / 2], [p.x, 0.62, p.z], 0.014, '#4a3a32', 4);
    }
  }
  const autumn = new THREE.Color(2.3, 0.42, 0.3);
  tree(edge(0.22, 1.0), 4.6, autumn);
  tree(edge(0.46, 1.0), 4.9, autumn);
  tree(edge(0.7, 1.0), 4.2, null);
  for (const t of [0.1, 0.58, 0.94]) {
    const p = edge(t, 0.75);
    pole(p, 4.7, '#2f7d52', 0.055);
    solid.rod([p.x, 4.55, p.z], [p.x, 4.55, p.z - 0.55], 0.03, '#2f7d52', 5);
    solid.ball([0.42, 0.5, 0.42], [p.x, 4.3, p.z - 0.55], '#f3f1e6');
  }
  const cluster = { x: 348.2, z: 97.9 };
  pole(cluster, 3.4);
  board('speed20', [cluster.x, 3.05, cluster.z + 0.05], rad(70), 0.62, 0.62);
  board('noParking', [cluster.x, 2.38, cluster.z + 0.05], rad(70), 0.62, 0.62);
  pole({ x: 348.9, z: 98.6 }, 3.0);
  board('crossing', [348.9, 2.65, 98.65], rad(80), 0.8, 0.8);
  pole({ x: 351.6, z: 107.4 }, 2.7);
  board('noEntry', [351.6, 2.4, 107.35], rad(-35), 0.62, 0.62);
  board('oneWay', [351.6, 1.75, 107.35], rad(-35), 0.85, 0.32);
  for (let i = 0; i < 6; i++) ground.strip({ x: 342.45 + i * 0.78, z: 96.9 }, { x: 342.6 + i * 0.78, z: 99.6 }, 0.42, 0.05, paint);
  for (let i = 0; i < 7; i++) ground.strip({ x: 373.6, z: 105.6 + i * 0.8 }, { x: 370.4, z: 104.6 + i * 0.8 }, 0.42, 0.05, paint);

  // 6. Bicycle racks, the brick planter people sit on, the notice board and the coin park by the station stairs.
  for (let i = 0; i < RACK.count; i++) bike({ x: RACK.x + (i % 2) * 0.12, z: RACK.z + i * RACK.step }, Math.PI / 2 + 0.25, paints[i % paints.length]);
  const rackEnd = RACK.z + (RACK.count - 1) * RACK.step;
  solid.box([0.5, 0.48, 3.4], [RACK.x - 1.0, 0.24, RACK.z + 2.2], '#8d5a48');
  solid.rod([RACK.x - 0.5, 0.5, RACK.z - 0.3], [RACK.x - 0.5, 0.5, rackEnd + 0.3], 0.025, '#a9adb0', 5);
  pole({ x: 383.7, z: 95.4 }, 6.2, '#2f7d52', 0.085);
  solid.box([0.5, 0.9, 0.34], [383.7, 3.6, 95.62], '#b9b7ac');
  pole({ x: 383.2, z: 95.7 }, 1.75, '#d9dbd6', 0.02);
  board('warning', [383.2, 1.2, 95.72], rad(-10), 0.55, 1.1);
  const lot = [{ x: 385.4, z: 94.9 }, { x: 402.8, z: 93.7 }, { x: 403.6, z: 100.2 }, { x: 387.4, z: 108.2 }, { x: 386.2, z: 108.3 }];
  ground.polygon([lot], 0.034, tarmac);
  for (let i = 0; i < 6; i++) ground.strip({ x: 387.1 + i * 2.6, z: 96.4 }, { x: 387.5 + i * 2.6, z: 101.4 }, 0.12, 0.05, orange);
  ground.strip({ x: 387.5, z: 101.4 }, { x: 400.5, z: 100.4 }, 0.12, 0.05, orange);
  for (const x of [391.4, 393.6]) pole({ x, z: 103.4 }, 3.3, '#2f8f4a', 0.05);
  board('park1100', [392.5, 2.5, 103.36], rad(-170), 2.3, 1.7);
  for (const [x, z] of [[386.2, 95.8], [386.2, 97.6]]) solid.rod([x, 0, z], [x, 0.7, z], 0.035, '#e88a2a', 5);
  solid.rod([386.2, 0.7, 95.8], [386.2, 0.7, 97.6], 0.035, '#e88a2a', 5);

  // 7. Station stairs under a glass gable, L-Ōwada with the karaoke sign, the station lettering and the old grill.
  for (const [x, z] of [[400.4, 102.0], [404.6, 100.1], [401.6, 104.6], [405.8, 102.7]]) pole({ x, z }, 3.3, '#7f8a86', 0.06);
  const gable = Math.atan2(-2, 4.4);
  for (const side of [-1, 1]) {
    solid.box([5.4, 0.08, 1.9], [403.1 + side * 0.33, 3.7, 102.35 + side * 0.72], '#9cc0b2', [side * 0.42, -gable, 0]);
  }
  board('keihanStairs', [402.2, 2.9, 100.9], rad(-155), 3.2, 0.8);
  const eru = faces({ x: 418, z: 101 }).filter(f => f.mid.z < 96).sort((a, b) => b.length - a.length)[0];
  if (eru) {
    board('eruLogo', eru.face.at(eru.length - 4.2, 7.6, 0.08), eru.face.yaw, 5.4, 1.35);
    board('jankara', eru.face.at(eru.length + 0.1, 5.6, 0.7), eru.face.yaw + Math.PI / 2, 1.05, 4.2);
    board('jankara', eru.face.at(eru.length + 0.12, 5.6, 0.7), eru.face.yaw - Math.PI / 2, 1.05, 4.2);
  }
  const station = faces({ x: 372, z: 140 });
  const nearest = (p: Point) => station.slice().sort((a, b) => distance(a.mid, p) - distance(b.mid, p))[0];
  const north = nearest({ x: 362, z: 128 }), west = nearest({ x: 345, z: 135 });
  if (north) board('keihanWall', north.face.at(north.length / 2, 5.3, 0.08), north.face.yaw, 9.5, 1.8);
  if (west) board('daiso', west.face.at(Math.min(4, west.length / 2), 3.3, 0.1), west.face.yaw, 4.6, 1.38);
  const grill = faces({ x: 389.5, z: 87 }).sort((a, b) => b.mid.z - a.mid.z)[0];
  if (grill) {
    solid.box([grill.length, 0.14, 0.9], grill.face.at(grill.length / 2, 2.75, 0.45), '#9fb59a', [0, grill.face.yaw, 0]);
    board('higuma', grill.face.at(grill.length / 2, 2.4, 0.92), grill.face.yaw, Math.min(grill.length, 5.6), 0.6);
    clad(grill.face, 0, grill.length, 0, 1.0, 3.6, () => 'brickUpper');
  }
  const lane = { x: 384.9, z: 90.3 };
  pole(lane, 2.6);
  board('closed', [lane.x - 0.3, 1.3, lane.z + 0.04], 0, 0.5, 0.9);

  signs.addTo(scene, new THREE.MeshLambertMaterial({ map: photo('station-front'), side: THREE.DoubleSide }));
  ground.addTo(scene, new THREE.MeshLambertMaterial({ vertexColors: true }));
  const mesh = new THREE.Mesh(solid.build(), new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  const foliage = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshLambertMaterial({
    map: leafTexture(), alphaTest: 0.44, side: THREE.DoubleSide,
  }), leaves.length);
  leaves.forEach(({ matrix, color }, i) => { foliage.setMatrixAt(i, matrix); foliage.setColorAt(i, color); });
  foliage.castShadow = true;
  scene.add(foliage);
}
