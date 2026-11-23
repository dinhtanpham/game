import * as THREE from 'three';
import { distance, nearestOnLine, toWorld, type Point } from '../engine/worldCoords';
import { roadClass, type DistrictData, type WalkableDistrict } from './district';
import { Solid } from './solid';
import { leafTexture, seededRandom, Surface } from './surfaces';

// Key landmarks in the Ōwada / Jōshōjichō corridor (34.74274, 135.59969).
export const SEVEN_ELEVEN = { center: { x: 11.5, z: 190.5 }, width: 12.2, depth: 6.8, height: 3.65, yaw: 0.19 };
// Standable entrance plaza directly in front of the signed south entrance of Kansai Super Keihan Ōwada.
export const KANSAI_SUPER: Point = { x: 166.5, z: 150.5 };
export const OWADA_STATION = toWorld([135.60255, 34.74272]);
export const OWADA_ROTARY_ISLAND: Point[] = [
  { x: 350.5, z: 108.6 }, { x: 367.2, z: 107.9 }, { x: 368.4, z: 113.8 },
  { x: 352.6, z: 119.8 }, { x: 349.1, z: 116.8 },
];

export function hasOwadaDistrict(data: Pick<DistrictData, 'rails'>) {
  return data.rails.some(line => line.some(p => p.x > 300 && p.x < 420 && p.z > 100 && p.z < 180));
}

function rectRing(center: Point, width: number, depth: number, yaw: number): Point[] {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => ({
    x: center.x + (i * width / 2) * c + (j * depth / 2) * s,
    z: center.z - (i * width / 2) * s + (j * depth / 2) * c,
  }));
}

export function owadaObstacles() {
  return [
    { rings: [rectRing(SEVEN_ELEVEN.center, SEVEN_ELEVEN.width, SEVEN_ELEVEN.depth, SEVEN_ELEVEN.yaw)], height: SEVEN_ELEVEN.height },
    { rings: [OWADA_ROTARY_ISLAND], height: 1.2 },
  ];
}

function signBoard(
  width: number,
  height: number,
  paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = Math.max(64, Math.round(512 * height / width));
  paint(canvas.getContext('2d')!, canvas.width, canvas.height);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }),
  );
}

function addSign(
  scene: THREE.Scene,
  x: number,
  y: number,
  z: number,
  yaw: number,
  width: number,
  height: number,
  paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
) {
  const board = signBoard(width, height, paint);
  board.position.set(x, y, z);
  board.rotation.y = yaw;
  scene.add(board);
}

/**
 * Recreates the streetscape along the Keihan viaduct between the Furu River and Ōwada Station:
 * 7-Eleven under the viaduct, Kansai Super, Ōwada Station canopy and north rotary (Sugi Pharmacy,
 * FamilyMart Ōwada Ekimae, L-Ōwada), plus roadside vending machines and main-road guardrails.
 */
