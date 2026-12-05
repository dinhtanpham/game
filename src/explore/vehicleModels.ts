import * as THREE from 'three';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** A point on a vehicle's side: metres forward of its middle, and metres up. */
type P = [forward: number, up: number];
type V = [x: number, y: number, z: number];
const GLASS = '#141b1f', LAMP = '#fff6d8', TAIL = '#c4231b', DARK = '#1b1c1e', STEEL = '#b9bdc0';

/** Collects a vehicle as two meshes: bodywork that takes the car's own colour, and trim with colours of its own. */
class Builder {
  private paint: THREE.BufferGeometry[] = [];
  private trim: THREE.BufferGeometry[] = [];

  add(geometry: THREE.BufferGeometry, color?: string) {
    const part = geometry.index ? geometry.toNonIndexed() : geometry;
    part.deleteAttribute('uv');
    if (color) {
      const { r, g, b } = new THREE.Color(color);
      const colors = new Float32Array(part.getAttribute('position').count * 3);
      for (let i = 0; i < colors.length; i += 3) colors.set([r, g, b], i);
      part.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    }
    (color ? this.trim : this.paint).push(part);
    return part;
  }

  /** A side outline with rounded corners, pushed across the vehicle's width with rounded edges. */
  slab(points: P[], width: number, color?: string, bevel = 0.07, round = 0.12, x = 0) {
    const shape = new THREE.Shape();
    points.forEach(([f, y], i) => {
      const [pf, py] = points[(i + points.length - 1) % points.length], [nf, ny] = points[(i + 1) % points.length];
      const before = Math.hypot(f - pf, y - py), after = Math.hypot(nf - f, ny - y);
      const r = Math.min(round, before / 2.2, after / 2.2);
      const ax = f + (pf - f) / before * r, ay = y + (py - y) / before * r;
      if (i) shape.lineTo(ax, ay); else shape.moveTo(ax, ay);
      shape.quadraticCurveTo(f, y, f + (nf - f) / after * r, y + (ny - y) / after * r);
    });
    shape.closePath();
    const edge = Math.min(bevel, width / 2.2);
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: width - 2 * edge, bevelEnabled: true, bevelThickness: edge, bevelSize: edge, bevelOffset: -edge, bevelSegments: 1, curveSegments: 2,
    });
    geometry.translate(0, 0, edge - width / 2);
    return this.add(geometry.rotateY(Math.PI / 2).translate(x, 0, 0), color);
  }

  box(sx: number, sy: number, sz: number, x: number, y: number, z: number, color?: string) {
    return this.add(new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z), color);
  }

  ball(radius: number, [x, y, z]: V, color?: string, sy = 1) {
    return this.add(new THREE.SphereGeometry(radius, 8, 6).scale(1, sy, 1).translate(x, y, z), color);
  }

  /** A round bar from one point to another. */
  rod(a: V, b: V, radius: number, color?: string) {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b);
    const geometry = new THREE.CapsuleGeometry(radius, from.distanceTo(to), 2, 6);
    geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()));
    return this.add(geometry.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), color);
  }

  /** A flat panel lying on one side of the body, such as a window. */
  pane(points: P[], x: number, color = GLASS) {
    const geometry = new THREE.ShapeGeometry(new THREE.Shape(points.map(([f, y]) => new THREE.Vector2(f, y))));
    return this.add(geometry.rotateY(Math.PI / 2).translate(x, 0, 0), color);
  }

  /** A panel across the vehicle between two points of its outline, such as a windscreen. */
  screen([f0, y0]: P, [f1, y1]: P, width: number, color = GLASS) {
    const length = Math.hypot(f1 - f0, y1 - y0);
    let nf = (y1 - y0) / length, ny = (f0 - f1) / length;
    if (nf * (f0 + f1) / 2 + ny * 0.5 < 0) { nf = -nf; ny = -ny; }
    const corner = (f: number, y: number, side: number): V => [side * width / 2, y + ny * 0.02, -(f + nf * 0.02)];
    const [a, b, c, d] = [corner(f0, y0, -1), corner(f0, y0, 1), corner(f1, y1, 1), corner(f1, y1, -1)];
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: 6 }, () => [0, ny, -nf]).flat(), 3));
    return this.add(geometry, color);
  }

  /** Leans the sides in above the waistline and rounds the nose and tail, as seen from above. */
  shape(length: number, belt: number, top: number, lean: number) {
    for (const part of [...this.paint, ...this.trim]) {
      const position = part.getAttribute('position');
      for (let i = 0; i < position.count; i++) {
        const y = position.getY(i), end = Math.max(0, Math.abs(position.getZ(i)) - (length / 2 - 0.5)) / 0.5;
        position.setX(i, position.getX(i) * (1 - Math.max(0, (y - belt) / (top - belt)) * lean) * (1 - 0.1 * end * end));
      }
    }
  }

  build() {
    const finish = (parts: THREE.BufferGeometry[]) => {
      if (!parts.length) return new THREE.BufferGeometry();
      const merged = mergeGeometries(parts)!;
      merged.deleteAttribute('normal');
      return toCreasedNormals(mergeVertices(merged, 0.002), 0.7);
    };
    return { paint: finish(this.paint), trim: finish(this.trim) };
  }
}

