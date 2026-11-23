import * as THREE from 'three';
import { distance, type Point } from '../engine/worldCoords';
import { alongFrontage, fences, forecourt, frontage, groundsPoint, hedges, lawns, paths, planters, shelteredParking, trees } from './apartmentLayout';
import { Solid } from './solid';
import { seededRandom, Surface } from './surfaces';

/** Balcony slabs and metal rails along the long faces of the two apartment blocks. */
export class ApartmentBalconies {
  private slabs = new Solid();
  private rails: number[] = [];

  add(a: Point, b: Point, height: number, winding: number) {
    const length = distance(a, b);
    if (length < 3.5) return;
    const dx = (b.x - a.x) / length, dz = (b.z - a.z) / length;
    const nx = dz * winding, nz = -dx * winding;
    const floors = Math.round(height / 3);
    const yaw = Math.atan2(-dz, dx);
    for (let floor = 1; floor < floors; floor++) {
      const y = height * floor / floors;
      this.slabs.box([length, 0.17, 0.77],
        [(a.x + b.x) / 2 + nx * 0.33, y, (a.z + b.z) / 2 + nz * 0.33], '#ddd9c8', [0, yaw, 0]);
      const rail = (t: number, level: number) => [a.x + dx * t + nx * 0.65, y + level, a.z + dz * t + nz * 0.65];
      this.rails.push(...rail(0, 0.99), ...rail(length, 0.99), ...rail(0, 0.18), ...rail(length, 0.18));
      const bars = Math.ceil(length / 0.22);
      for (let i = 0; i <= bars; i++) this.rails.push(...rail(length * i / bars, 0.13), ...rail(length * i / bars, 0.99));
    }
  }

  addTo(scene: THREE.Scene) {
    if (!this.rails.length) return;
    addSolid(scene, this.slabs);
    addLines(scene, this.rails, '#424644');
  }
}

function addSolid(scene: THREE.Scene, solid: Solid) {
  const geometry = solid.build();
  if (!geometry) return;
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
}

function addLines(scene: THREE.Scene, vertices: number[], color: string) {
  if (!vertices.length) return;
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  scene.add(new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color })));
}

function offset(line: Point[], width: number) {
  const normals = line.slice(1).map((b, i) => {
    const a = line[i], length = distance(a, b);
    return { x: (b.z - a.z) / length, z: (a.x - b.x) / length };
  });
  return line.map((p, i) => {
    const a = normals[Math.max(0, i - 1)], b = normals[Math.min(normals.length - 1, i)];
    const scale = width / (1 + a.x * b.x + a.z * b.z);
    return { x: p.x + (a.x + b.x) * scale, z: p.z + (a.z + b.z) * scale };
  });
}

/** A mottled leaf cluster drawn once, then shared by the crossed cards on every plant. */
function leafTexture() {
  const random = seededRandom(10441);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  for (let i = 0; i < 3900; i++) {
    const x = (random() * 2 - 1), y = (random() * 2 - 1);
    if (x * x + y * y > 0.69 + Math.sin(Math.atan2(y, x) * 9) * 0.15 + random() * 0.13) continue;
    const lightness = 17 + random() * 24 - y * 6;
    ctx.fillStyle = `hsl(${78 + random() * 38} ${38 + random() * 32}% ${lightness}%)`;
    ctx.beginPath();
    ctx.ellipse(96 + x * 93, 96 + y * 92, 1.1 + random() * 3.4, 0.8 + random() * 1.75, random() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function addSpeedSigns(scene: THREE.Scene, point: Point) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  function disc(y: number, fill: string) {
    ctx.fillStyle = fill;
    ctx.strokeStyle = '#c14135';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(32, y, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  disc(31, '#efede3');
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#354d64';
  ctx.fillText('20', 32, 43);
  disc(96, '#285487');
  ctx.beginPath();
  ctx.moveTo(13, 77);
  ctx.lineTo(51, 115);
  ctx.stroke();
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.96),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), alphaTest: 0.5, side: THREE.DoubleSide }));
  sign.material.map!.colorSpace = THREE.SRGBColorSpace;
  sign.position.set(point.x - 0.07, 2.55, point.z - 0.07);
  sign.rotation.y = -2.39;
  scene.add(sign);
}

