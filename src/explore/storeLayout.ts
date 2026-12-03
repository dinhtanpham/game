import { distance, type Point } from '../engine/worldCoords';
import type { CustomerKind } from './storeCrowd';

export type Face = '+x' | '-x' | '+z' | '-z';
export type FixtureKind =
  | 'counter' | 'register' | 'tobacco' | 'hotCase' | 'steamer' | 'oden' | 'coffee' | 'atm' | 'copier'
  | 'bins' | 'magazines' | 'gondola' | 'openChiller' | 'drinkCooler' | 'beerCooler' | 'iceCream'
  | 'wall' | 'crates' | 'timeClock' | 'mat'
  | 'produce' | 'fishCase' | 'meatCase' | 'deliCase' | 'cartBay' | 'baskets'
  | 'checkoutLane' | 'baggingTable' | 'cosmetics' | 'pharmacyCounter' | 'medicineShelf' | 'posterWall';
/** Centre (x, z), w across along x, d deep along z, h tall; y is the height of its base (0 by default); solid by default. */
export type Fixture = { kind: FixtureKind; x: number; z: number; w: number; d: number; h: number; face?: Face; solid?: boolean; y?: number };
export type Pose = Point & { heading: number };
export type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };
/** A flat sign: (x, y, z) is the centre of its `width` × `height` plane, which looks along `face`; the text is shrunk to fit inside it, never stretched. */
export type Sign = { text: string; x: number; y: number; z: number; width: number; height: number; face: Face; background: string; ink: string };
/**
 * One store room, centred on the origin. `door` is just inside the entrance, looking into the room;
 * `browse` are the places customers stand to look at goods, facing the shelf; `queue[0]` is served next.
 */
export type StoreLayout = {
  id: string; brand: 'familymart' | 'seven' | 'kansai' | 'sugi';
  width: number; depth: number; height: number;
  palette: { floor: string; wall: string; ceiling: string; accent: string; secondary: string; counter: string; stripe?: string };
  fixtures: Fixture[]; signs: Sign[];
  door: Pose;
  browse: Pose[];
  queue: Point[];
  registers: { customer: Pose; staff: Pose }[];
  staffDoor: Pose; timeClock: Pose; office: Pose;
  patrol: Pose[]; restock: Pose[];
  maxCustomers: number;
  /** Where she can misbehave while she works: the shelf to eat from, the crates to nap on, the microphone. */
  spots?: { snack: Point; nap: Point; mic: Point };
  /** Who works here besides the clerk and the manager: cashiers on the tills from 1 up to `tills - 1`, and `extra` people at their posts. */
  crew?: { tills?: number; extra?: { look: 'pharmacist'; at: Pose }[] };
  /** Where she stands to shop, when the place beside the first till is in the way. */
  shop?: Point;
  /** The shares of each kind of customer, in place of the usual ones for any kind it names. */
  mix?: Partial<Record<CustomerKind, number>>;
};

export const WALL_MARGIN = 0.18, BODY = 0.34;

const MAX_OVERLAP = 0.01, MIN_APART = 0.6, MIN_QUEUE = 3, SLACK = 1e-6;
const SIGN_GAP = 0.05, SIGN_INK = '#ffffff';

export function fixtureRect(f: Fixture): Rect {
  return { minX: f.x - f.w / 2, maxX: f.x + f.w / 2, minZ: f.z - f.d / 2, maxZ: f.z + f.d / 2 };
}

/** The room pulled in by `WALL_MARGIN` on every side. */
export function layoutBounds(layout: StoreLayout): Rect {
  const x = layout.width / 2 - WALL_MARGIN, z = layout.depth / 2 - WALL_MARGIN;
  return { minX: -x, maxX: x, minZ: -z, maxZ: z };
}

/** The footprint of every fixture that blocks the way. */
export function layoutObstacles(layout: StoreLayout): Rect[] {
  return layout.fixtures.filter(f => f.solid !== false).map(fixtureRect);
}

/** Whether a body of `radius` at `p` fits inside `bounds` without touching any of `obstacles`. */
export function clearOf(bounds: Rect, obstacles: Rect[], p: Point, radius = BODY): boolean {
  if (
    p.x < bounds.minX + radius || p.x > bounds.maxX - radius ||
    p.z < bounds.minZ + radius || p.z > bounds.maxZ - radius
  ) return false;
  return !obstacles.some(box =>
    p.x > box.minX - radius && p.x < box.maxX + radius &&
    p.z > box.minZ - radius && p.z < box.maxZ + radius
  );
}

export function canStandIn(layout: StoreLayout, p: Point, radius = BODY): boolean {
  return clearOf(layoutBounds(layout), layoutObstacles(layout), p, radius);
}

