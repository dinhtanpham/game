import * as THREE from 'three';
import { Solid } from './solid';

export const WHEEL_RADIUS = 0.335;
/** Bicycle-local positions, with the rider's hips above the origin and the front wheel towards -z. */
export const bike = {
  rear: 0.42, front: -0.66, crank: [0.29, -0.14] as [number, number], crankLength: 0.165,
  saddle: 0.83, grip: [0.27, 1.04, -0.27] as [number, number, number],
};

const metal = '#b4baba', dark = '#27292a', wire = '#c9cdca', tie = '#f6f5ee';

function wheel() {
  const solid = new Solid();
  solid.ring(0.307, 0.028, [0, 0, 0], '#242527');
  solid.ring(0.278, 0.011, [0, 0, 0], metal);
  for (let i = 0; i < 7; i++) {
    const a = i * Math.PI / 7, y = Math.sin(a) * 0.278, z = Math.cos(a) * 0.278;
    solid.rod([0, y, z], [0, -y, -z], 0.004, metal, 4);
  }
  solid.rod([-0.05, 0, 0], [0.05, 0, 0], 0.026, metal);
  return solid.build();
}

function crank() {
  const solid = new Solid();
  solid.rod([-0.085, 0, 0], [0.085, 0, 0], 0.016, metal);
  for (const side of [-1, 1]) {
    solid.rod([side * 0.085, 0, 0], [side * 0.085, side * bike.crankLength, 0], 0.011, metal);
    solid.box([0.09, 0.022, 0.07], [side * 0.135, side * bike.crankLength, 0], dark);
  }
  solid.rod([0.05, 0, 0], [0.062, 0, 0], 0.085, metal, 12);
  return solid.build();
}

