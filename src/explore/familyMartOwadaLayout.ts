import { FAMILYMART_FURUKAWA } from './familyMartLayout';
import { fixtureRect, type Face, type Fixture, type Sign, type StoreLayout } from './storeLayout';

const NORTH = 0, EAST = Math.PI / 2, SOUTH = Math.PI, WEST = -Math.PI / 2;
const GREEN = '#16a34a', BLUE = '#1a88cf', WHITE = '#ffffff';
const SIGN_GAP = 0.05, AISLE_SIGN_HEIGHT = 2.3;
const COUNTER_TOP = 0.96, TILL_ROW = -2.45;

const counter: Fixture = { kind: 'counter', x: 3.175, z: TILL_ROW, w: 5.15, d: 0.7, h: COUNTER_TOP, face: '+z' };
const registers = [1.9, 3.8].map((x): Fixture => ({ kind: 'register', x, z: TILL_ROW, w: 0.4, d: 0.45, h: 0.35, y: COUNTER_TOP, solid: false, face: '+z' }));
const hotCase: Fixture = { kind: 'hotCase', x: 2.85, z: TILL_ROW, w: 0.8, d: 0.6, h: 0.7, y: COUNTER_TOP, solid: false, face: '+z' };
const tobacco: Fixture = { kind: 'tobacco', x: 2.85, z: -3.9, w: 3.6, d: 0.2, h: 1.0, y: 1.2, solid: false, face: '+z' };
const partition: Fixture = { kind: 'wall', x: -1.94, z: -2.18, w: 3.08, d: 0.16, h: 3.2 };
const coffee: Fixture = { kind: 'coffee', x: -1.6, z: -1.7, w: 1.2, d: 0.8, h: 1.5, face: '+z' };
const openChillers = [3.35, 2.15, 0.95, -0.25, -1.45].map((z): Fixture => ({ kind: 'openChiller', x: 5.4, z, w: 0.7, d: 1.2, h: 1.9, face: '-x' }));
const drinkCoolers = [-1.7, -0.3, 1.1, 2.5].map((z): Fixture => ({ kind: 'drinkCooler', x: -5.4, z, w: 0.7, d: 1.4, h: 2.15, face: '+x' }));
const beerCooler: Fixture = { kind: 'beerCooler', x: -4.625, z: -3.65, w: 2.25, d: 0.7, h: 2.15, face: '+z' };
const atm: Fixture = { kind: 'atm', x: -5.4, z: 3.6, w: 0.7, d: 0.8, h: 1.6, face: '+x' };
const gondolas = [-2.7, 0.1].map((x): Fixture => ({ kind: 'gondola', x, z: 1.1, w: 0.9, d: 2.4, h: 1.5 }));

function signOn(on: Fixture[], face: Face, text: string, width: number, height: number, background: string): Sign {
  const rects = on.map(fixtureRect);
  const minX = Math.min(...rects.map(r => r.minX)), maxX = Math.max(...rects.map(r => r.maxX));
  const minZ = Math.min(...rects.map(r => r.minZ)), maxZ = Math.max(...rects.map(r => r.maxZ));
  const top = Math.max(...on.map(f => (f.y ?? 0) + f.h));
  const x = face === '+x' ? maxX + SIGN_GAP : face === '-x' ? minX - SIGN_GAP : (minX + maxX) / 2;
  const z = face === '+z' ? maxZ + SIGN_GAP : face === '-z' ? minZ - SIGN_GAP : (minZ + maxZ) / 2;
  return { text, x, y: top - height / 2, z, width, height, face, background, ink: WHITE };
}

function plate(text: string, x: number, y: number, width: number, height: number, background: string): Sign {
  return { text, x, y, z: fixtureRect(partition).maxZ + SIGN_GAP, width, height, face: '+z', background, ink: WHITE };
}

/**
 * The inside of the FamilyMart in front of Ōwada station: food to take away along the east wall from the door on,
 * the counter with its two tills along the back wall, drinks along the west wall, two short shelves between,
 * and the staff nook behind the partition at z < -2.26, entered between the partition and the counter.
 */
