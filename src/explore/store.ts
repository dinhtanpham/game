import * as THREE from 'three';
import { toWorld, type Point } from '../engine/worldCoords';
import { Bicycle } from './bicycle';
import { Solid } from './solid';

/**
 * The FamilyMart on Osaka Prefectural Route 15 in Suehirochō. OpenStreetMap maps it as a point only, so the
 * single-storey footprint, the west-facing shopfront and the forecourt car park are laid out by hand around that point.
 */
export const STORE = { center: toWorld([135.594735, 34.740952]), width: 20, depth: 13.5, height: 4.15, yaw: -Math.PI / 2 + 0.105 };
const DOOR = -2.9, FRONT = STORE.depth / 2, LOT = { left: -17, right: 11, depth: 13 };

/** Store-local metres (x along the shopfront, z out towards the road) to world coordinates. */
export function storePoint(x: number, z: number): Point {
  const sin = Math.sin(STORE.yaw), cos = Math.cos(STORE.yaw);
  return { x: STORE.center.x + x * cos + z * sin, z: STORE.center.z - x * sin + z * cos };
}
export const storeFootprint = () => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => storePoint(x * STORE.width / 2, z * FRONT));
export const storeSpawn = storePoint(DOOR, FRONT + 7.5);
/** Heading of someone looking straight at the shopfront. */
export const storeFacing = Math.atan2(-Math.sin(STORE.yaw), Math.cos(STORE.yaw));
/** Where her bicycle stands while she is at work, beside the door. */
export const storeRack = { point: storePoint(DOOR + 2.6, FRONT + 0.6), heading: storeFacing + Math.PI / 2 };
/** Cars left in the forecourt bays, nose towards the shop. */
export const storeParking = [
  { point: storePoint(5.1, FRONT + 3.3), heading: storeFacing, kind: 3 },
  { point: storePoint(-0.1, FRONT + 3.1), heading: storeFacing, kind: 0 },
  { point: storePoint(-13.6, -1.5), heading: storeFacing + Math.PI / 2, kind: 1 },
];

