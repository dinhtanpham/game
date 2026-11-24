import * as THREE from 'three';
import { makeStore } from './store';
import { addTownDetails } from './townDetails';
import { addViaductStreet } from './viaductStreet';
import { distance, nearestOnLine, type Point } from '../engine/worldCoords';
import { insidePolygon, StreetMap } from '../engine/streetMap';
import { district, type DistrictData, type WalkableDistrict, pavement, roadClass } from './district';
import { leafTexture, photo, seededRandom, Surface } from './surfaces';
import { Solid } from './solid';
import { addShopFronts } from './shopFronts';
import { hasSurveySign, overlapsShopFront } from './shops';
import { addApartmentGrounds, ApartmentBalconies } from './apartmentGrounds';
import { isApartmentBlock } from './apartmentLayout';
import { addOwadaDistrict, hasOwadaDistrict, SEVEN_ELEVEN } from './owadaDistrict';
import { KERB_EDGE, StreetClearance } from './streetClearance';

const colour = (hex: string) => new THREE.Color(hex);
const material = (params: THREE.MeshLambertMaterialParameters = {}) =>
  new THREE.MeshLambertMaterial({ vertexColors: true, ...params });
const TILE = 64;

export function makeStreets(scene: THREE.Scene, data: DistrictData, walkable: WalkableDistrict) {
  const clearance = new StreetClearance(data.roads);
  const asphalt = photo('asphalt');
  asphalt.repeat.set(2.5, 2.5);
  const concrete = photo('concrete');
  // Paving lies only centimetres above the ground. Two 3.5 km triangles lose that much depth precision on some
  // renderers and swallow it, so the ground is tiled and biased away from the camera.
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3500, 3500, 70, 70), new THREE.MeshLambertMaterial({
    color: '#f1e9d8', map: photo('concrete'), polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4,
  }));
  ground.material.map!.repeat.set(1200, 1200);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const park = new Surface();
  const grass = photo('grass');
  for (const rings of data.parks) park.polygon(rings, 0.009, colour('#f2f4e6'));
  park.addTo(scene, material({ map: grass }));

  const banks = new Surface(), water = new Surface(), curbs = new Surface(), roads = new Surface(), marks = new Surface();
  const embankment = colour('#a6a8a2'), river = new THREE.Color(1.5, 2, 2.5);
  for (const line of data.waterways) {
    for (let i = 1; i < line.length; i++) {
      banks.strip(line[i - 1], line[i], 6.7, 0.012, embankment);
      water.strip(line[i - 1], line[i], 5.3, 0.016, river);
      water.disc(line[i], 2.65, 0.016, river);
    }
  }
  banks.addTo(scene, material({ map: concrete }));
  water.addTo(scene, material({ map: photo('water') }));

  const white = colour('#d6d6c5'), amber = colour('#e9b76d'), orange = colour('#e8912f'), cycle = colour('#3f7fd0');
  // Tints multiply the photographs, so they sit near white; a footpath is paler than the tarmac it is drawn with.
  const asphaltColors = { main: colour('#c4c6c6'), local: colour('#d9dad7'), path: new THREE.Color(1.55, 1.52, 1.4) };
  const roadEdge = colour('#dedcd4'), sidewalk = colour('#fffaf0');
  const carriageways = new StreetMap(data.roads.filter(road => roadClass(road) !== 'main').map(road => ({
    line: road.line, halfWidth: road.width / 2 + 0.65,
  })), [], 0);
  for (const road of data.roads) {
    const kind = roadClass(road);
    const width = road.width;
    const y = kind === 'main' ? 0.042 : kind === 'local' ? 0.035 : 0.028;
    const colour = asphaltColors[kind];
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
        curbs.strip(a, b, width + (curb + KERB_EDGE) * 2, 0.020, roadEdge);
        curbs.disc(a, width / 2 + curb + KERB_EDGE, 0.020, roadEdge);
        if (i === road.line.length - 1) curbs.disc(b, width / 2 + curb + KERB_EDGE, 0.020, roadEdge);
        curbs.strip(a, b, width + curb * 2, 0.022, sidewalk);
        curbs.disc(a, width / 2 + curb, 0.022, sidewalk);
        if (i === road.line.length - 1) curbs.disc(b, width / 2 + curb, 0.022, sidewalk);
      }
      roads.strip(a, b, width, y, colour);
      roads.disc(a, width / 2, y, colour);
      if (i === road.line.length - 1) roads.disc(b, width / 2, y, colour);
      if (kind !== 'main') continue;
      // The prefectural road has an unbroken orange centre line and blue arrows marking where bicycles ride.
      const solidLine = road.kind === 'secondary';
      for (let t = solidLine ? 0 : 1; t + 2.5 < length + (solidLine ? 2.5 : 0); t += solidLine ? 2.5 : 5.8) {
        if (carriageways.onStreet(point(t + 1.25))) continue;
        marks.strip(point(t), point(Math.min(length, t + 2.5)), 0.12, y + 0.003, road.kind === 'primary' ? amber : solidLine ? orange : white);
      }
      if (solidLine) {
        for (const side of [-1, 1]) {
          const offset = side * (width / 2 - 0.85);
          for (let t = 4; t + 2 < length; t += 11) {
            if (carriageways.onStreet(point(t, offset))) continue;
            for (const leg of [-1, 1]) marks.strip(point(t + side * 0.45, offset + leg * 0.3), point(t - side * 0.45, offset), 0.13, y + 0.003, cycle);
          }
        }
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
  const paving = photo('paving');
  paving.repeat.set(2, 2);
  curbs.addTo(scene, material({ map: paving }), false, TILE);
  roads.addTo(scene, material({ map: asphalt }), false, TILE);
  marks.addTo(scene, material(), false, TILE);

  makeBuildings(scene, data, clearance);
  if (data.buildings.some(({ rings }) => isApartmentBlock(rings[0]))) addApartmentGrounds(scene, { grass, paving, asphalt });
  scene.add(makeStore());
  addStreetDetails(scene, data, walkable);
  addTownDetails(scene, data, walkable);
  if (hasOwadaDistrict(data)) addOwadaDistrict(scene, data, walkable);
  addViaductStreet(scene, data);
  addShopSigns(scene, data, walkable, clearance);
  addShopFronts(scene, clearance);
}

