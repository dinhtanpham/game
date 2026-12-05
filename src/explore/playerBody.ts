import * as THREE from 'three';
import { jacket } from './playerJacket';
import { RIG, SOLE } from './playerProportions';
import {
  bell, clamp01, merge, meshOf, mirrored, mix, profile, SKIN, smooth, superellipse, surface, tinted, tube,
  type PlayerMaterials, type Vec,
} from './playerShapes';

/** The height at which her chest turns on her hips, and the turn about z that lets an arm hang clear of her side. */
export const WAIST = 1.04, ARM_HANG = 0.11;
/**
 * Where her palm lies below the elbow, from the crease of the wrist to the knuckles, and how far its skin is from the
 * forearm's axis on the side that faces her thigh; what she holds, she holds midway.
 */
export const HAND = { wrist: -RIG.forearm + 0.0455, knuckles: -RIG.forearm - 0.0455, palm: 0.0155 };
/** How far below the knee the underside of her sole lies; the foot inside the shoe ends RIG.shin below the knee. */
export const KNEE_TO_SOLE = RIG.hip[1] - RIG.thigh - SOLE;
/** Where the sole under the ball of her foot lies from the knee: `ahead` of the shin's axis, `out` from it and `below` the knee. */
export const BALL_OF_FOOT = { ahead: 0.115, out: 0.017, below: KNEE_TO_SOLE - 0.0032 };

const SHIRT = '#1a4856', SHIRT_DARK = '#0f3441', TROUSERS = '#1a1a1d', SEAM = '#27272b', CREAM = '#d9ceb9', SUEDE = '#c6b698', GUM = '#b06f3b';

function ovalRingPoint(angle: number, y: number, w: number, f: number, b: number, n: number, out: THREE.Vector3) {
  const s = Math.sin(angle), c = Math.cos(angle), d = (f + b) / 2;
  const r = superellipse(s, c, w, d, n);
  return out.set(r * s, y, (b - f) / 2 - r * c);
}

function ovalFrontZ(x: number, w: number, f: number, b: number, n: number) {
  return (b - f) / 2 - (f + b) / 2 * (1 - Math.min(1, Math.abs(x) / w) ** n) ** (1 / n);
}

const turn = (u: number) => (u * 2 - 1) * Math.PI;

const chestWide = profile([
  [0.97, 0.1], [1.02, 0.113], [1.04, 0.121], [1.058, 0.127], [1.1, 0.125], [1.16, 0.129], [1.22, 0.138], [1.27, 0.147],
  [1.31, 0.152], [1.335, 0.153], [1.356, 0.153], [1.369, 0.1525], [1.379, 0.143], [1.389, 0.114], [1.397, 0.086], [1.404, 0.064],
]);
const chestFront = profile([
  [0.97, 0.066], [1.04, 0.08], [1.058, 0.087], [1.1, 0.087], [1.16, 0.09], [1.22, 0.094], [1.25, 0.095], [1.29, 0.092],
  [1.335, 0.085], [1.37, 0.074], [1.39, 0.06], [1.404, 0.05],
]);
const chestBack = profile([
  [0.97, 0.068], [1.04, 0.082], [1.058, 0.088], [1.12, 0.085], [1.2, 0.091], [1.28, 0.099], [1.335, 0.097], [1.37, 0.086],
  [1.39, 0.068], [1.404, 0.054],
]);
const chestSquare = profile([[0.97, 2.3], [1.2, 2.5], [1.3, 2.5], [1.37, 2.2], [1.404, 2]]);
const bust = (x: number, y: number) => 0.012 * bell(Math.abs(x) - 0.058, 0.038) * bell(y - 1.243, 0.042);

function chestPoint(angle: number, y: number, out: THREE.Vector3) {
  ovalRingPoint(angle, y, chestWide(y), chestFront(y), chestBack(y), chestSquare(y), out);
  if (out.z < 0) out.z -= bust(out.x, y) * smooth(0, -0.03, out.z);
  return out;
}