export function addOwadaDistrict(scene: THREE.Scene, data: DistrictData, walkable: WalkableDistrict) {
  const solid = new Solid();
  const ground = new Surface();
  const random = seededRandom(347427);
  const foliage: { matrix: THREE.Matrix4; color: THREE.Color }[] = [];
  const transform = new THREE.Object3D();

  function shrub(p: Point, y: number, w: number, h: number) {
    const angle = random() * Math.PI;
    const color = new THREE.Color().setHSL(0.2 + random() * 0.08, 0.24, 0.68 + random() * 0.2);
    for (let i = 0; i < 3; i++) {
      transform.position.set(p.x, y, p.z);
      transform.rotation.set((random() - 0.5) * 0.36, angle + i * Math.PI / 3, 0, 'YXZ');
      transform.scale.set(w, h, 1);
      transform.updateMatrix();
      foliage.push({ matrix: transform.matrix.clone(), color });
    }
  }

  // 1. 7-Eleven Keihan Ōwada Station West, tucked beneath the Keihan viaduct.
  {
    const { center, width, depth, height, yaw } = SEVEN_ELEVEN;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const local = (lx: number, ly: number, lz: number): [number, number, number] => [
      center.x + lx * c + lz * s, ly, center.z - lx * s + lz * c,
    ];
    // Cream masonry shell + dark base plinth + wide glass front facing north (-z local).
    solid.box([width, height, depth], local(0, height / 2, 0), '#e7e2d3', [0, yaw, 0]);
    solid.box([width + 0.14, 0.55, depth + 0.14], local(0, 0.28, 0), '#7a5c4b', [0, yaw, 0]);
    solid.box([width - 1.2, 2.35, 0.14], local(0, 1.35, -depth / 2 - 0.03), '#24343f', [0, yaw, 0]);
    solid.box([width - 1.6, 2.05, 0.16], local(0, 1.35, -depth / 2 - 0.04), '#7b99a8', [0, yaw, 0]);
    for (const mx of [-4.2, -1.8, 0.6, 3.0, 4.5]) {
      solid.box([0.1, 2.35, 0.18], local(mx, 1.35, -depth / 2 - 0.04), '#2c3035', [0, yaw, 0]);
    }
    // Iconic 7-Eleven fascia stripes (white backing + orange, green, red bands).
    solid.box([width + 0.22, 0.92, 0.22], local(0, 3.15, -depth / 2 - 0.08), '#f5f4ef', [0, yaw, 0]);
    solid.box([width + 0.26, 0.18, 0.24], local(0, 3.42, -depth / 2 - 0.09), '#eb6e1f', [0, yaw, 0]);
    solid.box([width + 0.26, 0.2, 0.24], local(0, 3.16, -depth / 2 - 0.09), '#167c46', [0, yaw, 0]);
    solid.box([width + 0.26, 0.16, 0.24], local(0, 2.91, -depth / 2 - 0.09), '#d02e27', [0, yaw, 0]);

    const frontSign = local(0, 3.16, -depth / 2 - 0.25);
    addSign(scene, frontSign[0], frontSign[1], frontSign[2], yaw + Math.PI, 4.4, 0.72, (ctx, w, h) => {
      ctx.fillStyle = '#f5f4ef';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#eb6e1f';
      ctx.fillRect(0, 0, w, h * 0.22);
      ctx.fillStyle = '#167c46';
      ctx.fillRect(0, h * 0.36, w, h * 0.28);
      ctx.fillStyle = '#d02e27';
      ctx.fillRect(0, h * 0.78, w, h * 0.22);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 44px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('7-ELEVEN', w / 2, h * 0.51);
    });

    // Vertical 7-Eleven sign on the viaduct side + orange parking bollards & wheel stops.
    const pillarSign = local(-width / 2 - 0.4, 2.9, -depth / 2 - 0.8);
    addSign(scene, pillarSign[0], pillarSign[1], pillarSign[2], yaw + Math.PI / 2, 0.65, 1.35, (ctx, w, h) => {
      ctx.fillStyle = '#f6f5f0';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#eb6e1f';
      ctx.fillRect(w * 0.15, h * 0.1, w * 0.7, h * 0.14);
      ctx.fillStyle = '#d02e27';
      ctx.font = '900 220px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('7', w / 2, h * 0.54);
      ctx.fillStyle = '#167c46';
      ctx.fillRect(w * 0.1, h * 0.46, w * 0.8, h * 0.13);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 46px sans-serif';
      ctx.fillText('ELEVEN', w / 2, h * 0.53);
    });
    for (const bx of [-8.2, -10.8]) {
      solid.box([0.28, 0.82, 0.24], local(bx, 0.41, -depth / 2 - 1.0), '#f09422', [0, yaw, 0]);
      solid.box([0.52, 0.12, 0.16], local(bx, 0.06, -depth / 2 + 0.4), '#d8d6cc', [0, yaw, 0]);
    }
    // Bright green pedestrian strip opposite 7-Eleven and yellow U-bollards along the viaduct curb.
    ground.strip({ x: 5.5, z: 178.4 }, { x: 45.2, z: 170.7 }, 1.25, 0.044, new THREE.Color('#2f9a5c'));
    for (let t = 0; t <= 1; t += 1 / 14) {
      const bx = 14 + (84 - 14) * t, bz = 183.1 + (171.8 - 183.1) * t;
      solid.rod([bx - 0.25, 0, bz], [bx - 0.25, 0.78, bz], 0.028, '#e3ad24', 5);
      solid.rod([bx + 0.25, 0, bz], [bx + 0.25, 0.78, bz], 0.028, '#e3ad24', 5);
      solid.rod([bx - 0.25, 0.78, bz], [bx + 0.25, 0.78, bz], 0.028, '#e3ad24', 5);
    }
  }

  // 2. Kansai Super Keihan Ōwada (south & west supermarket signage, canopy and entrance glazing).
  {
    const paintKansai = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
      ctx.fillStyle = '#f7f7f3';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#1859a9';
      ctx.fillRect(0, 0, w, h * 0.16);
      ctx.fillStyle = '#cf2e27';
      ctx.fillRect(0, h * 0.84, w, h * 0.16);
      ctx.fillStyle = '#1859a9';
      ctx.font = '900 46px "Noto Sans CJK JP", "Hiragino Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('KANSAI SUPER', w / 2, h * 0.52);
    };
    // Align the south sign, canopy, and glazed doors flush with the angled OSM south wall (145.16, 148.04) -> (193.62, 144.26).
    const ksA = { x: 145.16, z: 148.04 }, ksB = { x: 193.62, z: 144.26 };
    const ksLen = distance(ksA, ksB);
    const ktx = (ksB.x - ksA.x) / ksLen, ktz = (ksB.z - ksA.z) / ksLen;
    const knx = -ktz, knz = ktx; // outward south normal
    const ksYaw = Math.atan2(knx, knz);
    const ksAlong = (s: number, out: number) => ({
      x: ksA.x + ktx * s + knx * out,
      z: ksA.z + ktz * s + knz * out,
    });
    const ksSign = ksAlong(23.5, 0.16);
    const ksCanopy = ksAlong(23.5, 0.85);
    const ksFrame = ksAlong(23.5, 0.06);
    const ksGlass = ksAlong(23.5, 0.08);
    addSign(scene, ksSign.x, 4.9, ksSign.z, ksYaw, 9.5, 1.5, paintKansai);
    solid.box([8.4, 0.2, 1.6], [ksCanopy.x, 3.25, ksCanopy.z], '#d8dce0', [0, ksYaw, 0]);
    solid.box([7.6, 2.75, 0.12], [ksFrame.x, 1.4, ksFrame.z], '#2b333a', [0, ksYaw, 0]);
    solid.box([7.2, 2.45, 0.14], [ksGlass.x, 1.4, ksGlass.z], '#89a8b8', [0, ksYaw, 0]);
    for (const ds of [-2.4, 0, 2.4]) {
      const m = ksAlong(23.5 + ds, 0.1);
      solid.box([0.1, 2.75, 0.16], [m.x, 1.4, m.z], '#2b333a', [0, ksYaw, 0]);
    }
    addSign(scene, 140.4, 4.9, 118, -Math.PI / 2, 9.0, 1.5, paintKansai);
    // Entrance canopy and glass frontage on the west side facing the walkway.
    solid.box([1.8, 0.18, 12], [139.8, 3.1, 118], '#d8dce0');
    solid.box([0.16, 2.7, 10.5], [140.6, 1.35, 118], '#6e8c9c');
  }

  // 3. Keihan Ōwada Station canopy, station signs, L-Ōwada frontage, rotary island, Sugi Pharmacy & FamilyMart.
  {
    const stnYaw = Math.atan2(127 - 149, 405 - 340); // rail heading ~north of east
    const cx = 372, cz = 138;
    // Elevated platform canopy above the viaduct deck (y = 6.3).
    solid.box([68, 0.35, 17.5], [cx, 10.5, cz], '#d9ddd8', [0, -stnYaw, 0]);
    for (let i = -3; i <= 3; i++) {
      const dx = Math.cos(stnYaw) * i * 9.5, dz = Math.sin(stnYaw) * i * 9.5;
      for (const side of [-1, 1]) {
        const px = cx + dx - Math.sin(stnYaw) * side * 7.8;
        const pz = cz + dz + Math.cos(stnYaw) * side * 7.8;
        solid.rod([px, 6.4, pz], [px, 10.4, pz], 0.14, '#7c8488', 6);
      }
    }
    const paintStation = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
      ctx.fillStyle = '#f5f6f2';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#1d4f8c';
      ctx.fillRect(0, 0, w, h * 0.24);
      ctx.fillStyle = '#2c8a56';
      ctx.fillRect(0, h * 0.78, w, h * 0.22);
      ctx.fillStyle = '#1b2733';
      ctx.font = '900 44px "Noto Sans CJK JP", "Hiragino Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('KEIHAN  ŌWADA STN.', w / 2, h * 0.52);
    };
    addSign(scene, cx - 3, 8.9, cz - 9.2, -stnYaw + Math.PI, 8.2, 1.35, paintStation);
    addSign(scene, cx + 3, 8.9, cz + 9.2, -stnYaw, 8.2, 1.35, paintStation);

    // Bus/taxi shelter on the east edge of the rotary.
    solid.box([2.2, 0.14, 7.6], [376.4, 2.55, 110.5], '#6b5344');
    for (const sz of [107.4, 110.5, 113.6]) solid.rod([376.4, 0, sz], [376.4, 2.55, sz], 0.06, '#585c60', 6);

    // Planted shrub island in the middle of the north rotary.
    ground.polygon([OWADA_ROTARY_ISLAND], 0.09, new THREE.Color('#8e8f86'));
    for (let x = 351.5; x <= 366.5; x += 2.2) {
      for (let z = 109.8; z <= 116.6; z += 2.2) {
        shrub({ x: x + (random() - 0.5) * 0.6, z: z + (random() - 0.5) * 0.6 }, 0.62, 1.75, 1.15);
      }
    }

    // Sugi Pharmacy (left) and FamilyMart Ōwada Ekimae (right) flush with the angled south wall (352.3, 90.9) -> (379.6, 89.3).
    const wallA = { x: 352.3, z: 90.9 }, wallB = { x: 379.6, z: 89.3 };
    const wallLen = distance(wallA, wallB);
    const tx = (wallB.x - wallA.x) / wallLen, tz = (wallB.z - wallA.z) / wallLen;
    const nx = -tz, nz = tx; // outward south normal
    const wallYaw = Math.atan2(nx, nz);
    const along = (s: number, out: number) => ({
      x: wallA.x + tx * s + nx * out,
      z: wallA.z + tz * s + nz * out,
    });
    const sugiSign = along(8.2, 0.22);
    addSign(scene, sugiSign.x, 3.05, sugiSign.z, wallYaw, 15.8, 1.1, (ctx, w, h) => {
      ctx.fillStyle = '#f8f9f5';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#259648';
      ctx.fillRect(0, 0, w, h * 0.14);
      ctx.fillRect(0, h * 0.86, w, h * 0.14);
      ctx.font = '900 42px "Noto Sans CJK JP", "Hiragino Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SUGI PHARMACY', w / 2, h * 0.53);
    });
    const drugSign = along(13.5, 0.18);
    addSign(scene, drugSign.x, 4.45, drugSign.z, wallYaw, 3.1, 1.5, (ctx, w, h) => {
      ctx.fillStyle = '#d42e28';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 92px "Noto Sans CJK JP", "Hiragino Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('DRUG', w / 2, h * 0.52);
    });
    const fmSign = along(21.8, 0.22);
    addSign(scene, fmSign.x, 3.05, fmSign.z, wallYaw, 10.2, 1.05, (ctx, w, h) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#17a34a';
      ctx.fillRect(0, 0, w, h * 0.25);
      ctx.fillStyle = '#1479c9';
      ctx.fillRect(0, h * 0.75, w, h * 0.25);
      ctx.fillStyle = '#1479c9';
      ctx.font = '900 44px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('FamilyMart', w / 2, h * 0.52);
    });
    // Glazed storefronts with dark frames flush against the mapped building facade.
    const framePos = along(wallLen / 2, 0.08);
    const sugiGlass = along(8.2, 0.12);
    const fmGlass = along(21.8, 0.12);
    solid.box([wallLen - 0.2, 2.45, 0.12], [framePos.x, 1.25, framePos.z], '#2b333a', [0, wallYaw, 0]);
    solid.box([15.6, 2.15, 0.14], [sugiGlass.x, 1.25, sugiGlass.z], '#9cb6c2', [0, wallYaw, 0]);
    solid.box([10.0, 2.15, 0.14], [fmGlass.x, 1.25, fmGlass.z], '#94b1bf', [0, wallYaw, 0]);
    for (let s = 0.4; s <= wallLen - 0.4; s += 2.6) {
      const m = along(s, 0.15);
      solid.box([0.1, 2.45, 0.16], [m.x, 1.25, m.z], '#2c3035', [0, wallYaw, 0]);
    }
  }

  // 4. Roadside Japanese vending machines & white pedestrian guardrails on main roads.
  {
    const vmColors = ['#f0efe9', '#c7342c', '#235ea6', '#2a854d'];
    const vmSpots: Point[] = [];
    for (const shop of data.shops) {
      if (vmSpots.length >= 28) break;
      if (shop.point.x < -280 || shop.point.x > 420 || shop.point.z < -80 || shop.point.z > 390) continue;
      if (vmSpots.some(q => distance(q, shop.point) < 34)) continue;
      // Place beside the nearest road verge if standable and off the carriageway.
      let best: { p: Point; yaw: number; dist: number } | null = null;
      for (const road of data.roads) {
        const hit = nearestOnLine(shop.point, road.line);
        if (hit.distance < 18 && (!best || hit.distance < best.dist)) {
          const a = road.line[hit.index], b = road.line[hit.index + 1];
          const len = distance(a, b) || 1;
          const dx = (b.x - a.x) / len, dz = (b.z - a.z) / len;
          const side = ((shop.point.x - hit.point.x) * (-dz) + (shop.point.z - hit.point.z) * dx) >= 0 ? 1 : -1;
          const p = { x: hit.point.x - dz * side * (road.width / 2 + 1.05), z: hit.point.z + dx * side * (road.width / 2 + 1.05) };
          best = { p, yaw: Math.atan2(-dz * side, dx * side) + Math.PI / 2, dist: hit.distance };
        }
      }
      if (!best || !walkable.canStand(best.p, 0.45)) continue;
      if (data.roads.some(r => nearestOnLine(best!.p, r.line).distance < r.width / 2 + 0.55)) continue;
      vmSpots.push(best.p);
      const col = vmColors[vmSpots.length % vmColors.length];
      solid.box([0.92, 1.82, 0.62], [best.p.x, 0.91, best.p.z], col, [0, best.yaw, 0]);
      solid.box([0.76, 0.78, 0.64], [best.p.x, 1.24, best.p.z], '#d9eef7', [0, best.yaw, 0]);
    }

    // White steel pedestrian guardrails along the main roads (Osaka Pref Rte 158, etc.).
    for (const road of data.roads) {
      if (roadClass(road) !== 'main') continue;
      for (let i = 1; i < road.line.length; i++) {
        const a = road.line[i - 1], b = road.line[i], length = distance(a, b);
        if (length < 8) continue;
        const dx = (b.x - a.x) / length, dz = (b.z - a.z) / length;
        for (const side of [-1, 1]) {
          for (let t = 3; t + 3.2 < length - 3; t += 4.2) {
            const p0 = { x: a.x + dx * t - dz * side * (road.width / 2 + 0.28), z: a.z + dz * t + dx * side * (road.width / 2 + 0.28) };
            const p1 = { x: a.x + dx * (t + 2.8) - dz * side * (road.width / 2 + 0.28), z: a.z + dz * (t + 2.8) + dx * side * (road.width / 2 + 0.28) };
            const mid = { x: (p0.x + p1.x) / 2, z: (p0.z + p1.z) / 2 };
            if (!walkable.canStand(mid, 0.2)) continue;
            if (data.roads.some(r => r !== road && (
              nearestOnLine(mid, r.line).distance < r.width / 2 + 2.6 ||
              nearestOnLine(p0, r.line).distance < r.width / 2 + 1.2 ||
              nearestOnLine(p1, r.line).distance < r.width / 2 + 1.2
            ))) continue;
            solid.rod([p0.x, 0, p0.z], [p0.x, 0.82, p0.z], 0.032, '#e4e5df', 5);
            solid.rod([p1.x, 0, p1.z], [p1.x, 0.82, p1.z], 0.032, '#e4e5df', 5);
            solid.rod([p0.x, 0.78, p0.z], [p1.x, 0.78, p1.z], 0.03, '#f0f1eb', 5);
            solid.rod([p0.x, 0.42, p0.z], [p1.x, 0.42, p1.z], 0.022, '#e4e5df', 4);
          }
        }
      }
    }
  }

  ground.addTo(scene, new THREE.MeshLambertMaterial({ vertexColors: true }));
  const geo = solid.build();
  if (geo) {
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  }
  if (foliage.length) {
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshLambertMaterial({
      map: leafTexture(), alphaTest: 0.44, side: THREE.DoubleSide,
    }), foliage.length);
    foliage.forEach(({ matrix, color }, i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color);
    });
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  }
}