/** Name boards for the shops, clinics and restaurants OpenStreetMap records, hung on the wall facing their street. */
function addShopSigns(scene: THREE.Scene, data: DistrictData, walkable: WalkableDistrict, clearance: StreetClearance) {
  const streets = new StreetMap(data.roads.map(road => ({ line: road.line, halfWidth: road.width / 2 })), []);
  const columns = 8, rows = 40, cellWidth = 256, cellHeight = 64;
  const canvas = document.createElement('canvas');
  canvas.width = columns * cellWidth;
  canvas.height = rows * cellHeight;
  const ctx = canvas.getContext('2d')!;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const boards = [['#f4f1e6', '#2c3038'], ['#b5302b', '#fff6e6'], ['#f0cf58', '#2b2a22'], ['#2f6a4c', '#f4f1e6'], ['#27406b', '#f4f1e6'], ['#f4f1e6', '#a5332d'], ['#3a3632', '#f1d68a']];
  const store = district.landmarks[0].point;
  const customShops = [store, SEVEN_ELEVEN.center, { x: 365, z: 86 }];
  const shops = data.shops.filter(shop => !hasSurveySign(shop.name, shop.point) && customShops.every(c => distance(shop.point, c) > 28))
    .sort((a, b) => distance(a.point, store) - distance(b.point, store)).slice(0, columns * rows);
  const positions: number[] = [], uvs: number[] = [];
  const awnings = new Solid();
  const awningColors = ['#2e5d4b', '#8d362d', '#2b476b', '#b56e2d', '#495259', '#6e4738'];
  shops.forEach(({ name, point }, i) => {
    const street = streets.nearest(point);
    const reach = Math.max(0.01, street.distance);
    const dx = (street.point.x - point.x) / reach, dz = (street.point.z - point.z) / reach;
    // Step out of the footprint towards the street, then stand just proud of the wall.
    let out = 0;
    while (out < reach && walkable.blockedByWall({ x: point.x + dx * out, z: point.z + dz * out }, 0.05)) out += 0.25;
    if (out >= reach) return;
    const x = point.x + dx * (out + 0.12), z = point.z + dz * (out + 0.12);
    if (overlapsShopFront({ x, z }, 1.5)) return;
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
    const canopy = (along: number, out: number) => ({ x: x + dz * along + dx * out, z: z - dx * along + dz * out });
    if (reach > 2.2 && !clearance.overlaps([canopy(-half, 0), canopy(half, 0), canopy(half, 0.81), canopy(-half, 0.81)])) {
      const yaw = Math.atan2(dx, dz);
      awnings.box([half * 1.9, 0.08, 0.85], [x + dx * 0.36, 2.52, z + dz * 0.36], awningColors[i % awningColors.length], [0.24, yaw, 0]);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  scene.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide })));
  const awningMesh = awnings.build();
  if (awningMesh) {
    const mesh = new THREE.Mesh(awningMesh, new THREE.MeshLambertMaterial({ vertexColors: true }));
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  }
}

