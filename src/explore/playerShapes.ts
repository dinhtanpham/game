import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type Vec = [number, number, number];
export type Tint = THREE.ColorRepresentation | ((point: THREE.Vector3, u: number, v: number) => THREE.Color);

/** What she is made of: `skin` and `cloth` take their colours from the vertices, `print` carries the chest print. */
export type PlayerMaterials = {
  skin: THREE.Material; cloth: THREE.Material; hair: THREE.Material; metal: THREE.Material;
  lens: THREE.Material; eye: THREE.Material; print: THREE.Material;
};

export type SurfaceOptions = {
  color?: Tint;
  uv?: (u: number, v: number, point: THREE.Vector3) => [number, number];
  /** The normal to use at a point instead of the sheet's own, for a part that must be lit like what it lies on. */
  normal?: (u: number, v: number, out: THREE.Vector3) => void;
  /** The side the faces must look towards; without it they look away from the middle of the shape. */
  facing?: Vec;
};

export const SKIN = '#e0ac8f', HAIR = '#19171a';

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function smooth(from: number, to: number, x: number) {
  const t = clamp01((x - from) / (to - from));
  return t * t * (3 - 2 * t);
}

/** How far a superellipse of half width `w`, half depth `d` and power `n` reaches in the direction with that sine and cosine. */
export function superellipse(sin: number, cos: number, w: number, d: number, n: number) {
  return (Math.abs(sin / w) ** n + Math.abs(cos / d) ** n) ** (-1 / n);
}

/** A bell around 0 that is 1 at 0 and about 0.37 at `width`. */
export const bell = (x: number, width: number) => Math.exp(-((x / width) ** 2));

/** A smooth curve through the points, which must be given by rising x; it never overshoots them. */
export function profile(points: [number, number][]) {
  const n = points.length;
  const slopes = points.slice(1).map(([x, y], i) => (y - points[i][1]) / (x - points[i][0]));
  const tangents = points.map((_, i) => {
    if (i === 0) return slopes[0];
    if (i === n - 1) return slopes[n - 2];
    const a = slopes[i - 1], b = slopes[i];
    return a * b <= 0 ? 0 : 2 * a * b / (a + b);
  });
  return (x: number) => {
    let i = 0;
    while (i < n - 2 && x > points[i + 1][0]) i++;
    const [x0, y0] = points[i], [x1, y1] = points[i + 1];
    const h = x1 - x0, t = clamp01((x - x0) / h), t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * tangents[i] + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * h * tangents[i + 1];
  };
}

const scratch = new THREE.Color();

function tintAt(tint: Tint | undefined, point: THREE.Vector3, u: number, v: number) {
  return typeof tint === 'function' ? tint(point, u, v) : scratch.set(tint ?? '#ffffff');
}

/**
 * A sheet of `columns` by `rows` cells through the points `at(u, v)` for u and v from 0 to 1. Points that fall
 * together (a seam, a pole) share one normal, so a closed shape shows no edge there.
 */
export function surface(
  columns: number, rows: number, at: (u: number, v: number, out: THREE.Vector3) => void, options: SurfaceOptions = {},
) {
  const count = (columns + 1) * (rows + 1);
  const position = new Float32Array(count * 3), color = new Float32Array(count * 3), uv = new Float32Array(count * 2);
  const point = new THREE.Vector3(), middle = new THREE.Vector3();
  for (let j = 0, k = 0; j <= rows; j++) {
    for (let i = 0; i <= columns; i++, k++) {
      const u = i / columns, v = j / rows;
      at(u, v, point);
      point.toArray(position, k * 3);
      middle.add(point);
      const tint = tintAt(options.color, point, u, v);
      color.set([tint.r, tint.g, tint.b], k * 3);
      uv.set(options.uv ? options.uv(u, v, point) : [u, v], k * 2);
    }
  }
  middle.divideScalar(count);
  const index: number[] = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      const a = j * (columns + 1) + i, b = a + 1, c = a + columns + 1, d = c + 1;
      index.push(a, b, d, a, d, c);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const normal = geometry.getAttribute('normal') as THREE.BufferAttribute;

  let outward = 0;
  const towards = options.facing ? new THREE.Vector3(...options.facing) : null;
  for (let k = 0; k < count; k++) {
    const nx = normal.getX(k), ny = normal.getY(k), nz = normal.getZ(k);
    outward += towards
      ? nx * towards.x + ny * towards.y + nz * towards.z
      : nx * (position[k * 3] - middle.x) + ny * (position[k * 3 + 1] - middle.y) + nz * (position[k * 3 + 2] - middle.z);
  }
  if (outward < 0) {
    for (let k = 0; k < index.length; k += 3) [index[k + 1], index[k + 2]] = [index[k + 2], index[k + 1]];
    geometry.setIndex(index);
    for (let k = 0; k < count * 3; k++) normal.array[k] = -normal.array[k];
  }

  const shared = new Map<string, number[]>();
  for (let k = 0; k < count; k++) {
    const key = `${Math.round(position[k * 3] * 2e5)},${Math.round(position[k * 3 + 1] * 2e5)},${Math.round(position[k * 3 + 2] * 2e5)}`;
    const group = shared.get(key);
    if (group) group.push(k);
    else shared.set(key, [k]);
  }
  const sum = new THREE.Vector3();
  for (const group of shared.values()) {
    if (group.length < 2) continue;
    sum.set(0, 0, 0);
    for (const k of group) sum.x += normal.getX(k), sum.y += normal.getY(k), sum.z += normal.getZ(k);
    if (sum.lengthSq() < 1e-12) continue;
    sum.normalize();
    for (const k of group) normal.setXYZ(k, sum.x, sum.y, sum.z);
  }
  if (options.normal) {
    for (let j = 0, k = 0; j <= rows; j++) {
      for (let i = 0; i <= columns; i++, k++) {
        options.normal(i / columns, j / rows, sum);
        normal.setXYZ(k, sum.x, sum.y, sum.z);
      }
    }
  }
  return geometry;
}

