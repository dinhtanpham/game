import { fixtureRect, type Face, type Fixture, type Pose, type Sign, type StoreLayout } from './storeLayout';

const NORTH = 0, EAST = Math.PI / 2, SOUTH = Math.PI, WEST = -Math.PI / 2;
const BLUE = '#1d4ed8', RED = '#dc2626', GREEN = '#1f9d55', ROSE = '#d6457a', WHITE = '#ffffff';
const ROOM_WIDTH = 14.5, ROOM_DEPTH = 10;
const SIGN_GAP = 0.05, HUNG = 2.3, ON_WALL = 2.25, COUNTER_TOP = 0.96, PARTITION = -2.88;

const frontCounter: Fixture = { kind: 'counter', x: -5.125, z: 3.3, w: 4.25, d: 0.8, h: COUNTER_TOP, face: '-z' };
const tills = [-5.8, -3.6];
const registers = tills.map((x): Fixture => ({ kind: 'register', x, z: 3.3, w: 0.4, d: 0.45, h: 0.35, y: COUNTER_TOP, solid: false, face: '-z' }));
const gondolas = [-4.3, -1.9, 0.5].map((x): Fixture => ({ kind: 'gondola', x, z: -0.8, w: 0.9, d: 3.6, h: 1.5 }));
const drinkCoolers = [-5.75, -4.15].map((x): Fixture => ({ kind: 'drinkCooler', x, z: -4.65, w: 1.6, d: 0.7, h: 2.15, face: '+z' }));
const openChillers = [-3.6, -2.2].map((z): Fixture => ({ kind: 'openChiller', x: -6.9, z, w: 0.7, d: 1.4, h: 1.9, face: '+x' }));
const backMedicine = [-2.55, -1.0, 0.55].map((x): Fixture => ({ kind: 'medicineShelf', x, z: -4.8, w: 1.55, d: 0.4, h: 1.9, face: '+z' }));
const eastMedicine = [-1.7, -0.1].map((z): Fixture => ({ kind: 'medicineShelf', x: 7.05, z, w: 0.4, d: 1.6, h: 1.9, face: '-x' }));
const island = [3.25, 4.75];
const islandMedicine = island.map((x): Fixture => ({ kind: 'medicineShelf', x, z: -0.3, w: 1.5, d: 0.4, h: 1.5, face: '-z' }));
const islandCosmetics = island.map((x): Fixture => ({ kind: 'cosmetics', x, z: 0.2, w: 1.5, d: 0.6, h: 1.5, face: '+z' }));
const eastCosmetics: Fixture = { kind: 'cosmetics', x: 6.95, z: 2.2, w: 0.6, d: 1.6, h: 1.5, face: '-x' };
const pharmacy: Fixture = { kind: 'pharmacyCounter', x: 5.0, z: -3.1, w: 3.0, d: 0.7, h: 2.3, face: '+z' };
const staffMedicine = [4.25, 5.75].map((x): Fixture => ({ kind: 'medicineShelf', x, z: -4.8, w: 1.5, d: 0.4, h: 2.0, face: '+z' }));
const besideStaffDoor: Fixture = { kind: 'wall', x: 3.2, z: PARTITION, w: 0.6, d: 0.16, h: 3.2 };
const westPosters: Fixture = { kind: 'posterWall', x: -7.22, z: 0.5, w: 0.06, d: 3.4, h: 1.3, y: 0.75, face: '+x', solid: false };
const eastPosters: Fixture = { kind: 'posterWall', x: 7.22, z: 4.0, w: 0.06, d: 1.6, h: 1.3, y: 0.75, face: '-x', solid: false };

