import * as THREE from 'three';
import { makeStore } from './store';
import { addTownDetails } from './townDetails';
import { distance, type Point } from '../engine/worldCoords';
import { insidePolygon, StreetMap } from '../engine/streetMap';
import { district, type DistrictData, type WalkableDistrict, pavement, roadClass } from './district';
import { facadeTexture, grain, roofTiles, seededRandom, Surface } from './surfaces';

const colour = (hex: string) => new THREE.Color(hex);
const material = (params: THREE.MeshLambertMaterialParameters = {}) =>
  new THREE.MeshLambertMaterial({ vertexColors: true, ...params });
const TILE = 64;

export function makeStreets(scene: THREE.Scene, data: DistrictData, walkable: WalkableDistrict) {
  const asphalt = grain(201, 219, 64);
  const concrete = grain(427, 231, 40);
  // Paving lies only centimetres above the ground. Two 3.5 km triangles lose that much depth precision on some
  // renderers and swallow it, so the ground is tiled and biased away from the camera.
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3500, 3500, 70, 70), new THREE.MeshLambertMaterial({
    color: '#b4ac98', map: concrete.clone(), polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4,
  }));
  ground.material.map!.repeat.set(875, 875);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const park = new Surface();
  for (const rings of data.parks) park.polygon(rings, 0.009, colour('#748a55'));
  park.addTo(scene, material({ map: concrete }));

  const banks = new Surface(), water = new Surface(), curbs = new Surface(), roads = new Surface(), marks = new Surface();
  const embankment = colour('#777e74'), river = colour('#587e83');
  for (const line of data.waterways) {
    for (let i = 1; i < line.length; i++) {
      banks.strip(line[i - 1], line[i], 6.7, 0.012, embankment);
      water.strip(line[i - 1], line[i], 5.3, 0.016, river);
      water.disc(line[i], 2.65, 0.016, river);
    }
  }
  banks.addTo(scene, material({ map: concrete }));
  water.addTo(scene, material());

  const white = colour('#d6d6c5'), amber = colour('#e9b76d');
  const asphaltColors = { main: '#606464', local: '#6a6c69', path: '#9b9a89' };
  const roadEdge = colour('#a7a598'), sidewalk = colour('#c0b9a9');
  const carriageways = new StreetMap(data.roads.filter(road => roadClass(road) !== 'main').map(road => ({
    line: road.line, halfWidth: road.width / 2 + 0.65,
  })), [], 0);
  for (const road of data.roads) {
    const kind = roadClass(road);
    const width = road.width;
    const y = kind === 'main' ? 0.042 : kind === 'local' ? 0.035 : 0.028;
    const colour = new THREE.Color(asphaltColors[kind]);
    const curb = pavement(road);
    for (let i = 1; i < road.line.length; i++) {
      const a = road.line[i - 1], b = road.line[i];
      const length = distance(a, b);
      if (length < 0.05) continue;
      const dx = (b.x - a.x) / length, dz = (b.z - a.z) / length;
      const point = (along: number, across = 0) => ({
        x: a.x + dx * along - dz * across,
        z: a.z + dz * along + dx * across,
      });
      if (curb) {
        curbs.strip(a, b, width + curb * 2 + 0.25, 0.020, roadEdge);
        curbs.disc(a, width / 2 + curb + 0.125, 0.020, roadEdge);
        curbs.strip(a, b, width + curb * 2, 0.022, sidewalk);
        curbs.disc(a, width / 2 + curb, 0.022, sidewalk);
        if (i === road.line.length - 1) curbs.disc(b, width / 2 + curb, 0.022, sidewalk);
      }
      roads.strip(a, b, width, y, colour);
      roads.disc(a, width / 2, y, colour);
      if (i === road.line.length - 1) roads.disc(b, width / 2, y, colour);
      if (kind !== 'main') continue;
      for (let t = 1; t + 2.5 < length; t += 5.8) {
        if (carriageways.onStreet(point(t + 1.25))) continue;
        marks.strip(point(t), point(t + 2.5), 0.12, y + 0.003, road.kind === 'primary' ? amber : white);
      }
      for (const side of [-1, 1]) {
        for (let t = 0.5; t + 2 < length; t += 2) {
          const offset = side * (width / 2 - 0.27);
          if (carriageways.onStreet(point(t + 1, offset))) continue;
          marks.strip(point(t, offset), point(t + 2.01, offset), 0.11, y + 0.003, white);
        }
      }
    }
  }
  curbs.addTo(scene, material({ map: concrete }), false, TILE);
  roads.addTo(scene, material({ map: asphalt }), false, TILE);
  marks.addTo(scene, material({ map: asphalt }), false, TILE);

  makeBuildings(scene, data);
  scene.add(makeStore());
  addStreetDetails(scene, data, walkable);
  addTownDetails(scene, data, walkable);
  addShopSigns(scene, data, walkable);
}

