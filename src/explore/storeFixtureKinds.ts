import * as THREE from 'three';
import type { Solid } from './solid';
import type { Fixture, FixtureKind, StoreLayout } from './storeLayout';

type Vec = [number, number, number];
type Palette = StoreLayout['palette'];
type Footprint = Omit<Fixture, 'kind' | 'solid'>;

/** Height of the walking surface, level with the street the people models stand on. */
export const FLOOR = 0.05;
export const STEEL = '#c3c9cd', FRAME = '#4a5057', GLASS = '#cfe8f1';
const DARK = '#2b2f35', WHITE = '#f4f5f2', SHELF = '#e3e6e4', TAG = '#fbfbf7', SCREEN = '#8fd3ff', LAMP = '#ffd23f';
const GOODS = ['#e05a47', '#2f9e44', '#f08c00', '#1c7ed6', '#e64980', '#f59f00', '#f3efe2', '#7c4dbb', '#12a3a3', '#c9302c', '#ffd43b', '#5c7cfa'];
const DRINKS = ['#3f9b4b', '#8bc34a', '#8a5a2b', '#bfe3f2', '#2a1a14', '#f08c1e', '#3b82d6', '#d9b98a', '#f2d544', '#d64045', '#f4f1e6'];
const BEERS = ['#d4a72c', '#c9ced2', '#1d4ed8', '#1f2328', '#f3f1e8', '#c8322c', '#2f9e44'];
const PACKS = ['#f4f1e6', '#c8322c', '#1d4ed8', '#1f2328', '#2f9e44', '#d4a72c', '#7c4dbb', '#9aa3a8'];
const FRIED = ['#c8862e', '#b5701f', '#d99a3c'];
const CRATES = ['#b98a55', '#c49a66', '#a97c4a', '#b98a55', '#2f6fb3', '#c8322c', '#d9c06a'];
const BIN_LABELS = ['#d9442f', '#2f7fd1', '#e0a21a'];
const PRODUCE: [color: string, round: boolean][] = [
  ['#d6332b', true], ['#6aa84f', false], ['#f08a1c', true], ['#f4efe0', false], ['#9ccc65', true],
  ['#f2cf3a', false], ['#e8762b', false], ['#6b3a7a', false], ['#e9c46a', true],
];
const WOODS = ['#b98a55', '#c49a66', '#a97c4a'];
const FISH = ['#b8c2ca', '#6f8fb0', '#93a9bd', '#dfe6ea', '#4d6f96'];
const MEAT = ['#c8322c', '#e0626a', '#f0a3a8', '#b3261e', '#e88a8f'];
const PRICES = ['#ffd43b', '#f4f5f2', '#e03131'];
const MAKEUP = ['#d6457a', '#f2a7c0', '#c9302c', '#1f2328', '#d4a72c', '#f3e3d3', '#8e3b6d'];
const MEDICINE = ['#f4f5f2', '#dbeafe', '#1d6fb8', '#fde2e2', '#f4f5f2', '#e03131', '#d9f2e3', '#2f9e44', '#fff3c4', '#f08c00', '#e7ecf5'];
const POSTERS = ['#e03131', '#1d6fb8', '#f08c00', '#2f9e44', '#d6457a', '#ffd43b', '#7c4dbb', '#12a3a3'];
const GREEN = '#1f9d55', ROSE = '#d6457a', WARM = '#e8590c', MESH = '#b4bbc0';
const BOTTLE = { tall: 0.19, cap: [0.03, 0.05, 0.03] as Vec, top: WHITE };
const CAN = { tall: 0.15, cap: [0.056, 0.012, 0.056] as Vec, top: STEEL };
const CHILLED = [
  { width: 0.28, tall: 0.05, deep: 0.22, body: DARK },
  { width: 0.15, tall: 0.12, deep: 0.1, body: WHITE },
  { width: 0.09, tall: 0.09, deep: 0.06, body: '#232a2c' },
  { width: 0.09, tall: 0.09, deep: 0.06, body: '#232a2c' },
];
const ODEN: [side: number, out: number, color: string, round: boolean][] = [
  [-0.2, 0.1, '#f6efe2', true], [-0.11, 0.13, '#f6efe2', true], [0.1, 0.1, '#f1e6bf', true], [0.2, 0.13, '#f1e6bf', true],
  [-0.18, -0.1, '#8d8a84', false], [-0.07, -0.12, '#8d8a84', false], [0.08, -0.1, '#d9b77e', false], [0.2, -0.12, '#a8672c', false],
];

function pick(colors: string[], n: number): string {
  return colors[(Math.imul(n + 1, 2654435761) >>> 16) % colors.length];
}

/**
 * Draws one fixture in its own frame: `side` along its front, `up` from its base and `out` towards the customer,
 * all measured from the middle of its footprint. A fixture with no `face` fronts its longer side.
 */
export class Stand {
  readonly across: number;
  readonly deep: number;
  readonly tall: number;
  private ox: number;
  private oz: number;

  constructor(private solid: Solid, private f: Footprint) {
    const face = f.face ?? (f.w > f.d ? '+z' : '+x');
    this.ox = face === '+x' ? 1 : face === '-x' ? -1 : 0;
    this.oz = face === '+z' ? 1 : face === '-z' ? -1 : 0;
    this.across = this.ox ? f.d : f.w;
    this.deep = this.ox ? f.w : f.d;
    this.tall = f.h;
  }

  private at(side: number, up: number, out: number): Vec {
    const { f, ox, oz } = this;
    return [f.x + side * oz + out * ox, (f.y ?? 0) + up, f.z - side * ox + out * oz];
  }

  /** A box `across × tall × deep` with its underside `up` above the base; `lean` tips its top away from the customer. */
  box([across, tall, deep]: Vec, [side, up, out]: Vec, color: string, lean = 0) {
    const { ox, oz } = this;
    this.solid.box(ox ? [deep, tall, across] : [across, tall, deep], this.at(side, up + tall / 2, out), color, [-oz * lean, 0, ox * lean]);
  }

  /** A ball stretched to `across × tall × deep`, resting `up` above the base. */
  ball([across, tall, deep]: Vec, [side, up, out]: Vec, color: string) {
    this.solid.ball(this.ox ? [deep, tall, across] : [across, tall, deep], this.at(side, up + tall / 2, out), color);
  }

  /** A ball of few faces stretched to `across × tall × deep`, for goods that come by the dozen. */
  bead([across, tall, deep]: Vec, [side, up, out]: Vec, color: string) {
    const scale = new THREE.Matrix4().makeScale(...(this.ox ? [deep, tall, across] : [across, tall, deep]) as Vec);
    this.solid.add(new THREE.SphereGeometry(0.5, 6, 4), color, scale.setPosition(...this.at(side, up + tall / 2, out)));
  }