function signOn(on: Fixture[], face: Face, text: string, width: number, height: number, background: string): Sign {
  const rects = on.map(fixtureRect);
  const minX = Math.min(...rects.map(r => r.minX)), maxX = Math.max(...rects.map(r => r.maxX));
  const minZ = Math.min(...rects.map(r => r.minZ)), maxZ = Math.max(...rects.map(r => r.maxZ));
  const top = Math.max(...on.map(f => (f.y ?? 0) + f.h));
  const x = face === '+x' ? maxX + SIGN_GAP : face === '-x' ? minX - SIGN_GAP : (minX + maxX) / 2;
  const z = face === '+z' ? maxZ + SIGN_GAP : face === '-z' ? minZ - SIGN_GAP : (minZ + maxZ) / 2;
  return { text, x, y: top - height / 2, z, width, height, face, background, ink: WHITE };
}

/** A sign hung from the ceiling at height `y`, in the plane of the customers' side of `over`. */
function signOver(over: Fixture[], face: Face, text: string, width: number, height: number, background: string, y = HUNG): Sign {
  return { ...signOn(over, face, text, width, height, background), y };
}

/** A sign on the wall that `behind` stand against, above the middle of them. */
function signOnWall(behind: Fixture[], face: Face, text: string, width: number, height: number, background: string, y = ON_WALL): Sign {
  const sign = signOver(behind, face, text, width, height, background, y);
  if (face === '+x' || face === '-x') return { ...sign, x: (face === '+x' ? -1 : 1) * (ROOM_WIDTH / 2 - SIGN_GAP) };
  return { ...sign, z: (face === '+z' ? -1 : 1) * (ROOM_DEPTH / 2 - SIGN_GAP) };
}

/** Places in a row along z at `x`, all looking along `heading`. */
function row(x: number, zs: number[], heading: number): Pose[] {
  return zs.map(z => ({ x, z, heading }));
}

/**
 * The inside of the drugstore in front of Ōwada station: cosmetics on an island facing the door, the tills along the
 * front window to the west, three shelves of daily goods, food and drinks in the back-west corner, and the dispensing
 * counter in the back-east corner with the pharmacist's side behind the partition at z < -2.8, x > 1.5.
 */