/** Name boards for the shops, clinics and restaurants OpenStreetMap records, hung on the wall facing their street. */
function addShopSigns(scene: THREE.Scene, data: DistrictData, walkable: WalkableDistrict) {
  const streets = new StreetMap(data.roads.map(road => ({ line: road.line, halfWidth: road.width / 2 })), []);
  const columns = 8, rows = 32, cellWidth = 256, cellHeight = 64;
  const canvas = document.createElement('canvas');
  canvas.width = columns * cellWidth;
  canvas.height = rows * cellHeight;
  const ctx = canvas.getContext('2d')!;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const boards = [['#f4f1e6', '#2c3038'], ['#b5302b', '#fff6e6'], ['#f0cf58', '#2b2a22'], ['#2f6a4c', '#f4f1e6'], ['#27406b', '#f4f1e6'], ['#f4f1e6', '#a5332d'], ['#3a3632', '#f1d68a']];
  const store = district.landmarks[0].point;
  const shops = [...data.shops].filter(shop => !/ファミリーマート|FamilyMart/i.test(shop.name))
    .sort((a, b) => distance(a.point, store) - distance(b.point, store)).slice(0, columns * rows);
  const positions: number[] = [], uvs: number[] = [];
  shops.forEach(({ name, point }, i) => {
    const street = streets.nearest(point);
    const reach = Math.max(0.01, street.distance);
    const dx = (street.point.x - point.x) / reach, dz = (street.point.z - point.z) / reach;
    // Step out of the footprint towards the street, then stand just proud of the wall.
    let out = 0;
    while (out < reach && walkable.blockedByWall({ x: point.x + dx * out, z: point.z + dz * out }, 0.05)) out += 0.25;
    if (out >= reach) return;
    const x = point.x + dx * (out + 0.12), z = point.z + dz * (out + 0.12);
    const column = i % columns, row = Math.floor(i / columns);
    const [board, ink] = boards[(i * 5 + name.length) % boards.length];
    ctx.fillStyle = board;
    ctx.fillRect(column * cellWidth, row * cellHeight, cellWidth, cellHeight);
    ctx.fillStyle = ink;
    ctx.font = 'bold 34px "Hiragino Sans", "Yu Gothic", "Noto Sans CJK JP", "Noto Sans JP", sans-serif';
    ctx.fillText(name, (column + 0.5) * cellWidth, (row + 0.52) * cellHeight, cellWidth - 18);
    const half = Math.min(1.5, 0.5 + name.length * 0.14), top = 3.25, bottom = top - half * 0.5;
    const u0 = column / columns + (0.5 - half / 3) / columns, u1 = column / columns + (0.5 + half / 3) / columns;
    const v1 = 1 - row / rows, v0 = v1 - 1 / rows;
    const left = [x + dz * half, z - dx * half], right = [x - dz * half, z + dx * half];
    positions.push(left[0], bottom, left[1], right[0], bottom, right[1], right[0], top, right[1],
      left[0], bottom, left[1], right[0], top, right[1], left[0], top, left[1]);
    uvs.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  scene.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide })));
}

const stucco = ['#ded0ba', '#ede4d1', '#e0c4a8', '#c2c6bf', '#b6b8aa', '#aaadac', '#c8b9ab', '#f0e9d7', '#d6bbab'];
// Grey and brown tiles, with the glazed orange and blue ones that stand out from the air.
const roofColors = ['#535557', '#72675e', '#43474b', '#575b5d', '#636d72', '#8b6657', '#b0663f', '#535557', '#3f5570', '#72675e'];