function canvasTexture(width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d')!);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

const green = '#17a34a', blue = '#1479c9';
function logo(ctx: CanvasRenderingContext2D, x: number, y: number, height: number, color = blue) {
  ctx.fillStyle = green;
  ctx.fillRect(x, y, height * 0.95, height * 0.46);
  ctx.fillStyle = '#2aa3dc';
  ctx.fillRect(x, y + height * 0.54, height * 0.95, height * 0.46);
  ctx.fillStyle = color;
  ctx.font = `bold ${height * 1.02}px Arial, Helvetica, sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText('FamilyMart', x + height * 1.2, y + height * 0.54);
}

/** Glazed shopfront: tiled piers, ATM board, sliding doors, posters and the shelves behind the glass. */
function shopfront() {
  const scale = 102.4, height = 2.95 * scale;
  return canvasTexture(2048, Math.round(height), ctx => {
    const m = (value: number) => value * scale;
    ctx.fillStyle = '#e8e5db';
    ctx.fillRect(0, 0, 2048, height);
    const pane = (x: number, width: number, door = false) => {
      const glass = ctx.createLinearGradient(0, 0, 0, height);
      glass.addColorStop(0, '#8fb0b7');
      glass.addColorStop(0.45, '#d9d6bd');
      glass.addColorStop(1, '#7f8c86');
      ctx.fillStyle = '#34383a';
      ctx.fillRect(m(x), m(0.12), m(width), height - m(door ? 0.12 : 0.5));
      ctx.fillStyle = glass;
      ctx.fillRect(m(x) + 5, m(0.12) + 5, m(width) - 10, height - m(door ? 0.12 : 0.5) - 10);
    };
    for (let x = 0.9; x < 18.4; x += 1.75) pane(x, 1.7, Math.abs(x + 0.85 - (DOOR + 10)) < 1.7);
    // Shelves and goods seen through the glass.
    for (let x = 0.9; x < 18.4; x += 0.22) {
      if (Math.abs(x - (DOOR + 10)) < 1.8) continue;
      ctx.fillStyle = ['#d95f4b', '#f0c45a', '#5d9fca', '#f3efe2', '#78b06a', '#e98b3d'][Math.floor(x * 37) % 6];
      ctx.fillRect(m(x), m(1.25 + (Math.floor(x * 11) % 3) * 0.33), m(0.17), m(0.24));
    }
    // Posters, the red ATM board and the frosted panels on the right.
    ctx.fillStyle = '#d6282c';
    ctx.fillRect(m(1.0), m(0.55), m(1.25), m(1.75));
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${m(0.36)}px Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('ATM', m(1.62), m(1.05));
    for (const [x, color] of [[3.2, '#f4e9c8'], [9.6, '#f6d04d'], [10.5, '#e9573f'], [11.5, '#f3f0e6'], [13.4, '#78b7dd']] as [number, string][]) {
      ctx.fillStyle = color;
      ctx.fillRect(m(x), m(1.05), m(0.75), m(1.02));
      ctx.fillStyle = '#3e423f';
      ctx.fillRect(m(x) + 9, m(1.25), m(0.55), 7);
      ctx.fillRect(m(x) + 9, m(1.45), m(0.4), 7);
    }
    ctx.fillStyle = '#f2f3ecd9';
    for (const x of [14.9, 16.65]) ctx.fillRect(m(x) + 5, m(0.95), m(1.7) - 10, m(1.45));
    // Sliding doors with the white vertical lettering.
    ctx.fillStyle = '#34383a';
    ctx.fillRect(m(DOOR + 10) - 4, m(0.12), 8, height);
    ctx.save();
    ctx.translate(m(DOOR + 10 - 0.42), m(1.5));
    ctx.rotate(Math.PI / 2);
    logo(ctx, -m(0.85), -m(0.09), m(0.19), '#ffffff');
    ctx.restore();
    // White tiled plinth and the brown tiled piers.
    ctx.fillStyle = '#f3f1e8';
    ctx.fillRect(0, height - m(0.4), 2048, m(0.4));
    for (const x of [0, 12.25, 19.25]) {
      ctx.fillStyle = '#6a493a';
      ctx.fillRect(m(x), 0, m(0.75), height);
      ctx.fillStyle = '#5a3d30';
      for (let y = 0; y < height; y += 12) ctx.fillRect(m(x), y, m(0.75), 2);
    }
    ctx.fillStyle = '#34383a';
    for (const x of [DOOR + 8.2, DOOR + 11.8]) ctx.fillRect(m(x), m(0.12), m(0.04), height);
  });
}

function fascia() {
  return canvasTexture(1024, 128, ctx => {
    ctx.fillStyle = '#f6f5ee';
    ctx.fillRect(0, 0, 1024, 128);
    logo(ctx, 150, 22, 84);
  });
}

function poleSign() {
  return canvasTexture(256, 512, ctx => {
    ctx.fillStyle = '#f6f5ee';
    ctx.fillRect(0, 0, 256, 512);
    ctx.fillStyle = green;
    ctx.fillRect(0, 0, 256, 30);
    ctx.fillStyle = blue;
    ctx.fillRect(0, 34, 256, 140);
    ctx.fillRect(0, 186, 256, 96);
    ctx.fillRect(0, 300, 120, 200);
    ctx.fillRect(136, 300, 120, 200);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 44px Arial, sans-serif';
    ctx.fillText('FamilyMart', 128, 106, 236);
    ctx.font = 'bold 50px sans-serif';
    ctx.fillText('酒 たばこ', 128, 236, 236);
    ctx.font = 'bold 38px Arial, sans-serif';
    ctx.fillText('銀行', 60, 360, 110);
    ctx.fillText('ATM', 60, 430, 110);
    ctx.font = 'bold 130px Arial, sans-serif';
    ctx.fillText('P', 196, 408);
  });
}

/** Forecourt: bays against the shop, a hatched walkway with a tactile strip to the door, and an accessible bay. */
function forecourt() {
  const scale = 32, width = LOT.right - LOT.left, depth = STORE.depth + LOT.depth;
  return canvasTexture(width * scale, Math.round(depth * scale), ctx => {
    const x = (value: number) => (value - LOT.left) * scale, z = (value: number) => (value + FRONT) * scale;
    ctx.fillStyle = '#55595a';
    ctx.fillRect(0, 0, width * scale, depth * scale);
    for (let i = 0; i < 9000; i++) {
      ctx.fillStyle = i % 2 ? '#00000012' : '#ffffff10';
      ctx.fillRect(Math.random() * width * scale, Math.random() * depth * scale, 2, 2);
    }
    ctx.strokeStyle = ctx.fillStyle = '#e9e8de';
    ctx.lineWidth = 4;
    const line = (x1: number, z1: number, x2: number, z2: number) => {
      ctx.beginPath();
      ctx.moveTo(x(x1), z(z1));
      ctx.lineTo(x(x2), z(z2));
      ctx.stroke();
    };
    for (const bay of [-7.7, -4.3, -1.5, 1.2, 3.8, 6.4, 9]) line(bay, FRONT + 0.9, bay, FRONT + 5.6);
    for (let stripe = FRONT + 1.2; stripe < FRONT + 5.6; stripe += 0.55) line(-4.0, stripe, -1.8, stripe);
    for (let stripe = -5.5; stripe < 6; stripe += 2.6) line(LOT.left + 1, stripe, LOT.left + 5.6, stripe);
    ctx.fillStyle = '#e2a928';
    ctx.fillRect(x(DOOR - 0.22), z(FRONT + 0.3), 0.44 * scale, (LOT.depth - 0.3) * scale);
    // Accessible bay symbol.
    ctx.strokeStyle = '#e9e8de';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(x(-6), z(FRONT + 3.6), 22, 0.3, Math.PI * 1.6);
    ctx.moveTo(x(-6.15), z(FRONT + 2.55));
    ctx.lineTo(x(-6.15), z(FRONT + 3.45));
    ctx.lineTo(x(-5.5), z(FRONT + 3.45));
    ctx.lineTo(x(-5.25), z(FRONT + 4.2));
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x(-6.15), z(FRONT + 2.3), 7, 0, Math.PI * 2);
    ctx.fill();
  });
}

export function makeStore() {
  const group = new THREE.Group();
  group.position.set(STORE.center.x, 0, STORE.center.z);
  group.rotation.y = STORE.yaw;
  const { width, depth, height } = STORE;
  const solid = new Solid();
  solid.box([width, 2.95, depth], [0, 1.475, 0], '#e6e3d8');
  solid.box([width + 0.3, 0.74, depth + 0.3], [0, 3.42, 0], '#f6f5ee');
  solid.box([width + 0.34, 0.07, depth + 0.34], [0, 3.02, 0], blue);
  solid.box([width + 0.34, 0.36, depth + 0.34], [0, height - 0.18, 0], green);
  solid.box([width - 0.6, 0.5, depth - 0.6], [0, height + 0.1, 0], '#bfc1b8');
  for (const x of [-6, -3.4, 1.5, 4.4]) solid.box([1.5, 0.95, 0.9], [x, height + 0.75, -2.2], '#d4d5cd');
  for (const x of [-9.62, 2.62, 9.62]) solid.box([0.76, 2.95, 0.3], [x, 1.475, FRONT + 0.1], '#6a493a');
  // Post box, bins, ashtray stand and wheel stops.
  solid.box([0.5, 1.25, 0.45], [-9.3, 0.63, FRONT + 0.75], '#c8322c');
  for (const [x, color] of [[-5.3, '#8d9390'], [-5.95, '#8d9390'], [-6.6, '#5f8e6c']] as [number, string][]) solid.box([0.55, 0.95, 0.5], [x, 0.48, FRONT + 0.45], color);
  for (const x of [-6, -0.15, 2.5, 5.1, 7.7]) solid.box([1.5, 0.12, 0.16], [x, 0.1, FRONT + 1.15], x === -6 ? '#e2a928' : '#d7d5c9');
  // Orange cones along the kerb, and sales banners on weighted poles facing the road.
  for (const x of [-15.5, -12.5, 9.5]) {
    solid.box([0.36, 0.04, 0.36], [x, 0.07, FRONT + LOT.depth - 0.5], '#e8641c');
    solid.rod([x, 0.07, FRONT + LOT.depth - 0.5], [x, 0.7, FRONT + LOT.depth - 0.5], 0.07, '#f0742a', 8);
    solid.box([0.13, 0.12, 0.13], [x, 0.46, FRONT + LOT.depth - 0.5], '#f3f1ea');
  }
  [[-8.4, '#c8322c'], [-7.4, '#2f9c57'], [6.4, '#3f8ecb'], [7.4, '#c8322c']].forEach(([x, color]) => {
    const z = FRONT + LOT.depth - 1;
    solid.box([0.4, 0.12, 0.4], [x as number, 0.11, z], '#8d9390');
    solid.rod([x as number, 0.1, z], [x as number, 2.6, z], 0.016, '#e9e9e4', 4);
    solid.box([0.55, 1.75, 0.02], [(x as number) + 0.29, 1.7, z], color as string);
    solid.box([0.4, 0.5, 0.025], [(x as number) + 0.29, 2.05, z], '#f6f2e6');
  });
  // Sign pole at the road corner.
  const pole = [LOT.left + 2.2, FRONT + LOT.depth - 1.2];
  solid.rod([pole[0], 0, pole[1]], [pole[0], 7.2, pole[1]], 0.13, '#d9d9d2', 10);
  solid.box([2.3, 4.5, 0.22], [pole[0], 5.6, pole[1]], '#eeeee6');
  const body = new THREE.Mesh(solid.build(), new THREE.MeshLambertMaterial({ vertexColors: true }));
  body.castShadow = body.receiveShadow = true;
  group.add(body);

  const panel = (map: THREE.Texture, w: number, h: number, x: number, y: number, z: number, yaw = 0, lit = false) => {
    const material = lit ? new THREE.MeshBasicMaterial({ map }) : new THREE.MeshLambertMaterial({ map });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw;
    group.add(mesh);
    return mesh;
  };
  panel(shopfront(), width, 2.95, 0, 1.475, FRONT + 0.012);
  const sign = fascia();
  panel(sign, 5.9, 0.74, -1.2, 3.42, FRONT + 0.165, 0, true);
  panel(sign, 5.9, 0.74, -width / 2 - 0.165, 3.42, 1, -Math.PI / 2, true);
  panel(sign, 5.9, 0.74, width / 2 + 0.165, 3.42, 1, Math.PI / 2, true);
  const board = poleSign();
  for (const side of [1, -1]) panel(board, 2.2, 4.4, pole[0], 5.6, pole[1] + side * 0.115, side > 0 ? 0 : Math.PI, true);
  const lot = new THREE.Mesh(new THREE.PlaneGeometry(LOT.right - LOT.left, depth + LOT.depth).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ map: forecourt() }));
  lot.position.set((LOT.left + LOT.right) / 2, 0.046, LOT.depth / 2);
  lot.receiveShadow = true;
  group.add(lot);
  // Customers' bicycles left by the pier.
  [['#4f8f74', -8.5, 0.25], ['#3f66b0', -7.9, 0.1], ['#b9bcbc', 9.0, -0.2]].forEach(([frame, x, turn]) => {
    const parked = new Bicycle(frame as string);
    parked.place(x as number, FRONT + 1.15, Math.PI + (turn as number), 0, 1.1, 0.13);
    group.add(parked.root);
  });
  return group;
}
