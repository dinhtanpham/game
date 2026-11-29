import * as THREE from 'three';
import { HEAD_HEIGHT, HEIGHT, SOLE } from './playerProportions';
import {
  bell, clamp01, HAIR, merge, meshOf, mirrored, mix, profile, SKIN, smooth, surface, tinted, tube,
  type PlayerMaterials, type Vec,
} from './playerShapes';

// The head is sculpted in metres for a head 0.229 m tall from chin to the top of the hair, with the origin between
// her eyes, x to her right and -z ahead of her; `buildHead` scales it to HEAD_HEIGHT.
const SCULPT = 0.229, CHIN = -0.107, CROWN = 0.108;
/** Where the head turns on the neck, and the hinge of the lower jaw: level with her chin, so that it drops without sinking back. */
const PIVOT: Vec = [0, -0.06, 0.012], HINGE: Vec = [0, -0.085, 0.06];
const EYE_X = 0.0336, EYE_Z = -0.0605, MOUTH_Y = -0.0627, MOUTH_WIDTH = 0.0272;
const NASION = 0.014, NOSE_TIP = -0.031, NOSE_BASE = -0.0445;

/** Turning a lid by this much about x shuts the eye; turning the jaw by JAW_OPEN opens the mouth wide. */
export const LID_SHUT = -1.0, JAW_OPEN = -0.13;

const LIP = '#c77c76', LASH = '#1d1614', BROW = '#2a1f1b';

// Level sections of the skull: half width, how far the front and the back reach, and how square the front is.
const width = profile([
  [CHIN, 0.034], [-0.098, 0.041], [-0.0887, 0.0505], [-0.075, 0.0605], [MOUTH_Y, 0.0662], [-0.045, 0.0708],
  [-0.025, 0.0735], [0, 0.0745], [0.03, 0.0745], [CROWN, 0.0745],
]);
const front = profile([
  [CHIN, 0.07], [-0.092, 0.0785], [-0.078, 0.078], [MOUTH_Y, 0.0808], [-0.045, 0.0815], [-0.02, 0.0805], [0, 0.079],
  [0.012, 0.0805], [0.03, 0.083], [0.06, 0.079], [0.09, 0.068], [CROWN, 0.05],
]);
const back = profile([
  [CHIN, -0.035], [-0.092, -0.02], [-0.078, 0.02], [MOUTH_Y, 0.052], [-0.045, 0.074], [-0.025, 0.088], [0, 0.097],
  [0.03, 0.1], [0.09, 0.098], [CROWN, 0.09],
]);
const square = profile([[CHIN, 2], [-0.09, 2.1], [MOUTH_Y, 2.4], [-0.03, 2.7], [0.02, 2.6], [0.06, 2.25], [CROWN, 2]]);
const ROUND_BACK = 2.15;

function section(y: number) {
  const top = y > 0.03 ? (1 - clamp01((y - 0.03) / (CROWN - 0.03)) ** 2.3) ** (1 / 2.3) : 1;
  const chin = y < -0.086 ? (1 - clamp01((-0.086 - y) / (-0.086 - CHIN)) ** 2.1) ** (1 / 2.1) : 1;
  const f = front(y), b = back(y);
  return { w: Math.max(1e-6, width(y) * top * chin), d: Math.max(1e-6, (f + b) / 2 * top * chin), cz: (b - f) / 2, n: square(y) };
}

/** The bare skull at height y, `angle` round from straight ahead. */
function skull(angle: number, y: number, out: THREE.Vector3) {
  const { w, d, cz, n } = section(y);
  const s = Math.sin(angle), c = Math.cos(angle), power = c > 0 ? n : ROUND_BACK;
  const r = (Math.abs(s / w) ** power + Math.abs(c / d) ** power) ** (-1 / power);
  return out.set(r * s, y, cz - r * c);
}

/** Below 0 inside the bare skull, above 0 outside. */
function outside(x: number, y: number, z: number) {
  if (y <= CHIN || y >= CROWN) return 1;
  const { w, d, cz, n } = section(y);
  const power = z < cz ? n : ROUND_BACK;
  return Math.abs(x / w) ** power + Math.abs((z - cz) / d) ** power - 1;
}

const eyeTilt = (x: number) => 0.085 * (Math.abs(x) - EYE_X);