export const FAMILYMART_OWADA: StoreLayout = {
  id: 'familymart-owada', brand: 'familymart',
  width: 11.5, depth: 8, height: 3.2,
  palette: { ...FAMILYMART_FURUKAWA.palette },
  fixtures: [
    counter,
    ...registers,
    hotCase,
    tobacco,
    partition,
    { kind: 'wall', x: -3.4, z: -3.13, w: 0.16, d: 1.74, h: 3.2 },
    coffee,
    ...openChillers,
    ...drinkCoolers,
    beerCooler,
    atm,
    ...gondolas,
    { kind: 'bins', x: 0.3, z: 3.725, w: 1.2, d: 0.45, h: 0.9, face: '-z' },
    { kind: 'crates', x: -2.95, z: -3.45, w: 0.7, d: 1.1, h: 1.5 },
    { kind: 'crates', x: -2.3, z: -3.8, w: 0.5, d: 0.4, h: 0.9 },
    { kind: 'timeClock', x: -1.6, z: -3.95, w: 0.4, d: 0.1, h: 0.4, y: 1.3, solid: false, face: '+z' },
    { kind: 'mat', x: 2.4, z: 3.35, w: 2.0, d: 1.2, h: 0.01, solid: false },
  ],
  signs: [
    { text: 'FamilyMart', x: tobacco.x, y: 2.65, z: -3.95, width: 4.0, height: 0.5, face: '+z', background: WHITE, ink: '#1479c9' },
    signOn([tobacco], '+z', 'たばこ 1–110', 1.2, 0.2, GREEN),
    signOn([hotCase], '+z', 'ファミチキ', 0.7, 0.16, '#e8590c'),
    ...registers.map(register => signOn([register], '+z', '20歳以上ですか？ ［はい］', 0.4, 0.2, BLUE)),
    signOn(openChillers.slice(0, 2), '-x', 'おにぎり・お弁当', 2.0, 0.3, GREEN),
    signOn(openChillers.slice(2, 4), '-x', 'サンドイッチ・サラダ', 2.0, 0.3, GREEN),
    signOn(openChillers.slice(4), '-x', 'デザート', 1.0, 0.3, GREEN),
    signOn(drinkCoolers, '+x', 'ドリンク', 1.6, 0.3, BLUE),
    signOn([beerCooler], '+z', 'お酒 · 20歳未満の方には販売しません', 2.1, 0.22, '#b91c1c'),
    signOn([atm], '+x', 'ATM', 0.6, 0.2, BLUE),
    plate('コーヒー', coffee.x, 1.8, 0.9, 0.22, '#6b3f1d'),
    plate('スタッフ専用', -0.7, 1.7, 0.5, 0.18, '#4b5563'),
    ...['お菓子・カップ麺', '日用品・雑貨'].map((text, i): Sign => ({
      text, x: gondolas[i].x, y: AISLE_SIGN_HEIGHT, z: gondolas[i].z, width: 1.2, height: 0.3, face: '+z', background: GREEN, ink: WHITE,
    })),
  ],
  door: { x: 2.4, z: 2.8, heading: NORTH },
  browse: [
    { x: 4.35, z: 3.3, heading: EAST }, { x: 4.35, z: 2.15, heading: EAST }, { x: 4.35, z: 0.95, heading: EAST },
    { x: 4.35, z: -0.2, heading: EAST }, { x: 4.35, z: -0.85, heading: EAST },
    ...drinkCoolers.map(({ z }) => ({ x: -4.4, z, heading: WEST })),
    { x: -4.5, z: -2.7, heading: NORTH },
    { x: -3.75, z: 0.4, heading: EAST }, { x: -3.75, z: 1.8, heading: EAST },
    { x: -1.65, z: 0.3, heading: WEST }, { x: -1.65, z: 1.7, heading: WEST },
    { x: -0.95, z: 1.0, heading: EAST }, { x: -0.95, z: 2.0, heading: EAST },
    { x: -2.7, z: 2.9, heading: NORTH },
    { x: -1.6, z: -0.9, heading: NORTH },
    { x: -4.4, z: 3.45, heading: WEST },
  ],
  queue: [{ x: 1.35, z: -0.85 }, { x: 1.25, z: -0.1 }, { x: 1.25, z: 0.6 }, { x: 1.25, z: 1.3 }],
  registers: registers.map(({ x }) => ({ customer: { x, z: -1.6, heading: NORTH }, staff: { x, z: -3.3, heading: SOUTH } })),
  staffDoor: { x: 0.1, z: -1.5, heading: NORTH },
  timeClock: { x: -1.6, z: -3.3, heading: NORTH },
  office: { x: -2.1, z: -3.0, heading: WEST },
  patrol: [
    { x: 3.5, z: 1.55, heading: EAST }, { x: -1.3, z: 2.95, heading: NORTH }, { x: -4.2, z: -1.0, heading: WEST },
    { x: 2.9, z: 0.2, heading: NORTH },
  ],
  restock: [{ x: 0.1, z: -0.8, heading: SOUTH }, { x: -2.7, z: -0.8, heading: SOUTH }, { x: 4.35, z: 1.55, heading: EAST }],
  maxCustomers: 7,
};