// Grey and brown tiles, with the glazed orange and blue ones that stand out from the air.
const roofColors = ['#535557', '#72675e', '#43474b', '#575b5d', '#636d72', '#8b6657', '#b0663f', '#535557', '#3f5570', '#72675e'];
/**
 * `facades.jpg` holds eight wall bays, four across and two down: six houses, then a block of flats and a workshop.
 * Each is `BAY` metres wide and two storeys tall: the lower half is a ground floor, the upper half an upper floor.
 * The numbers are the share of each bay's width, at its left edge, that is bare wall on both floors.
 */
const BAY = 4.2, STOREY = 3;
const margins = [0.12, 0.15, 0.09, 0.1, 0.14, 0.06, 0.09, 0.07];
const FLATS = 6, WORKS = 7;

function area(ring: Point[]) {
  let sum = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    sum += a.x * b.z - b.x * a.z;
  }
  return sum / 2;
}

/** One wall from `a` to `b`: whole bays in the middle, bare wall filling what is left over, one photographed storey per floor. */
function addWall(surface: Surface, a: Point, b: Point, top: number, style: number, shade: THREE.Color) {
  const margin = margins[style], column = style % 4, row = 1 - Math.floor(style / 4);
  const length = distance(a, b);
  const floors = Math.max(1, Math.round(top / STOREY));
  let bays = Math.round(length / BAY);
  if (!bays && length >= 3) bays = 1;
  const bay = bays ? Math.min(length / bays, BAY * 1.12) : 0;
  const pad = (length - bays * bay) / 2;
  const spans: [from: number, to: number, u0: number, u1: number][] = [];
  // Bare wall is the left margin of the picture, stretched a little and laid alternately forwards and backwards.
  const bare = (from: number, to: number) => {
    if (to <= from) return;
    const strips = Math.max(1, Math.ceil((to - from - 0.01) / 1.5));
    for (let i = 0; i < strips; i++) {
      const ends = [0.01, margin - 0.01];
      spans.push([from + (to - from) * i / strips, from + (to - from) * (i + 1) / strips, ends[i % 2], ends[1 - i % 2]]);
    }
  };
  bare(0, pad);
  for (let i = 0; i < bays; i++) spans.push([pad + i * bay, pad + (i + 1) * bay, 0.004, 0.996]);
  bare(pad + bays * bay, length);
  const at = (t: number, y: number): [number, number, number] => [a.x + (b.x - a.x) * t / length, y, a.z + (b.z - a.z) * t / length];
  for (let floor = 0; floor < floors; floor++) {
    const y0 = top * floor / floors, y1 = top * (floor + 1) / floors;
    const v0 = (row + (floor ? 0.502 : 0.003)) / 2, v1 = (row + (floor ? 0.997 : 0.498)) / 2;
    for (const [from, to, left, right] of spans) {
      const u0 = (column + left) / 4, u1 = (column + right) / 4;
      surface.quad(at(from, y0), at(to, y0), at(to, y1), at(from, y1), shade, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
    }
  }
}

function makeBuildings(scene: THREE.Scene, data: DistrictData, clearance: StreetClearance) {
  const walls = new Surface();
  const roofs = new Surface(), flats = new Surface();
  const balconies = new ApartmentBalconies();
  for (const { rings, height, variant } of data.buildings) {
    const signedArea = area(rings[0]), size = Math.abs(signedArea);
    const hasBalcony = isApartmentBlock(rings[0]);
    const style = height >= 9.5 ? FLATS : size > 320 ? WORKS : (variant * 7 + Math.floor(variant / 5)) % FLATS;
    const tint = 0.9 + ((variant * 13) % 7) * 0.025;
    const wallsColor = new THREE.Color(tint, tint * (0.985 + (variant % 3) * 0.01), tint * (0.96 + (variant % 4) * 0.015));
    const roofColor = colour(roofColors[(variant * 3 + Math.floor(variant / 11)) % roofColors.length]).multiplyScalar(2.1);
    const pitched = rings.length === 1 && height < 10 && size < 320 && (rings[0].length !== 4 || variant % 4 !== 0);
    const eave = height - Math.min(1.2, height * 0.18);
    const hasPitchedRoof = pitched && addRoof(roofs, rings[0], eave, height + 0.4, roofColor, clearance);
    if (!hasPitchedRoof) {
      flats.polygon(rings, height, pitched ? roofColor : colour('#d8d6d0'));
    }
    for (const ring of rings) {
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length];
        if (distance(a, b) < 0.0001) continue;
        addWall(walls, a, b, hasPitchedRoof ? eave : height, style, wallsColor.clone().multiplyScalar(0.94 + (i % 4) * 0.02));
        if (hasBalcony && ring === rings[0]) {
          const scale = 0.715 * Math.sign(signedArea) / distance(a, b);
          const outer = (p: Point) => ({ x: p.x + (b.z - a.z) * scale, z: p.z - (b.x - a.x) * scale });
          if (!clearance.overlaps([a, b, outer(b), outer(a)])) balconies.add(a, b, height, Math.sign(signedArea));
        }
      }
    }
  }
  walls.addTo(scene, material({ map: photo('facades'), side: THREE.DoubleSide }), true, TILE);
  roofs.addTo(scene, material({ map: photo('roof'), side: THREE.DoubleSide }), true, TILE);
  flats.addTo(scene, material({ map: photo('rooftop'), side: THREE.DoubleSide }), true, TILE);
  balconies.addTo(scene);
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