export function addApartmentGrounds(scene: THREE.Scene, textures: { grass: THREE.Texture; paving: THREE.Texture; asphalt: THREE.Texture }) {
  const random = seededRandom(1794);
  const lawn = new Surface(), paving = new Surface(), path = new Surface(), parking = new Surface(), roadPaint = new Surface();
  const hardscape = new Solid(), wood = new Solid();
  const wires: number[] = [];
  const foliage: { matrix: THREE.Matrix4; color: THREE.Color }[] = [];
  const transform = new THREE.Object3D();

  function strip(surface: Surface, line: Point[], width: number, y: number, hex: string) {
    const color = new THREE.Color(hex);
    for (let i = 1; i < line.length; i++) surface.strip(line[i - 1], line[i], width, y, color);
    for (const p of line.slice(1, -1)) surface.disc(p, width / 2, y, color);
  }
  function cluster(p: Point, y: number, width: number, height: number) {
    const angle = random() * Math.PI;
    const color = new THREE.Color().setHSL(0.17 + random() * 0.1, 0.22, 0.77 + random() * 0.18);
    for (let i = 0; i < 3; i++) {
      transform.position.set(p.x, y, p.z);
      transform.rotation.set((random() - 0.5) * 0.46, angle + i * Math.PI / 3, 0, 'YXZ');
      transform.scale.set(width, height, 1);
      transform.updateMatrix();
      foliage.push({ matrix: transform.matrix.clone(), color });
    }
  }

  for (const ring of lawns) lawn.polygon([ring], 0.014, new THREE.Color('#c6d3aa'));
  for (const line of paths) {
    strip(path, line, 2.03, 0.025, '#714e42');
    strip(path, line, 1.83, 0.027, '#4c795e');
  }
  for (const [i, line] of frontage.entries()) {
    strip(paving, offset(line, i ? -1.08 : 1.08), 2.73, 0.030, '#c4c2ab');
    strip(roadPaint, offset(line, i ? 0.33 : -0.33), 0.103, 0.044, '#dfded2');
  }
  parking.polygon([forecourt], 0.026, new THREE.Color('#b6b4a9'));
  for (const { point, yaw } of alongFrontage(shelteredParking, 2.35)) {
    roadPaint.strip({ x: point.x + 1.7, z: point.z }, { x: point.x + 6.05, z: point.z },
      0.08, 0.032, new THREE.Color('#d3ccb7'));
    hardscape.box([0.14, 0.1, 1.28], [point.x + 2.2, 0.055, point.z], '#a6a396', [0, yaw + Math.PI / 2, 0]);
  }
  const [carport] = shelteredParking;
  hardscape.box([3.2, 0.17, 37], [carport.x + 0.3, 2.24, carport.z + 18], '#c4cdbe');
  for (const { point } of alongFrontage(shelteredParking, 5.25, 0)) {
    for (const dx of [-1.12, 1.62]) hardscape.box([0.075, 2.2, 0.075], [point.x + dx, 1.1, point.z], '#87948a');
  }

  for (const { point, yaw } of planters) {
    hardscape.box([0.96, 0.29, 0.62], [point.x, 0.178, point.z], '#dddacf', [0, yaw, 0]);
    hardscape.box([0.81, 0.013, 0.5], [point.x, 0.329, point.z], '#514739', [0, yaw, 0]);
    cluster(point, 0.61, 0.77 + random() * 0.38, 0.57 + random() * 0.25);
  }
  for (const line of hedges) {
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i];
      hardscape.box([distance(a, b), 0.23, 0.78], [(a.x + b.x) / 2, 0.115, (a.z + b.z) / 2],
        '#828577', [0, Math.atan2(a.z - b.z, b.x - a.x), 0]);
    }
    for (const { point } of alongFrontage(line, 0.87)) cluster(point, 0.78, 1.29, 1.1 + random() * 0.27);
  }
  for (const { point: p, height } of trees) {
    wood.rod([p.x, 0, p.z], [p.x, height * 0.69, p.z], height * 0.026, '#5c5040');
    const start = random() * Math.PI * 2;
    for (let i = 0; i < 6; i++) {
      const angle = start + i * Math.PI / 3, reach = height * (0.12 + random() * 0.17);
      const q = { x: p.x + Math.cos(angle) * reach, z: p.z + Math.sin(angle) * reach };
      const y = height * (0.55 + random() * 0.26);
      wood.rod([p.x, y * 0.55, p.z], [q.x, y, q.z], height * 0.013, '#615543', 5);
      cluster(q, y, height * (0.32 + random() * 0.12), height * (0.29 + random() * 0.08));
    }
    cluster(p, height * 0.86, height * 0.46, height * 0.32);
  }

  for (const line of fences) {
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i], length = distance(a, b);
      const bays = Math.ceil(length / 2.2);
      const at = (t: number, height: number): [number, number, number] => [a.x + (b.x - a.x) * t, height, a.z + (b.z - a.z) * t];
      for (let j = 0; j <= bays; j++) hardscape.rod(at(j / bays, 0.03), at(j / bays, 1.5), 0.028, '#567c62', 4);
      for (const y of [0.22, 0.78, 1.46]) hardscape.rod(at(0, y), at(1, y), 0.02, '#65856d', 4);
      const grid = Math.ceil(length / 0.13);
      for (let j = 1; j < grid; j++) wires.push(...at(j / grid, 0.24), ...at(j / grid, 1.44));
      for (let j = 1; j < 10; j++) wires.push(...at(0, 0.24 + j * 0.12), ...at(1, 0.24 + j * 0.12));
    }
  }
  // The lawn on the bend has low linked posts in front of it and an opening towards the path.
  const posts = alongFrontage([groundsPoint(-8, 35.2), groundsPoint(-3, 32), groundsPoint(1.3, 28.2)], 2.05, 0);
  for (const [i, { point: p }] of posts.entries()) {
    hardscape.rod([p.x, 0, p.z], [p.x, 0.64, p.z], 0.028, '#aeada0');
    if (!i) continue;
    const q = posts[i - 1].point;
    wires.push(p.x, 0.61, p.z, (p.x + q.x) / 2, 0.49, (p.z + q.z) / 2,
      (p.x + q.x) / 2, 0.49, (p.z + q.z) / 2, q.x, 0.61, q.z);
  }

  const speedSign = groundsPoint(7.9, 16);
  hardscape.rod([speedSign.x, 0, speedSign.z], [speedSign.x, 2.97, speedSign.z], 0.045, '#8e8d80');
  addSpeedSigns(scene, speedSign);

  // Pocket playground on the north frontage, beside the entrance between the blocks.
  const playground = [[52, -9], [63, -9.8], [64, 5], [53, 5.6]].map(([x, z]) => groundsPoint(x, z));
  path.polygon([playground], 0.022, new THREE.Color('#c3b590'));
  const slide = groundsPoint(58.7, -0.6);
  const steel = '#aebfbd';
  for (const side of [-1, 1]) {
    const x = slide.x + side * 0.29, z = slide.z;
    hardscape.rod([x, 0.12, z + 0.6], [x, 1.82, z], 0.035, steel);
    hardscape.rod([x, 1.82, z], [x, 0.29, z - 2.14], 0.045, steel);
    hardscape.rod([x, 1.68, z], [x, 0.06, z], 0.029, steel);
  }
  for (let i = 1; i <= 5; i++) {
    hardscape.box([0.55, 0.045, 0.13], [slide.x, i * 0.28, slide.z + 0.6 - i * 0.11], '#778a84');
  }
  hardscape.box([0.53, 0.038, 2.63], [slide.x, 1, slide.z - 1.07], steel, [-0.55, 0, 0]);

  const lay = (surface: Surface, map?: THREE.Texture) => surface.addTo(scene, new THREE.MeshLambertMaterial({ vertexColors: true, map }));
  lay(lawn, textures.grass);
  lay(paving, textures.paving);
  lay(parking, textures.asphalt);
  lay(path);
  lay(roadPaint);
  addSolid(scene, hardscape);
  addSolid(scene, wood);
  addLines(scene, wires, '#6c836f');
  const leaves = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshLambertMaterial({
    map: leafTexture(), alphaTest: 0.44, side: THREE.DoubleSide,
  }), foliage.length);
  foliage.forEach(({ matrix, color }, i) => {
    leaves.setMatrixAt(i, matrix);
    leaves.setColorAt(i, color);
  });
  leaves.castShadow = leaves.receiveShadow = true;
  scene.add(leaves);
}