export type TubeOptions = SurfaceOptions & {
  /** The path closes on itself. */
  loop?: boolean;
  /** How much of each end, as a fraction of the path, rounds off to a point. */
  caps?: [number, number];
  /** A direction never along the path; the tube's width is measured across it and its depth along it. */
  ref?: Vec;
  rows?: number;
};

/**
 * A tube of `sides` faces along a smooth path through `points`. `radius(t)` gives its half width, or
 * [half width, half depth], at t from 0 to 1 along the path.
 */
export function tube(
  points: Vec[], radius: number | [number, number] | ((t: number) => number | [number, number]), sides: number, options: TubeOptions = {},
) {
  const path = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), options.loop ?? false, 'centripetal');
  const ref = new THREE.Vector3(...(options.ref ?? [0, 0, 1]));
  const [capStart, capEnd] = options.caps ?? [0, 0];
  // Rows along the path: even in between, and a quarter circle's worth on each rounded end.
  const stops: number[] = [], body = options.rows ?? points.length * 4;
  if (capStart) for (let k = 0; k < 3; k++) stops.push(capStart * (1 - Math.cos(k * Math.PI / 6)));
  for (let k = 0; k <= body; k++) stops.push(mix(capStart, 1 - capEnd, k / body));
  if (capEnd) for (let k = 2; k >= 0; k--) stops.push(1 - capEnd * (1 - Math.cos(k * Math.PI / 6)));
  const centre = new THREE.Vector3(), tangent = new THREE.Vector3(), across = new THREE.Vector3(), along = new THREE.Vector3();
  return surface(sides, stops.length - 1, (u, row, out) => {
    const v = stops[Math.round(row * (stops.length - 1))];
    path.getPoint(v, centre);
    path.getTangent(v, tangent);
    across.crossVectors(tangent, ref).normalize();
    along.crossVectors(across, tangent).normalize();
    const size = typeof radius === 'function' ? radius(v) : radius;
    let [width, depth] = typeof size === 'number' ? [size, size] : size;
    const cap = v < capStart ? Math.sqrt(1 - (1 - v / capStart) ** 2) : v > 1 - capEnd ? Math.sqrt(1 - (1 - (1 - v) / capEnd) ** 2) : 1;
    width *= cap, depth *= cap;
    const angle = u * Math.PI * 2;
    out.copy(centre).addScaledVector(across, Math.cos(angle) * width).addScaledVector(along, Math.sin(angle) * depth);
  }, options);
}

/** Gives a ready-made three.js shape the colour attribute that merged parts share. */
export function tinted(geometry: THREE.BufferGeometry, tint: Tint) {
  const position = geometry.getAttribute('position');
  const color = new Float32Array(position.count * 3), point = new THREE.Vector3();
  for (let k = 0; k < position.count; k++) {
    const c = tintAt(tint, point.fromBufferAttribute(position, k), 0, 0);
    color.set([c.r, c.g, c.b], k * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
  return geometry;
}

/** One geometry out of many, so that parts sharing a bone and a material cost one draw call. */
export function merge(parts: THREE.BufferGeometry[]) {
  const merged = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();
  return merged;
}

/** A copy of the shape mirrored in x, for her other side. */
export function mirrored(geometry: THREE.BufferGeometry) {
  const copy = geometry.clone().scale(-1, 1, 1);
  const index = copy.getIndex()!;
  for (let k = 0; k < index.count; k += 3) {
    const b = index.getX(k + 1);
    index.setX(k + 1, index.getX(k + 2));
    index.setX(k + 2, b);
  }
  return copy;
}

export function meshOf(geometry: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D, shadows = true) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = shadows;
  mesh.receiveShadow = shadows;
  parent.add(mesh);
  return mesh;
}