const EAVE = 0.45, TILES = 2.4;

/**
 * A tiled roof over a house: hipped over a four-cornered plan, otherwise sloping in from every wall to a flat crown.
 * The eaves overhang the walls. Returns false when the plan is too awkward to roof this way.
 */
function addRoof(surface: Surface, ring: Point[], eave: number, peak: number, shade: THREE.Color, clearance: StreetClearance) {
  const vertex = (p: Point, y: number): [number, number, number] => [p.x, y, p.z];
  const sign = area(ring) > 0 ? 1 : -1;
  const count = ring.length;
  // Each corner moved along the bisector of its two walls: outwards for the eaves, inwards for the crown.
  const moved = (by: number) => ring.map((p, i) => {
    const before = ring[(i + count - 1) % count], after = ring[(i + 1) % count];
    const d1 = distance(before, p) || 1, d2 = distance(p, after) || 1;
    const n1 = { x: (p.z - before.z) / d1 * sign, z: -(p.x - before.x) / d1 * sign };
    const n2 = { x: (after.z - p.z) / d2 * sign, z: -(after.x - p.x) / d2 * sign };
    const scale = by / Math.max(0.35, 1 + n1.x * n2.x + n1.z * n2.z);
    return { x: p.x + (n1.x + n2.x) * scale, z: p.z + (n1.z + n2.z) * scale };
  });
  const slope = (lowA: Point, lowB: Point, highB: Point, highA: Point, low: number, high: number) => {
    const run = distance(lowA, lowB) / TILES;
    const rise = Math.hypot(nearestOnLine(highA, [lowA, lowB]).distance, high - low) / TILES;
    const along = (p: Point) => ((p.x - lowA.x) * (lowB.x - lowA.x) + (p.z - lowA.z) * (lowB.z - lowA.z)) / (distance(lowA, lowB) * TILES || 1);
    if (distance(highA, highB) < 0.01) surface.triangle(vertex(lowA, low), vertex(lowB, low), vertex(highA, high), shade, [[0, 0], [run, 0], [along(highA), rise]]);
    else surface.quad(vertex(lowA, low), vertex(lowB, low), vertex(highB, high), vertex(highA, high), shade, [[0, 0], [run, 0], [along(highB), rise], [along(highA), rise]]);
  };
  const overhang = moved(EAVE);
  const outer = clearance.overlaps(overhang) ? ring : overhang;
  const extension = outer === ring ? 0 : EAVE;
  if (count === 4) {
    const start = distance(ring[0], ring[1]) >= distance(ring[1], ring[2]) ? 0 : 1;
    const [a, b, c, d] = Array.from({ length: 4 }, (_, i) => outer[(start + i) % 4]);
    const length = Math.max(0.1, (distance(a, b) + distance(c, d)) / 2);
    const half = (distance(a, d) + distance(b, c)) / 4;
    const ends = Math.min(0.5, half / length);
    const low = eave - extension * (peak - eave) / Math.max(1, half);
    const ridge = (t: number) => ({ x: (a.x + d.x) * (1 - t) / 2 + (b.x + c.x) * t / 2, z: (a.z + d.z) * (1 - t) / 2 + (b.z + c.z) * t / 2 });
    const r1 = ridge(ends), r2 = ridge(1 - ends);
    slope(a, b, r2, r1, low, peak);
    slope(c, d, r1, r2, low, peak);
    slope(d, a, r1, r1, low, peak);
    slope(b, c, r2, r2, low, peak);
    return true;
  }
  const inset = 1.7;
  const crown = moved(-inset);
  // A crown that crosses itself or leaves the plan means the house is too thin or too crooked here.
  if (Math.sign(area(crown)) !== sign || Math.abs(area(crown)) < 4 || crown.some(p => !insidePolygon(p, ring))) return false;
  if (clearance.overlaps(crown) ||
      outer.some((p, i) => {
        const next = (i + 1) % count;
        return clearance.overlaps([p, outer[next], crown[next], crown[i]]);
      })) return false;
  const high = Math.min(peak, eave + 1.25), low = eave - extension * (high - eave) / inset;
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    if (sign > 0) slope(outer[i], outer[j], crown[j], crown[i], low, high);
    else slope(outer[j], outer[i], crown[i], crown[j], low, high);
  }
  surface.polygon([crown], high, shade);
  return true;
}

