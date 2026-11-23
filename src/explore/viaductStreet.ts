import * as THREE from 'three';
import { distance, nearestOnLine, type Point } from '../engine/worldCoords';
import { roadClass, type DistrictData } from './district';
import { Solid } from './solid';
import { photo, Surface } from './surfaces';
import { BAY, FENCE_HEIGHT, STORAGE, VIADUCT_REACH, viaductFence, viaductFootpath, viaductSides } from './viaductLayout';

type Vec = [number, number, number];
/** Left and right edges of each picture in `viaduct-signs.jpg`, as fractions of its width. */
const SIGN = { storage: [0, 0.5], bikes: [0.5, 0.75], banner: [0.75, 0.875] } as const;
const DECK = 6.3, GREEN = '#4f9c7c', STONE = '#b4b0a4';

/** Diamond wire mesh on a clear ground, repeated across every fence panel. */
function netTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d')!;
  context.fillStyle = 'rgba(88, 181, 146, 0.16)';
  context.fillRect(0, 0, 64, 64);
  context.strokeStyle = '#3f9a78';
  context.lineWidth = 5;
  for (const [x0, y0, x1, y1] of [[-8, -8, 72, 72], [-8, 72, 72, -8], [-40, 24, 40, 104], [24, -40, 104, 40], [-40, 40, 40, -40], [24, 104, 104, 24]]) {
    context.beginPath(); context.moveTo(x0, y0); context.lineTo(x1, y1); context.stroke();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

/**
 * The way from her lane to FamilyMart Kadoma Furukawachō as street-level imagery shows it: net fences and rental
 * storage under the Keihan viaduct, the brick-red footpath along its south side, overhead-line masts, the green
 * footbridges over the Furu River and the stone torii of Yasaka Shrine.
 */
export function addViaductStreet(scene: THREE.Scene, data: DistrictData) {
  const { north, south } = viaductSides(data);
  if (!north.length) return;
  const solid = new Solid(), net = new Surface(), signs = new Surface(), ground = new Surface(), paint = new Surface();
  const white = new THREE.Color(1, 1, 1), mesh = white;
  const cream = new THREE.Color('#e6d9b0'), band = new THREE.Color('#77563f'), kerb = new THREE.Color('#9a978e');
  const board = (name: keyof typeof SIGN, a: Vec, b: Vec, height: number) => {
    const [u0, u1] = SIGN[name];
    signs.quad(a, b, [b[0], b[1] + height, b[2]], [a[0], a[1] + height, a[2]], white, [[u0, 0], [u1, 0], [u1, 1], [u0, 1]]);
  };

  // 1. Fence bays under the deck: green net, or cream storage panels with a brown fascia and a banner now and then.
  const walls = new Surface();
  viaductFence(data).forEach(({ a, b, side, storage }, i) => {
    const out = side === 'north' ? -1 : 1, length = distance(a, b);
    const nx = -(b.z - a.z) / length * out * 0.06, nz = (b.x - a.x) / length * out * 0.06;
    if (storage) {
      const top = DECK - 0.9;
      walls.quad([a.x, 0.25, a.z], [b.x, 0.25, b.z], [b.x, top - 0.7, b.z], [a.x, top - 0.7, a.z], cream);
      walls.quad([a.x, top - 0.7, a.z], [b.x, top - 0.7, b.z], [b.x, top, b.z], [a.x, top, a.z], band);
      walls.quad([a.x, 0, a.z], [b.x, 0, b.z], [b.x, 0.25, b.z], [a.x, 0.25, a.z], kerb);
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      solid.box([0.07, top - 0.95, 0.07], [a.x + nx, (top - 0.7) / 2 + 0.12, a.z + nz], '#c9bb92', [0, yaw, 0]);
      solid.box([0.05, 0.05, length], [(a.x + b.x) / 2 + nx, 2.6, (a.z + b.z) / 2 + nz], '#c9bb92', [0, yaw, 0]);
      if (i % 3 === 1) board('storage', [b.x + nx * 1.5, 1.05, b.z + nz * 1.5], [a.x + nx * 1.5, 1.05, a.z + nz * 1.5], length * 0.36);
      return;
    }
    solid.rod([a.x, 0, a.z], [a.x, FENCE_HEIGHT, a.z], 0.035, GREEN, 5);
    solid.rod([a.x, FENCE_HEIGHT - 0.03, a.z], [b.x, FENCE_HEIGHT - 0.03, b.z], 0.022, GREEN, 4);
    solid.rod([a.x, 0.12, a.z], [b.x, 0.12, b.z], 0.022, GREEN, 4);
    net.quad([a.x, 0.12, a.z], [b.x, 0.12, b.z], [b.x, FENCE_HEIGHT, b.z], [a.x, FENCE_HEIGHT, a.z], mesh, [[0, 0], [length * 9, 0], [length * 9, 19], [0, 19]]);
    // Banners tied to the fence near the crossing by the shop, and the notice at the bicycle park under the tracks.
    if (side === 'north' && a.x < STORAGE.west - 20 && i % 5 === 2) board('banner', [b.x + nx, 0.5, b.z + nz], [b.x + nx + (a.x - b.x) * 0.2, 0.5, b.z + nz + (a.z - b.z) * 0.2], 1.6);
    if (side === 'south' && a.x > -118 && a.x < -100 && i % 3 === 0) board('bikes', [a.x + nx, 0.7, a.z + nz], [a.x + nx + (b.x - a.x) * 0.35, 0.7, a.z + nz + (b.z - a.z) * 0.35], 1.4);
  });

  // 2. Overhead-line masts: a portal frame over all four tracks every 44 m.
  for (let i = 3; i < north.length; i += Math.round(44 / BAY)) {
    const a = north[i], b = south[i];
    const from: Vec = [a.x - (b.x - a.x) * 0.16, DECK + 1.1, a.z - (b.z - a.z) * 0.16], to: Vec = [b.x + (b.x - a.x) * 0.16, DECK + 1.1, b.z + (b.z - a.z) * 0.16];
    for (const [x, y, z] of [from, to]) solid.rod([x, y, z], [x, y + 6.2, z], 0.11, '#8f948f', 6);
    for (const y of [5.4, 6.1]) solid.rod([from[0], from[1] + y, from[2]], [to[0], to[1] + y, to[2]], 0.06, '#8f948f', 4);
  }

  // 3. The footpath: brick-red paving with a white cross where each side lane meets it.
  const path = viaductFootpath(data), paving = new THREE.Color('#d9958a'), chalk = new THREE.Color('#f1efe6');
  for (let i = 1; i < path.length; i++) {
    ground.strip(path[i - 1], path[i], 3, 0.03, paving);
    if (i % 9 !== 4) continue;
    const a = path[i - 1], b = path[i], dx = (b.x - a.x) / BAY, dz = (b.z - a.z) / BAY;
    for (const turn of [-1, 1]) {
      paint.strip({ x: a.x - (dx - dz * turn) * 0.45, z: a.z - (dz + dx * turn) * 0.45 }, { x: a.x + (dx - dz * turn) * 0.45, z: a.z + (dz + dx * turn) * 0.45 }, 0.12, 0.036, chalk);
    }
  }

  // 4. Footbridges over the river: a paved deck between green pipe rails with mesh below, and a red post at each end.
  for (const road of data.roads) {
    if (!road.bridge || roadClass(road) !== 'path') continue;
    const a = road.line[0], b = road.line.at(-1)!, length = distance(a, b);
    if (a.x < VIADUCT_REACH.west || length < 4) continue;
    const dx = (b.x - a.x) / length, dz = (b.z - a.z) / length, half = road.width / 2 + 0.25;
    ground.strip(a, b, half * 2, 0.05, paving);
    for (const side of [-1, 1]) {
      const at = (t: number, y: number): Vec => [a.x + dx * t - dz * side * half, y, a.z + dz * t + dx * side * half];
      for (const y of [1.15, 0.72]) solid.rod(at(0, y), at(length, y), 0.035, GREEN, 5);
      const bays = Math.max(2, Math.round(length / 1.8));
      for (let bay = 0; bay <= bays; bay++) solid.rod(at(length * bay / bays, 0), at(length * bay / bays, 1.15), 0.03, GREEN, 5);
      net.quad(at(0, 0.08), at(length, 0.08), at(length, 0.72), at(0, 0.72), mesh, [[0, 0], [length * 9, 0], [length * 9, 6], [0, 6]]);
    }
    for (const end of [a, b]) {
      solid.rod([end.x, 0, end.z], [end.x, 0.62, end.z], 0.05, '#e2482c', 6);
      solid.ball([0.13, 0.13, 0.13], [end.x, 0.66, end.z], '#e2482c');
    }
  }

  // 5. The stone torii of Yasaka Shrine, on the verge of the prefectural road facing the viaduct.
  const shrine = { x: -220.1, z: 227.9 };
  const street = data.roads.filter(road => road.kind === 'secondary').map(road => nearestOnLine(shrine, road.line)).sort((a, b) => a.distance - b.distance)[0];
  if (street && street.distance < 60) {
    const back = 8.2 / street.distance;
    const gate = { x: street.point.x + (shrine.x - street.point.x) * back, z: street.point.z + (shrine.z - street.point.z) * back };
    const ux = (shrine.z - street.point.z) / street.distance, uz = -(shrine.x - street.point.x) / street.distance;
    const post = (side: number, y: number, reach = 1.35): Vec => [gate.x + ux * side * reach, y, gate.z + uz * side * reach];
    for (const side of [-1, 1]) {
      solid.rod(post(side, 0), post(side, 3.5), 0.17, STONE, 8);
      solid.box([0.5, 0.3, 0.5], post(side, 0.15), '#a29e92');
      // A stone lantern a step in front of each pillar.
      const [x, , z] = post(side, 0, 2.6);
      solid.rod([x, 0, z], [x, 1.1, z], 0.1, STONE, 6);
      solid.box([0.42, 0.34, 0.42], [x, 1.27, z], '#c9c5b8');
      solid.box([0.6, 0.1, 0.6], [x, 1.49, z], STONE);
    }
    solid.rod(post(-1, 3.55, 1.95), post(1, 3.55, 1.95), 0.15, STONE, 6);
    solid.rod(post(-1, 2.95, 1.6), post(1, 2.95, 1.6), 0.1, STONE, 6);
  }

  // 6. The orange speed limit painted in each lane of the prefectural road, drawn as strokes.
  const orange = new THREE.Color('#ef8a2a');
  const DIGITS: Record<string, [number, number, number, number][]> = {
    3: [[0, 2, 1, 2], [1, 2, 1, 0], [1, 0, 0, 0], [0.2, 1, 1, 1]],
    0: [[0, 0, 0, 2], [0, 2, 1, 2], [1, 2, 1, 0], [1, 0, 0, 0]],
  };
  for (const road of data.roads) {
    if (road.kind !== 'secondary' || road.bridge) continue;
    for (let i = 1; i < road.line.length; i++) {
      const a = road.line[i - 1], b = road.line[i], length = distance(a, b);
      const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
      if (length < 14 || mid.x < VIADUCT_REACH.west || mid.x > VIADUCT_REACH.east) continue;
      const dx = (b.x - a.x) / length, dz = (b.z - a.z) / length;
      // Drivers keep left, so the numerals in each lane read towards the traffic coming up it.
      for (const lane of [-1, 1]) {
        const at = (u: number, up: number): Point => ({
          x: mid.x - dx * lane * up - dz * (lane * 2.25 - lane * u), z: mid.z - dz * lane * up + dx * (lane * 2.25 - lane * u),
        });
        [...'30'].forEach((digit, n) => {
          for (const [u0, v0, u1, v1] of DIGITS[digit]) paint.strip(at((u0 - 1.15 + n * 1.3) * 0.62, v0 * 1.5 - 1.5), at((u1 - 1.15 + n * 1.3) * 0.62, v1 * 1.5 - 1.5), 0.16, 0.05, orange);
        });
      }
    }
  }

  walls.addTo(scene, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), true, 128);
  net.addTo(scene, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, map: netTexture(), transparent: true, depthWrite: false }));
  paint.addTo(scene, new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }));
  ground.addTo(scene, new THREE.MeshLambertMaterial({ vertexColors: true, map: photo('paving'), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), false, 128);
  signs.addTo(scene, new THREE.MeshLambertMaterial({ map: photo('viaduct-signs'), side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }));
  const geometry = solid.build();
  if (geometry) {
    const furniture = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true }));
    furniture.castShadow = true;
    scene.add(furniture);
  }
}