export const SUGI_LAYOUT: StoreLayout = {
  id: 'sugi-pharmacy', brand: 'sugi',
  width: ROOM_WIDTH, depth: ROOM_DEPTH, height: 3.2,
  palette: { floor: '#f1f0ec', wall: '#f7f7f4', ceiling: '#fafaf8', accent: BLUE, secondary: RED, counter: '#eef0f4' },
  fixtures: [
    frontCounter,
    ...registers,
    westPosters,
    ...gondolas,
    ...drinkCoolers,
    ...openChillers,
    ...backMedicine,
    ...islandMedicine,
    ...islandCosmetics,
    ...eastMedicine,
    eastCosmetics,
    eastPosters,
    { kind: 'wall', x: 1.5, z: -3.98, w: 0.16, d: 2.04, h: 3.2 },
    { kind: 'wall', x: 1.56, z: PARTITION, w: 0.28, d: 0.16, h: 3.2 },
    besideStaffDoor,
    pharmacy,
    { kind: 'wall', x: 6.875, z: PARTITION, w: 0.75, d: 0.16, h: 3.2 },
    ...staffMedicine,
    { kind: 'crates', x: 6.9, z: -3.9, w: 0.6, d: 1.6, h: 1.2 },
    { kind: 'crates', x: 2.55, z: -4.7, w: 1.7, d: 0.5, h: 1.0 },
    { kind: 'timeClock', x: 1.68, z: -4.0, w: 0.1, d: 0.4, h: 0.4, y: 1.3, solid: false, face: '+x' },
    { kind: 'baskets', x: 1.2, z: 4.75, w: 1.0, d: 0.45, h: 0.8, face: '-z' },
    { kind: 'bins', x: -0.4, z: 4.7, w: 1.4, d: 0.6, h: 0.9, face: '-z' },
    { kind: 'mat', x: 3.0, z: 4.3, w: 2.2, d: 1.2, h: 0.01, solid: false },
  ],
  signs: [
    signOn([pharmacy], '+z', '薬 · 処方せん受付', 2.9, 0.3, GREEN),
    signOver([pharmacy], '+z', '薬', 0.6, 0.6, GREEN, 2.75),
    signOver([besideStaffDoor], '+z', 'スタッフ専用', 0.5, 0.16, '#4b5563', 1.7),
    signOver(islandCosmetics, '+z', '化粧品', 1.6, 0.3, ROSE, 2.6),
    signOnWall([eastCosmetics], '-x', 'スキンケア', 1.4, 0.3, ROSE),
    signOnWall(eastMedicine, '-x', 'ビタミン · 健康食品', 2.4, 0.3, BLUE),
    signOnWall(backMedicine, '+z', '医薬品 · かぜ薬 · 胃腸薬', 3.4, 0.3, BLUE),
    signOn(drinkCoolers, '+z', 'ドリンク', 3.2, 0.3, BLUE),
    signOn(openChillers, '+x', 'お弁当 · 食品', 2.8, 0.3, RED),
    signOnWall([westPosters], '+x', 'ポイントカード', 2.0, 0.3, RED),
    signOver([frontCounter], '-z', 'レジ', 1.2, 0.36, BLUE),
    signOver([frontCounter], '+x', 'レジ', 0.8, 0.36, BLUE),
    ...['ティッシュ · 紙製品', '洗剤 · 日用品', 'シャンプー'].map((text, i) => signOver([gondolas[i]], '+z', text, 1.3, 0.3, BLUE)),
  ],
  door: { x: 3.0, z: 3.6, heading: NORTH },
  browse: [
    ...row(-5.25, [-1.7, -0.3], EAST), ...row(-3.35, [-2.0, -0.6, 0.6], WEST),
    ...row(-2.85, [-1.3, 0.0], EAST), ...row(-0.95, [-2.0, -0.6], WEST),
    ...row(-0.45, [-1.3, 0.1], EAST), ...row(1.45, [-1.6, 0.0], WEST),
    ...backMedicine.map((shelf): Pose => ({ x: shelf.x, z: -4.1, heading: NORTH })),
    { x: -5.3, z: -3.8, heading: NORTH }, { x: -4.15, z: -3.8, heading: NORTH },
    ...row(-6.05, [-3.3, -2.2], WEST),
    { x: 4.3, z: -2.2, heading: NORTH }, { x: 5.7, z: -2.2, heading: NORTH },
    ...island.map((x): Pose => ({ x, z: -1.0, heading: SOUTH })),
    ...island.map((x): Pose => ({ x, z: 1.0, heading: NORTH })),
    ...row(6.35, [-1.7, -0.1], EAST),
    { x: 6.15, z: 2.2, heading: EAST },
  ],
  queue: [1.5, 0.75, 0.0, -0.75].map(z => ({ x: -6.4, z })),
  registers: tills.map(x => ({ customer: { x, z: 2.4, heading: SOUTH }, staff: { x, z: 4.25, heading: NORTH } })),
  staffDoor: { x: 2.3, z: -2.3, heading: NORTH },
  timeClock: { x: 2.2, z: -4.0, heading: WEST },
  office: { x: 5.0, z: -4.0, heading: SOUTH },
  patrol: [
    { x: 4.0, z: -1.6, heading: SOUTH }, { x: 4.0, z: 1.4, heading: NORTH }, { x: 1.7, z: 1.8, heading: NORTH },
    { x: -3.1, z: 1.8, heading: NORTH }, { x: -5.4, z: -2.9, heading: WEST }, { x: -0.2, z: -3.9, heading: NORTH },
  ],
  restock: [
    ...gondolas.map((shelf): Pose => ({ x: shelf.x, z: 1.5, heading: NORTH })),
    { x: 1.45, z: -0.8, heading: WEST },
  ],
  maxCustomers: 7,
};