function makeBuildings(scene: THREE.Scene, data: DistrictData) {
  const walls = Array.from({ length: 4 }, () => new Surface());
  const foundation = new Surface(), roofs = new Surface(), flats = new Surface();
  for (const { rings, height, variant } of data.buildings) {
    const wallsColor = colour(stucco[(variant * 17 + Math.floor(variant / 7)) % stucco.length]);
    const roofColor = colour(roofColors[(variant * 3 + Math.floor(variant / 11)) % roofColors.length]);
    const pitched = rings.length === 1 && rings[0].length === 4 && height < 10 && variant % 4 !== 0;
    const wallHeight = pitched ? height - Math.min(1.2, height * 0.18) : height;
    if (pitched) addRoof(roofs, rings[0], wallHeight, height + 0.4, roofColor);
    else flats.polygon(rings, height, roofColor.clone().lerp(colour('#a49d8e'), 0.45));
    for (const ring of rings) {
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length];
        const length = distance(a, b);
        if (length < 0.06) continue;
        const shade = wallsColor.clone().multiplyScalar(0.92 + (i % 4) * 0.025);
        const panels = Math.max(1, Math.round(length / (height >= 12 ? 2.8 : 2.5)));
        const floors = Math.max(1, Math.round(wallHeight / 2.9));
        const style = (variant + (i % 2) * (variant % 3 === 0 ? 1 : 0)) % walls.length;
        const corners = (bottom: number, top: number) =>
          [[a.x, bottom, a.z], [b.x, bottom, b.z], [b.x, top, b.z], [a.x, top, a.z]] as const;
        const [a0, b0, b1, a1] = corners(0.31, wallHeight);
        const [a2, b2, b3, a3] = corners(0, 0.31);
        if (length < 1.4) foundation.quad([...a0], [...b0], [...b1], [...a1], shade);
        else walls[style].quad([...a0], [...b0], [...b1], [...a1], shade, [[0, 0], [panels, 0], [panels, floors], [0, floors]]);
        foundation.quad([...a2], [...b2], [...b3], [...a3], shade.clone().multiplyScalar(0.58));
      }
    }
  }
  for (let i = 0; i < walls.length; i++) walls[i].addTo(scene, material({ map: facadeTexture(i), side: THREE.DoubleSide }), true, TILE);
  foundation.addTo(scene, material({ map: grain(156, 225, 36), side: THREE.DoubleSide }), true, TILE);
  roofs.addTo(scene, material({ map: roofTiles(), side: THREE.DoubleSide }), true, TILE);
  flats.addTo(scene, material({ map: grain(141), side: THREE.DoubleSide }), true, TILE);
}

export function addBakedShadows(scene: THREE.Scene, data: DistrictData, lightDirection: THREE.Vector3) {
  const [min, max] = district.bounds;
  const padding = 25;
  const width = max.x - min.x + padding * 2, depth = max.z - min.z + padding * 2;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * 2);
  canvas.height = Math.ceil(depth * 2);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / depth,
    (padding - min.x) * canvas.width / width, (padding - min.z) * canvas.height / depth);
  ctx.fillStyle = '#333a39';
  const fill = (polygon: Point[]) => {
    ctx.beginPath();
    ctx.moveTo(polygon[0].x, polygon[0].z);
    for (let i = 1; i < polygon.length; i++) ctx.lineTo(polygon[i].x, polygon[i].z);
    ctx.fill();
  };
  for (const { rings: [ring], height } of data.buildings) {
    const offset = (point: Point) => ({
      x: point.x - lightDirection.x / lightDirection.y * height,
      z: point.z - lightDirection.z / lightDirection.y * height,
    });
    fill(ring.map(offset));
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      fill([a, b, offset(b), offset(a)]);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), new THREE.MeshBasicMaterial({
    map: texture, transparent: true, opacity: 0.34, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
  }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set((min.x + max.x) / 2, 0.046, (min.z + max.z) / 2);
  scene.add(shadow);
}

function addRoof(surface: Surface, ring: Point[], eave: number, peak: number, shade: THREE.Color) {
  const start = distance(ring[0], ring[1]) >= distance(ring[1], ring[2]) ? 0 : 1;
  const [a, b, c, d] = Array.from({ length: 4 }, (_, i) => ring[(start + i) % 4]);
  const length = Math.max(0.1, (distance(a, b) + distance(c, d)) / 2);
  const ends = Math.min(0.5, (distance(a, d) + distance(b, c)) / (4 * length));
  const ridge = (t: number): [number, number, number] =>
    [(a.x + d.x) * (1 - t) / 2 + (b.x + c.x) * t / 2, peak, (a.z + d.z) * (1 - t) / 2 + (b.z + c.z) * t / 2];
  const vertex = (p: Point): [number, number, number] => [p.x, eave, p.z];
  const r1 = ridge(ends), r2 = ridge(1 - ends);
  surface.quad(vertex(a), vertex(b), r2, r1, shade);
  surface.quad(vertex(c), vertex(d), r1, r2, shade);
  surface.triangle(vertex(a), r1, vertex(d), shade);
  surface.triangle(vertex(b), vertex(c), r2, shade);
}