  /** Two slanted streaks of reflected light on a pane of glass `across × tall` standing at `out`. */
  glint(across: number, tall: number, [side, up, out]: Vec) {
    const { ox, oz } = this;
    for (const [shift, width] of [[-0.14, 0.05], [0.02, 0.022]]) {
      this.solid.box(ox ? [0.004, tall * 0.55, width] : [width, tall * 0.55, 0.004],
        this.at(side + shift * across, up + tall / 2, out), '#ffffff', [ox * 0.3, 0, oz * 0.3]);
    }
  }
}

/** A surface that rises away from the customer at `tilt` from its front edge at (`up`, `out`); things lie `along` it and `above` it. */
class Slope {
  constructor(private s: Stand, private up: number, private out: number, private tilt: number) {}

  at(along: number, above: number): [up: number, out: number] {
    const rise = Math.sin(this.tilt), run = Math.cos(this.tilt);
    return [this.up + along * rise + above * run, this.out - along * run + above * rise];
  }

  box([across, tall, deep]: Vec, side: number, along: number, above: number, color: string) {
    const [up, out] = this.at(along, above + tall / 2);
    this.s.box([across, tall, deep], [side, up - tall / 2, out], color, -this.tilt);
  }

  bead([across, tall, deep]: Vec, side: number, along: number, above: number, color: string) {
    const [up, out] = this.at(along, above + tall / 2);
    this.s.bead([across, tall, deep], [side, up - tall / 2, out], color);
  }
}

function shade(color: string, by: number): string {
  return `#${new THREE.Color(color).multiplyScalar(by).getHexString()}`;
}

function posts(s: Stand, up: number, tall: number) {
  for (const side of [-1, 1]) {
    for (const out of [-1, 1]) s.box([0.025, tall, 0.025], [side * (s.across / 2 - 0.0125), up, out * (s.deep / 2 - 0.0125)], STEEL);
  }
}

/** A row of boxed goods of uneven widths and heights along a shelf. */
function stock(s: Stand, from: number, to: number, up: number, out: number, deep: number, tall: number, seed: number) {
  for (let side = from, i = seed; ; i++) {
    const width = 0.16 + (i * 7 % 5) * 0.035;
    if (side + width > to) break;
    s.box([width, tall * (0.6 + (i * 5 % 4) * 0.13), deep], [side + width / 2, up, out], pick(GOODS, i));
    side += width + 0.02;
  }
}

/** A reach-in cooler: glass doors about 0.8 m wide over five shelves of bottles or cans. */
function cooler(s: Stand, header: string, drinks: string[], vessel: typeof BOTTLE, seed: number) {
  const { across: a, deep: d, tall: h } = s;
  const foot = 0.25, head = 0.3, tiers = 5, rise = (h - foot - head) / tiers, front = d / 2 - 0.03, pitch = 0.088;
  const doors = Math.round(a / 0.8), door = a / doors, perDoor = Math.floor((door - 0.12) / pitch);
  s.box([a, foot, d], [0, 0, 0], '#d5dbdf');
  s.box([a - 0.1, 0.1, 0.012], [0, 0.1, d / 2 + 0.006], '#8b9197');
  s.box([a, h, 0.05], [0, 0, -d / 2 + 0.025], '#eaf6fb');
  for (const side of [-1, 1]) s.box([0.04, h, d], [side * (a / 2 - 0.02), 0, 0], '#e3e9ec');
  s.box([a, head, d], [0, h - head, 0], '#e3e9ec');
  s.box([a, head, 0.04], [0, h - head, d / 2 + 0.02], header);
  for (let tier = 0; tier < tiers; tier++) {
    s.box([a - 0.08, 0.015, d - 0.2], [0, foot + tier * rise, -0.03], STEEL);
    s.box([a - 0.08, 0.03, 0.008], [0, foot + tier * rise, d / 2 - 0.13], TAG);
  }
  for (let i = 0; i < doors; i++) {
    const side = (i + 0.5) * door - a / 2;
    for (const edge of [-1, 1]) s.box([0.04, h - foot - head, 0.05], [side + edge * (door / 2 - 0.02), foot, front], FRAME);
    for (const up of [foot, h - head - 0.04]) s.box([door, 0.04, 0.05], [side, up, front], FRAME);
    s.box([0.025, 0.4, 0.04], [side + (i % 2 ? -1 : 1) * (door / 2 - 0.09), foot + 0.7, front + 0.045], STEEL);
    s.glint(door - 0.1, h - foot - head - 0.1, [side, foot + 0.05, front]);
    for (let tier = 0; tier < tiers; tier++) {
      const up = foot + tier * rise + 0.015;
      for (let k = 0; k < perDoor; k++) {
        const at: Vec = [side + (k - (perDoor - 1) / 2) * pitch, up, d / 2 - 0.18];
        s.box([0.066, vessel.tall, 0.066], at, pick(drinks, seed + i * 53 + tier * 31 + Math.floor(k / 2)));
        s.box(vessel.cap, [at[0], up + vessel.tall, at[2]], vessel.top);
      }
    }
  }
}

type Tray = (deck: Slope, side: number, along: number, wide: number, long: number, n: number) => void;

/** An open refrigerated case: a tilted deck of trays, each laid by `tray`, behind a price rail, and a shelf of packs under a lit canopy. */
function freshCase(s: Stand, band: string, bed: string, packs: string[], seed: number, tray: Tray) {
  const { across: a, deep: d, tall: h } = s;
  const well = Math.min(0.8, h * 0.6), tilt = 0.22, hood = 0.14, roof = d * 0.6, long = (d - 0.2) / Math.cos(tilt);
  const columns = Math.max(1, Math.floor((a - 0.08) / 0.32)), pitch = (a - 0.08) / columns, rows = long < 0.5 ? 1 : 2;
  const deck = new Slope(s, well - 0.03, d / 2 - 0.05, tilt), shelf = well + (h - hood - well) * 0.55, count = Math.floor((a - 0.1) / 0.22);
  s.box([a - 0.04, 0.12, d - 0.04], [0, 0, 0], DARK);
  s.box([a, well - 0.12, d], [0, 0.12, 0], WHITE);
  s.box([a, 0.07, 0.02], [0, well - 0.3, d / 2 + 0.01], band);
  s.box([a, h, 0.06], [0, 0, -d / 2 + 0.03], '#f4fbff');
  for (const side of [-1, 1]) {
    s.box([0.03, well + 0.12, d], [side * (a / 2 - 0.015), 0, 0], WHITE);
    s.box([0.03, h - well - 0.12, roof], [side * (a / 2 - 0.015), well + 0.12, (roof - d) / 2], WHITE);
  }
  s.box([a, hood, roof], [0, h - hood, (roof - d) / 2], WHITE);
  s.box([a, hood, 0.03], [0, h - hood, roof - d / 2 + 0.015], band);
  s.box([a - 0.06, 0.02, 0.08], [0, h - hood - 0.02, roof - d / 2 - 0.07], '#fff6c9');
  deck.box([a - 0.06, 0.02, long], 0, long / 2, -0.02, bed);
  s.box([a - 0.04, 0.07, 0.012], [0, well - 0.02, d / 2 + 0.008], TAG, 0.4);
  for (let c = 0; c < columns; c++) {
    const side = (c - (columns - 1) / 2) * pitch;
    s.box([pitch * 0.42, 0.055, 0.016], [side, well - 0.012, d / 2 + 0.01], pick(PRICES, seed + c), 0.4);
    for (let r = 0; r < rows; r++) tray(deck, side, (r + 0.5) * long / rows, pitch - 0.05, long / rows - 0.04, seed + c * 7 + r * 3);
  }
  if (h - hood - well < 0.6) return;
  s.box([a - 0.06, 0.02, roof - 0.1], [0, shelf, (roof - d) / 2], SHELF);
  s.box([a - 0.06, 0.035, 0.008], [0, shelf - 0.008, roof - d / 2 - 0.05], TAG);
  for (let i = 0; i < count; i++) {
    const side = (i - (count - 1) / 2) * 0.22;
    s.box([0.19, 0.03, 0.15], [side, shelf + 0.02, roof - d / 2 - 0.14], i % 3 ? WHITE : DARK);
    s.box([0.15, 0.025, 0.11], [side, shelf + 0.05, roof - d / 2 - 0.14], pick(packs, seed + i * 5));
  }
}

