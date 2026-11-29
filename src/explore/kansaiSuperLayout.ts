import { fixtureRect, type Face, type Fixture, type Pose, type Sign, type StoreLayout } from './storeLayout';

const NORTH = 0, EAST = Math.PI / 2, SOUTH = Math.PI, WEST = -Math.PI / 2;
const RED = '#c82828', YELLOW = '#eab308', WHITE = '#ffffff';
const GREEN = '#2f9e44', BLUE = '#1d6fb8', ORANGE = '#e8590c', SKY = '#3b82d6';
const SIGN_GAP = 0.05, BOARD_HEIGHT = 2.6, WALL_SIGN_HEIGHT = 2.5, REACH = 0.5;

const cartBay: Fixture = { kind: 'cartBay', x: 11.55, z: 7.8, w: 2.7, d: 1.8, h: 1.0, face: '-x' };
const baskets: Fixture = { kind: 'baskets', x: 5.15, z: 8.72, w: 1.5, d: 0.45, h: 0.8, face: '-z' };
const produceIslands = [3.85, 2.75, 0.05, -1.05].map((z, i): Fixture => ({ kind: 'produce', x: 8.0, z, w: 3.0, d: 1.1, h: 1.1, face: i % 2 ? '-z' : '+z' }));
const produceWall = [-1.05, 1.95].map((z): Fixture => ({ kind: 'produce', x: 12.4, z, w: 1.2, d: 2.9, h: 1.2, face: '-x' }));
const fishCases = [-1.3, 1.3, 3.9].map((x): Fixture => ({ kind: 'fishCase', x, z: -8.5, w: 2.6, d: 1.0, h: 1.9, face: '+z' }));
const meatCases = [-9.1, -6.5, -3.9].map((x): Fixture => ({ kind: 'meatCase', x, z: -8.5, w: 2.6, d: 1.0, h: 1.9, face: '+z' }));
const deliCases = [7.9, 9.9, 11.9].map((x): Fixture => ({ kind: 'deliCase', x, z: -4.05, w: 2.0, d: 0.9, h: 1.7, face: '+z' }));
const dairy = [-7.4, -5.8, -4.2, -2.6, -1.0, 0.6].map((z): Fixture => ({ kind: 'openChiller', x: -12.6, z, w: 0.8, d: 1.6, h: 2.0, face: '+x' }));
const drinkCoolers = [2.35, 3.85, 5.35, 6.85].map((z): Fixture => ({ kind: 'drinkCooler', x: -12.65, z, w: 0.7, d: 1.5, h: 2.15, face: '+x' }));
const beerCooler: Fixture = { kind: 'beerCooler', x: -10.9, z: 8.65, w: 2.4, d: 0.7, h: 2.15, face: '-z' };
const gondolas = [-9.9, -7.2, -4.5, -1.8, 0.9].map((x): Fixture => ({ kind: 'gondola', x, z: -2.6, w: 1.0, d: 6.4, h: 1.5 }));
const freezers = [-4.4, -2.4, -0.4].map((z): Fixture => ({ kind: 'iceCream', x: 4.0, z, w: 1.1, d: 2.0, h: 0.9, face: '+x' }));
const lanes = [1.8, -0.9, -3.6, -6.3].map((x): Fixture => ({ kind: 'checkoutLane', x, z: 5.0, w: 0.8, d: 2.4, h: 1.2, face: '-x' }));
const baggingTables = [-5.6, -2.4, 0.8].map((x): Fixture => ({ kind: 'baggingTable', x, z: 8.6, w: 2.6, d: 0.7, h: 1.0, face: '-z' }));
const staffWalls: Fixture[] = [
  { kind: 'wall', x: 6.8, z: -8.2, w: 0.16, d: 1.6, h: 3.6 },
  { kind: 'wall', x: 6.8, z: -5.44, w: 0.16, d: 1.52, h: 3.6 },
];
const deliWall: Fixture = { kind: 'wall', x: 9.86, z: -4.6, w: 6.28, d: 0.16, h: 3.6 };

/** Where a customer stands to look at `f`: `REACH` in front of its `side`, `along` metres from its middle. */
function infront(f: Fixture, side: Face, along = 0): Pose {
  const { minX, maxX, minZ, maxZ } = fixtureRect(f);
  if (side === '+x') return { x: maxX + REACH, z: f.z + along, heading: WEST };
  if (side === '-x') return { x: minX - REACH, z: f.z + along, heading: EAST };
  if (side === '+z') return { x: f.x + along, z: maxZ + REACH, heading: NORTH };
  return { x: f.x + along, z: minZ - REACH, heading: SOUTH };
}