/** How far the features push the front of the skull, along z; `pits` hollows out the eye sockets. */
function features(x: number, y: number, pits: boolean) {
  const ax = Math.abs(x);
  const along = clamp01((y - NOSE_TIP) / (NASION - NOSE_TIP));
  const ridge = y >= NOSE_TIP
    ? (0.0014 + 0.0206 * (1 - along) ** 1.3) * (1 - smooth(NASION - 0.006, NASION + 0.008, y))
    : 0.022 * Math.cos(Math.PI / 2 * clamp01((NOSE_TIP - y) / (NOSE_TIP - NOSE_BASE))) ** 0.6;
  const spread = y >= NOSE_TIP ? mix(0.0094, 0.006, along ** 0.6) : 0.0094;
  let out = -ridge * Math.exp(-0.5 * (x / spread) ** 2);
  out -= 0.0058 * Math.exp(-0.5 * (((ax - 0.0126) / 0.0044) ** 2 + ((y + 0.0375) / 0.0046) ** 2));
  out -= 0.0034 * bell(ax - 0.04, 0.02) * bell(y + 0.032, 0.02);
  out -= 0.0016 * bell(ax - 0.034, 0.024) * bell(y - 0.021, 0.009);
  out += 0.0018 * bell(x, 0.02) * bell(y + 0.0815, 0.0055);
  out += 0.0006 * bell(x, 0.0028) * smooth(-0.058, -0.054, y) * smooth(-0.044, -0.048, y);
  if (pits) out += 0.014 * Math.exp(-(((ax - EYE_X) / 0.0195) ** 4 + ((y - eyeTilt(x)) / 0.0105) ** 4));
  return out;
}

/** z of her face at (x, y), without the eye sockets unless `pits`. */
function faceZ(x: number, y: number, pits = false) {
  const { w, d, cz, n } = section(y);
  return cz - d * (1 - Math.min(1, Math.abs(x) / w) ** n) ** (1 / n) + features(x, y, pits);
}

const skinColor = new THREE.Color(), blush = new THREE.Color('#dd9384'), shade = new THREE.Color('#b47f69'), glow = new THREE.Color('#f0ceb5');

/** Her complexion: rosier on the cheeks, darker under the nose, the jaw and inside the ears. */
function skinTint(point: THREE.Vector3) {
  const ax = Math.abs(point.x), { y, z } = point;
  skinColor.set(SKIN);
  if (z < 0) {
    skinColor.lerp(blush, 0.42 * bell(ax - 0.043, 0.016) * bell(y + 0.03, 0.014));
    skinColor.lerp(shade, 0.3 * smooth(0.05, 0.074, ax) + 0.2 * smooth(0.045, 0.075, y));
    skinColor.lerp(blush, 0.18 * bell(point.x, 0.008) * bell(y + 0.034, 0.006));
    skinColor.lerp(glow, 0.3 * bell(point.x, 0.0045) * (bell(y + 0.03, 0.006) + 0.6 * smooth(-0.026, -0.016, y) * smooth(0.012, 0.002, y)));
    skinColor.lerp(shade, 0.34 * bell(ax - 0.0112, 0.0038) * smooth(-0.034, -0.026, y) * smooth(0.012, 0, y));
    skinColor.lerp(shade, 0.3 * bell(point.x, 0.013) * bell(y + 0.0425, 0.0055));
    skinColor.lerp(shade, 0.25 * bell(point.x, 0.014) * bell(y + 0.0795, 0.004));
    skinColor.lerp(shade, 0.16 * bell(ax - EYE_X, 0.024) * bell(y - 0.005, 0.013));
  }
  return skinColor.lerp(shade, 0.45 * smooth(-0.094, -0.107, y) + 0.2 * smooth(0.03, 0.07, z) * smooth(-0.01, -0.06, y));
}

/** Her face at `angle` round from straight ahead and height y, features and all. */
function skinPoint(angle: number, y: number, out: THREE.Vector3, pits = false) {
  skull(angle, y, out);
  const side = Math.abs(angle);
  if (side < 1.6) out.z += features(out.x, out.y, pits) * smooth(1.6, 1.15, side);
  return out;
}

const beside = new THREE.Vector3(), above = new THREE.Vector3();

/** The way her skin faces at that point. */
function skinNormal(angle: number, y: number, out: THREE.Vector3) {
  const e = 0.004;
  skinPoint(angle + e, y, beside).sub(skinPoint(angle - e, y, out));
  skinPoint(angle, Math.min(CROWN - 1e-4, y + e), above).sub(skinPoint(angle, Math.max(CHIN + 1e-4, y - e), out));
  return out.crossVectors(above, beside).normalize();
}