const chestZ = (x: number, y: number) => ovalFrontZ(x, chestWide(y), chestFront(y), chestBack(y), chestSquare(y)) - bust(x, y);

function collarPoint(angle: number, out: THREE.Vector3, scale = 1, drop = 0) {
  return out.set(0.0525 * scale * Math.sin(angle), 1.401 - drop - 0.017 * Math.cos(angle), 0.004 - 0.052 * scale * Math.cos(angle));
}

const cloth = new THREE.Color(), deep = new THREE.Color();

function shirtTint(point: THREE.Vector3) {
  const fold = 0.5 * smooth(1.075, 1.035, point.y) + 0.3 * smooth(0.11, 0.15, Math.abs(point.x)) * smooth(1.33, 1.24, point.y)
    + 0.22 * bell(point.y - 1.19, 0.025) * smooth(0, -0.05, point.z);
  return cloth.set(SHIRT).lerp(deep.set(SHIRT_DARK), Math.min(1, fold));
}

function shirt() {
  const ys = [0.97, 1, 1.025, 1.045, 1.058, 1.075, 1.1, 1.13, 1.16, 1.19, 1.22, 1.245, 1.27, 1.295, 1.315, 1.335, 1.355, 1.368, 1.378, 1.387, 1.395, 1.402];
  const blend = [0.06, 0.2, 0.5, 1], rows = ys.length - 1, ring = new THREE.Vector3();
  const body = surface(36, rows, (u, v, out) => {
    const row = Math.round(v * rows);
    chestPoint(turn(u), ys[row], out);
    if (row > rows - 4) out.lerp(collarPoint(turn(u), ring), blend[row - rows + 3]);
  }, { color: shirtTint });
  const points: Vec[] = [];
  for (let k = 0; k < 20; k++) points.push(collarPoint(turn(k / 20), ring, 1, -0.0015).toArray());
  const collar = tube(points, [0.0066, 0.003], 6, { loop: true, rows: 28, ref: [0, 1, 0], color: '#143f4c' });
  return [body, collar];
}

function neck() {
  const shade = new THREE.Color('#b9836c'), tint = new THREE.Color(), ring = new THREE.Vector3();
  const ys = [1.385, 1.402, 1.415, 1.432, 1.455, 1.49], blend = [1, 0.4, 0.06, 0, 0, 0];
  return surface(16, ys.length - 1, (u, v, out) => {
    const row = Math.round(v * (ys.length - 1)), y = ys[row], rise = (y - 1.4) / 0.09;
    out.set(Math.sin(turn(u)) * 0.0405, y, mix(0.006, -0.002, rise) - Math.cos(turn(u)) * 0.0435);
    if (blend[row]) out.lerp(collarPoint(turn(u), ring, 0.95, 0.009), blend[row]);
  }, { color: point => tint.set(SKIN).lerp(shade, 0.55 * smooth(1.405, 1.44, point.y) * smooth(0.03, -0.02, point.z) + 0.25 * smooth(1.41, 1.39, point.y)) });
}

function chestPrint() {
  const patch = (from: number, to: number, low: number, high: number, u0: number, u1: number) => surface(8, 3, (u, v, out) => {
    const x = mix(from, to, u), y = mix(low, high, v);
    out.set(x, y, chestZ(x, y) - 0.0009);
  }, { facing: [0, 0, -1], uv: (u, v) => [mix(u0, u1, u), v] });
  return merge([patch(0.118, 0.034, 1.264, 1.306, 0, 0.5), patch(-0.044, -0.104, 1.262, 1.306, 0.5, 0.857)]);
}