function span(on: Fixture[]) {
  const rects = on.map(fixtureRect);
  return {
    minX: Math.min(...rects.map(r => r.minX)), maxX: Math.max(...rects.map(r => r.maxX)),
    minZ: Math.min(...rects.map(r => r.minZ)), maxZ: Math.max(...rects.map(r => r.maxZ)),
    top: Math.max(...on.map(f => (f.y ?? 0) + f.h)),
  };
}

/** A sign on the front of `on`, flush with their top. */
function signOn(on: Fixture[], face: Face, text: string, width: number, height: number, background: string): Sign {
  const { minX, maxX, minZ, maxZ, top } = span(on);
  const x = face === '+x' ? maxX + SIGN_GAP : face === '-x' ? minX - SIGN_GAP : (minX + maxX) / 2;
  const z = face === '+z' ? maxZ + SIGN_GAP : face === '-z' ? minZ - SIGN_GAP : (minZ + maxZ) / 2;
  return { text, x, y: top - height / 2, z, width, height, face, background, ink: WHITE };
}

/** A big sign on the wall that `on` stand against, above them, looking the way they face. */
function signAbove(on: Fixture[], face: Face, text: string, width: number, background: string): Sign {
  const { minX, maxX, minZ, maxZ } = span(on);
  const x = face === '+x' ? minX + SIGN_GAP : face === '-x' ? maxX - SIGN_GAP : (minX + maxX) / 2;
  const z = face === '+z' ? minZ + SIGN_GAP : face === '-z' ? maxZ - SIGN_GAP : (minZ + maxZ) / 2;
  return { text, x, y: WALL_SIGN_HEIGHT, z, width, height: 0.5, face, background, ink: WHITE };
}

/** A board hung from the ceiling over the `end` of `on`, read from that side. */
function board(on: Fixture[], end: '+z' | '-z', text: string, width: number, background: string, ink = WHITE): Sign {
  const { minX, maxX, minZ, maxZ } = span(on);
  return { text, x: (minX + maxX) / 2, y: BOARD_HEIGHT, z: end === '+z' ? maxZ - 0.2 : minZ + 0.2, width, height: 0.42, face: end, background, ink };
}

const AISLES = ['1 お菓子', '2 カップ麺・乾物', '3 調味料', '4 米・パン', '5 日用品'];

/**
 * The inside of the Kansai Super at Ōwada: in at the south-east door past trolleys and baskets into fruit and vegetables,
 * the deli against the back room in the north-east corner (x > 6.88, z < -4.68), fish and meat along the back wall,
 * dairy and drinks along the west wall, five shelves and the freezer chests in the middle, and four lanes in a row
 * on the way back to the door, with the bagging tables under the front windows.
 */