/** How each kind of fixture is drawn: its stand, the colours of the store and a seed that varies its goods. */
export const fixtureDrawings: Record<FixtureKind, (s: Stand, palette: Palette, seed: number) => void> = {
  counter(s, palette) {
    const { across: a, deep: d, tall: h } = s;
    s.box([a - 0.04, 0.14, d - 0.04], [0, 0, 0], DARK);
    s.box([a, h - 0.18, d], [0, 0.14, 0], palette.counter);
    s.box([a + 0.01, 0.05, d + 0.01], [0, h - 0.16, 0], palette.secondary);
    s.box([a + 0.04, 0.04, d + 0.04], [0, h - 0.04, 0], palette.accent);
  },
  register(s) {
    const { across: a, deep: d, tall: h } = s;
    s.box([a, 0.1, d], [0, 0, 0], DARK);
    s.box([a - 0.1, 0.03, 0.14], [0, 0.1, -d / 2 + 0.1], '#e5e7eb');
    s.box([a - 0.06, h - 0.12, 0.03], [0, 0.1, -0.02], '#3a3f46');
    s.box([a - 0.1, h - 0.18, 0.006], [0, 0.13, -0.038], SCREEN);
    s.box([a + 0.02, h - 0.1, 0.06], [0, 0.1, d / 2 + 0.01], '#1f2328');
  },
  tobacco(s, palette) {
    const { across: a, deep: d, tall: h } = s;
    const rows = 5, columns = Math.round(a / 0.166), header = 0.2, row = (h - header) / rows, pitch = a / columns;
    s.box([a, h, 0.04], [0, 0, -d / 2 + 0.02], WHITE);
    s.box([a, header, d + 0.04], [0, h - header, 0.02], palette.accent);
    for (let r = 0; r < rows; r++) {
      s.box([a, 0.012, d - 0.04], [0, r * row, 0.02], STEEL);
      for (let c = 0; c < columns; c++) {
        s.box([pitch * 0.74, row * 0.72, 0.05], [(c + 0.5) * pitch - a / 2, r * row + 0.02, d / 2 - 0.04], pick(PACKS, r * columns + c));
      }
    }
  },
  hotCase(s) {
    const { across: a, deep: d, tall: h } = s;
    const foot = 0.08, cap = 0.18, inside = h - cap - foot;
    s.box([a, foot, d], [0, 0, 0], DARK);
    s.box([a, cap, d + 0.04], [0, h - cap, 0.02], DARK);
    s.box([a - 0.04, inside, 0.02], [0, foot, -d / 2 + 0.02], '#ffe08a');
    s.box([a - 0.1, 0.03, 0.05], [0, h - cap - 0.05, d / 2 - 0.08], LAMP);
    for (const side of [-1, 1]) s.box([0.01, inside, d - 0.06], [side * (a / 2 - 0.01), foot, 0], GLASS);
    posts(s, foot, inside);
    for (const tier of [0, 1]) {
      const up = foot + tier * inside / 2;
      s.box([a - 0.06, 0.015, d - 0.08], [0, up, 0], STEEL);
      for (let i = 0; i < 10; i++) s.box([0.1, 0.05, 0.09], [(i % 5 - 2) * 0.14, up + 0.015, i < 5 ? 0.1 : -0.1], pick(FRIED, tier * 10 + i));
    }
    s.glint(a, inside, [0, foot, d / 2]);
  },
  steamer(s) {
    const { across: a, deep: d, tall: h } = s;
    const foot = 0.1, cap = 0.08, tiers = 3, rise = (h - foot - cap) / tiers;
    s.box([a, foot, d], [0, 0, 0], STEEL);
    s.box([a, cap, d], [0, h - cap, 0], '#c8322c');
    posts(s, foot, h - foot - cap);
    for (let tier = 0; tier < tiers; tier++) {
      const up = foot + tier * rise;
      s.box([a - 0.05, 0.012, d - 0.05], [0, up, 0], STEEL);
      for (const [side, out] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        s.ball([0.14, 0.09, 0.14], [side * 0.1, up + 0.012, out * 0.1], tier === 1 ? '#f3d9a4' : '#fbf7ee');
      }
    }
    s.glint(a, h - foot - cap, [0, foot, d / 2]);
  },
  oden(s) {
    const { across: a, deep: d, tall: h } = s;
    const board = 0.14, pan = h - 0.1;
    s.box([a, pan, d], [0, 0, 0], STEEL);
    s.box([a - 0.06, 0.01, d - 0.06], [0, pan, 0], '#b9772a');
    s.box([a, board, 0.04], [0, h - board, d / 2 + 0.02], '#8a4b14');
    s.box([0.012, 0.016, d - 0.06], [0, pan, 0], STEEL);
    s.box([a - 0.06, 0.016, 0.012], [0, pan, 0], STEEL);
    for (const [side, out, color, round] of ODEN) {
      if (round) s.ball([0.08, 0.05, 0.08], [side, pan - 0.01, out], color);
      else s.box([0.09, 0.03, 0.05], [side, pan, out], color);
    }
  },
  coffee(s, palette) {
    const { across: a, deep: d, tall: h } = s;
    const top = 0.9, hopper = 0.1, body = h - top - hopper - 0.02, back = -d / 2;
    s.box([a - 0.04, 0.14, d - 0.04], [0, 0, 0], DARK);
    s.box([a, top - 0.18, d], [0, 0.14, 0], palette.counter);
    s.box([a + 0.02, 0.04, d + 0.02], [0, top - 0.04, 0], '#6b7076');
    for (const side of [-a / 4, a / 4]) {
      s.box([0.44, body, 0.5], [side, top, back + 0.27], DARK);
      s.box([0.24, hopper, 0.24], [side, top + body, back + 0.27], '#5a3a22');
      s.box([0.24, 0.13, 0.012], [side, top + body - 0.17, back + 0.526], SCREEN);
      s.box([0.3, 0.2, 0.012], [side, top + 0.04, back + 0.526], '#0b0d10');
      s.box([0.34, 0.02, 0.12], [side, top, back + 0.58], STEEL);
      s.box([0.07, 0.09, 0.07], [side, top + 0.02, back + 0.58], WHITE);
    }
    for (const side of [-0.12, 0, 0.12]) s.box([0.08, 0.22, 0.08], [side, top, d / 2 - 0.1], side ? WHITE : '#8a5a3c');
  },
  atm(s, palette) {
    const { across: a, deep: d, tall: h } = s;
    const shelf = 0.85, hood = 0.24, recess = 0.18, inset = d / 2 - recess;
    s.box([a, h, d - recess], [0, 0, -recess / 2], '#e7eaec');
    s.box([a, shelf, recess], [0, 0, d / 2 - recess / 2], '#dfe3e6');
    s.box([a, hood, d + 0.04], [0, h - hood, 0.02], palette.secondary);
    for (const side of [-1, 1]) s.box([0.03, h - shelf - hood, recess], [side * (a / 2 - 0.015), shelf, d / 2 - recess / 2], '#cfd5d9');
    s.box([a * 0.56, 0.34, 0.03], [-a * 0.14, shelf + 0.1, inset + 0.04], DARK, 0.35);
    s.box([a * 0.5, 0.28, 0.034], [-a * 0.14, shelf + 0.13, inset + 0.04], SCREEN, 0.35);
    s.box([a * 0.2, 0.025, 0.12], [a * 0.28, shelf, d / 2 - 0.09], '#6b7280');
    s.box([a * 0.2, 0.02, 0.012], [a * 0.28, shelf + 0.32, inset + 0.006], DARK);
    s.box([a * 0.5, 0.05, 0.012], [0, shelf - 0.22, d / 2 + 0.006], DARK);
  },
  copier(s, palette) {
    const { across: a, deep: d, tall: h } = s;
    const board = 0.18, bed = 0.16, trays = 0.62, scanner = h - board - bed;
    s.box([a - 0.1, trays, d - 0.08], [0, 0, 0], '#e4e6e3');
    for (const up of [0.2, 0.4]) s.box([a - 0.16, 0.012, 0.012], [0, up, d / 2 - 0.036], '#8b9197');
    s.box([a - 0.3, scanner - trays, d - 0.2], [0, trays, 0], DARK);
    s.box([a - 0.14, 0.02, d - 0.12], [0, trays + 0.04, 0.02], WHITE);
    s.box([a, bed, d], [0, scanner, 0], '#eceeed');
    s.box([a - 0.04, board - 0.06, d - 0.1], [0, scanner + bed, -0.05], '#d5d9dc');
    s.box([a, board, 0.05], [0, h - board, d / 2 + 0.015], palette.accent);
    s.box([0.26, 0.11, 0.012], [-a / 2 + 0.2, scanner + 0.025, d / 2 + 0.006], SCREEN);
    s.box([0.12, 0.1, 0.012], [a / 2 - 0.34, scanner + 0.03, d / 2 + 0.006], '#aeb4b9');
    s.box([0.06, 0.06, 0.016], [a / 2 - 0.14, scanner + 0.05, d / 2 + 0.008], '#22c55e');
  },
  bins(s) {
    const { across: a, deep: d, tall: h } = s;
    const bay = a / BIN_LABELS.length;
    s.box([a, h - 0.03, d], [0, 0, 0], '#dcdfdb');
    s.box([a + 0.02, 0.03, d + 0.02], [0, h - 0.03, 0], '#aeb4b1');
    BIN_LABELS.forEach((label, i) => {
      const side = (i + 0.5) * bay - a / 2;
      s.box([bay - 0.14, 0.12, 0.012], [side, h - 0.2, d / 2 + 0.006], label);
      s.box([bay - 0.2, 0.13, 0.012], [side, h - 0.38, d / 2 + 0.006], '#15171a');
      if (i) s.box([0.015, h - 0.03, 0.012], [side - bay / 2, 0, d / 2 + 0.006], '#9aa09d');
    });
  },
  magazines(s) {
    const { across: a, deep: d, tall: h } = s;
    const tiers = 4, foot = 0.3, rise = (h - foot) / tiers, step = (d - 0.14) / tiers, pitch = 0.235, lean = 0.3;
    const count = Math.floor((a - 0.08) / pitch), cover = rise - 0.03, title = cover * 0.28;
    s.box([a, foot, d], [0, 0, 0], '#dfe2de');
    s.box([a, h, 0.04], [0, 0, -d / 2 + 0.02], '#e6e8e4');
    for (const side of [-1, 1]) s.box([0.03, h, d], [side * (a / 2 - 0.015), 0, 0], '#e6e8e4');
    for (let tier = 0; tier < tiers; tier++) {
      const up = foot + tier * rise, out = d / 2 - 0.1 - tier * step;
      s.box([a - 0.06, 0.03, 0.1], [0, up, out], STEEL);
      for (let i = 0; i < count; i++) {
        const side = (i - (count - 1) / 2) * pitch;
        s.box([pitch - 0.035, cover, 0.02], [side, up + 0.03, out], pick(GOODS, tier * count + i), lean);
        s.box([pitch - 0.035, cover * 0.22, 0.024],
          [side, up + 0.03 + cover * 0.39 + title * Math.cos(lean), out - title * Math.sin(lean)], WHITE, lean);
      }
    }
  },
  gondola(s, palette, seed) {
    const { across: a, deep: d, tall: h } = s;
    const foot = 0.14, tiers = 4, rise = (h - foot) / tiers, shelf = d / 2 - 0.04, cap = 0.3, run = a - 2 * cap;
    const capGoods = Math.floor((d - 0.06) / 0.2);
    s.box([a, foot, d - 0.06], [0, 0, 0], '#aab0b3');
    s.box([run, h - foot, 0.04], [0, foot, 0], WHITE);
    s.box([a, 0.03, 0.3], [0, h - 0.03, 0], palette.accent);
    for (let tier = 0; tier < tiers; tier++) {
      const up = foot + tier * rise;
      for (const face of [-1, 1]) {
        const out = face * (0.02 + shelf / 2);
        s.box([run, 0.02, shelf], [0, up, out], SHELF);
        s.box([run, 0.035, 0.008], [0, up - 0.008, face * (0.02 + shelf)], TAG);
        stock(s, -run / 2 + 0.03, run / 2 - 0.03, up + 0.02, out, shelf - 0.08, rise - 0.09, seed + tier * 13 + face * 5);
      }
      for (const end of [-1, 1]) {
        const side = end * (a - cap) / 2;
        s.box([cap, 0.02, d], [side, up, 0], SHELF);
        s.box([0.008, 0.035, d], [end * a / 2, up - 0.008, 0], TAG);
        for (let k = 0; k < capGoods; k++) {
          s.box([cap - 0.08, (rise - 0.09) * (0.7 + (k + tier) % 3 * 0.13), 0.17], [side, up + 0.02, (k - (capGoods - 1) / 2) * 0.2],
            pick(GOODS, seed + tier * 7 + end + Math.floor(k / 2)));
        }
      }
    }
    for (const end of [-1, 1]) s.box([0.03, h, d], [end * (run / 2 + 0.015), 0, 0], WHITE);
  },
  openChiller(s, palette, seed) {
    const { across: a, deep: d, tall: h } = s;
    const foot = 0.3, canopy = 0.3, rise = (h - foot - canopy) / CHILLED.length;
    s.box([a, foot, d], [0, 0, 0], WHITE);
    s.box([a - 0.1, 0.08, 0.012], [0, 0.12, d / 2 + 0.006], '#8b9197');
    s.box([a, h, 0.08], [0, 0, -d / 2 + 0.04], '#f4fbff');
    for (const side of [-1, 1]) s.box([0.03, h, d], [side * (a / 2 - 0.015), 0, 0], WHITE);
    s.box([a, canopy, d], [0, h - canopy, 0], WHITE);
    s.box([a, canopy, 0.04], [0, h - canopy, d / 2 + 0.02], palette.accent);
    s.box([a - 0.06, 0.02, 0.08], [0, h - canopy - 0.02, d / 2 - 0.08], '#fff6c9');
    CHILLED.forEach(({ width, tall, deep, body }, tier) => {
      const up = foot + tier * rise, shelf = d - 0.16 - tier * 0.08, edge = -d / 2 + 0.08 + shelf;
      const count = Math.floor((a - 0.1) / (width + 0.04));
      s.box([a - 0.06, 0.02, shelf], [0, up, edge - shelf / 2], SHELF);
      s.box([a - 0.06, 0.035, 0.008], [0, up - 0.008, edge], TAG);
      for (let i = 0; i < count; i++) {
        const side = (i - (count - 1) / 2) * (width + 0.04), out = edge - 0.04 - deep / 2;
        s.box([width, tall, deep], [side, up + 0.02, out], body);
        s.box([width * 0.75, tall * 0.5, deep * 0.75], [side, up + 0.02 + tall, out], pick(GOODS, seed + tier * 29 + i));
      }
    });
  },
  drinkCooler(s, palette, seed) {
    cooler(s, palette.secondary, DRINKS, BOTTLE, seed);
  },
  beerCooler(s, _palette, seed) {
    cooler(s, DARK, BEERS, CAN, seed);
  },
  iceCream(s, palette, seed) {
    const { across: a, deep: d, tall: h } = s;
    const well = 0.2, tub = 0.24, columns = Math.floor((a - 0.1) / tub), rows = Math.floor((d - 0.1) / tub);
    s.box([a, h - well, d], [0, 0, 0], WHITE);
    s.box([a, well, 0.04], [0, h - well, d / 2 + 0.02], palette.secondary);
    for (const out of [-1, 1]) s.box([a, well, 0.05], [0, h - well, out * (d / 2 - 0.025)], STEEL);
    for (const side of [-1, 1]) s.box([0.05, well, d], [side * (a / 2 - 0.025), h - well, 0], STEEL);
    for (let c = 0; c < columns; c++) {
      for (let r = 0; r < rows; r++) {
        s.box([tub - 0.04, 0.1, tub - 0.04], [(c - (columns - 1) / 2) * tub, h - well, (r - (rows - 1) / 2) * tub], pick(GOODS, seed + c * rows + r));
      }
    }
    s.box([a / 2, 0.012, d - 0.06], [-a / 4, h - 0.012, 0], GLASS);
    s.box([0.03, 0.02, d], [0, h - 0.02, 0], STEEL);
  },
  wall(s, palette) {
    s.box([s.across, s.tall, s.deep], [0, 0, 0], palette.wall);
    s.box([s.across, 0.14, s.deep + 0.02], [0, 0, 0], '#b9bdb8');
  },
  crates(s, _palette, seed) {
    const { across: a, deep: d, tall: h } = s;
    const columns = Math.max(1, Math.round(a / 0.5)), rows = Math.max(1, Math.round(d / 0.5)), layers = Math.max(1, Math.round(h / 0.3));
    const width = a / columns, depth = d / rows, rise = h / layers;
    for (let c = 0; c < columns; c++) {
      for (let r = 0; r < rows; r++) {
        const stack = Math.max(1, layers - (seed + c * 3 + r * 5) % 2);
        for (let layer = 0; layer < stack; layer++) {
          s.box([width - 0.03, rise - 0.02, depth - 0.03], [(c + 0.5) * width - a / 2, layer * rise, (r + 0.5) * depth - d / 2],
            pick(CRATES, seed + c * 17 + r * 5 + layer));
        }
      }
    }
  },
  timeClock(s) {
    const { across: a, deep: d, tall: h } = s;
    s.box([a + 0.7, h + 0.2, 0.05], [0.25, -0.1, -d / 2 - 0.025], '#c9b38a');
    s.box([a, h, d], [0, 0, 0], '#3d434a');
    s.box([a - 0.12, h * 0.3, 0.01], [0, h * 0.6, d / 2 + 0.005], '#9fe3b0');
    s.box([a - 0.16, 0.02, 0.01], [0, h * 0.42, d / 2 + 0.005], '#0b0d10');
    for (let card = 0; card < 10; card++) {
      s.box([0.1, 0.06, 0.03], [a / 2 + 0.14 + (card % 2) * 0.14, -0.04 + Math.floor(card / 2) * 0.09, -d / 2 + 0.015], card % 3 ? '#f6f1d9' : '#f3c9c0');
    }
  },
  mat(s, palette) {
    s.box([s.across, s.tall, s.deep], [0, FLOOR - s.tall / 2, 0], '#39413c');
    s.box([s.across - 0.16, s.tall, s.deep - 0.16], [0, FLOOR - s.tall / 2 + 0.002, 0], palette.accent);
  },
  produce(s, _palette, seed) {
    const { across: a, deep: d, tall: h } = s;
    const low = h * 0.5, top = h - 0.14, run = d - 0.06, tilt = Math.atan2(top - low, run), long = Math.hypot(run, top - low), crate = 0.08;
    const columns = Math.max(1, Math.round(a / 0.5)), rows = Math.max(1, Math.round(long / 0.36)), bay = a / columns, pitch = long / rows;
    const slope = new Slope(s, low, d / 2 - 0.03, tilt), fruit = Math.min(0.14, (bay - 0.08) / 3);
    s.box([a, low, d], [0, 0, 0], '#7a5a3a');
    s.box([a, (low + top) / 2, d / 2], [0, 0, -d / 4], '#7a5a3a');
    s.box([a, top, 0.03], [0, 0, -d / 2 + 0.015], '#7a5a3a');
    slope.box([a, 0.03, long], 0, long / 2, -0.03, '#4d8a4a');
    for (let c = 0; c < columns; c++) {
      for (let r = 0; r < rows; r++) {
        const side = (c + 0.5) * bay - a / 2, along = (r + 0.5) * pitch, n = seed + r * 4 + c * 7;
        const [color, round] = PRODUCE[n % PRODUCE.length], [up, out] = slope.at(r * pitch + 0.03, crate);
        slope.box([bay - 0.04, crate, pitch - 0.04], side, along, 0, pick(WOODS, n));
        s.box([0.11, 0.07, 0.008], [side - bay / 2 + 0.09, up, out], TAG);
        for (let i = 0; i < (round ? 6 : 4); i++) {
          if (round) slope.bead([fruit, fruit, fruit], side + (i % 3 - 1) * (fruit + 0.01), along + (i < 3 ? -0.25 : 0.25) * (pitch - 0.1), crate - 0.02, color);
          else slope.box([(bay - 0.1) / 4 - 0.012, 0.05, pitch - 0.12], side + (i - 1.5) * (bay - 0.1) / 4, along + 0.02, crate, color);
        }
      }
    }
  },
  fishCase(s, _palette, seed) {
    freshCase(s, '#1d6fb8', '#dff1f8', FISH, seed, (deck, side, along, wide, long, n) => {
      deck.box([wide, 0.02, long], side, along, 0, n % 3 ? WHITE : '#9fc5e8');
      for (const row of [-1, 1]) {
        if (n % 2) deck.bead([wide - 0.05, 0.04, long * 0.32], side, along + row * long * 0.22, 0.02, pick(FISH, n + row));
        else deck.box([wide * 0.4, 0.025, long - 0.07], side + row * wide * 0.23, along, 0.02, pick(FISH, n + row));
      }
    });
  },
  meatCase(s, _palette, seed) {
    freshCase(s, '#c8322c', '#eef0ee', MEAT, seed, (deck, side, along, wide, long, n) => {
      deck.box([wide, 0.02, long], side, along, 0, n % 3 ? WHITE : DARK);
      deck.box([wide - 0.05, 0.03, long - 0.06], side, along, 0.02, pick(MEAT, n));
      deck.box([wide - 0.05, 0.032, 0.03], side, along + (n % 2 ? 0.04 : -0.04), 0.02, '#f6d5d7');
    });
  },
  deliCase(s, _palette, seed) {
    const { across: a, deep: d, tall: h } = s;
    const top = Math.min(0.85, h * 0.6), hood = 0.16, inside = h - hood - top, roof = d * 0.7, back = -d / 2 + 0.04 + d * 0.2, front = d / 2 - 0.06 - d * 0.2;
    const columns = Math.max(1, Math.floor((a - 0.08) / 0.36)), pitch = (a - 0.08) / columns, tray = d * 0.4 - 0.04;
    s.box([a - 0.04, 0.12, d - 0.04], [0, 0, 0], DARK);
    s.box([a, top - 0.15, d], [0, 0.12, 0], '#e9dcc3');
    s.box([a, 0.07, 0.02], [0, top - 0.3, d / 2 + 0.01], WARM);
    s.box([a + 0.02, 0.03, d + 0.02], [0, top - 0.03, 0], STEEL);
    s.box([a - 0.04, inside, 0.02], [0, top, -d / 2 + 0.02], '#ffe08a');
    s.box([a, hood, roof], [0, h - hood, (roof - d) / 2], DARK);
    s.box([a, hood, 0.03], [0, h - hood, roof - d / 2 + 0.015], WARM);
    s.box([a - 0.1, 0.03, 0.06], [0, h - hood - 0.03, roof - d / 2 - 0.08], LAMP);
    for (const side of [-1, 1]) {
      s.box([0.01, inside, roof - 0.04], [side * (a / 2 - 0.01), top, (roof - d) / 2], GLASS);
      s.box([0.025, inside, 0.025], [side * (a / 2 - 0.0125), top, roof - d / 2 - 0.0125], STEEL);
    }
    s.box([a - 0.06, 0.1, d * 0.4], [0, top, back], '#d5dbdf');
    s.box([a - 0.04, 0.06, 0.012], [0, top - 0.02, d / 2 + 0.014], TAG, 0.4);
    for (let c = 0; c < columns; c++) {
      const side = (c - (columns - 1) / 2) * pitch, n = seed + c * 5;
      s.box([pitch - 0.05, 0.02, tray], [side, top, front], '#aab0b3');
      for (let i = 0; i < 6; i++) {
        s.box([0.085, 0.05, tray / 2 - 0.03], [side + (i % 3 - 1) * 0.095, top + 0.02, front + (i < 3 ? -1 : 1) * tray / 4], pick(FRIED, n + Math.floor(i / 3)));
      }
      s.box([pitch - 0.07, 0.045, tray], [side, top + 0.1, back], c % 2 ? DARK : '#7a4a2a');
      s.box([(pitch - 0.07) * 0.45, 0.02, tray - 0.05], [side - (pitch - 0.07) * 0.22, top + 0.145, back], '#f6f3ea');
      s.box([(pitch - 0.07) * 0.4, 0.025, tray - 0.05], [side + (pitch - 0.07) * 0.24, top + 0.145, back], pick(GOODS, n));
      s.box([pitch * 0.4, 0.05, 0.016], [side, top - 0.014, d / 2 + 0.016], pick(PRICES, n), 0.4);
    }
  },
  cartBay(s, palette) {
    const { across: a, deep: d, tall: h } = s;
    const lanes = Math.max(1, Math.floor(a / 0.6)), lane = a / lanes, wide = 0.5, long = Math.min(0.8, d - 0.1), pitch = 0.28;
    const nested = 1 + Math.max(0, Math.floor((d - 0.1 - long) / pitch)), bed = h * 0.5, brim = h - 0.1, cage = long - 0.1, frame = 0.16;
    for (const side of [-1, 1]) {
      s.box([0.03, 0.03, d], [side * (a / 2 - 0.015), 0.3, 0], STEEL);
      for (const out of [-1, 1]) s.box([0.03, 0.3, 0.03], [side * (a / 2 - 0.015), 0, out * (d / 2 - 0.015)], STEEL);
    }
    for (let i = 0; i < lanes; i++) {
      for (let k = 0; k < nested; k++) {
        const side = (i + 0.5) * lane - a / 2, grip = d / 2 - 0.05 - k * pitch, gate = grip - 0.1, middle = gate - cage / 2, nose = gate - cage;
        const first = k === nested - 1;
        s.box([wide + 0.04, 0.035, 0.035], [side, h - 0.035, grip - 0.02], palette.accent);
        s.box([wide - 0.14, 0.16, 0.014], [side, brim - 0.22, gate], palette.accent);
        for (const up of [bed, brim]) s.box([wide, 0.02, 0.02], [side, up, gate], STEEL);
        for (const edge of [-1, 1]) {
          const rail = side + edge * wide / 2, wheel = side + edge * (wide / 2 - 0.07);
          s.box([0.02, 0.02, 0.1], [rail, h - 0.03, grip - 0.05], STEEL);
          s.box([0.02, h - frame, 0.02], [rail, frame, gate], STEEL);
          for (const up of [(bed + brim) / 2, brim]) s.box([0.02, 0.02, cage], [rail, up, middle], STEEL);
          s.box([0.03, 0.03, cage], [wheel, frame, middle], '#8b9197');
          s.box([0.03, 0.1, 0.1], [wheel, FLOOR, gate - 0.05], DARK);
          if (!first) continue;
          s.box([0.03, 0.1, 0.1], [wheel, FLOOR, nose + 0.08], DARK);
          s.box([0.02, 0.02, cage], [rail, bed, middle], STEEL);
          s.box([0.02, brim - bed, 0.02], [rail, bed, nose], STEEL);
        }
        if (!first) continue;
        for (const up of [bed, (bed + brim) / 2, brim]) s.box([wide, 0.02, 0.02], [side, up, nose], STEEL);
        s.box([wide - 0.02, 0.012, cage], [side, bed, middle], MESH);
      }
    }
  },
  baskets(s, palette) {
    const { across: a, deep: d, tall: h } = s;
    const stacks = Math.max(1, Math.round(a / 0.5)), bay = a / stacks, wide = Math.min(bay - 0.06, 0.46), deep = Math.min(d - 0.06, 0.34);
    const dolly = 0.16, body = 0.2, pitch = 0.07, count = 1 + Math.max(0, Math.floor((h - dolly - body - 0.02) / pitch)), dark = shade(palette.accent, 0.72);
    for (let i = 0; i < stacks; i++) {
      const side = (i + 0.5) * bay - a / 2, brim = dolly + body + (count - 1) * pitch;
      s.box([wide, 0.04, deep], [side, dolly - 0.04, 0], STEEL);
      for (const edge of [-1, 1]) {
        for (const out of [-1, 1]) s.box([0.05, dolly - 0.04 - FLOOR, 0.05], [side + edge * (wide / 2 - 0.05), FLOOR, out * (deep / 2 - 0.05)], DARK);
      }
      s.box([wide - 0.05, body - 0.03, deep - 0.05], [side, dolly, 0], dark);
      for (let k = 0; k < count - 1; k++) {
        s.box([wide, 0.03, deep], [side, dolly + body - 0.03 + k * pitch, 0], palette.accent);
        s.box([wide - 0.05, pitch - 0.03, deep - 0.05], [side, dolly + body + k * pitch, 0], dark);
      }
      for (const edge of [-1, 1]) {
        s.box([0.03, 0.03, deep], [side + edge * (wide / 2 - 0.015), brim - 0.03, 0], palette.accent);
        s.box([wide, 0.03, 0.03], [side, brim - 0.03, edge * (deep / 2 - 0.015)], palette.accent);
        s.box([wide - 0.12, 0.016, 0.02], [side, brim, edge * (deep / 2 - 0.015)], DARK);
      }
      s.box([wide - 0.06, 0.01, deep - 0.06], [side, brim - 0.06, 0], shade(palette.accent, 0.5));
    }
  },
  checkoutLane(s, palette) {
    const { across: a, deep: d, tall: h } = s;
    const top = Math.min(0.86, h * 0.72), belt = a * 0.4, lane = -a * 0.27, till = a * 0.2, pay = a * 0.4, screen = d / 2 - 0.05;
    const guard = Math.max(0.1, h - top - 0.14), reader = new Slope(s, top + 0.09, d / 2 - 0.02, 0.5);
    s.box([a - 0.04, 0.12, d - 0.04], [0, 0, 0], DARK);
    s.box([a, top - 0.16, d], [0, 0.12, 0], palette.counter);
    s.box([a + 0.02, 0.04, d + 0.02], [0, top - 0.04, 0], '#d5d9dc');
    s.box([a, 0.08, 0.02], [0, top * 0.5, d / 2 + 0.01], palette.accent);
    s.box([belt, 0.012, d - 0.22], [lane, top, 0], '#1f2328');
    for (const out of [-1, 1]) s.box([belt + 0.03, 0.03, 0.03], [lane, top, out * (d / 2 - 0.095)], STEEL);
    for (const end of [-1, 1]) s.box([0.03, 0.03, d - 0.16], [lane + end * belt / 2, top, 0], STEEL);
    s.box([0.34, 0.006, 0.34], [a * 0.02, top, 0], STEEL);
    s.box([0.28, 0.01, 0.28], [a * 0.02, top, 0], '#10261f');
    s.box([0.4, 0.1, 0.3], [till, top, -d / 2 + 0.2], DARK);
    s.box([0.04, 0.2, 0.04], [till, top + 0.1, -d / 2 + 0.26], DARK);
    s.box([0.36, 0.25, 0.03], [till, h - 0.25, -d / 2 + 0.26], DARK);
    s.box([0.32, 0.21, 0.006], [till, h - 0.23, -d / 2 + 0.242], SCREEN);
    s.box([a * 0.34, guard, 0.02], [a * 0.15, top, screen], '#e3e9ec');
    s.box([a * 0.34 + 0.02, 0.02, 0.03], [a * 0.15, top + guard, screen], STEEL);
    s.box([0.24, 0.12, 0.03], [till, top + guard + 0.02, screen], DARK);
    s.box([0.2, 0.085, 0.006], [till, top + guard + 0.037, screen + 0.018], SCREEN);
    s.box([0.03, 0.09, 0.03], [pay, top, d / 2 - 0.09], DARK);
    reader.box([0.1, 0.035, 0.17], pay, 0.085, 0, DARK);
    reader.box([0.075, 0.006, 0.06], pay, 0.125, 0.035, SCREEN);
    reader.box([0.07, 0.006, 0.07], pay, 0.05, 0.035, '#8b9197');
  },
  baggingTable(s) {
    const { across: a, deep: d, tall: h } = s;
    const top = h - 0.22, legs = Math.max(2, Math.round(a / 1.2) + 1), rolls = Math.max(1, Math.round(a / 1.1));
    s.box([a, 0.04, d], [0, top - 0.04, 0], '#f1ece0');
    s.box([a - 0.04, 0.05, d - 0.04], [0, top - 0.09, 0], STEEL);
    s.box([a - 0.1, 0.02, d - 0.12], [0, 0.25, 0], '#d5d9dc');
    for (let i = 0; i < legs; i++) {
      for (const out of [-1, 1]) s.box([0.04, top - 0.09, 0.04], [(i / (legs - 1) - 0.5) * (a - 0.1), 0, out * (d / 2 - 0.06)], STEEL);
    }
    for (let i = 0; i < rolls; i++) {
      const side = (i + 0.5) * a / rolls - a / 2;
      for (const edge of [-1, 1]) s.box([0.02, 0.2, 0.04], [side + edge * 0.17, top, 0], STEEL);
      for (const turn of [0, Math.PI / 4]) s.box([0.32, 0.13, 0.13], [side, top + 0.08, 0], WHITE, turn);
      s.box([0.26, 0.14, 0.006], [side, top, 0.068], '#dfeaf0');
    }
  },
  cosmetics(s, _palette, seed) {
    const { across: a, deep: d, tall: h } = s;
    const top = Math.min(0.9, h * 0.65), step = 0.07, mirror = a / 2 - 0.22, shelf = a - 0.44, count = Math.max(1, Math.floor((shelf - 0.06) / 0.09));
    s.box([a - 0.04, 0.1, d - 0.04], [0, 0, 0], DARK);
    s.box([a, top - 0.13, d], [0, 0.1, 0], WHITE);
    s.box([a - 0.12, top - 0.45, 0.012], [0, 0.26, d / 2 + 0.006], '#ffe3ee');
    s.box([a + 0.02, 0.03, d + 0.02], [0, top - 0.03, 0], DARK);
    s.box([a, h - top, 0.04], [0, top, -d / 2 + 0.02], '#fff0f5');
    s.box([a, 0.1, 0.18], [0, h - 0.1, -d / 2 + 0.09], ROSE);
    s.box([a - 0.06, 0.02, 0.1], [0, h - 0.12, -d / 2 + 0.11], '#fff6c9');
    for (let row = 0; row < 3; row++) {
      const out = -d / 2 + 0.1 + row * 0.1, up = top + (2 - row) * step;
      if (row < 2) s.box([shelf, (2 - row) * step, 0.1], [-0.22, top, out], WHITE);
      for (let i = 0; i < count; i++) {
        const side = -0.22 + (i - (count - 1) / 2) * 0.09, n = seed + row * 11 + Math.floor(i / 2), tall = 0.07 + (n % 3) * 0.02;
        s.box([0.045, tall, 0.045], [side, up, out], pick(MAKEUP, n));
        if (row) s.box([0.03, 0.025, 0.03], [side, up + tall, out], n % 2 ? '#d4a72c' : DARK);
      }
    }
    s.box([0.14, 0.015, 0.1], [mirror, top, 0], STEEL);
    s.box([0.02, 0.1, 0.02], [mirror, top, 0], STEEL);
    s.ball([0.3, 0.36, 0.014], [mirror, top + 0.09, -0.008], '#d4a72c');
    s.ball([0.26, 0.32, 0.02], [mirror, top + 0.11, 0], '#e4f1f6');
    s.glint(0.2, 0.2, [mirror, top + 0.17, 0.011]);
  },
  pharmacyCounter(s) {
    const { across: a, deep: d, tall: h } = s;
    const top = Math.min(1, h * 0.5), board = 0.3, slot = 0.14, rail = h - board, pane = d / 2 - 0.12, panes = Math.max(1, Math.round(a / 1));
    s.box([a - 0.04, 0.12, d - 0.04], [0, 0, 0], '#aab0b3');
    s.box([a, top - 0.16, d], [0, 0.12, 0], WHITE);
    s.box([a, 0.05, 0.012], [0, top - 0.24, d / 2 + 0.006], GREEN);
    s.box([a + 0.02, 0.04, d + 0.02], [0, top - 0.04, 0], '#ffffff');
    for (let i = 0; i <= panes; i++) {
      s.box([0.03, rail - top, 0.03], [(i / panes - 0.5) * (a - 0.03), top, pane], STEEL);
      if (i < panes) s.glint(a / panes - 0.1, rail - top - slot - 0.1, [(i + 0.5) * a / panes - a / 2, top + slot + 0.05, pane]);
    }
    s.box([a, 0.03, 0.03], [0, top + slot, pane], STEEL);
    s.box([a, 0.04, 0.2], [0, rail - 0.04, d / 2 - 0.08], STEEL);
    s.box([a, board, 0.04], [0, rail, d / 2 + 0.02], GREEN);
    s.box([0.24, 0.012, 0.16], [0, top, pane], '#3b82d6');
    s.box([0.16, 0.2, 0.08], [a / 2 - 0.3, top, -d / 2 + 0.14], '#f6f3ea');
  },
  medicineShelf(s, palette, seed) {
    const { across: a, deep: d, tall: h } = s;
    const foot = 0.12, head = 0.12, tiers = Math.max(1, Math.round((h - foot - head) / 0.22)), rise = (h - foot - head) / tiers;
    const pitch = 0.11, count = Math.floor((a - 0.08) / pitch), box = Math.min(0.12, d - 0.1);
    s.box([a, foot, d], [0, 0, 0], '#aab0b3');
    s.box([a, h, 0.03], [0, 0, -d / 2 + 0.015], WHITE);
    for (const side of [-1, 1]) s.box([0.025, h, d], [side * (a / 2 - 0.0125), 0, 0], WHITE);
    s.box([a, head, d], [0, h - head, 0], WHITE);
    s.box([a, head, 0.02], [0, h - head, d / 2 + 0.01], palette.accent);
    for (let tier = 0; tier < tiers; tier++) {
      const up = foot + tier * rise;
      s.box([a - 0.05, 0.02, d - 0.04], [0, up, 0], SHELF);
      s.box([a - 0.05, 0.03, 0.008], [0, up - 0.005, d / 2 - 0.004], TAG);
      for (let i = 0; i < count; i++) {
        const n = seed + tier * 31 + i;
        s.box([pitch - 0.02, (rise - 0.08) * (0.7 + (n % 3) * 0.15), box], [(i - (count - 1) / 2) * pitch, up + 0.02, d / 2 - 0.03 - box / 2], pick(MEDICINE, n));
      }
    }
  },
  posterWall(s, _palette, seed) {
    const { across: a, deep: d, tall: h } = s;
    const columns = Math.max(1, Math.round(a / 0.6)), rows = Math.max(1, Math.round(h / 0.8)), bay = a / columns, rise = h / rows;
    const wide = bay - 0.08, high = rise - 0.08;
    s.box([a, h, d], [0, 0, 0], '#e9e2d0');
    for (let c = 0; c < columns; c++) {
      for (let r = 0; r < rows; r++) {
        const side = (c + 0.5) * bay - a / 2, up = r * rise + 0.04, n = seed + c * 3 + r * 5, color = pick(POSTERS, n);
        s.box([wide, high, 0.008], [side, up, d / 2 + 0.004], color);
        s.box([wide - 0.08, high * 0.2, 0.012], [side, up + high * 0.72, d / 2 + 0.006], color === '#ffd43b' ? '#e03131' : n % 2 ? WHITE : '#ffd43b');
        s.box([wide * 0.5, high * 0.38, 0.012], [side + (n % 2 ? -1 : 1) * wide * 0.16, up + high * 0.12, d / 2 + 0.006], pick(POSTERS, n + 3));
      }
    }
  },
};
