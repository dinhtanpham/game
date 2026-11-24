import * as THREE from 'three';
import { Solid } from './solid';

export const WHEEL_RADIUS = 0.335;
/** Bicycle-local positions, with the rider's hips above the origin and the front wheel towards -z. */
export const bike = {
  rear: 0.42, front: -0.66, crank: [0.29, -0.14] as [number, number], crankLength: 0.165,
  saddle: 0.83, grip: [0.27, 1.04, -0.27] as [number, number, number],
};

const dark = '#27292a', wire = '#c9cdca', tie = '#f6f5ee';

function wheel() {
  const solid = new Solid();
  solid.ring(0.308, 0.027, [0, 0, 0], '#25272a', 28);
  solid.ring(0.279, 0.012, [0, 0, 0], '#cfd4d8', 28);
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 10, y = Math.sin(a) * 0.277, z = Math.cos(a) * 0.277;
    solid.rod([0, y, z], [0, -y, -z], 0.0032, '#c8cdd1', 4);
  }
  solid.rod([-0.048, 0, 0], [0.048, 0, 0], 0.022, '#bfc4c8', 10);
  return solid.build();
}

function crank() {
  const solid = new Solid();
  solid.rod([-0.082, 0, 0], [0.082, 0, 0], 0.015, '#c4c9cd', 8);
  for (const side of [-1, 1]) {
    solid.rod([side * 0.082, 0, 0], [side * 0.082, side * bike.crankLength, 0], 0.01, '#bfc4c8', 8);
    solid.box([0.09, 0.024, 0.068], [side * 0.132, side * bike.crankLength, 0], '#2c2e32');
    solid.box([0.055, 0.01, 0.072], [side * 0.132, side * bike.crankLength, 0], '#e0892a');
  }
  solid.rod([0.046, 0, 0], [0.058, 0, 0], 0.082, '#aeb3b8', 14);
  return solid.build();
}