const hipWide = profile([[0.785, 0.02], [0.793, 0.07], [0.805, 0.11], [0.835, 0.15], [0.86, 0.166], [0.9, 0.166], [0.94, 0.151], [0.975, 0.136], [1.004, 0.128], [1.05, 0.1235]]);
const hipFront = profile([[0.785, 0.01], [0.805, 0.05], [0.835, 0.078], [0.87, 0.091], [0.9, 0.094], [0.94, 0.094], [0.975, 0.09], [1.004, 0.087], [1.05, 0.084]]);
const hipBack = profile([[0.785, 0.01], [0.805, 0.06], [0.835, 0.092], [0.87, 0.108], [0.9, 0.113], [0.94, 0.108], [0.975, 0.097], [1.004, 0.091], [1.05, 0.087]]);
const hipSquare = profile([[0.785, 2.2], [0.86, 2.8], [0.94, 2.7], [1.004, 2.4], [1.05, 2.4]]);
const BAND_LOW = 1.0055, BAND_HIGH = 1.047, BAND_THICK = 0.0028, LEG_WIDE = 0.092, LEG_DEEP = 0.097;

function trouserLegReach(angle: number, side: number) {
  const s = Math.sin(angle), c = Math.cos(angle), x = side * (RIG.hip[0] + 0.004);
  const a = (s / LEG_WIDE) ** 2 + (c / LEG_DEEP) ** 2, b = s * x / LEG_WIDE ** 2, k = (x / LEG_WIDE) ** 2 - 1;
  return (b + Math.sqrt(Math.max(0, b * b - a * k))) / a;
}

function hipPoint(angle: number, y: number, out: THREE.Vector3, lift = 0) {
  ovalRingPoint(angle, y, hipWide(y) + lift, hipFront(y) + lift, hipBack(y) + lift, hipSquare(y), out);
  const legs = (Math.max(trouserLegReach(angle, -1), trouserLegReach(angle, 1)) - 0.002) * smooth(0.96, 0.89, y) * smooth(0.8, 0.83, y);
  const own = Math.hypot(out.x, out.z), near = Math.max(0, 0.006 - Math.abs(legs - own));
  if (legs + near > own) out.multiplyScalar((Math.max(legs, own) + near * near / 0.024) / own);
  out.y = y;
  return out;
}

const hipZ = (x: number, y: number, lift = 0) => ovalFrontZ(x, hipWide(y) + lift, hipFront(y) + lift, hipBack(y) + lift, hipSquare(y));

function hips() {
  const ys = [0.785, 0.793, 0.805, 0.825, 0.845, 0.865, 0.885, 0.905, 0.94, 0.975, 1.0045, BAND_LOW, 1.026, BAND_HIGH, 1.0495];
  const lifts = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, BAND_THICK, BAND_THICK, BAND_THICK, -0.009];
  const dark = new THREE.Color('#0d0d0f'), tint = new THREE.Color();
  const seat = surface(44, ys.length - 1, (u, v, out) => {
    const row = Math.round(v * (ys.length - 1));
    hipPoint(turn(u), ys[row], out, lifts[row]);
  }, { color: (_, u, v) => tint.set(TROUSERS).lerp(dark, Math.round(v * (ys.length - 1)) === 10 ? 0.8 : 0) });

  const parts = [seat];
  for (const angle of [-0.6, 0.6, Math.PI - 0.62, Math.PI + 0.62, Math.PI]) {
    parts.push(surface(2, 5, (u, v, out) => {
      const row = Math.round(v * 5), y = [BAND_LOW - 0.006, BAND_LOW - 0.004, BAND_LOW + 0.004, BAND_HIGH - 0.004, BAND_HIGH + 0.002, BAND_HIGH + 0.003][row];
      hipPoint(angle + (u - 0.5) * 0.095, y, out, row === 0 || row === 5 ? -0.001 : BAND_THICK + 0.0032);
    }, { color: TROUSERS }));
  }
  const button = tinted(new THREE.CylinderGeometry(0.0092, 0.0098, 0.0036, 14), '#242428').rotateX(Math.PI / 2)
    .translate(0, 1.026, hipZ(0, 1.026, BAND_THICK) - 0.0016);
  const stud = tinted(new THREE.SphereGeometry(0.0034, 8, 6), '#3a3a40').scale(1, 1, 0.5).translate(0, 1.026, hipZ(0, 1.026, BAND_THICK) - 0.0034);
  const line = (points: [number, number][], behind = false) => tube(points.map(([x, y]) => {
    const z = hipZ(x, y);
    return [x, y, behind ? hipBack(y) - hipFront(y) - z + 0.0007 : z - 0.0007] as Vec;
  }), 0.0012, 4, { color: SEAM, rows: points.length * 3 });
  parts.push(button, stud,
    line([[0, 1.004], [0, 0.95], [0, 0.9], [0, 0.85], [0, 0.82]]),
    line([[-0.027, 1.004], [-0.027, 0.95], [-0.026, 0.905], [-0.018, 0.876], [-0.002, 0.862]]));
  parts.push(line([[0, 1.004], [0, 0.96], [0, 0.92], [0, 0.88]], true));
  for (const side of [-1, 1]) {
    parts.push(
      line([[side * 0.04, 0.952], [side * 0.07, 0.95], [side * 0.1, 0.946]], true),
      line([[side * 0.09, 1.004], [side * 0.104, 0.985], [side * 0.122, 0.957], [side * 0.137, 0.928]]),
      line([[side * 0.064, 1.004], [side * 0.068, 0.97], [side * 0.074, 0.93], [side * 0.08, 0.89]]));
  }
  return parts;
}