export const KANSAI_SUPER_LAYOUT: StoreLayout = {
  id: 'kansai-super', brand: 'kansai',
  width: 26, depth: 18, height: 3.6,
  palette: { floor: '#efe9dc', wall: '#f6f2e8', ceiling: '#f8f6f0', accent: RED, secondary: YELLOW, counter: '#e6e1d4' },
  fixtures: [
    cartBay,
    baskets,
    ...produceIslands,
    ...produceWall,
    ...deliCases,
    ...fishCases,
    ...meatCases,
    ...dairy,
    ...drinkCoolers,
    beerCooler,
    ...gondolas,
    ...freezers,
    ...lanes,
    ...baggingTables,
    ...staffWalls,
    deliWall,
    { kind: 'crates', x: 10.6, z: -8.5, w: 3.6, d: 1.0, h: 1.5 },
    { kind: 'crates', x: 12.4, z: -5.3, w: 1.2, d: 1.0, h: 0.9 },
    { kind: 'crates', x: 7.5, z: -5.2, w: 1.0, d: 0.8, h: 1.2 },
    { kind: 'timeClock', x: 12.9, z: -6.9, w: 0.1, d: 0.4, h: 0.4, y: 1.3, solid: false, face: '-x' },
    { kind: 'mat', x: 8.0, z: 8.2, w: 2.2, d: 1.2, h: 0.01, solid: false },
  ],
  signs: [
    { text: '出入口', x: 8.0, y: 2.68, z: 8.95, width: 1.4, height: 0.32, face: '-z', background: GREEN, ink: WHITE },
    board([produceIslands[0]], '+z', '野菜', 1.6, GREEN),
    board([produceIslands[2]], '+z', '果物', 1.6, ORANGE),
    signAbove(produceWall, '-x', '野菜・果物', 3.2, GREEN),
    signAbove(deliCases, '+z', 'お惣菜', 3.0, ORANGE),
    signAbove(fishCases, '+z', '鮮魚', 3.0, BLUE),
    signAbove(meatCases, '+z', '精肉', 3.0, RED),
    signAbove(dairy, '+x', '牛乳・乳製品', 3.6, SKY),
    signOn(drinkCoolers, '+x', 'ドリンク', 1.6, 0.3, SKY),
    signOn([beerCooler], '-z', 'お酒 · 20歳未満の方には販売しません', 2.3, 0.22, '#b91c1c'),
    board(freezers, '+z', 'アイス・冷凍食品', 1.8, SKY),
    board(freezers, '-z', 'アイス・冷凍食品', 1.8, SKY),
    ...gondolas.flatMap((g, i) => [board([g], '+z', AISLES[i], 1.6, WHITE, RED), board([g], '-z', AISLES[i], 1.6, WHITE, RED)]),
    ...lanes.map((lane, i) => board([lane], '-z', `レジ ${i + 1}`, 0.9, RED)),
    { text: 'スタッフ専用', x: 6.67, y: 1.7, z: -5.6, width: 0.7, height: 0.2, face: '-x', background: '#4b5563', ink: WHITE },
  ],
  door: { x: 8.0, z: 7.6, heading: NORTH },
  browse: [
    infront(produceIslands[0], '+z', -0.9), infront(produceIslands[0], '+z', 0.9),
    infront(produceIslands[1], '-z'),
    infront(produceIslands[2], '+z', -0.9), infront(produceIslands[2], '+z', 0.9),
    infront(produceIslands[3], '-z', -0.6), infront(produceIslands[3], '-z', 0.8),
    ...produceWall.map(f => infront(f, '-x')),
    ...deliCases.map(f => infront(f, '+z')),
    ...fishCases.map(f => infront(f, '+z')),
    ...meatCases.map(f => infront(f, '+z')),
    ...[dairy[0], dairy[2], dairy[3], dairy[5]].map(f => infront(f, '+x')),
    ...gondolas.flatMap((g, i) => [infront(g, '-x', i % 2 ? 1.6 : -1.8), infront(g, '+x', i % 2 ? -1.0 : 2.0)]),
    infront(freezers[0], '-x', 0.6), infront(freezers[1], '+x', 0.4), infront(freezers[2], '-x', 0.2),
    ...[drinkCoolers[0], drinkCoolers[1], drinkCoolers[3]].map((f, i) => infront(f, '+x', i === 1 ? 0.6 : 0)),
    infront(beerCooler, '-z'),
  ],
  queue: [0.95, 0.2, -0.55, -1.3, -2.05, -2.8].map(x => ({ x, z: 3.2 })),
  registers: lanes.map(lane => ({
    customer: { x: lane.x - 0.85, z: lane.z + 0.5, heading: EAST },
    staff: { x: lane.x + 0.85, z: lane.z + 0.3, heading: WEST },
  })),
  staffDoor: { x: 6.2, z: -6.8, heading: EAST },
  timeClock: { x: 12.2, z: -6.9, heading: EAST },
  office: { x: 9.4, z: -5.6, heading: SOUTH },
  patrol: [
    { x: 10.7, z: 0.4, heading: EAST }, { x: 9.0, z: -2.7, heading: NORTH }, { x: 1.3, z: -7.0, heading: NORTH },
    { x: -6.5, z: -7.0, heading: NORTH }, { x: -11.3, z: -3.4, heading: WEST }, { x: -3.15, z: 1.8, heading: NORTH },
    { x: 4.6, z: 2.4, heading: SOUTH },
  ],
  restock: [
    { x: 1.85, z: -0.6, heading: WEST }, { x: -0.85, z: -3.2, heading: WEST }, { x: -2.75, z: -1.4, heading: EAST },
    { x: -5.45, z: -4.4, heading: EAST }, { x: 5.05, z: -3.6, heading: WEST },
  ],
  maxCustomers: 14,
};
