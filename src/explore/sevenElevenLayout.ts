import { fixtureRect, type Face, type Fixture, type Sign, type StoreLayout } from './storeLayout';

const NORTH = 0, EAST = Math.PI / 2, SOUTH = Math.PI, WEST = -Math.PI / 2;
const ORANGE = '#e85d22', GREEN = '#15803d', RED = '#c8202a', WHITE = '#ffffff';
const SIGN_GAP = 0.05, HUNG_SIGN_HEIGHT = 2.3, COUNTER_TOP = 0.96;

const counter: Fixture = { kind: 'counter', x: 3.95, z: -0.075, w: 0.7, d: 3.35, h: COUNTER_TOP, face: '-x' };
const register: Fixture = { kind: 'register', x: 3.95, z: 1.15, w: 0.45, d: 0.4, h: 0.35, y: COUNTER_TOP, solid: false, face: '-x' };
const odenPans = [0.5, -0.1].map((z): Fixture => ({ kind: 'oden', x: 3.9, z, w: 0.55, d: 0.6, h: 0.34, y: COUNTER_TOP, solid: false, face: '-x' }));
const hotCase: Fixture = { kind: 'hotCase', x: 3.95, z: -0.9, w: 0.6, d: 0.8, h: 0.7, y: COUNTER_TOP, solid: false, face: '-x' };
const coffee: Fixture = { kind: 'coffee', x: 4.05, z: -2.35, w: 0.9, d: 1.2, h: 1.5, face: '-x' };
const tobacco: Fixture = { kind: 'tobacco', x: 5.4, z: -0.1, w: 0.2, d: 3.0, h: 1.0, y: 1.2, solid: false, face: '-x' };
const drinkCoolers = [-1.3, -0.1, 1.1].map((z): Fixture => ({ kind: 'drinkCooler', x: -3.1, z, w: 0.7, d: 1.2, h: 2.15, face: '+x' }));
const openChillers = [-1.325, -0.175, 0.975].map((x): Fixture => ({ kind: 'openChiller', x, z: -2.675, w: 1.15, d: 0.65, h: 1.9, face: '+z' }));
const beerCooler: Fixture = { kind: 'beerCooler', x: 2.2, z: -2.675, w: 1.3, d: 0.65, h: 2.15, face: '+z' };
const gondolas: Fixture[] = [
  { kind: 'gondola', x: -1.05, z: 0, w: 0.9, d: 2.2, h: 1.5 },
  { kind: 'gondola', x: 1.05, z: -0.475, w: 0.9, d: 1.25, h: 1.5 },
];
const iceCream: Fixture = { kind: 'iceCream', x: 1.05, z: 0.65, w: 0.9, d: 0.9, h: 0.9, face: '+z' };
const magazines: Fixture = { kind: 'magazines', x: -1.175, z: 2.75, w: 1.55, d: 0.5, h: 1.5, face: '-z' };
const atm: Fixture = { kind: 'atm', x: 2.375, z: 2.7, w: 0.75, d: 0.6, h: 1.6, face: '-z' };
const copier: Fixture = { kind: 'copier', x: -3.1, z: 2.4, w: 0.7, d: 0.9, h: 1.1, face: '+x' };

function signOn(on: Fixture[], face: Face, text: string, width: number, height: number, background: string): Sign {
  const rects = on.map(fixtureRect);
  const minX = Math.min(...rects.map(r => r.minX)), maxX = Math.max(...rects.map(r => r.maxX));
  const minZ = Math.min(...rects.map(r => r.minZ)), maxZ = Math.max(...rects.map(r => r.maxZ));
  const top = Math.max(...on.map(f => (f.y ?? 0) + f.h));
  const x = face === '+x' ? maxX + SIGN_GAP : face === '-x' ? minX - SIGN_GAP : (minX + maxX) / 2;
  const z = face === '+z' ? maxZ + SIGN_GAP : face === '-z' ? minZ - SIGN_GAP : (minZ + maxZ) / 2;
  return { text, x, y: top - height / 2, z, width, height, face, background, ink: WHITE };
}

function signOver(over: Fixture, face: Face, text: string, width: number, background: string): Sign {
  return { text, x: over.x, y: HUNG_SIGN_HEIGHT, z: over.z, width, height: 0.28, face, background, ink: WHITE };
}

/**
 * The inside of the 7-Eleven under the viaduct: the counter with its one till along the east wall, drink coolers
 * against the back room at x < -3.45, chilled food along the back and two short rows of shelves in between.
 * Signs are placed by their centres.
 */