function creasedLegRadius(angle: number, rx: number, rz: number, crease: number) {
  const s = Math.sin(angle), c = Math.cos(angle);
  const fold = Math.exp(-Math.abs(Math.atan2(s, c)) / 0.11) + Math.exp(-Math.abs(Math.atan2(s, -c)) / 0.11);
  return 1 / Math.hypot(s / rx, c / rz) + crease * fold;
}

function thigh(side: number) {
  const ys = [0.088, 0.083, 0.068, 0.045, 0.02, 0, -0.1, -0.2, -0.3, -RIG.thigh];
  const leg = surface(20, ys.length - 1, (u, v, out) => {
    const row = Math.round(v * (ys.length - 1)), y = ys[row], down = clamp01(-y / RIG.thigh);
    const cap = y > 0 ? Math.sqrt(Math.max(0, 1 - (y / 0.088) ** 2)) : 1;
    const r = creasedLegRadius(turn(u), mix(LEG_WIDE, 0.088, down) * cap, mix(LEG_DEEP, 0.094, down) * cap, 0.0038 * smooth(0.02, 0.3, down));
    out.set(side * mix(0.004, 0.006, down) + r * Math.sin(turn(u)), y, -r * Math.cos(turn(u)));
  }, { color: TROUSERS });
  const knee = surface(20, 8, (u, v, out) => {
    const rise = (v - 0.5) * Math.PI, r = creasedLegRadius(turn(u), 0.0875, 0.0935, 0.0038) * Math.cos(rise);
    out.set(side * 0.006 + r * Math.sin(turn(u)), -RIG.thigh + 0.085 * Math.sin(rise), -r * Math.cos(turn(u)));
  }, { color: TROUSERS });
  return merge([leg, knee]);
}

function shin(side: number) {
  const hem = KNEE_TO_SOLE - 0.1;
  const rows: [y: number, scale: number, seam: number][] = [
    [0.03, 0.5, 0], [0.0012, 0.994, 0], [0, 1, 0], [-0.1, 1, 0], [-0.2, 1, 0], [-0.3, 1, 0],
    [-hem + 0.014, 1, 0.7], [-hem + 0.012, 1, 0.7], [-hem, 1, 0], [-hem, 0.6, 0],
  ];
  const last = rows.length - 1, dark = new THREE.Color('#09090a'), seam = new THREE.Color(SEAM), tint = new THREE.Color();
  return surface(20, last, (u, v, out) => {
    const row = Math.round(v * last), [y, scale] = rows[row], down = clamp01(-y / hem);
    const r = creasedLegRadius(turn(u), mix(0.088, 0.083, down) * scale, mix(0.094, 0.091, down) * scale, row === last ? 0 : 0.0038);
    out.set(side * mix(0.006, 0.009, down) + r * Math.sin(turn(u)), y, -r * Math.cos(turn(u)));
  }, { color: (_, u, v) => (Math.round(v * last) === last ? tint.set(dark) : tint.set(TROUSERS).lerp(seam, rows[Math.round(v * last)][2])) });
}