function skullSkin() {
  const ys: number[] = [];
  for (let k = 0; k <= 5; k++) ys.push(CHIN + 0.012 * (1 - Math.cos(k * Math.PI / 10)));
  for (let y = -0.0916; y < 0.028; y += y > -0.053 && y < -0.027 ? 0.0019 : 0.0038) ys.push(y);
  for (let k = 0; k <= 7; k++) ys.push(0.03 + (CROWN - 0.03) * Math.sin(k * Math.PI / 14));
  return surface(52, ys.length - 1, (u, v, out) => {
    const s = u * 2 - 1;
    skinPoint(Math.PI * (0.3 * s + 0.7 * s ** 3), ys[Math.round(v * (ys.length - 1))], out, true);
  }, { color: skinTint });
}

/** What draws her nose when the light is flat: the dark of her right nostril and the crease round that wing. */
function noseMarks() {
  const dark = new THREE.Color('#845547'), crease = new THREE.Color('#bb8a73'), tint = new THREE.Color();
  const nostril = surface(10, 2, (u, v, out) => {
    const turn = u * Math.PI * 2, x = 0.0068 + v * (0.0034 * Math.cos(turn) - 0.0008 * Math.sin(turn)), y = -0.0413 + v * (0.0021 * Math.sin(turn) + 0.0008 * Math.cos(turn));
    out.set(x, y, faceZ(x, y) - 0.0009);
  }, { facing: [0, -1, -1], color: (point, u, v) => tint.copy(dark).lerp(skinTint(point), v > 0.9 ? 0.75 : 0) });
  const wing = surface(8, 2, (u, v, out) => {
    const bend = Math.sin(Math.PI * u), x = mix(0.0158, 0.0166, u) + 0.0036 * bend + (v - 0.5) * 0.0022 * bend, y = mix(-0.0295, -0.0452, u);
    out.set(x, y, faceZ(x, y) - 0.0007);
  }, { facing: [0, 0, -1], color: (point, u, v) => tint.copy(skinTint(point)).lerp(crease, v === 0.5 ? 0.85 * Math.sin(Math.PI * u) : 0) });
  return merge([nostril, wing]);
}

// One eye is a ball stretched sideways, so that lids turning about x keep to its surface. Everything about the
// eyes is built for her right eye in coordinates centred on the ball, then mirrored for the left.
const BALL: [number, number] = [0.0205, 0.0128], SHELL: [number, number] = [0.0218, 0.0141], LID: [number, number] = [0.0212, 0.01345];
const EYE_HALF = 0.0165, LID_UP = 0.0079, LID_DOWN = 0.0062;

/** z, from the centre of the ball, of the ball (or a shell around it) at (x, y). */
function ballZ(x: number, y: number, [rx, r]: [number, number] = BALL) {
  return -Math.sqrt(Math.max(0, r * r * (1 - (x / rx) ** 2) - y * y));
}

/** The rim of the open eye at `turn` round from its outer corner, over the top first. */
function eyeRim(turn: number, grow = 0): [number, number] {
  const c = Math.cos(turn), s = Math.sin(turn);
  const x = (EYE_HALF + grow * (c > 0 ? 0.0085 : 0.0062)) * c;
  const lean = 0.085 * EYE_HALF * c;
  if (grow) return [x, lean + (s > 0 ? LID_UP + 0.0098 : LID_DOWN + 0.0088) * grow * s + lidEdge(c, s > 0) * (1 - grow)];
  return [x, lean + lidEdge(c, s > 0)];
}

function lidEdge(c: number, upper: boolean) {
  if (upper) return LID_UP * (1 - Math.abs(c + 0.15 * (1 - c * c)) ** 2.4) ** 0.56;
  return -LID_DOWN * (1 - Math.abs(c - 0.12 * (1 - c * c)) ** 2.1) ** 0.7;
}