/** A step-through city bicycle. The front basket is bent out of shape and held together with zip ties. */
function body(frame: string) {
  const solid = new Solid();
  const [crankY, crankZ] = bike.crank;
  const axle = WHEEL_RADIUS;
  const tube = (a: [number, number], b: [number, number], radius = 0.019, color = frame, x = 0) =>
    solid.rod([x, a[0], a[1]], [x, b[0], b[1]], radius, color);
  // Twin low tubes, seat tube and stays.
  tube([0.72, -0.515], [0.44, -0.33]);
  tube([0.44, -0.33], [crankY, crankZ]);
  tube([0.83, -0.475], [0.56, -0.25], 0.015);
  tube([0.56, -0.25], [0.44, -0.03], 0.015);
  tube([crankY, crankZ], [0.74, 0.085], 0.021);
  tube([0.74, 0.085], [0.8, 0.1], 0.013, metal);
  for (const side of [-1, 1]) {
    solid.rod([side * 0.03, crankY, crankZ], [side * 0.06, axle, bike.rear], 0.011, frame);
    solid.rod([side * 0.03, 0.66, 0.065], [side * 0.06, axle, bike.rear], 0.01, frame);
    solid.rod([side * 0.055, axle, bike.front], [side * 0.03, 0.7, -0.525], 0.012, frame);
    // Rear carrier and its struts.
    solid.rod([side * 0.075, 0.735, 0.2], [side * 0.075, 0.735, 0.76], 0.008, metal);
    solid.rod([side * 0.075, 0.735, 0.7], [side * 0.065, axle, bike.rear], 0.006, metal);
    // Basket stays from the front axle.
    solid.rod([side * 0.07, axle, bike.front], [side * 0.15, 0.8, -0.86], 0.005, metal);
    // Swept-back handlebar and grips.
    solid.rod([side * 0.11, 1.07, -0.41], [side * bike.grip[0], bike.grip[1], bike.grip[2] - 0.05], 0.011, metal);
    solid.rod([side * bike.grip[0], bike.grip[1], bike.grip[2] - 0.05], [side * bike.grip[0], bike.grip[1], bike.grip[2] + 0.06], 0.016, dark);
    solid.rod([side * 0.07, axle, bike.rear], [side * 0.13, 0.07, bike.rear + 0.14], 0.007, metal);
  }
  solid.rod([-0.075, 0.735, 0.76], [0.075, 0.735, 0.76], 0.008, metal);
  solid.rod([-0.075, 0.735, 0.2], [0.075, 0.735, 0.2], 0.008, metal);
  solid.box([0.13, 0.012, 0.5], [0, 0.738, 0.48], metal);
  // Head tube, stem and bar.
  tube([0.68, -0.53], [0.98, -0.43], 0.022);
  tube([0.98, -0.43], [1.07, -0.41], 0.013, metal);
  solid.rod([-0.11, 1.07, -0.41], [0.11, 1.07, -0.41], 0.011, metal);
  solid.box([0.05, 0.035, 0.05], [0.14, 1.085, -0.38], metal);
  // Mudguards, chain case, saddle, lamp, reflector and lock.
  for (const [z, from, to] of [[bike.rear, -0.25, 3.5], [bike.front, 0.35, 3.3]]) {
    for (let i = 0; i < 9; i++) {
      const a = from + (to - from) * i / 9, b = from + (to - from) * (i + 1) / 9, r = WHEEL_RADIUS + 0.03;
      const mid = (a + b) / 2;
      solid.box([0.062, 0.008, r * (b - a) * 1.06], [0, axle + Math.sin(mid) * r, z + Math.cos(mid) * r], frame, [mid - Math.PI / 2, 0, 0]);
    }
  }
  solid.box([0.02, 0.085, 0.5], [0.068, 0.335, 0.13], frame, [-0.08, 0, 0]);
  solid.box([0.02, 0.19, 0.19], [0.068, crankY + 0.01, crankZ], frame);
  solid.box([0.19, 0.055, 0.25], [0, 0.825, 0.12], '#2b2623');
  solid.box([0.12, 0.05, 0.1], [0, 0.82, -0.02], '#2b2623');
  solid.box([0.06, 0.06, 0.07], [0.085, 0.47, -0.64], '#d8d6c8');
  solid.box([0.07, 0.035, 0.015], [0, 0.6, 0.775], '#b9302b');
  solid.rod([-0.06, 0.5, 0.33], [0.06, 0.5, 0.33], 0.012, dark);

  // Wire basket above the front wheel: one corner has collapsed, so it sits crooked and is tied back together.
  const lean = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.07, 0.05, -0.085)).setPosition(0, 0.8, -0.8);
  const basket = new Solid();
  const corner = (x: number, y: number, z: number): [number, number, number] => {
    const broken = x > 0 && z < 0;
    const flare = 1 + y * 0.42;
    return [x * 0.185 * flare * (broken && y > 0.1 ? 0.86 : 1), y - (broken ? y * 0.2 : 0), z * 0.17 * flare + (broken ? y * 0.16 : 0)];
  };
  const edge = (a: [number, number, number], b: [number, number, number], radius = 0.0035) => basket.rod(corner(...a), corner(...b), radius, wire, 4);
  const sides: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  sides.forEach(([x, z], i) => {
    const [nx, nz] = sides[(i + 1) % 4];
    for (const y of [0, 0.085, 0.17]) edge([x, y, z], [nx, y, nz]);
    edge([x, 0.25, z], [nx, 0.25, nz], 0.007);
    edge([x, 0, z], [x, 0.25, z], 0.005);
    for (let j = 1; j < 6; j++) {
      const t = j / 6, px = x + (nx - x) * t, pz = z + (nz - z) * t;
      // A few wires near the broken corner have snapped and splay outwards.
      const snapped = i === 0 && j > 3 || i === 1 && j < 2;
      if (snapped) basket.rod(corner(px, 0, pz), [corner(px, 0.15, pz)[0] + 0.03, 0.13, corner(px, 0.15, pz)[2] - 0.05], 0.0035, wire, 4);
      else edge([px, 0, pz], [px, 0.25, pz]);
    }
  });
  for (let j = -2; j <= 2; j++) {
    edge([j / 3, 0, -1], [j / 3, 0, 1]);
    edge([-1, 0, j / 3], [1, 0, j / 3]);
  }
  solid.add(basket.build(), wire, lean);
  // Zip ties: a row stitching the broken corner, and four holding the rim and bracket.
  const ties = new Solid();
  for (const y of [0.05, 0.11, 0.17, 0.225]) {
    const at = corner(1, y, -1);
    ties.box([0.024, 0.027, 0.024], at, tie);
    ties.rod(at, [at[0] + 0.05, at[1] + 0.025 + y * 0.1, at[2] - 0.045], 0.0048, tie, 4);
  }
  for (const [at, tail] of [
    [corner(0.45, 0.25, -1), [0.01, 0.055, -0.04]], [corner(1, 0.25, -0.35), [0.055, 0.04, 0.01]],
    [corner(-0.4, 0.2, 1), [-0.02, 0.055, 0.045]], [corner(0.4, 0.2, 1), [0.03, 0.055, 0.04]],
  ] as [[number, number, number], [number, number, number]][]) {
    ties.box([0.024, 0.027, 0.024], at, tie);
    ties.rod(at, [at[0] + tail[0], at[1] + tail[1], at[2] + tail[2]], 0.0048, tie, 4);
  }
  solid.add(ties.build(), tie, lean);
  // Basket bracket on the head tube.
  solid.rod([0, 0.9, -0.46], [0, 0.92, -0.63], 0.008, metal);
  return solid.build();
}

const material = new THREE.MeshLambertMaterial({ vertexColors: true });

export class Bicycle {
  root = new THREE.Group();
  private wheels: THREE.Mesh[];
  private cranks: THREE.Mesh;

  constructor(frame = '#f07a1c') {
    const mesh = (geometry: THREE.BufferGeometry, y: number, z: number) => {
      const part = new THREE.Mesh(geometry, material);
      part.position.set(0, y, z);
      part.castShadow = true;
      this.root.add(part);
      return part;
    };
    mesh(body(frame), 0, 0);
    const geometry = wheel();
    this.wheels = [mesh(geometry, WHEEL_RADIUS, bike.rear), mesh(geometry, WHEEL_RADIUS, bike.front)];
    this.cranks = mesh(crank(), bike.crank[0], bike.crank[1]);
  }

  /** `rolled` is the distance travelled and `crank` the pedal angle, both accumulated by the caller. */
  place(x: number, z: number, heading: number, rolled: number, crank: number, lean = 0) {
    this.root.position.set(x, 0.05, z);
    this.root.rotation.set(0, -heading, lean, 'YXZ');
    for (const wheel of this.wheels) wheel.rotation.x = -rolled / WHEEL_RADIUS;
    this.cranks.rotation.x = -crank;
  }
}