type Car = {
  length: number; width: number; outline: P[]; belt: number; lean: number;
  windows: P[][]; screens: [P, P][]; arches: [radius: number, forward: number][]; plate?: string; mirror: number;
};

function car(b: Builder, { length, width, outline, belt, lean, windows, screens, arches, plate = '#f1f1ec', mirror }: Car) {
  const half = width / 2, nose = length / 2, top = Math.max(...outline.map(([, y]) => y));
  b.slab(outline, width);
  for (const side of [-1, 1]) {
    for (const window of windows) b.pane(window, side * (half + 0.012));
    for (const [radius, forward] of arches) {
      b.add(new THREE.CircleGeometry(radius + 0.075, 10).rotateY(Math.PI / 2).translate(side * (half + 0.008), radius - 0.05, -forward), DARK);
    }
    b.box(0.06, 0.11, 0.17, side * (half + 0.07), belt + 0.09, -mirror);
  }
  for (const [from, to] of screens) b.screen(from, to, width - 0.2);
  b.shape(length, belt, top, lean);
  const low = outline[0][1];
  b.box(width - 0.08, 0.12, length - 0.12, 0, low + 0.03, 0, DARK);
  for (const side of [-1, 1]) {
    b.box(0.32, 0.13, 0.08, side * (half - 0.27), belt - 0.26, -nose + 0.03, LAMP);
    b.box(0.2, 0.2, 0.08, side * (half - 0.2), belt - 0.16, nose - 0.03, TAIL);
  }
  b.box(width - 0.78, 0.1, 0.06, 0, belt - 0.27, -nose + 0.025, DARK);
  b.box(0.34, 0.17, 0.04, 0, low + 0.2, -nose - 0.005, plate);
  b.box(0.34, 0.17, 0.04, 0, low + 0.34, nose + 0.005, plate);
}

const saloon = (length: number): Car => {
  const s = length / 4.3, p = (f: number, y: number): P => [f * s, y];
  return {
    length, width: 1.7, belt: 0.93, lean: 0.13, mirror: 0.92 * s, arches: [[0.31, 1.4 * s], [0.31, -1.35 * s]],
    outline: [p(-2.15, 0.3), p(-2.15, 0.86), p(-1.5, 0.96), p(-0.95, 1.36), p(0.35, 1.38), p(1.05, 0.96), p(2.02, 0.82), p(2.15, 0.6), p(2.13, 0.3)],
    windows: [[p(0.95, 0.98), p(0.36, 1.31), p(-0.05, 1.31), p(-0.05, 0.98)], [p(-0.13, 0.98), p(-0.13, 1.31), p(-0.9, 1.31), p(-1.32, 0.98)]],
    screens: [[p(1.03, 0.99), p(0.38, 1.36)], [p(-1.47, 0.99), p(-0.98, 1.34)]],
  };
};

/** A rider sat on a saddle at `seat`, hands on bars at `grip`, feet at `foot`: all [height, forward]. */
function rider(b: Builder, seat: P, grip: P, foot: P, jacket: string, head: string, hair: string) {
  const [sy, sf] = seat, [gy, gf] = grip, [fy, ff] = foot;
  const skin = '#e3bd9d', trousers = '#34373d';
  b.rod([0, sy + 0.1, -sf], [0, sy + 0.52, -sf - 0.1], 0.15, jacket);
  b.ball(0.11, [0, sy + 0.8, -sf - 0.14], skin, 1.12);
  b.ball(0.125, [0, sy + 0.84, -sf - 0.12], head, 0.95);
  if (hair) b.ball(0.12, [0, sy + 0.8, -sf - 0.09], hair);
  for (const side of [-1, 1]) {
    b.rod([side * 0.17, sy + 0.52, -sf - 0.1], [side * 0.21, sy + 0.3, -sf - 0.24], 0.05, jacket);
    b.rod([side * 0.21, sy + 0.3, -sf - 0.24], [side * 0.2, gy + 0.02, -gf], 0.04, jacket);
    b.rod([side * 0.09, sy + 0.08, -sf], [side * 0.12, sy - 0.02, -sf - 0.36], 0.075, trousers);
    b.rod([side * 0.12, sy - 0.02, -sf - 0.36], [side * 0.11, fy + 0.08, -ff], 0.06, trousers);
    b.box(0.09, 0.07, 0.24, side * 0.11, fy + 0.03, -ff - 0.05, '#2a2725');
  }
}