/** The skin around her right eye: a funnel from her face down to the rim of the lids. */
function eyeSurround() {
  const lash = new THREE.Color(LASH), rim = new THREE.Color('#c99a8a'), crease = new THREE.Color('#cf9f88'), tint = new THREE.Color();
  return surface(40, 5, (u, v, out) => {
    const turn = u * Math.PI * 2, ring = Math.round(v * 5);
    const [ex, ey] = eyeRim(turn);
    if (ring < 2) return void out.set(EYE_X + ex, ey, EYE_Z + ballZ(ex, ey, ring ? SHELL : BALL));
    const grow = (ring - 1) / 4, [x, y] = eyeRim(turn, grow);
    const ease = 1 - (1 - grow) ** 1.6;
    out.set(EYE_X + x, y, mix(EYE_Z + ballZ(ex, ey, SHELL), faceZ(EYE_X + x, y) + 0.0006, ease));
  }, {
    facing: [0, 0, -1],
    color: (point, u, v) => {
      const upper = u < 0.5, ring = Math.round(v * 5);
      if (ring === 0) return tint.set(upper ? lash : rim);
      tint.copy(skinTint(point));
      if (ring === 1) return tint.lerp(upper ? lash : rim, upper ? 0.55 : 0.5);
      return upper && ring === 3 ? tint.lerp(crease, 0.5 * Math.sin(u * 2 * Math.PI)) : tint;
    },
  });
}

/** The lid that comes down over her right eye, tucked under the upper rim while the eye is open. */
function eyeLid() {
  const lash = new THREE.Color(LASH);
  const edge = (x: number) => {
    const c = THREE.MathUtils.clamp(x / EYE_HALF, -1, 1);
    return 0.085 * EYE_HALF * c + lidEdge(c, true);
  };
  const skin = surface(14, 6, (u, v, out) => {
    const x = mix(-EYE_HALF - 0.0015, EYE_HALF + 0.0015, u), r = -ballZ(x, 0, LID);
    const angle = Math.asin(Math.min(1, edge(x) / r)) + v * 1.15;
    out.set(x, r * Math.sin(angle), -r * Math.cos(angle));
  }, { facing: [0, 0.4, -1], color: (point, u, v) => (v < 0.1 ? lash : skinTint(point.set(EYE_X, 0, -0.07))) });
  const points: Vec[] = [];
  for (let k = 0; k <= 8; k++) {
    const x = mix(-0.9, 1, k / 8) * EYE_HALF, y = edge(x) - 0.0002;
    points.push([x, y, ballZ(x, y, SHELL) - 0.0003]);
  }
  points.push([EYE_HALF + 0.0028, edge(EYE_HALF) + 0.0016, ballZ(EYE_HALF, 0, SHELL) + 0.0012]);
  const lashes = tube(points, t => [0.0004 + 0.0013 * Math.sin(Math.PI * Math.min(1, t * 1.25)) ** 0.7 * (1 - smooth(0.8, 1, t)), 0.0006], 4, {
    ref: [0, 0, 1], color: LASH, rows: 12,
  });
  return merge([skin, lashes]);
}

/** The white, iris and pupil of her right eye, and the glint that both eyes carry on the same side. */
function eyeBall(side: number) {
  const white = new THREE.Color('#f2ede8'), shadow = new THREE.Color('#b9aca6'), corner = new THREE.Color('#e3c2b8'), tint = new THREE.Color();
  const ball = surface(14, 8, (u, v, out) => {
    const x = mix(-EYE_HALF - 0.003, EYE_HALF + 0.003, u), angle = mix(-0.95, 0.95, v), r = -ballZ(x, 0);
    out.set(x, r * Math.sin(angle), -r * Math.cos(angle));
  }, {
    facing: [0, 0, -1],
    color: point => tint.copy(white).lerp(shadow, 0.75 * smooth(0, 0.007, point.y)).lerp(corner, 0.6 * smooth(0.011, 0.017, Math.abs(point.x))),
  });
  const radii = [0, 0.0024, 0.0029, 0.0033, 0.005, 0.0067, 0.0075, 0.0079];
  const shades = ['#080605', '#080605', '#0a0706', '#2c1a10', '#3a2416', '#2a1810', '#130b08', '#130b08'].map(c => new THREE.Color(c));
  const iris = surface(18, radii.length - 1, (u, v, out) => {
    const r = radii[Math.round(v * (radii.length - 1))], x = r * Math.cos(u * 2 * Math.PI), y = r * Math.sin(u * 2 * Math.PI);
    out.set(x, y, ballZ(x, y) - 0.00018);
  }, { facing: [0, 0, -1], color: (_, u, v) => shades[Math.round(v * (radii.length - 1))] });
  const parts = [ball, iris];
  if (side < 0) for (const part of parts.splice(0)) parts.push(mirrored(part)), part.dispose();
  for (const [x, y, r] of [[0.0024, 0.0027, 0.0013], [-0.002, -0.0022, 0.0006]]) {
    const glint = tinted(new THREE.CircleGeometry(r, 10), '#ffffff').rotateY(Math.PI);
    parts.push(glint.translate(x, y, ballZ(x, y) - 0.0005));
  }
  return merge(parts).translate(side * EYE_X, 0, EYE_Z);
}