function addStreetDetails(scene: THREE.Scene, data: DistrictData, walkable: WalkableDistrict) {
  const random = seededRandom(63766);
  const poles: THREE.Matrix4[] = [], bases: THREE.Matrix4[] = [], arms: THREE.Matrix4[] = [], guards: THREE.Matrix4[] = [], stripes: THREE.Matrix4[] = [];
  const trunks: THREE.Matrix4[] = [];
  const leaves: { matrix: THREE.Matrix4; color: THREE.Color }[] = [];
  const wires: number[] = [];
  const placed: Point[] = [];
  const furniture = new Solid();
  const transform = new THREE.Object3D();
  function at(items: THREE.Matrix4[], p: Point, y: number, sx: number, sy: number, sz: number, yaw = 0) {
    transform.position.set(p.x, y, p.z);
    transform.rotation.set(0, yaw, 0);
    transform.scale.set(sx, sy, sz);
    transform.updateMatrix();
    items.push(transform.matrix.clone());
  }

  function leafCluster(p: Point, y: number, width: number, height: number) {
    const angle = random() * Math.PI;
    const color = new THREE.Color().setHSL(0.18 + random() * 0.1, 0.22, 0.72 + random() * 0.2);
    for (let i = 0; i < 3; i++) {
      transform.position.set(p.x, y, p.z);
      transform.rotation.set((random() - 0.5) * 0.42, angle + i * Math.PI / 3, 0, 'YXZ');
      transform.scale.set(width, height, 1);
      transform.updateMatrix();
      leaves.push({ matrix: transform.matrix.clone(), color });
    }
  }

  function tree(p: Point, size: number) {
    at(trunks, p, size * 0.32, size * 0.048, size * 0.64, size * 0.048);
    const start = random() * Math.PI * 2;
    for (let i = 0; i < 4; i++) {
      const a = start + i * Math.PI / 2 + (random() - 0.5) * 0.4;
      const reach = size * (0.14 + random() * 0.14);
      const q = { x: p.x + Math.cos(a) * reach, z: p.z + Math.sin(a) * reach };
      const y = size * (0.56 + random() * 0.24);
      leafCluster(q, y, size * (0.38 + random() * 0.12), size * (0.32 + random() * 0.1));
    }
    leafCluster(p, size * 0.84, size * 0.46, size * 0.34);
  }

  for (const [outer, ...holes] of data.parks) {
    const minX = Math.min(...outer.map(p => p.x)), maxX = Math.max(...outer.map(p => p.x));
    const minZ = Math.min(...outer.map(p => p.z)), maxZ = Math.max(...outer.map(p => p.z));
    let benchPlaced = false;
    for (let x = minX + 2; x < maxX - 2; x += 7) for (let z = minZ + 2; z < maxZ - 2; z += 7) {
      const p = { x: x + random() * 2, z: z + random() * 2 };
      if (insidePolygon(p, outer) && !holes.some(hole => insidePolygon(p, hole)) && walkable.canStand(p, 0.6)) {
        if (!benchPlaced && random() < 0.35) {
          furniture.box([1.6, 0.08, 0.45], [p.x, 0.44, p.z], '#9a6e46');
          furniture.box([1.6, 0.32, 0.07], [p.x, 0.72, p.z - 0.19], '#9a6e46');
          for (const dx of [-0.65, 0.65]) furniture.box([0.08, 0.44, 0.42], [p.x + dx, 0.22, p.z], '#4c5250');
          benchPlaced = true;
        } else {
          tree(p, 3.4 + random() * 3.8);
        }
      }
    }
  }

  // Trees and low shrubs along the Furu River banks where space is clear of streets and buildings.
  for (const line of data.waterways) {
    let along = 6;
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i], length = distance(a, b);
      if (length < 0.5) continue;
      const dx = (b.x - a.x) / length, dz = (b.z - a.z) / length;
      for (; along < length; along += 13 + random() * 7) {
        for (const side of [-1, 1]) {
          if (random() > 0.52) continue;
          const p = { x: a.x + dx * along - dz * side * 4.7, z: a.z + dz * along + dx * side * 4.7 };
          if (!walkable.canStand(p, 0.55)) continue;
          if (data.roads.some(({ line: r, width }) => nearestOnLine(p, r).distance < width / 2 + 1.1)) continue;
          if (random() < 0.65) tree(p, 2.8 + random() * 2.8);
          else leafCluster(p, 0.68, 1.35, 1.05);
        }
      }
      along -= length;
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
        // Many poles wear a yellow and black striped guard at bumper height.
        if (placed.length % 2) {
          at(guards, p, 1.2, 0.235, 1.0, 0.235);
          for (const y of [0.95, 1.25, 1.55]) at(stripes, p, y, 0.24, 0.13, 0.24);
        }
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
  instances(cylinder, '#e6c21f', guards);
  instances(cylinder, '#26251f', stripes);
  instances(new THREE.BoxGeometry(), '#5f6566', arms);
  instances(cylinder, '#645647', trunks);
  if (leaves.length) {
    const foliage = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshLambertMaterial({
      map: leafTexture(), alphaTest: 0.44, side: THREE.DoubleSide,
    }), leaves.length);
    leaves.forEach(({ matrix, color }, i) => {
      foliage.setMatrixAt(i, matrix);
      foliage.setColorAt(i, color);
    });
    foliage.castShadow = foliage.receiveShadow = true;
    scene.add(foliage);
  }
  const benchGeo = furniture.build();
  if (benchGeo) {
    const mesh = new THREE.Mesh(benchGeo, new THREE.MeshLambertMaterial({ vertexColors: true }));
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
  scene.add(new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: '#494c47', transparent: true, opacity: 0.62 })));
}
