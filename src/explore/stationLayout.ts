import type { Point } from '../engine/worldCoords';

/** The street wall shared by Sugi Pharmacy (west) and FamilyMart Ōwada Ekimae (east), and a point just south of it. */
// The south wall of Sugi and FamilyMart, after reserving the street beside the rotary.
export const SHOP_WALL = { a: { x: 352.31, z: 90.523 }, b: { x: 380.22, z: 88.539 }, outside: { x: 366, z: 96 } };
/** Where Sugi ends and FamilyMart begins, in metres from the west end of the wall. */
export const SHOP_SPLIT = 15.5;
/**
 * Bicycles left along that wall, nose to tail: metres from its west end and which way they point. The mapped street
 * leaves half a metre beside the Sugi end of the wall and less further east, so they stay at this end and close in.
 */
export const WALL_BIKES = [{ from: 1.2, count: 3, step: 1.85, turn: 0.1 }];
export const WALL_CLEARANCE = 0.5;
/** The rack beside the station plaza, with the low brick wall people sit on behind it. */
export const RACK = { x: 380.6, z: 98.2, count: 14, step: 0.6 };
/** A point on the kerb between the street and the plaza: `t` runs west to east, `out` is metres into the plaza. */
export const plazaEdge = (t: number, out: number): Point =>
  ({ x: 349.3 + (382.4 - 349.3) * t + 0.08 * out, z: 97.35 + (94.85 - 97.35) * t + out });
/** Bollards stand along that kerb, joined by chains except across one span left open as a way through. */
export const BOLLARD_SPANS = 14, CHAIN_GAP = 7, BOLLARD_INSET = 0.3;
export const VENDING = [{ x: 337.6, z: 91.75 }, { x: 338.75, z: 91.75 }];
export const VENDING_HEIGHT = 1.83;
/** The low wall carrying the bicycle-park board, whose top edge sets the height. */
export const BIKE_PARK_WALL = { x: 340.9, z: 91.95, width: 2.6, height: 1.8 };
export const CORNER_PLANTER = { x: 336.6, z: 103.6, width: 3.6, depth: 1.5, yaw: 0.14 };

/** Cars left in the two coin parks. Kinds index the vehicles in `traffic.ts`; headings point the nose. */
export const stationParking = [
  ...[0, 1, 3, 4].map((slot, i) => ({ point: { x: 388.6 + slot * 2.6, z: 98.9 }, heading: 0.08, kind: [3, 4, 1, 0][i], color: ['#eceeed', '#dfe1e2', '#f1f1ef', '#c9ccce'][i] })),
  ...[0, 1, 2, 3, 4].map(i => ({ point: { x: 331.4, z: 75.3 + i * 2.7 }, heading: Math.PI / 2 + 0.06, kind: [3, 1, 0, 1, 3][i], color: ['#eceeed', '#5f7d62', '#33363b', '#a8262a', '#d8dadc'][i] })),
  ...[0, 2, 3].map(i => ({ point: { x: 339.2, z: 73.6 + i * 2.7 }, heading: -Math.PI / 2 + 0.06, kind: [0, 0, 4, 1][i], color: ['#8fa3b8', '', '#f2f2ee', '#2b2d31'][i] })),
];

function rect(center: Point, width: number, depth: number, yaw = 0): Point[] {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => ({
    x: center.x + i * width / 2 * c + j * depth / 2 * s,
    z: center.z - i * width / 2 * s + j * depth / 2 * c,
  }));
}

/** Street furniture too solid to walk through. Heights are those of the models, so the camera stays in front of the tall ones. */
export function stationObstacles() {
  const dx = SHOP_WALL.b.x - SHOP_WALL.a.x, dz = SHOP_WALL.b.z - SHOP_WALL.a.z, length = Math.hypot(dx, dz);
  const yaw = Math.atan2(-dz, dx);
  const rows = WALL_BIKES.map(({ from, count, step }) => {
    const mid = from + (count - 1) * step / 2, out = WALL_CLEARANCE / 2;
    return rect({ x: SHOP_WALL.a.x + dx / length * mid - dz / length * out, z: SHOP_WALL.a.z + dz / length * mid + dx / length * out },
      count * step, WALL_CLEARANCE, yaw);
  });
  const solid = (ring: Point[], height: number) => ({ rings: [ring], height });
  const chain = (from: number, to: number) => {
    const a = plazaEdge(from / BOLLARD_SPANS, BOLLARD_INSET), b = plazaEdge(to / BOLLARD_SPANS, BOLLARD_INSET);
    return solid(rect({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, Math.hypot(b.x - a.x, b.z - a.z), 0.16, Math.atan2(a.z - b.z, b.x - a.x)), 0.8);
  };
  return [
    chain(0, CHAIN_GAP - 1), chain(CHAIN_GAP, BOLLARD_SPANS),
    ...rows.map(ring => solid(ring, 1.1)),
    solid(rect({ x: (VENDING[0].x + VENDING[1].x) / 2, z: VENDING[0].z }, 2.2, 0.75), VENDING_HEIGHT),
    solid(rect(BIKE_PARK_WALL, BIKE_PARK_WALL.width, 0.3), BIKE_PARK_WALL.height),
    solid(rect(CORNER_PLANTER, CORNER_PLANTER.width, CORNER_PLANTER.depth, CORNER_PLANTER.yaw), 1.25),
    solid(rect({ x: RACK.x - 0.3, z: RACK.z + (RACK.count - 1) * RACK.step / 2 }, 2.0, RACK.count * RACK.step + 0.3), 1.1),
  ];
}