function brow() {
  const dark = new THREE.Color(BROW), tint = new THREE.Color();
  return surface(14, 4, (u, v, out) => {
    const t = v * 2 - 1, x = mix(0.0118, 0.0552, u);
    const half = 0.0037 * (1 - 0.7 * u ** 1.8) * (u < 0.2 ? Math.sqrt(1 - (1 - u / 0.2) ** 2) : 1);
    const y = 0.0192 + 0.0038 * Math.sin(Math.PI * u ** 0.8) + t * half;
    out.set(x, y, faceZ(x, y) - 0.001 - 0.0008 * (1 - t * t));
  }, { facing: [0, 0, -1], color: (point, u, v) => tint.copy(dark).lerp(skinTint(point), 0.18 * Math.abs(v * 2 - 1) ** 2 + 0.2 * smooth(0.2, 0, u)) });
}

const mouthLine = (x: number) => MOUTH_Y + 0.0026 * (x / MOUTH_WIDTH) ** 2 - 0.0005 * bell(x, 0.006);

/** A lip rolls in at the mouth and lies flush with the skin at its outer edge. */
function lip(upper: boolean) {
  const base = new THREE.Color(upper ? '#b76c67' : LIP), line = new THREE.Color('#84504c'), light = new THREE.Color('#d99b91'), tint = new THREE.Color();
  return surface(24, 5, (u, v, out) => {
    const s = u * 2 - 1, x = s * MOUTH_WIDTH, full = (1 - s * s) ** 0.6;
    const height = upper
      ? 0.0078 * (1 - Math.abs(s) ** 1.8) ** 0.85 * (1 - 0.26 * bell(s, 0.12))
      : -0.0112 * (1 - Math.abs(s) ** 2.1) ** 0.85;
    const y = mouthLine(x) + (upper ? 0 : -0.0003) + v * height;
    const roll = Math.sin(Math.PI * (0.12 + 0.88 * v)) ** 0.9;
    out.set(x, y, faceZ(x, y) - 0.0004 - (upper ? 0.0024 : 0.0034) * full * roll - (upper ? 0 : 0.0012));
  }, {
    facing: [0, 0, -1],
    color: (point, u, v) => tint.copy(base)
      .lerp(light, upper ? 0 : 0.5 * bell(u - 0.5, 0.2) * bell(v - 0.45, 0.25))
      .lerp(line, 0.8 * smooth(0.22, 0, v))
      .lerp(skinTint(point), 0.45 * smooth(0.75, 1, v)),
  });
}

/** What shows between her lips when the jaw drops: the dark of the mouth and her upper teeth. */
function mouthInside() {
  const dark = surface(12, 5, (u, v, out) => {
    const x = (u * 2 - 1) * 0.021, y = mouthLine(x) - v * 0.018 * Math.sqrt(Math.max(0, 1 - (x / 0.021) ** 2));
    out.set(x, y, faceZ(x, y) - 0.0003);
  }, { facing: [0, 0, -1], color: '#3a1614' });
  const teeth = surface(8, 1, (u, v, out) => {
    const x = (u * 2 - 1) * 0.016, y = mouthLine(x) - 0.0004 - v * 0.0042 * (1 - 0.5 * (x / 0.016) ** 2);
    out.set(x, y, faceZ(x, y) - 0.0007);
  }, { facing: [0, 0, -1], color: '#eee7dd' });
  return [dark, teeth];
}

/** The front of her lower jaw, a shell over the skull that drops with the lower lip and is lit like the skin under it. */
function chin() {
  const centre = new THREE.Vector3(0, -0.07, -0.03), push = new THREE.Vector3();
  const place = (u: number, v: number): [number, number] => {
    const y = mix(MOUTH_Y - 0.0006, CHIN + 2e-4, v ** 0.9);
    return [(u * 2 - 1) * mix(1.45, 1.9, smooth(-0.078, -0.105, y)), y];
  };
  return surface(26, 10, (u, v, out) => {
    const s = u * 2 - 1, [angle, y] = place(u, v);
    skinPoint(angle, y, out);
    const buried = smooth(0.3, 0.75, Math.abs(s)) * smooth(-0.105, -0.092, y), under = smooth(0.024, 0.031, Math.abs(out.x)) * smooth(0.25, 0.05, v);
    out.add(push.copy(out).sub(centre).normalize().multiplyScalar(mix(0.001, -0.0015, buried) - 0.0045 * under));
  }, { color: skinTint, normal: (u, v, out) => skinNormal(...place(u, v), out) });
}

