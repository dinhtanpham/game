import { fixtureRect, type Face, type Fixture, type Sign, type StoreLayout } from './storeLayout';

const NORTH = 0, EAST = Math.PI / 2, SOUTH = Math.PI, WEST = -Math.PI / 2;
const GREEN = '#16a34a', BLUE = '#1a88cf', WHITE = '#ffffff';
const SIGN_GAP = 0.05, AISLE_SIGN_HEIGHT = 2.3;

const registers = [0.2, 2.4].map((z): Fixture => ({ kind: 'register', x: -7.2, z, w: 0.45, d: 0.4, h: 0.35, y: 0.96, solid: false, face: '+x' }));
const oden: Fixture = { kind: 'oden', x: -7.2, z: 1.3, w: 0.5, d: 0.6, h: 0.3, y: 0.96, solid: false };
const hotCase: Fixture = { kind: 'hotCase', x: -7.2, z: 3.4, w: 0.6, d: 0.8, h: 0.7, y: 0.96, solid: false };
const tobacco: Fixture = { kind: 'tobacco', x: -8.9, z: 1.25, w: 0.2, d: 4.0, h: 1.0, y: 1.2, solid: false, face: '+x' };
const drinkCoolers = [-6.8, -5.2, -3.6, -2.0, -0.4, 1.2, 2.8].map((x): Fixture => ({ kind: 'drinkCooler', x, z: -5.15, w: 1.6, d: 0.7, h: 2.15, face: '+z' }));
const beerCooler: Fixture = { kind: 'beerCooler', x: 4.85, z: -5.15, w: 2.5, d: 0.7, h: 2.15, face: '+z' };
const gondolas = [-2.6, 0.2, 3.0].map((x): Fixture => ({ kind: 'gondola', x, z: -1.3, w: 0.9, d: 4.6, h: 1.5 }));
const openChillers = [-3.9, -2.5, -1.1, 0.3].map((z): Fixture => ({ kind: 'openChiller', x: 5.75, z, w: 0.7, d: 1.4, h: 1.9, face: '-x' }));
const iceCream: Fixture = { kind: 'iceCream', x: 5.6, z: 4.0, w: 0.9, d: 1.6, h: 0.9, face: '-x' };
const copier: Fixture = { kind: 'copier', x: -0.9, z: 5.05, w: 0.9, d: 0.7, h: 1.1, face: '-z' };
const atm: Fixture = { kind: 'atm', x: 0.2, z: 5.05, w: 0.8, d: 0.7, h: 1.6, face: '-z' };

function signOn(on: Fixture[], face: Face, text: string, width: number, height: number, background: string): Sign {
  const rects = on.map(fixtureRect);
  const minX = Math.min(...rects.map(r => r.minX)), maxX = Math.max(...rects.map(r => r.maxX));
  const minZ = Math.min(...rects.map(r => r.minZ)), maxZ = Math.max(...rects.map(r => r.maxZ));
  const top = Math.max(...on.map(f => (f.y ?? 0) + f.h));
  const x = face === '+x' ? maxX + SIGN_GAP : face === '-x' ? minX - SIGN_GAP : (minX + maxX) / 2;
  const z = face === '+z' ? maxZ + SIGN_GAP : face === '-z' ? minZ - SIGN_GAP : (minZ + maxZ) / 2;
  return { text, x, y: top - height / 2, z, width, height, face, background, ink: WHITE };
}

/**
 * The inside of the FamilyMart at Furukawachō: counter along the west wall, coolers along the back,
 * three shelves in the middle and the back room behind the wall at x > 6.28. Signs are placed by their centres.
 */