function addStreetDetails(scene: THREE.Scene, data: DistrictData, walkable: WalkableDistrict) {
  const random = seededRandom(63766);
  const poles: THREE.Matrix4[] = [], bases: THREE.Matrix4[] = [], arms: THREE.Matrix4[] = [];
  const trunks: THREE.Matrix4[] = [], crowns: THREE.Matrix4[] = [];
  const wires: number[] = [];
  const placed: Point[] = [];
  const transform = new THREE.Object3D();
  function at(items: THREE.Matrix4[], p: Point, y: number, sx: number, sy: number, sz: number, yaw = 0) {
    transform.position.set(p.x, y, p.z);
    transform.rotation.set(0, yaw, 0);
    transform.scale.set(sx, sy, sz);
    transform.updateMatrix();
    items.push(transform.matrix.clone());
  }

  function tree(p: Point, size: number) {
    at(trunks, p, size * 0.25, size * 0.045, size * 0.5, size * 0.045);
    for (let i = 0; i < 5; i++) {
      const offset = { x: p.x + (random() - 0.5) * size * 0.45, z: p.z + (random() - 0.5) * size * 0.45 };
      const width = size * (0.31 + random() * 0.13);
      at(crowns, offset, size * (0.52 + random() * 0.35), width, width * 0.83, width, random() * 4);
    }
  }

  for (const [outer, ...holes] of data.parks) {
    const minX = Math.min(...outer.map(p => p.x)), maxX = Math.max(...outer.map(p => p.x));
    const minZ = Math.min(...outer.map(p => p.z)), maxZ = Math.max(...outer.map(p => p.z));
    for (let x = minX + 2; x < maxX - 2; x += 7) for (let z = minZ + 2; z < maxZ - 2; z += 7) {
      const p = { x: x + random() * 2, z: z + random() * 2 };
      if (insidePolygon(p, outer) && !holes.some(hole => insidePolygon(p, hole)) && walkable.canStand(p, 0.6)) {
        tree(p, 3.2 + random() * 4);
      }
    }
  }

  for (const road of data.roads) {
    if (!pavement(road)) continue;
    let next = 4 + random() * 5;
    let previous: Point | undefined;
    for (let i = 1; i < road.line.length; i++) {
      const a = road.line[i - 1], b = road.line[i];
      const length = distance(a, b);
      if (length < 0.1) continue;
      const dx = (b.x - a.x) / length, dz = (b.z - a.z) / length;
      const offset = road.width / 2 + pavement(road) * 0.76;
      for (; next < length; next += 20 + random() * 12) {
        const p = { x: a.x + dx * next - dz * offset, z: a.z + dz * next + dx * offset };
        if (!walkable.canStand(p, 0.2) || placed.some(q => distance(p, q) < 9)) continue;
        placed.push(p);
        at(poles, p, 3.65, 0.19, 7.3, 0.19);
        at(bases, p, 0.37, 0.26, 0.74, 0.26);
        at(arms, p, 6.85, 1.05, 0.075, 0.13, Math.atan2(dx, dz));
        if (previous && distance(previous, p) < 48) {
          for (const y of [7.05, 6.65]) {
            for (let j = 0; j < 8; j++) {
              for (const t of [j / 8, (j + 1) / 8]) {
                wires.push(previous.x + (p.x - previous.x) * t,
                  y - t * (1 - t) * 1.65, previous.z + (p.z - previous.z) * t);
              }
            }
          }
        }
        previous = p;
        const plant = { x: p.x - dz * 0.7 - dx * 1.75, z: p.z + dx * 0.7 - dz * 1.75 };
        if (random() < 0.48 && walkable.canStand(plant, 0.55)) tree(plant, 1.4 + random() * 2.7);
      }
      next -= length;
    }
  }

  function instances(geometry: THREE.BufferGeometry, hex: string, transforms: THREE.Matrix4[], varied = false) {
    if (!transforms.length) return;
    const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshLambertMaterial({ color: hex }), transforms.length);
    transforms.forEach((matrix, i) => {
      mesh.setMatrixAt(i, matrix);
      if (varied) mesh.setColorAt(i, new THREE.Color().setHSL(0.21 + random() * 0.07, 0.12, 0.55 + random() * 0.25));
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  const cylinder = new THREE.CylinderGeometry(0.42, 0.54, 1, 8);
  instances(cylinder, '#8d8a81', poles);
  instances(cylinder, '#4c4b48', bases);
  instances(new THREE.BoxGeometry(), '#5f6566', arms);
  instances(cylinder, '#645647', trunks);
  instances(new THREE.IcosahedronGeometry(1, 1), '#8b9b57', crowns, true);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
  scene.add(new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: '#494c47', transparent: true, opacity: 0.62 })));
}