export const SEVEN_ELEVEN_LAYOUT: StoreLayout = {
  id: 'seven-eleven', brand: 'seven',
  width: 11, depth: 6, height: 3,
  palette: { floor: '#eeece6', wall: '#f6f5f1', ceiling: '#f8f8f6', accent: ORANGE, secondary: GREEN, counter: '#ece8df', stripe: RED },
  fixtures: [
    counter,
    register,
    ...odenPans,
    hotCase,
    coffee,
    tobacco,
    { kind: 'posterWall', x: 3.57, z: -0.075, w: 0.06, d: 3.2, h: 0.58, y: 0.18, solid: false, face: '-x' },
    ...drinkCoolers,
    ...openChillers,
    beerCooler,
    ...gondolas,
    iceCream,
    magazines,
    atm,
    { kind: 'bins', x: 3.15, z: 2.825, w: 0.7, d: 0.35, h: 0.9, face: '-z' },
    copier,
    { kind: 'posterWall', x: -3.42, z: 2.4, w: 0.06, d: 0.9, h: 0.8, y: 1.3, solid: false, face: '+x' },
    { kind: 'wall', x: -3.53, z: -2.925, w: 0.16, d: 0.15, h: 3 },
    { kind: 'wall', x: -3.53, z: 0.55, w: 0.16, d: 4.9, h: 3 },
    { kind: 'crates', x: -5.1, z: 1.55, w: 0.8, d: 2.7, h: 1.5 },
    { kind: 'crates', x: -5.1, z: -2.6, w: 0.8, d: 0.7, h: 0.9 },
    { kind: 'timeClock', x: -5.45, z: -1.2, w: 0.1, d: 0.4, h: 0.4, y: 1.3, solid: false, face: '+x' },
    { kind: 'mat', x: 0.8, z: 2.3, w: 2.2, d: 1.3, h: 0.01, solid: false },
  ],
  signs: [
    signOver(register, '-x', 'レジ', 0.7, RED),
    signOn([register], '-x', '20歳以上ですか？ ［はい］', 0.4, 0.2, GREEN),
    ...['おでん', 'あつあつ'].map((text, i) => signOn([odenPans[i]], '-x', text, 0.5, 0.14, '#b45309')),
    signOn([hotCase], '-x', 'ホットスナック', 0.7, 0.16, ORANGE),
    signOver(coffee, '-x', 'コーヒー', 0.9, '#5a3a22'),
    signOn([tobacco], '-x', 'たばこ', 1.2, 0.2, GREEN),
    signOn(drinkCoolers, '+x', 'ドリンク', 1.6, 0.3, GREEN),
    ...['おにぎり', 'お弁当', 'サンドイッチ'].map((text, i) => signOn([openChillers[i]], '+z', text, 1.0, 0.3, ORANGE)),
    signOn([beerCooler], '+z', 'お酒 · 20歳未満の方には販売しません', 1.3, 0.22, RED),
    signOn([iceCream], '+z', 'アイス', 0.8, 0.2, GREEN),
    signOn([atm], '-z', 'ATM', 0.6, 0.2, GREEN),
    signOn([copier], '+x', 'コピー', 0.6, 0.18, ORANGE),
    signOver(magazines, '-z', '雑誌', 0.9, GREEN),
    ...['お菓子', 'カップ麺'].map((text, i) => signOver(gondolas[i], '+z', text, 1.0, GREEN)),
    { text: 'スタッフ専用', x: -3.4, y: 2.3, z: -2.375, width: 0.7, height: 0.2, face: '+x', background: '#4b5563', ink: WHITE },
  ],
  door: { x: 0.8, z: 1.65, heading: NORTH },
  browse: [
    { x: -2.3, z: -1.3, heading: WEST }, { x: -2.3, z: -0.1, heading: WEST }, { x: -2.3, z: 1.1, heading: WEST },
    { x: -1.95, z: -0.7, heading: EAST },
    { x: -2.35, z: 2.3, heading: WEST },
    { x: -0.15, z: -0.7, heading: WEST }, { x: 0.15, z: -0.05, heading: EAST }, { x: 0.15, z: 0.7, heading: EAST },
    { x: -1.325, z: -1.85, heading: NORTH }, { x: -0.175, z: -1.85, heading: NORTH }, { x: 0.975, z: -1.85, heading: NORTH },
    { x: 2.2, z: -1.85, heading: NORTH },
    { x: -1.6, z: 2.05, heading: SOUTH }, { x: -0.8, z: 2.05, heading: SOUTH },
    { x: 2.4, z: 1.95, heading: SOUTH },
    { x: 3.2, z: -2.1, heading: EAST },
  ],
  queue: [{ x: 3.15, z: 0.4 }, { x: 3.15, z: -0.3 }, { x: 3.15, z: -1.0 }],
  registers: [{ customer: { x: 3.15, z: 1.15, heading: EAST }, staff: { x: 4.8, z: 1.15, heading: WEST } }],
  staffDoor: { x: -3.0, z: -2.4, heading: WEST },
  timeClock: { x: -4.9, z: -1.2, heading: WEST },
  office: { x: -4.3, z: 1.2, heading: WEST },
  patrol: [
    { x: 1.7, z: 1.6, heading: EAST }, { x: -0.75, z: -1.7, heading: NORTH },
    { x: -2.0, z: 0.6, heading: WEST }, { x: -1.2, z: 1.55, heading: SOUTH },
  ],
  restock: [{ x: 1.95, z: -0.5, heading: WEST }, { x: -1.95, z: -0.05, heading: EAST }, { x: 0.4, z: -1.75, heading: NORTH }],
  maxCustomers: 5,
};
