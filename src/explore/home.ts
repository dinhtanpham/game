import * as THREE from 'three';
import { insidePolygon } from '../engine/streetMap';
import { distance, nearestOnLine, toWorld, type Point } from '../engine/worldCoords';
import { Bicycle } from './bicycle';
import { Solid } from './solid';

type Lot = { buildings: { rings: Point[][] }[]; roads: { line: Point[]; width: number }[] };

/**
 * Her house: the third terraced house from the canal on a lane north of Furukawabashi. The lane has no street-level
 * imagery, so the frontage, the graveyard across the lane and the neighbours' corner follow the aerial view.
 */
const LANE = toWorld([135.5985652, 34.7441078]);
/** Middle of the front wall, with unit vectors along the lane (south-east) and out from the wall (south-west). */
export const HOME = { door: { x: LANE.x - 4.6, z: LANE.z - 4.65 }, along: { x: 0.7355, z: 0.6775 }, out: { x: -0.6775, z: 0.7355 } };
/** Metres along the lane and out from the front wall to world coordinates. */
export function homePoint(along: number, out: number): Point {
  return { x: HOME.door.x + HOME.along.x * along + HOME.out.x * out, z: HOME.door.z + HOME.along.z * along + HOME.out.z * out };
}
const heading = (direction: Point) => Math.atan2(direction.x, -direction.z);
export const homeSpawn = homePoint(0, 1.7);
/** Heading of someone on the lane looking at the front door. */
export const homeFacing = heading({ x: -HOME.out.x, z: -HOME.out.z });
/** Where the bicycle stands against the front wall. */
export const homeRack = { point: homePoint(1.45, 0.42), heading: heading(HOME.along) };
/** The spot across the lane where three neighbours meet with their dogs. */
export const gossipCorner = homePoint(3.4, 2.75);
export const homeFootprint = (data: Lot) => data.buildings.find(({ rings }) => insidePolygon(homePoint(0, -3.5), rings[0]))?.rings[0];

/** Headstones of the graveyard across the lane, in rows square to it and clear of walls and streets. */
export function graves(data: Lot) {
  const walls = data.buildings.map(({ rings }) => rings[0]).filter(ring => distance(ring[0], HOME.door) < 70);
  const roads = data.roads.filter(({ line }) => line.some(p => distance(p, HOME.door) < 90));
  const stones: Point[] = [];
  for (let row = 0; row < 12; row++) {
    // Every fourth row is left open as a path.
    if (row % 4 === 3) continue;
    for (let along = -4.5; along < 23; along += 1.85) {
      const p = homePoint(along, 4.4 + row * 2.2);
      const walled = walls.some(ring => insidePolygon(p, ring) || nearestOnLine(p, [...ring, ring[0]]).distance < 1.3);
      if (!walled && !roads.some(({ line, width }) => nearestOnLine(p, line).distance < width / 2 + 1.1)) stones.push(p);
    }
  }
  return stones;
}

function label(text: string, background: string, ink: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = background;
  ctx.beginPath();
  ctx.roundRect(4, 4, 248, 88, 26);
  ctx.fill();
  ctx.fillStyle = ink;
  ctx.font = 'bold 46px "Noto Sans CJK JP", "Hiragino Sans", "Yu Gothic", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 50, 232);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

/** A floating caption that always faces the camera. */
export function caption(text: string, width: number, background = '#fff8eaf0', ink = '#3b3128') {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: label(text, background, ink), depthWrite: false }));
  sprite.scale.set(width, width * 0.375, 1);
  return sprite;
}