const makers: ((b: Builder) => void)[] = [
  b => car(b, { // Kei wagon with its yellow plate.
    length: 3.4, width: 1.48, belt: 0.98, lean: 0.08, mirror: 1.02, plate: '#e8c53a', arches: [[0.28, 1.15], [0.28, -1.15]],
    outline: [[-1.7, 0.3], [-1.7, 1.0], [-1.62, 1.6], [0.7, 1.64], [1.22, 1.02], [1.64, 0.92], [1.7, 0.6], [1.68, 0.3]],
    windows: [[[1.12, 1.04], [0.68, 1.55], [0.12, 1.55], [0.12, 1.04]], [[0.04, 1.04], [0.04, 1.55], [-0.78, 1.55], [-0.78, 1.04]],
      [[-0.86, 1.04], [-0.86, 1.55], [-1.5, 1.55], [-1.56, 1.04]]],
    screens: [[[1.2, 1.05], [0.74, 1.6]], [[-1.7, 1.06], [-1.64, 1.54]]],
  }),
  b => car(b, saloon(4.3)),
  b => { // Taxi with its roof lamp.
    car(b, saloon(4.5));
    b.box(0.4, 0.13, 0.17, 0, 1.44, 0, '#f2d24b');
  },
  b => car(b, { // One-box van.
    length: 4.7, width: 1.7, belt: 1.15, lean: 0.07, mirror: 1.8, arches: [[0.32, 1.6], [0.32, -1.4]],
    outline: [[-2.35, 0.32], [-2.35, 1.2], [-2.3, 1.88], [1.35, 1.92], [2.0, 1.18], [2.3, 1.02], [2.35, 0.6], [2.33, 0.32]],
    windows: [[[1.9, 1.2], [1.38, 1.8], [0.75, 1.8], [0.75, 1.2]], [[0.65, 1.2], [0.65, 1.8], [-0.7, 1.8], [-0.7, 1.2]],
      [[-0.8, 1.2], [-0.8, 1.8], [-2.15, 1.8], [-2.2, 1.2]]],
    screens: [[[1.98, 1.22], [1.39, 1.86]], [[-2.35, 1.26], [-2.31, 1.8]]],
  }),
  b => { // Kei truck: cab over the front wheels, drop-side bed behind.
    car(b, {
      length: 3.4, width: 1.46, belt: 1.08, lean: 0.07, mirror: 1.42, plate: '#e8c53a', arches: [[0.27, 1.15]],
      outline: [[0.5, 0.36], [0.5, 1.74], [1.2, 1.76], [1.6, 1.1], [1.7, 0.62], [1.68, 0.36]],
      windows: [[[1.5, 1.12], [1.16, 1.68], [0.6, 1.68], [0.6, 1.12]]],
      screens: [[[1.58, 1.14], [1.22, 1.72]], [[0.5, 1.16], [0.5, 1.64]]],
    });
    b.box(1.2, 0.2, 2.3, 0, 0.44, 0.5, DARK);
    b.box(1.44, 0.06, 2.16, 0, 0.62, 0.6, '#d6d6cf');
    for (const side of [-1, 1]) b.box(0.05, 0.3, 2.16, side * 0.7, 0.78, 0.6, '#e4e4de');
    b.box(1.44, 0.3, 0.05, 0, 0.78, 1.67, '#e4e4de');
    b.box(1.44, 0.5, 0.05, 0, 0.88, -0.46, '#8d9093');
  },
  b => { // Two-tonne delivery lorry.
    car(b, {
      length: 5.4, width: 1.92, belt: 1.38, lean: 0.06, mirror: 2.4, arches: [[0.38, 1.9]],
      outline: [[1.2, 0.5], [1.2, 2.2], [2.2, 2.24], [2.62, 1.4], [2.7, 0.9], [2.68, 0.5]],
      windows: [[[2.5, 1.42], [2.16, 2.1], [1.35, 2.1], [1.35, 1.42]]],
      screens: [[[2.6, 1.44], [2.22, 2.2]]],
    });
    b.box(1.7, 0.3, 3.9, 0, 0.62, 0.7, DARK);
    b.slab([[-2.7, 0.8], [-2.7, 2.9], [1.08, 2.9], [1.08, 0.8]], 2, '#ecebe4', 0.04, 0.05);
    b.box(1.9, 0.04, 0.02, 0, 1.85, 2.71, '#9a9c9c');
    b.box(0.03, 2, 0.02, 0, 1.85, 2.71, '#9a9c9c');
  },
  b => { // Scooter and rider.
    b.slab([[-0.78, 0.36], [-0.8, 0.7], [-0.2, 0.8], [0.02, 0.42], [0.36, 0.4], [0.5, 0.98], [0.62, 0.98], [0.64, 0.34], [-0.3, 0.26]], 0.36, undefined, 0.09, 0.07);
    b.box(0.3, 0.08, 0.62, 0, 0.83, 0.44, DARK);
    b.rod([-0.28, 1.04, -0.5], [0.28, 1.04, -0.5], 0.02, DARK);
    b.rod([0, 0.95, -0.56], [0, 1.04, -0.5], 0.03, DARK);
    b.ball(0.08, [0, 0.9, -0.63], LAMP);
    b.box(0.14, 0.1, 0.03, 0, 0.62, 0.8, TAIL);
    rider(b, [0.86, -0.36], [1.04, 0.5], [0.42, 0.18], '#3d4a57', '#f1f0ea', '');
  },
  b => car(b, { // Supercar: low wedge, deep sills, a wing at the back.
    length: 4.55, width: 1.98, belt: 0.72, lean: 0.2, mirror: 0.55, arches: [[0.34, 1.42], [0.34, -1.38]],
    outline: [[-2.27, 0.26], [-2.27, 0.66], [-1.6, 0.78], [-0.65, 1.12], [0.35, 1.14], [1.25, 0.78], [2.2, 0.56], [2.27, 0.4], [2.25, 0.26]],
    windows: [[[0.75, 0.8], [0.3, 1.08], [-0.45, 1.08], [-0.65, 0.8]]],
    screens: [[[1.2, 0.8], [0.35, 1.12]], [[-1.55, 0.8], [-0.7, 1.1]]],
  }),
  b => car(b, { // Sports coupe: long bonnet, short tail.
    length: 4.4, width: 1.85, belt: 0.78, lean: 0.17, mirror: 0.5, arches: [[0.33, 1.38], [0.33, -1.32]],
    outline: [[-2.2, 0.28], [-2.2, 0.76], [-1.7, 0.86], [-0.85, 1.22], [0.05, 1.24], [0.85, 0.86], [2.12, 0.66], [2.2, 0.48], [2.18, 0.28]],
    windows: [[[0.7, 0.88], [0.05, 1.19], [-0.75, 1.19], [-0.95, 0.88]]],
    screens: [[[0.82, 0.88], [0.08, 1.22]], [[-1.65, 0.88], [-0.9, 1.2]]],
  }),
  b => { // Shopping bicycle and rider.
    const bar = (a: V, c: V, radius = 0.018) => b.rod(a, c, radius);
    bar([0, 0.33, 0.56], [0, 0.82, 0.24]);
    bar([0, 0.82, 0.24], [0, 0.3, 0.12]);
    bar([0, 0.3, 0.12], [0, 0.33, 0.56]);
    bar([0, 0.3, 0.12], [0, 0.74, -0.42], 0.022);
    bar([0, 0.33, -0.56], [0, 1.08, -0.38]);
    b.rod([0, 0.82, 0.24], [0, 0.96, 0.27], 0.014, STEEL);
    b.rod([-0.26, 1.1, -0.36], [0.26, 1.1, -0.36], 0.013, STEEL);
    b.box(0.2, 0.05, 0.26, 0, 0.98, 0.27, DARK);
    b.box(0.34, 0.2, 0.26, 0, 0.9, -0.68, '#8a8e90');
    b.add(new THREE.TorusGeometry(0.1, 0.012, 5, 12).rotateY(Math.PI / 2).translate(0.05, 0.3, -0.12), STEEL);
    for (const z of [-0.56, 0.56]) b.add(new THREE.TorusGeometry(0.34, 0.008, 4, 18, Math.PI).rotateY(Math.PI / 2).translate(0, 0.33, z), STEEL);
    rider(b, [0.98, -0.27], [1.1, 0.36], [0.24, 0.1], '#c9b7a3', '#2a2523', '');
  },
];

/** The bodywork and the trim of each kind of vehicle, modelled with the nose towards -z. */
export const vehicleModels = () => makers.map(make => {
  const builder = new Builder();
  make(builder);
  return builder.build();
});

/** A tyre on a steel wheel, one metre across and one metre wide, to be scaled to size. */
export function wheelModel() {
  const b = new Builder();
  b.add(new THREE.CylinderGeometry(0.5, 0.5, 1, 14).rotateZ(Math.PI / 2), '#1d1e20');
  b.add(new THREE.CylinderGeometry(0.31, 0.31, 1.03, 10).rotateZ(Math.PI / 2), '#a9adb0');
  b.add(new THREE.CylinderGeometry(0.1, 0.1, 1.07, 6).rotateZ(Math.PI / 2), '#4a4d50');
  return b.build().trim;
}
