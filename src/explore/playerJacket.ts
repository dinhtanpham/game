import * as THREE from 'three';
import { RIG } from './playerProportions';
import { mix, tinted } from './playerShapes';

/** Her brown puffer jacket, zipped up to a high collar, worn over the FamilyMart shirt, and the black strap of her bag across it. */
const BROWN = '#6a3f29', SEAM = '#4a2a1b', STRAP = '#141414', DEPTH = 0.68, QUILT = 0.085, PUFF = 0.0075;

const brown = new THREE.Color(BROWN), seam = new THREE.Color(SEAM), shade = new THREE.Color();

/** Darker along the stitched lines between the puffs, every QUILT metres from `from`. */
function quilted(from: number) {
  return (point: THREE.Vector3) => {
    const phase = Math.abs(Math.sin(Math.PI * (point.y - from) / QUILT));
    return shade.copy(seam).lerp(brown, Math.min(1, 0.35 + phase * 1.2));
  };
}

const puff = (y: number, from: number, to: number) => (y > from && y < to ? PUFF * Math.abs(Math.sin(Math.PI * (y - from) / QUILT)) : 0);

/** A shape turned about the y axis from `profile` of [radius, y], squashed front to back by `depth`, its normals made anew. */
function turned(profile: [number, number][], segments: number, depth: number, x = 0) {
  const geometry = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(Math.max(0.0005, r), y)), segments);
  geometry.scale(1, 1, depth).translate(x, 0, 0);
  geometry.computeVertexNormals();
  return geometry;
}

function chestRadius(y: number) {
  const keys: [number, number][] = [[0.86, 0.176], [0.9, 0.186], [1.1, 0.19], [1.25, 0.197], [1.32, 0.195], [1.36, 0.18], [1.385, 0.14], [1.4, 0.1], [1.41, 0.084]];
  for (let k = 1; k < keys.length; k++) if (y <= keys[k][0]) return mix(keys[k - 1][1], keys[k][1], (y - keys[k - 1][0]) / (keys[k][0] - keys[k - 1][0]));
  return keys[keys.length - 1][1];
}

function body() {
  const profile: [number, number][] = [[0.15, 0.858]];
  for (let y = 0.865; y <= 1.41; y += 0.017) profile.push([chestRadius(y) + puff(y, 0.88, 1.33), y]);
  profile.push([0.082, 1.418], [0.08, 1.45], [0.075, 1.47], [0.066, 1.47], [0.063, 1.44]);
  return tinted(turned(profile, 20, DEPTH * 1.05).translate(0, 0, 0.004), quilted(0.88));
}

/** The front and back of the strap: from her right shoulder down to her left hip, lying on the jacket. */
function strap() {
  const along = (from: THREE.Vector2, to: THREE.Vector2, side: number) => {
    const points: THREE.Vector3[] = [];
    for (let k = 0; k <= 10; k++) {
      const x = mix(from.x, to.x, k / 10), y = mix(from.y, to.y, k / 10), r = chestRadius(y) + PUFF + 0.004;
      points.push(new THREE.Vector3(x, y, side * DEPTH * 1.05 * Math.sqrt(Math.max(0, r * r - x * x)) + 0.004));
    }
    return tinted(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 16, 0.007, 5), STRAP);
  };
  const bag = tinted(new THREE.BoxGeometry(0.04, 0.1, 0.13), STRAP).translate(-0.205, 0.99, 0.02);
  return [along(new THREE.Vector2(0.1, 1.375), new THREE.Vector2(-0.165, 0.99), -1), along(new THREE.Vector2(0.11, 1.37), new THREE.Vector2(-0.17, 0.99), 1), bag];
}

/** The upper sleeve, hanging from the shoulder past the elbow, puffed; `side` is +1 for her right. */
function upperSleeve(side: number) {
  const profile: [number, number][] = [[0.004, 0.05], [0.045, 0.045], [0.066, 0.02]];
  for (let y = 0.0; y >= -RIG.upperArm - 0.03; y -= 0.019) profile.push([mix(0.068, 0.058, -y / RIG.upperArm) + puff(-y, 0, 0.3), y]);
  profile.reverse();
  return tinted(turned(profile, 12, 0.94, side * 0.006), quilted(0));
}

/** The lower sleeve, from the elbow to an elastic cuff just short of the wrist. */
function lowerSleeve() {
  const profile: [number, number][] = [[0.05, 0.03]];
  for (let y = 0.02; y >= -0.17; y -= 0.019) profile.push([mix(0.06, 0.05, -y / 0.17) + puff(-y, 0, 0.17), y]);
  profile.push([0.044, -0.18], [0.04, -0.188], [0.034, -0.19], [0.03, -0.18]);
  profile.reverse();
  return tinted(turned(profile, 12, 0.94), quilted(0));
}

export const jacket = { body, strap, upperSleeve, lowerSleeve };