const SHOE_MID_Z = -0.064, SHOE_HALF_LENGTH = 0.13, SOLE_HEIGHT = 0.034, UPPER_LENGTH_RATIO = 0.95, UPPER_WIDTH_RATIO = 0.93;
const toeSpring = (z: number) => 0.012 * smooth(-0.13, -0.2, z) ** 1.5;

function soleOutline(angle: number, scale: number, out: THREE.Vector3) {
  const s = Math.sin(angle), c = Math.cos(angle);
  const z = SHOE_MID_Z - SHOE_HALF_LENGTH * scale * Math.sign(c) * Math.abs(c) ** 0.85;
  return out.set((0.0475 + 0.006 * c) * scale * Math.sign(s) * Math.abs(s) ** 0.85, 0, z);
}

function shoeHalfWidth(z: number) {
  const c = THREE.MathUtils.clamp((SHOE_MID_Z - z) / SHOE_HALF_LENGTH, -1, 1);
  return (0.0475 + 0.006 * Math.abs(c) ** (1 / 0.85) * Math.sign(c)) * (1 - Math.abs(c) ** (2 / 0.85)) ** 0.425;
}

const upperHeight = profile([[0, 0.012], [0.05, 0.03], [0.14, 0.04], [0.28, 0.047], [0.42, 0.064], [0.56, 0.084], [0.7, 0.097], [0.88, 0.099], [1, 0.09]]);

function upperPoint(along: number, over: number, lift: number, out: THREE.Vector3) {
  along = clamp01(along);
  const z = SHOE_MID_Z + UPPER_LENGTH_RATIO * SHOE_HALF_LENGTH * (along * 2 - 1), wide = UPPER_WIDTH_RATIO * shoeHalfWidth(SHOE_MID_Z + (z - SHOE_MID_Z) / UPPER_LENGTH_RATIO);
  const c = Math.cos(over * Math.PI), s = Math.sin(over * Math.PI), high = upperHeight(along);
  out.set(-wide * Math.sign(c) * Math.abs(c) ** 0.8, SOLE_HEIGHT - 0.004 + toeSpring(z) + high * s ** 0.72, z);
  if (lift) out.x -= lift * c, out.y += lift * s, out.z += lift * (along < 0.1 ? -1 : along > 0.9 ? 1 : 0);
  return out;
}

function easedTowardsToeAndHeel(from: number, to: number, u: number) {
  const start = from === 0 ? 0 : 0.5, end = to === 1 ? 1 : 0.5;
  if (start === end) return mix(from, to, u);
  const ease = (t: number) => (1 - Math.cos(Math.PI * t)) / 2;
  return mix(from, to, (ease(mix(start, end, u)) - ease(start)) / (ease(end) - ease(start)));
}