export const FAMILYMART_FURUKAWA: StoreLayout = {
  id: 'familymart-furukawa', brand: 'familymart',
  width: 18, depth: 11, height: 3.2,
  palette: { floor: '#eceeea', wall: '#f5f6f3', ceiling: '#f7f8f6', accent: GREEN, secondary: BLUE, counter: '#e9ece8' },
  fixtures: [
    { kind: 'counter', x: -7.2, z: 1.25, w: 0.8, d: 5.5, h: 0.96, face: '+x' },
    { kind: 'counter', x: -7.8, z: 4.25, w: 2.0, d: 0.5, h: 0.96 },
    ...registers,
    oden,
    hotCase,
    { kind: 'steamer', x: -7.2, z: -0.9, w: 0.5, d: 0.5, h: 0.6, y: 0.96, solid: false },
    tobacco,
    { kind: 'coffee', x: -8.35, z: -4.1, w: 0.9, d: 1.2, h: 1.5, face: '+x' },
    ...drinkCoolers,
    beerCooler,
    ...gondolas,
    ...openChillers,
    iceCream,
    { kind: 'bins', x: -5.2, z: 5.1, w: 1.5, d: 0.6, h: 0.9, face: '-z' },
    copier,
    atm,
    { kind: 'magazines', x: 2.7, z: 5.15, w: 3.6, d: 0.5, h: 1.5, face: '-z' },
    { kind: 'wall', x: 6.2, z: -2.05, w: 0.16, d: 6.9, h: 3.2 },
    { kind: 'wall', x: 6.2, z: 4.05, w: 0.16, d: 2.9, h: 3.2 },
    { kind: 'crates', x: 8.4, z: -3.5, w: 1.0, d: 3.0, h: 1.2 },
    { kind: 'crates', x: 8.4, z: 4.4, w: 1.0, d: 1.6, h: 0.9 },
    { kind: 'crates', x: 7.0, z: -4.9, w: 1.2, d: 0.8, h: 1.8 },
    { kind: 'timeClock', x: 8.9, z: 2.0, w: 0.1, d: 0.4, h: 0.4, y: 1.3, solid: false, face: '-x' },
    { kind: 'mat', x: -2.9, z: 4.8, w: 2.2, d: 1.1, h: 0.01, solid: false },
  ],
  signs: [
    { text: 'FamilyMart', x: -8.95, y: 2.65, z: 1.25, width: 4.0, height: 0.5, face: '+x', background: WHITE, ink: '#1479c9' },
    signOn([tobacco], '+x', 'たばこ 1–120', 1.2, 0.2, GREEN),
    signOn([hotCase], '+x', 'ファミチキ', 0.7, 0.16, '#e8590c'),
    signOn([oden], '+x', 'おでん', 0.5, 0.14, '#b45309'),
    ...registers.map(register => signOn([register], '+x', '20歳以上ですか？ ［はい］', 0.4, 0.2, BLUE)),
    signOn([atm], '-z', 'ATM', 0.6, 0.2, BLUE),
    signOn([copier], '-z', 'コピー', 0.6, 0.18, GREEN),
    { text: 'Staff only', x: 6.07, y: 1.7, z: 2.95, width: 0.5, height: 0.18, face: '-x', background: '#4b5563', ink: WHITE },
    signOn([beerCooler], '+z', 'お酒 · 20歳未満の方には販売しません', 2.4, 0.22, '#b91c1c'),
    signOn(drinkCoolers, '+z', 'ドリンク', 1.6, 0.3, BLUE),
    signOn(openChillers, '-x', 'おにぎり・お弁当', 2.4, 0.3, GREEN),
    signOn([iceCream], '-x', 'アイス', 0.9, 0.2, BLUE),
    ...['お菓子', 'カップ麺', '日用品'].map((text, i): Sign => ({
      text, x: gondolas[i].x, y: AISLE_SIGN_HEIGHT, z: gondolas[i].z, width: 1.2, height: 0.3, face: '+z', background: GREEN, ink: WHITE,
    })),
  ],
  door: { x: -2.9, z: 4.9, heading: NORTH },
  browse: [
    { x: -3.6, z: -2.8, heading: EAST }, { x: -3.6, z: -1.3, heading: EAST }, { x: -3.6, z: 0.2, heading: EAST },
    { x: -1.6, z: -2.0, heading: WEST }, { x: -1.6, z: -0.5, heading: WEST },
    { x: -0.8, z: -2.8, heading: EAST }, { x: -0.8, z: 0.2, heading: EAST },
    { x: 1.2, z: -1.3, heading: WEST },
    { x: 2.0, z: -2.0, heading: EAST }, { x: 2.0, z: -0.5, heading: EAST },
    { x: 3.95, z: -2.8, heading: WEST }, { x: 3.95, z: 0.2, heading: WEST },
    { x: 4.9, z: -3.9, heading: EAST }, { x: 4.9, z: -2.5, heading: EAST }, { x: 4.9, z: -1.1, heading: EAST }, { x: 4.9, z: 0.3, heading: EAST },
    { x: -3.6, z: -4.25, heading: NORTH }, { x: -2.0, z: -4.25, heading: NORTH }, { x: -0.4, z: -4.25, heading: NORTH },
    { x: 1.2, z: -4.25, heading: NORTH }, { x: 2.8, z: -4.25, heading: NORTH },
    { x: 4.2, z: -4.25, heading: NORTH },
    { x: 1.8, z: 4.4, heading: SOUTH }, { x: 3.4, z: 4.4, heading: SOUTH },
    { x: 0.2, z: 4.2, heading: SOUTH },
    { x: -0.9, z: 4.2, heading: SOUTH },
    { x: 4.7, z: 4.0, heading: EAST },
    { x: -7.4, z: -4.1, heading: WEST },
  ],
  queue: [{ x: -5.3, z: -1.4 }, { x: -5.3, z: -2.15 }, { x: -5.3, z: -2.9 }, { x: -5.3, z: -3.65 }],
  registers: [
    { customer: { x: -6.3, z: 0.2, heading: WEST }, staff: { x: -8.2, z: 0.2, heading: EAST } },
    { customer: { x: -6.3, z: 2.4, heading: WEST }, staff: { x: -8.2, z: 2.4, heading: EAST } },
  ],
  staffDoor: { x: 5.6, z: 2.0, heading: EAST },
  timeClock: { x: 8.2, z: 2.0, heading: EAST },
  office: { x: 7.4, z: -0.5, heading: NORTH },
  patrol: [
    { x: -4.4, z: 2.6, heading: WEST }, { x: -1.2, z: 2.0, heading: NORTH }, { x: 1.9, z: 2.2, heading: NORTH },
    { x: 4.4, z: 2.0, heading: EAST }, { x: -1.2, z: -4.25, heading: NORTH },
  ],
  restock: [{ x: -1.6, z: 0.6, heading: WEST }, { x: 2.0, z: 0.6, heading: EAST }, { x: -0.8, z: -1.3, heading: EAST }],
  maxCustomers: 8,
};