/** A place to stand `by` metres beside `pose`, on the standable side farther from the head of the queue. */
export function beside(layout: StoreLayout, pose: Pose, by: number): Point {
  const acrossX = Math.cos(pose.heading) * by, acrossZ = Math.sin(pose.heading) * by, head = layout.queue[0];
  const sides = [{ x: pose.x + acrossX, z: pose.z + acrossZ }, { x: pose.x - acrossX, z: pose.z - acrossZ }].filter(p => canStandIn(layout, p));
  if (!sides.length) return { x: pose.x, z: pose.z };
  return sides.reduce((far, p) => (distance(p, head) > distance(far, head) ? p : far));
}

/** A sign in white letters on the `face` side of `on` taken together: just proud of them, centred along them, its top level with theirs. */
export function signOn(on: Fixture[], face: Face, text: string, width: number, height: number, background: string): Sign {
  const rects = on.map(fixtureRect);
  const minX = Math.min(...rects.map(r => r.minX)), maxX = Math.max(...rects.map(r => r.maxX));
  const minZ = Math.min(...rects.map(r => r.minZ)), maxZ = Math.max(...rects.map(r => r.maxZ));
  const top = Math.max(...on.map(f => (f.y ?? 0) + f.h));
  const x = face === '+x' ? maxX + SIGN_GAP : face === '-x' ? minX - SIGN_GAP : (minX + maxX) / 2;
  const z = face === '+z' ? maxZ + SIGN_GAP : face === '-z' ? minZ - SIGN_GAP : (minZ + maxZ) / 2;
  return { text, x, y: top - height / 2, z, width, height, face, background, ink: SIGN_INK };
}

type Spot = { name: string; at: Point };

function spots(name: string, points: Point[]): Spot[] {
  return points.map((at, i) => ({ name: `${name}[${i}]`, at }));
}

function overlap(a: Rect, b: Rect): number {
  const x = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
  const z = Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ);
  return x > 0 && z > 0 ? x * z : 0;
}

/** A list of problems in words; empty means the layout is valid. */
export function validateLayout(layout: StoreLayout, reachable: (a: Point, b: Point) => boolean): string[] {
  const problems: string[] = [];
  const halfWidth = layout.width / 2 + SLACK, halfDepth = layout.depth / 2 + SLACK;
  const fixtures = layout.fixtures.map((f, i) => ({ name: `fixture ${i} (${f.kind})`, solid: f.solid !== false, rect: fixtureRect(f) }));
  for (const { name, rect } of fixtures) {
    if (rect.minX < -halfWidth || rect.maxX > halfWidth || rect.minZ < -halfDepth || rect.maxZ > halfDepth) {
      problems.push(`${name} sticks out of the room`);
    }
  }
  const solids = fixtures.filter(f => f.solid);
  solids.forEach((a, i) => {
    for (const b of solids.slice(i + 1)) {
      if (overlap(a.rect, b.rect) > MAX_OVERLAP) problems.push(`${a.name} and ${b.name} overlap`);
    }
  });

  const customers = [
    ...spots('browse', layout.browse), ...spots('queue', layout.queue),
    ...layout.registers.map((r, i) => ({ name: `registers[${i}].customer`, at: r.customer })),
  ];
  const staff = [
    ...layout.registers.map((r, i) => ({ name: `registers[${i}].staff`, at: r.staff })),
    { name: 'timeClock', at: layout.timeClock }, { name: 'office', at: layout.office },
    ...spots('patrol', layout.patrol), ...spots('restock', layout.restock),
  ];
  for (const { name, at } of [{ name: 'door', at: layout.door }, ...customers, { name: 'staffDoor', at: layout.staffDoor }, ...staff]) {
    if (!canStandIn(layout, at)) problems.push(`${name} is not a place to stand`);
  }
  customers.forEach((a, i) => {
    for (const b of customers.slice(i + 1)) {
      if (distance(a.at, b.at) < MIN_APART - SLACK) problems.push(`${a.name} and ${b.name} are less than ${MIN_APART} m apart`);
    }
  });
  for (const { name, at } of customers) {
    if (!reachable(layout.door, at)) problems.push(`${name} cannot be reached from the door`);
  }
  for (const { name, at } of staff) {
    if (!reachable(layout.staffDoor, at)) problems.push(`${name} cannot be reached from the staff door`);
  }

  if (layout.browse.length < layout.maxCustomers + 2) {
    problems.push(`${layout.browse.length} browse places are too few for ${layout.maxCustomers} customers`);
  }
  if (layout.queue.length < MIN_QUEUE) problems.push(`the queue has ${layout.queue.length} slots, fewer than ${MIN_QUEUE}`);
  if (layout.registers.length === 0) problems.push('there is no register');
  return problems;
}