function shoe(side: number) {
  const gum = new THREE.Color(GUM), cream = new THREE.Color(CREAM);
  const tread = (angle: number) => 0.0155 + 0.0045 * Math.sin(angle * 6) + 0.016 * bell(Math.atan2(Math.sin(angle), Math.cos(angle)), 0.55)
    + 0.008 * bell(Math.atan2(Math.sin(angle), -Math.cos(angle)), 0.6);
  const sole = surface(24, 7, (u, v, out) => {
    const row = Math.round(v * 7), angle = u * Math.PI * 2;
    soleOutline(angle, [0, 0.93, 1, 1.02, 1.02, 1.035, 1.01, 0.9][row], out);
    const lift = toeSpring(out.z), top = SOLE_HEIGHT + lift, wave = lift + tread(angle);
    out.y = [0, 0, 0.004, wave, wave, (wave + top) / 2, top, top + 0.002][row] + (row < 3 ? lift * [0.5, 0.75, 1][row] : 0);
  }, { color: (_, u, v) => (v < 0.5 ? gum : cream) });

  const patch = (from: number, to: number, low: number, high: number, tint: string, lean = 0, columns = 6, rows = 6) =>
    surface(columns, rows, (u, v, out) => {
      const over = mix(low, high, v), edge = Math.min(u, 1 - u, v, 1 - v) < 0.01;
      upperPoint(easedTowardsToeAndHeel(from, to, u) + lean * Math.sin(over * Math.PI), over, edge ? 0.0002 : 0.0014, out);
    }, { color: tint });
  const parts = [
    sole,
    surface(20, 10, (u, v, out) => void upperPoint(easedTowardsToeAndHeel(0, 1, u), v, 0, out), { color: CREAM }),
    patch(0, 0.27, 0.03, 0.97, SUEDE, -0.05, 6, 12),
    patch(0.3, 0.62, 0.05, 0.3, '#e7dfcf', -0.1),
    patch(0.3, 0.62, 0.95, 0.7, '#e7dfcf', -0.1),
    patch(0.25, 0.64, 0.39, 0.61, '#cfc3ab', 0, 6, 3),
    patch(0.8, 1, 0.03, 0.97, SUEDE, 0.04, 6, 12),
  ];
  const point = new THREE.Vector3();
  for (const along of [0.29, 0.355, 0.42, 0.485, 0.55]) {
    parts.push(tube([0.34, 0.42, 0.5, 0.58, 0.66].map(over => upperPoint(along, over, 0.003, point).toArray()), [0.0033, 0.0014], 4, {
      ref: [0, 0, 1], rows: 3, caps: [0.1, 0.1], color: '#efe9dc',
    }));
  }
  return merge(parts).rotateY(-side * 0.07).translate(side * 0.009, -KNEE_TO_SOLE, 0);
}

const SLEEVE_COLUMNS = 16, SLEEVE_REACH_HOWEVER_TURNED = 0.25;
const SLEEVE_RINGS: [tilt: number, outerX: number, outerY: number, radius: number, follow: number, shade: number][] = [
  [74, -0.036, 0.043, 0, 0, 0], [74, -0.036, 0.043, 0.048, 0, 0], [66, -0.004, 0.043, 0.05, 0.14, 0], [58, 0.01, 0.0365, 0.05, 0.28, 0],
  [50, 0.022, 0.0285, 0.05, 0.4, 0], [41, 0.033, 0.019, 0.05, 0.56, 0], [31, 0.043, 0.006, 0.05, 0.72, 0], [20, 0.05, -0.008, 0.05, 0.86, 0],
  [9, 0.0545, -0.024, 0.0505, 0.96, 0], [0, 0.0562, -0.046, 0.0505, 1, 0], [0, 0.0565, -0.08, 0.0505, 1, 0], [0, 0.056, -0.12, 0.05, 1, 0],
  [0, 0.056, -0.1295, 0.05, 1, 0.5], [0, 0.0576, -0.1305, 0.0516, 1, 0.15], [0, 0.0576, -0.145, 0.0516, 1, 0.1], [0, 0.055, -0.147, 0.049, 1, 0.6],
  [0, 0.039, -0.145, 0.033, 1, 1],
];

function rightSleeve() {
  const dark = new THREE.Color('#0a2630'), tint = new THREE.Color(), last = SLEEVE_RINGS.length - 1;
  return surface(SLEEVE_COLUMNS, last, (u, v, out) => {
    const row = Math.round(v * last), [tilt, outerX, outerY, radius] = SLEEVE_RINGS[row];
    const lean = THREE.MathUtils.degToRad(tilt), reach = (SLEEVE_RINGS[row || 1][3] - radius * Math.sin(turn(u)));
    out.set(outerX - reach * Math.cos(lean), outerY - reach * Math.sin(lean), -radius * 1.05 * Math.cos(turn(u)));
  }, { color: (_, u, v) => tint.set(SHIRT).lerp(dark, SLEEVE_RINGS[Math.round(v * last)][5]) });
}