function ear() {
  const radius = profile([[0, 0], [0.4, 0.72], [0.55, 0.93], [0.65, 1], [0.75, 0.96], [1, 0]]);
  const rise = profile([[0, 0.0006], [0.4, 0.0014], [0.55, 0.0046], [0.65, 0.002], [0.75, -0.0015], [1, -0.003]]);
  const root = new THREE.Vector3(0.0722, -0.022, 0.004);
  const out = new THREE.Vector3(Math.sin(0.5), 0, Math.cos(0.5)), up = new THREE.Vector3(0, Math.cos(0.17), Math.sin(0.17));
  const face = new THREE.Vector3().crossVectors(up, out).normalize();
  const inner = new THREE.Color('#d39f88'), tint = new THREE.Color();
  return surface(14, 10, (u, v, point) => {
    const turn = u * Math.PI * 2, s = Math.sin(turn), lobe = smooth(-0.45, -0.9, s);
    const r = radius(v), across = 0.011 * (1 + Math.cos(turn) * r * (1 - 0.3 * lobe)), high = 0.025 * s * r;
    const lifted = v < 0.55 ? mix(rise(v), 0.0036, lobe) : rise(v);
    point.copy(root).addScaledVector(out, across).addScaledVector(up, high).addScaledVector(face, lifted);
  }, { color: (point, u, v) => tint.copy(skinTint(point)).lerp(inner, v < 0.5 ? 0.7 * (1 - v * 2) + 0.2 : 0) });
}

const LENS_X = 0.0356, LENS_Y = -0.0084, LENS_WIDE = 0.0293, LENS_HIGH = 0.0218;
const glassZ = (x: number, y: number) => -0.0898 + 0.085 * Math.max(0, Math.abs(x) - 0.012) - 0.1 * y;

/** The outline of her right lens, `turn` round from its outer edge over the top. */
function lensRim(turn: number, scale = 1): Vec {
  const c = Math.cos(turn), s = Math.sin(turn), n = s > 0 ? 3 : 2.5;
  const y = LENS_HIGH * Math.sign(s) * Math.abs(s) ** (2 / n);
  const x = LENS_WIDE * Math.sign(c) * Math.abs(c) ** (2 / n) * (1 - 0.07 * (y < 0 ? (y / LENS_HIGH) ** 2 : 0));
  return [LENS_X + x * scale, LENS_Y + y * scale, glassZ(LENS_X + x * scale, LENS_Y + y * scale)];
}

function glasses() {
  const rimPoints: Vec[] = [];
  for (let k = 0; k < 40; k++) rimPoints.push(lensRim(k / 40 * Math.PI * 2));
  const rim = tube(rimPoints, 0.0011, 4, { loop: true, rows: 40, color: '#ffffff' });
  const arm = tube([
    [0.0638, 0.0035, glassZ(0.0638, 0.0035)], [0.0715, 0.0045, -0.0825], [0.0768, 0.005, -0.045], [0.0792, 0.0048, 0.004],
    [0.0786, -0.004, 0.02], [0.077, -0.016, 0.026],
  ], t => [0.00062, t < 0.2 ? 0.0012 : 0.001], 4, { ref: [1, 0, 0], rows: 12, caps: [0, 0.05], color: '#ffffff' });
  const pad = tinted(new THREE.SphereGeometry(1, 6, 4), '#ffffff').scale(0.0016, 0.0032, 0.0012).rotateY(-0.5).translate(0.0082, -0.0135, -0.0872);
  const stalk = tube([lensRim(Math.PI * 1.07), [0.0098, -0.0125, -0.0885], [0.0084, -0.0135, -0.0874]], 0.0004, 4, { color: '#ffffff', rows: 4 });
  const half = merge([rim, arm, pad, stalk]);
  const bridge = tube([lensRim(Math.PI * 0.86), [0, 0.0058, -0.0912], lensRim(Math.PI * 0.86).map((p, i) => (i ? p : -p)) as Vec], 0.0008, 5, {
    color: '#ffffff', rows: 8, ref: [0, 1, 0],
  });
  const lens = surface(28, 2, (u, v, out) => {
    const [x, y, z] = lensRim(u * Math.PI * 2, v);
    out.set(x, y, z - 0.0006 * (1 - v * v));
  }, { facing: [0, 0, -1] });
  return { frame: merge([half, mirrored(half), bridge]), lenses: merge([lens, mirrored(lens)]) };
}