export function makeHome(data: Lot) {
  const group = new THREE.Group();
  const yaw = Math.atan2(HOME.out.x, HOME.out.z);
  // Frontage in wall metres: x along the lane, z out from the wall.
  const front = new THREE.Group();
  front.position.set(HOME.door.x, 0, HOME.door.z);
  front.rotation.y = yaw;
  const solid = new Solid();
  solid.box([4.5, 0.5, 0.024], [0, 0.3, 0.012], '#3d3a38');
  solid.box([0.95, 2.02, 0.045], [-1.35, 1.06, 0.0275], '#4a3327');
  solid.box([0.08, 0.3, 0.013], [-1.02, 1.05, 0.055], '#c9b98c');
  solid.box([1.5, 0.08, 0.06], [-1.35, 2.22, 0.03], '#5d544c');
  solid.box([1.3, 0.12, 0.06], [-1.35, 0.06, 0.03], '#a9a59a');
  // Roll shutter of the ground-floor store room, and the meter box beside it.
  solid.box([2.3, 2.05, 0.04], [0.85, 1.08, 0.02], '#e3e1d8');
  for (let y = 0.2; y < 2.05; y += 0.17) solid.box([2.3, 0.02, 0.02], [0.85, y, 0.043], '#c2c0b6');
  solid.box([0.28, 0.2, 0.03], [-0.62, 1.5, 0.03], '#efe6d2');
  solid.box([0.3, 0.22, 0.06], [-0.62, 1.12, 0.03], '#b3322b');
  // Front rail and laundry fit against the wall beside the narrow shared lane.
  solid.box([4.3, 0.1, 0.06], [0, 3.0, 0.03], '#d8d3c6');
  solid.box([4.3, 0.75, 0.045], [0, 3.42, 0.035], '#8a6a4f');
  solid.rod([-2, 4.55, 0.04], [2, 4.55, 0.04], 0.015, '#b9bcbc');
  [['#f1f0ea', -1.4, 0.7], ['#1d5c64', -0.5, 0.62], ['#e9c7c9', 0.4, 0.55], ['#f1f0ea', 1.3, 0.75]].forEach(([color, x, drop]) =>
    solid.box([0.55, drop as number, 0.02], [x as number, 4.55 - (drop as number) / 2, 0.04], color as string));
  // Pot plants by the door.
  for (const [x, size] of [[-2.05, 0.34], [2.12, 0.28], [-0.42, 0.22]]) {
    solid.rod([x, 0, 0.3], [x, size * 0.9, 0.3], size * 0.55, '#a8674a', 10);
    solid.ball([size * 1.7, size * 1.5, size * 1.7], [x, size * 1.5, 0.3], '#4f7446');
    solid.ball([size * 1.2, size * 1.1, size * 1.2], [x + size * 0.2, size * 2.3, 0.3], '#5f8552');
  }
  const body = new THREE.Mesh(solid.build(), new THREE.MeshLambertMaterial({ vertexColors: true }));
  body.castShadow = body.receiveShadow = true;
  front.add(body);
  const sign = caption('Nhà', 1.5, '#f07a1cf2', '#fffaf0');
  sign.position.set(0, 6.6, 0.4);
  front.add(sign);
  group.add(front);

  // The graveyard: sandy plots, plinths and upright stones.
  const stones = graves(data);
  const pose = new THREE.Object3D();
  const set = (geometry: THREE.BufferGeometry, color: string, y: number, turn = 0) => {
    const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshLambertMaterial({ color }), stones.length);
    stones.forEach((stone, i) => {
      pose.position.set(stone.x, y, stone.z);
      pose.rotation.y = yaw + turn * ((i * 7) % 5 - 2);
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
    });
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  };
  set(new THREE.BoxGeometry(1.8, 0.06, 2.15), '#c7b792', 0.035);
  set(new THREE.BoxGeometry(0.95, 0.3, 0.95), '#9c9c97', 0.2);
  set(new THREE.BoxGeometry(0.6, 0.22, 0.6), '#8a8b88', 0.46);
  set(new THREE.BoxGeometry(0.3, 0.85, 0.3), '#6f7274', 1.0, 0.03);
  return group;
}

/** Bicycles left leaning on walls and fences, as on every back street here. */
export function makeLeftBicycle(point: Point, towards: number, frame: string) {
  const parked = new Bicycle(frame);
  parked.place(point.x, point.z, towards, 0, 1.1, 0.13);
  return parked.root;
}