function sleeveFollowing(geometry: THREE.BufferGeometry) {
  const position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal');
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -0.05, 0), SLEEVE_REACH_HOWEVER_TURNED);
  const atRest = [Float32Array.from(position.array), Float32Array.from(normal.array)];
  const last = new THREE.Quaternion(), back = new THREE.Quaternion(), still = new THREE.Quaternion(), part = new THREE.Quaternion(), point = new THREE.Vector3();
  return (turned: THREE.Quaternion) => {
    if (turned.equals(last)) return;
    back.copy(last.copy(turned)).invert();
    SLEEVE_RINGS.forEach(([, , , , follow], row) => {
      if (follow === 1) return;
      part.copy(back).slerp(still, follow);
      for (let k = row * (SLEEVE_COLUMNS + 1), end = k + SLEEVE_COLUMNS + 1; k < end; k++) {
        [position, normal].forEach((attribute, which) => {
          point.fromArray(atRest[which], k * 3).applyQuaternion(part);
          attribute.setXYZ(k, point.x, point.y, point.z);
        });
      }
    });
    position.needsUpdate = normal.needsUpdate = true;
    geometry.boundingBox = null;
  };
}

function upperArm(side: number) {
  const limb = surface(12, 4, (u, v, out) => {
    const y = mix(-0.1, -RIG.upperArm, v), r = mix(0.0345, 0.0295, v ** 1.4);
    out.set(side * 0.006 + r * 0.94 * Math.sin(turn(u)), y, -r * Math.cos(turn(u)));
  }, { color: SKIN });
  const elbow = tinted(new THREE.SphereGeometry(0.0293, 10, 6), SKIN).translate(side * 0.006, -RIG.upperArm, 0);
  return merge([limb, elbow]);
}

function rightForearmAndHand() {
  const { wrist, knuckles } = HAND;
  const rows: [y: number, thick: number, wide: number, square: number][] = [
    [0.012, 0.01, 0.01, 2], [0, 0.0293, 0.0293, 2], [-0.05, 0.0305, 0.032, 2], [-0.115, 0.026, 0.028, 2], [wrist + 0.02, 0.0175, 0.0235, 2.2],
    [wrist, 0.0165, 0.0235, 2.4], [wrist - 0.02, 0.0165, 0.029, 2.6], [wrist - 0.045, 0.0155, 0.0345, 2.8], [knuckles + 0.021, 0.0135, 0.0355, 2.8],
    [knuckles + 0.008, 0.011, 0.034, 2.6], [knuckles + 0.0015, 0.006, 0.03, 2.4], [knuckles, 0.0005, 0.02, 2],
  ];
  const limb = surface(14, rows.length - 1, (u, v, out) => {
    const [y, thick, wide, n] = rows[Math.round(v * (rows.length - 1))], s = Math.sin(turn(u)), c = Math.cos(turn(u));
    const r = superellipse(s, c, thick, wide, n);
    out.set(r * s, y, -r * c - 0.002 * smooth(wrist + 0.005, wrist - 0.055, y));
  }, { color: SKIN });
  const parts = [limb];
  const fingers: [z: number, length: number, girth: number, curl: number][] = [
    [-0.028, 0.066, 0.0079, 0.9], [-0.0105, 0.074, 0.0082, 1], [0.007, 0.069, 0.0077, 1.12], [0.0235, 0.054, 0.0067, 1.3],
  ];
  for (const [z, length, girth, curl] of fingers) {
    const points: Vec[] = [[0, knuckles + 0.024, z], [0, knuckles + 0.009, z]];
    let x = 0, y = knuckles + 0.009, bend = 0;
    for (const [part, more] of [[0.4, 0.2], [0.33, 0.5], [0.27, 0.42]]) {
      bend += more * curl;
      x -= Math.sin(bend) * part * length;
      y -= Math.cos(bend) * part * length;
      points.push([x, y, z * (1 + 0.035 * (points.length - 2))]);
    }
    parts.push(tube(points, t => girth * (1 - 0.2 * t), 5, { ref: [0, 0, 1], rows: 6, caps: [0, 0.14], color: SKIN }));
  }
  parts.push(tube([[-0.002, wrist - 0.008, -0.016], [-0.008, wrist - 0.031, -0.033], [-0.016, wrist - 0.057, -0.045], [-0.024, wrist - 0.081, -0.05]],
    t => 0.0105 - 0.003 * t, 5, { ref: [1, 0, 0], rows: 6, caps: [0.12, 0.16], color: SKIN }));
  return merge(parts);
}