// Her hair runs from the parting at her brow, over and round her head, to the tie at her nape. A strand keeps to
// a plane through those two points; `lean` is how far that plane leans to her right from upright.
const partPoint = new THREE.Vector3(0.011, 0.0717, 0), tiePoint = new THREE.Vector3(0, -0.05, 0);
partPoint.z = faceZ(partPoint.x, partPoint.y) + 0.0015;
tiePoint.z = section(tiePoint.y).cz + section(tiePoint.y).d - 0.0015;
const chord = tiePoint.clone().sub(partPoint).normalize(), core = partPoint.clone().add(tiePoint).multiplyScalar(0.5);
const upright = new THREE.Vector3(0, 1, 0).addScaledVector(chord, -chord.y).normalize();
const sideways = new THREE.Vector3().crossVectors(upright, chord).normalize();
// Where her hair ends on each side, as the lean of its last strand along the way from brow to nape.
const edgeRight = profile([[0, 2.45], [0.1, 2.32], [0.22, 2.12], [0.36, 1.84], [0.48, 1.56], [0.6, 1.47], [0.74, 1.64], [0.88, 1.72], [1, 1.72]]);
const edgeLeft = profile([[0, 2.2], [0.1, 2.22], [0.22, 2.16], [0.36, 1.92], [0.48, 1.6], [0.6, 1.47], [0.74, 1.64], [0.88, 1.72], [1, 1.72]]);
const hairDepth = profile([[0, 0.004], [0.1, 0.013], [0.3, 0.017], [0.7, 0.0155], [0.9, 0.013], [1, 0.011]]);

const ray = new THREE.Vector3(), probe = new THREE.Vector3(), crownCore = new THREE.Vector3(0, 0.012, 0.012);

/** The point of her hair `along` the strand (0 at the brow, 1 at the tie) that leans by `lean`, `depth` above the scalp. */
function hairPoint(along: number, lean: number, depth: number, out: THREE.Vector3) {
  const turn = along * Math.PI;
  ray.copy(chord).multiplyScalar(-Math.cos(turn))
    .addScaledVector(upright, Math.sin(turn) * Math.cos(lean)).addScaledVector(sideways, Math.sin(turn) * Math.sin(lean));
  let near = 0, far = 0.22;
  for (let k = 0; k < 26; k++) {
    const mid = (near + far) / 2;
    probe.copy(core).addScaledVector(ray, mid);
    if (outside(probe.x, probe.y, probe.z) < 0) near = mid;
    else far = mid;
  }
  out.copy(core).addScaledVector(ray, near);
  return out.addScaledVector(probe.copy(out).sub(crownCore).normalize(), depth);
}

function hairCap() {
  return surface(64, 26, (u, v, out) => {
    const g = u * 2 - 1, spread = Math.abs(g) - 0.1 * Math.sin(2 * Math.PI * Math.abs(g));
    const along = v ** 1.15, reach = g > 0 ? edgeRight(along) : edgeLeft(along), lean = Math.sign(g) * reach * spread;
    const girth = 0.012 + 0.07 * Math.sin(along * Math.PI);
    const fromEdge = (reach - Math.abs(lean)) * girth;
    const body = (1 - Math.exp(-fromEdge / 0.0035)) * smooth(0, 0.08, along) ** 0.6;
    const parting = 0.0042 * bell(lean * girth, 0.0034) * smooth(0.62, 0.42, along);
    hairPoint(along, lean, -0.0012 + (hairDepth(along) + 0.0012) * body - parting * body, out);
  }, { uv: (u, v) => [u * 9, v * 1.6] });
}

/** A loose lock that hangs from her temple past her cheek: it bows out and forwards, then curls back in. */
function wisp(from: number, to: number, z: number, bow: number, wide: number) {
  const points: Vec[] = [];
  for (let k = 0; k <= 6; k++) {
    const t = k / 6, y = mix(from, to, t), depth = z - bow * 1.6 * Math.sin(Math.PI * t ** 0.8) + 0.007 * t ** 3, { w, d, cz, n } = section(y);
    const x = w * (1 - Math.min(1, Math.abs(depth - cz) / d) ** n) ** (1 / n);
    points.push([x - 0.003 + (0.0045 + bow) * Math.sin(Math.PI * Math.min(1, t * 1.15)) ** 0.6, y, depth]);
  }
  return tube(points, t => [wide * (1 - 0.9 * t ** 1.3), wide * 0.6 * (1 - 0.8 * t)], 4, {
    ref: [1, 0, 0], rows: 10, caps: [0.05, 0.03], uv: (u, v) => [u * 0.4, v * 0.8],
  });
}