/** A step-through orange Japanese city bicycle (mamachari) with silver fenders, chain guard, rear rack and wire basket. */
function body(frame: string) {
  const solid = new Solid();
  const silver = '#c9ced3', bright = '#d8dde2', saddle = '#44474c', grip = '#35383d', tagBlue = '#5bb4dc';
  const [crankY, crankZ] = bike.crank;
  const axle = WHEEL_RADIUS;
  const tube = (a: [number, number], b: [number, number], radius = 0.019, color = frame, x = 0) =>
    solid.rod([x, a[0], a[1]], [x, b[0], b[1]], radius, color, 8);
  const curve = (pts: [number, number][], radius: number, color = frame, x = 0) => {
    for (let i = 1; i < pts.length; i++) tube(pts[i - 1], pts[i], radius, color, x);
  };
  // Smooth double-curved step-through orange tubes, seat tube and stays.
  curve([[0.72, -0.51], [0.57, -0.44], [0.44, -0.34], [0.35, -0.23], [crankY, crankZ]], 0.0185, frame);
  curve([[0.84, -0.465], [0.68, -0.39], [0.54, -0.29], [0.45, -0.17], [0.42, -0.04]], 0.015, frame);
  tube([crankY, crankZ], [0.735, 0.082], 0.02, frame);
  tube([0.735, 0.082], [0.805, 0.105], 0.0125, silver);
  for (const side of [-1, 1]) {
    solid.rod([side * 0.03, crankY, crankZ], [side * 0.06, axle, bike.rear], 0.011, frame, 6);
    solid.rod([side * 0.03, 0.66, 0.065], [side * 0.06, axle, bike.rear], 0.01, frame, 6);
    // Curved front fork blades.
    solid.rod([side * 0.028, 0.695, -0.52], [side * 0.044, 0.50, -0.575], 0.012, frame, 6);
    solid.rod([side * 0.044, 0.50, -0.575], [side * 0.055, axle, bike.front], 0.0105, frame, 6);
    // Rear dress guard wire lattice.
    for (let k = 0; k < 4; k++) {
      const t = (k + 1) / 5;
      solid.rod([side * 0.054, 0.66 * (1 - t) + axle * t, 0.065 * (1 - t) + bike.rear * t],
        [side * 0.062, axle + 0.08 + k * 0.05, bike.rear - 0.24 + k * 0.035], 0.003, '#7b8085', 4);
    }
    // Silver fender stays.
    solid.rod([side * 0.058, axle, bike.front], [side * 0.032, 0.34, bike.front + 0.35], 0.0035, silver, 4);
    solid.rod([side * 0.062, axle, bike.rear], [side * 0.034, 0.42, bike.rear + 0.35], 0.0035, silver, 4);
    // Silver rear luggage carrier and struts.
    solid.rod([side * 0.078, 0.74, 0.18], [side * 0.078, 0.74, 0.76], 0.0075, silver, 6);
    solid.rod([side * 0.078, 0.74, 0.22], [side * 0.032, 0.67, 0.07], 0.006, silver, 6);
    solid.rod([side * 0.078, 0.74, 0.68], [side * 0.064, axle, bike.rear], 0.0065, silver, 6);
    // Basket stays from the front axle.
    solid.rod([side * 0.064, axle, bike.front], [side * 0.13, 0.79, -0.78], 0.005, silver, 5);
    // Swept-back silver riser handlebars, dark grey grips and brake levers.
    solid.rod([side * 0.06, 1.07, -0.42], [side * 0.15, 1.11, -0.40], 0.011, bright, 6);
    solid.rod([side * 0.15, 1.11, -0.40], [side * bike.grip[0], bike.grip[1] + 0.02, bike.grip[2] - 0.06], 0.011, bright, 6);
    solid.rod([side * bike.grip[0], bike.grip[1] + 0.02, bike.grip[2] - 0.06], [side * bike.grip[0], bike.grip[1], bike.grip[2] + 0.06], 0.0165, grip, 8);
    solid.rod([side * (bike.grip[0] - 0.015), bike.grip[1] - 0.025, bike.grip[2] - 0.04],
      [side * (bike.grip[0] - 0.01), bike.grip[1] - 0.042, bike.grip[2] + 0.04], 0.0055, dark, 5);
    // Double-leg rear kickstand.
    solid.rod([side * 0.065, axle, bike.rear], [side * 0.11, 0.03, bike.rear + 0.08], 0.0065, silver, 5);
  }
  solid.rod([-0.11, 0.03, bike.rear + 0.08], [0.11, 0.03, bike.rear + 0.08], 0.0065, silver, 5);
  for (const z of [0.22, 0.36, 0.5, 0.64, 0.76]) solid.rod([-0.078, 0.74, z], [0.078, 0.74, z], 0.006, silver, 5);
  // Head tube, silver stem, handlebar centre and bell.
  tube([0.685, -0.525], [0.92, -0.445], 0.0215, frame);
  tube([0.92, -0.445], [1.07, -0.415], 0.013, bright);
  solid.rod([-0.06, 1.07, -0.42], [0.06, 1.07, -0.42], 0.011, bright, 6);
  solid.ball([0.044, 0.032, 0.044], [0.13, 1.125, -0.39], bright);
  // Silver front and rear mudguards.
  for (const [z, from, to] of [[bike.rear, -0.25, 3.55], [bike.front, 0.32, 3.25]]) {
    for (let i = 0; i < 12; i++) {
      const a = from + (to - from) * i / 12, b = from + (to - from) * (i + 1) / 12, r = WHEEL_RADIUS + 0.028;
      const mid = (a + b) / 2;
      solid.box([0.058, 0.008, r * (b - a) * 1.08], [0, axle + Math.sin(mid) * r, z + Math.cos(mid) * r], silver, [mid - Math.PI / 2, 0, 0]);
    }
  }
  // Rounded silver full chain guard.
  solid.ball([0.038, 0.21, 0.21], [0.064, crankY + 0.005, crankZ], silver);
  solid.box([0.024, 0.105, 0.54], [0.064, 0.32, 0.14], silver, [-0.08, 0, 0]);
  solid.ball([0.03, 0.11, 0.11], [0.064, axle, bike.rear], silver);
  // Dark grey cushioned saddle with twin springs underneath.
  solid.ball([0.21, 0.065, 0.22], [0, 0.84, 0.155], saddle);
  solid.ball([0.11, 0.052, 0.14], [0, 0.835, 0.02], saddle);
  for (const side of [-1, 1]) solid.rod([side * 0.05, 0.785, 0.175], [side * 0.05, 0.818, 0.175], 0.012, silver, 6);
  // Dynamo headlight on right front fork, red rear reflector, and wheel ring lock.
  solid.ball([0.055, 0.065, 0.075], [0.072, 0.54, -0.60], '#a5aab0');
  solid.box([0.032, 0.052, 0.018], [0, 0.57, 0.775], '#b9302b');
  solid.rod([-0.06, 0.54, 0.28], [0.06, 0.54, 0.28], 0.011, dark, 6);

  // Clean trapezoidal silver wire front basket with sky-blue parking plate on front face.
  const basketPose = new THREE.Matrix4().makeTranslation(0, 0.79, -0.78);
  const basket = new Solid();
  const corner = (x: number, y: number, z: number): [number, number, number] => {
    const flare = 1 + y * 0.36;
    return [x * 0.18 * flare, y, z * 0.155 * flare];
  };
  const edge = (a: [number, number, number], b: [number, number, number], radius = 0.0035) => basket.rod(corner(...a), corner(...b), radius, wire, 4);
  const sides: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  sides.forEach(([x, z], i) => {
    const [nx, nz] = sides[(i + 1) % 4];
    for (const y of [0, 0.065, 0.13, 0.195]) edge([x, y, z], [nx, y, nz]);
    edge([x, 0.25, z], [nx, 0.25, nz], 0.0065);
    edge([x, 0, z], [x, 0.25, z], 0.005);
    for (let j = 1; j < 7; j++) {
      const t = j / 7, px = x + (nx - x) * t, pz = z + (nz - z) * t;
      edge([px, 0, pz], [px, 0.25, pz]);
    }
  });
  for (let j = -2; j <= 2; j++) {
    edge([j / 3, 0, -1], [j / 3, 0, 1]);
    edge([-1, 0, j / 3], [1, 0, j / 3]);
  }
  solid.add(basket.build(), wire, basketPose);
  // Sky-blue parking sticker plate with white inner label on the front of the basket.
  solid.box([0.075, 0.135, 0.008], [0.075, 0.935, -0.942], tagBlue, [0.18, 0, 0]);
  solid.box([0.056, 0.042, 0.01], [0.075, 0.905, -0.946], tie, [0.18, 0, 0]);
  // Basket bracket on the head tube.
  solid.rod([0, 0.89, -0.46], [0, 0.91, -0.625], 0.008, silver, 6);
  return solid.build();
}

const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.28 });

export class Bicycle {
  root = new THREE.Group();
  private wheels: THREE.Mesh[];
  private cranks: THREE.Mesh;

  constructor(frame = '#ea6619') {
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