/** The white words and the striped badge of the chest print, and the mask that cuts them out of their patches. */
export function printTextures() {
  const paint = (draw: (ctx: CanvasRenderingContext2D, ink: string | null) => void, masked: boolean) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = masked ? '#000000' : '#ffffff';
    ctx.fillRect(0, 0, 1024, 256);
    draw(ctx, masked ? '#ffffff' : null);
    const texture = new THREE.CanvasTexture(canvas);
    if (!masked) texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  };
  const draw = (ctx: CanvasRenderingContext2D, ink: string | null) => {
    ctx.fillStyle = ink ?? '#f4f7f6';
    ctx.textAlign = 'right';
    ctx.font = '700 104px "Trebuchet MS", "Segoe UI", Verdana, sans-serif';
    ctx.fillText('FamilyMart', 500, 122, 480);
    ctx.font = 'italic 500 92px Georgia, "Times New Roman", serif';
    ctx.fillText('Staff', 452, 222);
    const x = 544, y = 24, w = 300, h = 208;
    ctx.fillRect(x, y, w, h);
    if (ink) return;
    ctx.fillStyle = '#2fb344';
    ctx.fillRect(x + 12, y + 12, w - 24, 78);
    ctx.fillStyle = '#2f93d6';
    ctx.fillRect(x + 12, y + 106, w - 24, h - 118);
  };
  return { map: paint(draw, false), alphaMap: paint(draw, true) };
}

/**
 * Her body below the head, as groups to hang on the joints: `torso` (shirt, neck and chest print, in model
 * coordinates) turns at the waist over `hips`; an arm hangs down from the shoulder and its forearm from the elbow,
 * a leg from the hip and its shin from the knee. `followShoulder`, given the turn of the arm at the shoulder, bends the
 * top of the sleeve between the chest and the arm.
 */
export function buildBody(materials: PlayerMaterials) {
  const torso = new THREE.Group(), hipGroup = new THREE.Group();
  meshOf(merge(shirt()), materials.cloth, torso);
  meshOf(neck(), materials.skin, torso);
  meshOf(chestPrint(), materials.print, torso, false).renderOrder = 1;
  meshOf(merge(hips()), materials.cloth, hipGroup);
  const coat: THREE.Object3D[] = [meshOf(merge([jacket.body(), ...jacket.strap()]), materials.jacket, torso)];

  const limb = (parts: [THREE.BufferGeometry, THREE.Material][]) => {
    const group = new THREE.Group();
    for (const [geometry, material] of parts) meshOf(geometry, material, group);
    return group;
  };
  return {
    torso,
    hips: hipGroup,
    /** The meshes of her jacket, shown over the uniform outdoors. */
    coat,
    arm: (side: -1 | 1) => {
      const sleeve = side > 0 ? rightSleeve() : mirrored(rightSleeve());
      const upper = limb([[sleeve, materials.cloth], [upperArm(side), materials.skin], [jacket.upperSleeve(side), materials.jacket]]);
      const fore = limb([[side > 0 ? rightForearmAndHand() : mirrored(rightForearmAndHand()), materials.skin], [jacket.lowerSleeve(), materials.jacket]]);
      coat.push(upper.children.at(-1) as THREE.Mesh, fore.children.at(-1) as THREE.Mesh);
      return { upper, fore, followShoulder: sleeveFollowing(sleeve) };
    },
    leg: (side: -1 | 1) => ({
      thigh: limb([[thigh(side), materials.cloth]]),
      shin: limb([[merge([shin(side), shoe(side)]), materials.cloth]]),
    }),
  };
}