const TAIL_LINK = 0.058;
const tailGirth = profile([[0, 0.015], [0.12, 0.0235], [0.45, 0.0255], [0.8, 0.02], [0.93, 0.014], [1, 0.006]]);

/** One of the three links of her ponytail, hanging down from its joint; a ball at the joint fills the bend. */
function tailLink(index: number) {
  const girth = (y: number) => tailGirth(clamp01((index - y / TAIL_LINK) / 3));
  const ball = girth(0);
  return surface(10, 9, (u, v, out) => {
    const row = Math.round(v * 9), turn = u * Math.PI * 2;
    const y = row < 4 ? ball * Math.cos(row * Math.PI / 8) : -TAIL_LINK * Math.min(1, (row - 4) / 4);
    const r = row < 4 ? ball * Math.sin(row * Math.PI / 8) : row === 9 ? 0 : girth(y);
    out.set(Math.cos(turn) * r, y, Math.sin(turn) * r * 0.8);
  }, { uv: (u, v) => [u * 2, (index + v) * 0.5] });
}

/**
 * Her head, on a group that turns where it meets the neck: `lids` turn about x by up to LID_SHUT to close her eyes,
 * `jaw` by up to JAW_OPEN to open her mouth, and `ponytail` is a chain of three links hanging from her nape.
 */
export function buildHead(materials: PlayerMaterials) {
  const scale = HEAD_HEIGHT / SCULPT;
  const group = new THREE.Group(), sculpt = new THREE.Group();
  group.position.set(0, SOLE + HEIGHT - HEAD_HEIGHT + (PIVOT[1] - CHIN) * scale, PIVOT[2] * scale);
  sculpt.position.set(-PIVOT[0], -PIVOT[1], -PIVOT[2]).multiplyScalar(scale);
  sculpt.scale.setScalar(scale);
  group.add(sculpt);

  const surround = eyeSurround(), eyebrow = brow(), outerEar = ear(), marks = noseMarks();
  meshOf(merge([
    skullSkin(), marks, mirrored(marks), surround, mirrored(surround), eyebrow, mirrored(eyebrow), outerEar, mirrored(outerEar), lip(true), ...mouthInside(),
  ]), materials.skin, sculpt);
  meshOf(merge([eyeBall(1), eyeBall(-1)]), materials.eye, sculpt, false);

  const jaw = meshOf(merge([chin(), lip(false)]).translate(-HINGE[0], -HINGE[1], -HINGE[2]), materials.skin, sculpt);
  jaw.position.set(...HINGE);

  const lid = eyeLid();
  const lids = [-1, 1].map(side => {
    const mesh = meshOf(side > 0 ? lid : mirrored(lid), materials.skin, sculpt, false);
    mesh.position.set(side * EYE_X, 0, EYE_Z);
    return mesh;
  });

  const { frame, lenses } = glasses();
  meshOf(frame, materials.metal, sculpt);
  meshOf(lenses, materials.lens, sculpt, false).renderOrder = 2;

  const right = wisp(0.024, -0.074, -0.03, 0.003, 0.002);
  const left = mirrored(wisp(0.026, -0.07, -0.032, 0.004, 0.0022));
  const stray = mirrored(wisp(0.022, -0.046, -0.024, 0.006, 0.0011));
  meshOf(merge([hairCap(), right, left, stray]), materials.hair, sculpt);

  const root = hairPoint(1, 0, 0.008, new THREE.Vector3());
  const ponytail: THREE.Object3D[] = [];
  for (let k = 0; k < 3; k++) {
    const link = new THREE.Group();
    if (k) link.position.y = -TAIL_LINK;
    else link.position.copy(root);
    const parts = [tailLink(k)];
    if (!k) parts.push(tinted(new THREE.TorusGeometry(0.0165, 0.0042, 6, 16), HAIR).rotateX(Math.PI / 2).translate(0, -0.006, 0));
    meshOf(merge(parts), materials.hair, link);
    (ponytail[k - 1] ?? sculpt).add(link);
    ponytail.push(link);
  }
  return { group, lids, jaw, ponytail };
}
