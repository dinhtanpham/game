import { insidePolygon } from '../engine/streetMap';
import { distance, toWorld, type Point } from '../engine/worldCoords';

// Metres east and south of the Joshojicho Street View camera on the west bend.
// The road edges and apartment wings are aligned to the OSM footprints.
const origin = toWorld([135.5987942, 34.7437774]);
export const groundsPoint = (x: number, z: number): Point => ({ x: origin.x + x, z: origin.z + z });
const points = (line: [number, number][]) => line.map(([x, z]) => groundsPoint(x, z));
const westWing = groundsPoint(26, 19);
const eastWing = groundsPoint(90, 22);

export function isApartmentBlock(ring: Point[]) {
  return insidePolygon(westWing, ring) || insidePolygon(eastWing, ring);
}

// Inside edge of the two streets bordering the complex. The western frontage curves around the garden.
export const frontage = [
  points([[1.2, -18], [7.1, 9.4], [2.5, 23.6], [-5.8, 32], [-11.8, 37.4],
    [-24, 45.7], [-26, 49], [-26.1, 80], [-25, 112]]),
  points([[2, -15.2], [30, -17.5], [61, -19.8], [66, -20.2]]),
];

export const lawns = [
  points([[13, -15], [20, -13], [19, 25], [19, 46], [-21, 46], [-9, 37], [4, 25], [9, 10], [7, -2], [13, -2]]),
  points([[25, -13.5], [46, -15.1], [46, 34], [32, 32], [32, 2], [24, -1]]),
  points([[47, -15.2], [65, -16.8], [66.3, 32], [48.5, 34]]),
  points([[45, 35], [48.5, 35], [48.3, 110.5], [-20, 112], [-20, 107.6], [44.3, 107.6]]),
];

export const paths = [
  points([[18, -16.7], [18, -4], [16, 5], [13.5, 13], [11.7, 23.7], [5.5, 32], [-0.5, 37], [-10.5, 40.5], [-20, 40.5]]),
  points([[43.3, -18.3], [43.3, -1], [40.5, 8], [40.3, 22], [45.7, 33], [46, 108.8], [-18, 109.8]]),
];

export const hedges = [
  points([[7.5, -1], [10, 9.4], [5.3, 23.6], [1.8, 27.6]]),
  points([[-9.4, 38.3], [-4, 37], [2, 35.1], [7.2, 32.7]]),
  points([[20.5, -12], [26, -13.5], [39.8, -14.6]]),
  points([[47.5, -15.5], [50, -15.5], [62, -16.4]]),
  points([[48.5, 39], [48, 66], [48, 95], [47.9, 106]]),
];

export const fences = [
  points([[7.6, 0], [9.3, 8], [8.8, 12.6]]),
  points([[20.4, -12.8], [39.8, -14.3]]),
  points([[49.2, -16.2], [57.1, -16.8]]),
  points([[60.4, -17.1], [65, -17.4]]),
  points([[-23, 50], [-23.3, 82], [-22.4, 105]]),
];

export const trees = [
  [12.8, 5, 7.8], [10.5, 15, 5.3], [7.4, 22.7, 6.2], [3.6, 29, 5.2],
  [-3, 34.5, 7.1], [-9.8, 40.3, 6.3], [-15.6, 43.1, 5.9], [14.9, 28.5, 4.8],
  [25, -9, 6.3], [31, -8.8, 7.4], [36, -11, 5.1], [34.6, 4.8, 5.8], [36.4, 14, 4.6],
  [36.6, 25.2, 7.2], [48.7, -12.2, 4.7], [62.7, -12.4, 6.2], [63.5, 7, 4.6],
  [53.6, 15, 5.7], [64, 25.8, 4.2], [48.7, 42, 4.5], [48.9, 57, 5.6],
  [48.6, 79, 4.9], [48.1, 99, 5.1], [38, 110.7, 4.7], [19, 110.7, 4.1], [-8, 110.1, 5.4],
].map(([x, z, height]) => ({ point: groundsPoint(x, z), height }));

export const forecourt = points([[-21.8, 48], [19, 48], [29.7, 49], [29.7, 91.7], [-15.7, 92.4], [-22, 95]]);
export const shelteredParking = [groundsPoint(-20.3, 53), groundsPoint(-20.5, 89)];

export function alongFrontage(line: Point[], step: number, first = step / 2) {
  const samples: { point: Point; yaw: number }[] = [];
  let next = first;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], length = distance(a, b);
    const dx = (b.x - a.x) / length, dz = (b.z - a.z) / length;
    for (; next < length; next += step) {
      samples.push({ point: { x: a.x + dx * next, z: a.z + dz * next }, yaw: Math.atan2(-dz, dx) });
    }
    next -= length;
  }
  return samples;
}

export const planters = frontage.flatMap((line, side) => alongFrontage(line, 3.8).filter(({ point }) => {
  const z = point.z - origin.z, x = point.x - origin.x;
  // The garden path, courtyard entrance and driveway have gaps.
  return side ? x > 21 && x < 56 && (x < 40 || x > 46)
    : (z > 0 && z < 27) || (z > 39 && z < 46) || (z > 52 && z < 103);
}));

export function apartmentObstacles() {
  function rectangle(point: Point, yaw: number, length: number, width: number, height: number) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => ({
      x: point.x + i * length / 2 * c + j * width / 2 * s,
      z: point.z - i * length / 2 * s + j * width / 2 * c,
    }));
    return { rings: [ring], height };
  }
  return [
    ...planters.map(({ point, yaw }) => rectangle(point, yaw, 0.96, 0.62, 0.48)),
    ...trees.map(({ point, height }) => rectangle(point, 0, height * 0.052, height * 0.052, height * 0.66)),
    ...fences.flatMap(line => line.slice(1).map((b, i) => {
      const a = line[i];
      return rectangle({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 },
        Math.atan2(a.z - b.z, b.x - a.x), distance(a, b) + 0.06, 0.09, 1.47);
    })),
  ];
}
