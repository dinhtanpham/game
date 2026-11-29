import * as THREE from 'three';
import { Solid } from './solid';
import { fixtureRect, type Fixture, type FixtureKind, type StoreLayout } from './storeLayout';

type Vec = [number, number, number];
type Palette = StoreLayout['palette'];
type Footprint = Omit<Fixture, 'kind' | 'solid'>;

/** Height of the walking surface, level with the street the people models stand on. */
const FLOOR = 0.05;
const WALL = 0.16, TILE = 0.9, PANE = 1.75, DOORWAY = 2.3, DOOR_HEAD = 2.1, WIDEST_DOOR = 2;
const STEEL = '#c3c9cd', DARK = '#2b2f35', FRAME = '#4a5057', WHITE = '#f4f5f2', SHELF = '#e3e6e4', TAG = '#fbfbf7';
const GLASS = '#cfe8f1', SCREEN = '#8fd3ff', LAMP = '#ffd23f';
const GOODS = ['#e05a47', '#2f9e44', '#f08c00', '#1c7ed6', '#e64980', '#f59f00', '#f3efe2', '#7c4dbb', '#12a3a3', '#c9302c', '#ffd43b', '#5c7cfa'];
const DRINKS = ['#3f9b4b', '#8bc34a', '#8a5a2b', '#bfe3f2', '#2a1a14', '#f08c1e', '#3b82d6', '#d9b98a', '#f2d544', '#d64045', '#f4f1e6'];
const BEERS = ['#d4a72c', '#c9ced2', '#1d4ed8', '#1f2328', '#f3f1e8', '#c8322c', '#2f9e44'];
const PACKS = ['#f4f1e6', '#c8322c', '#1d4ed8', '#1f2328', '#2f9e44', '#d4a72c', '#7c4dbb', '#9aa3a8'];
const FRIED = ['#c8862e', '#b5701f', '#d99a3c'];
const CRATES = ['#b98a55', '#c49a66', '#a97c4a', '#b98a55', '#2f6fb3', '#c8322c', '#d9c06a'];
const BIN_LABELS = ['#d9442f', '#2f7fd1', '#e0a21a'];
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
class Stand {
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

  /** Two slanted streaks of reflected light on a pane of glass `across × tall` standing at `out`. */
  glint(across: number, tall: number, [side, up, out]: Vec) {
    const { ox, oz } = this;
    for (const [shift, width] of [[-0.14, 0.05], [0.02, 0.022]]) {
      this.solid.box(ox ? [0.004, tall * 0.55, width] : [width, tall * 0.55, 0.004],
        this.at(side + shift * across, up + tall / 2, out), '#ffffff', [ox * 0.3, 0, oz * 0.3]);
    }
  }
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

const draw: Record<FixtureKind, (s: Stand, palette: Palette, seed: number) => void> = {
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
};

/** Floor, ceiling with its strip lights, the walls with the brand stripes and the glazed front with its sliding doors. */
function shell(solid: Solid, layout: StoreLayout) {
  const { width: w, depth: d, height: h, palette, door } = layout;
  const joint = `#${new THREE.Color(palette.floor).multiplyScalar(0.86).getHexString()}`;
  solid.box([w, 2 * FLOOR, d], [0, 0, 0], palette.floor);
  for (let i = 1; i < w / TILE; i++) solid.box([0.015, 0.002, d], [i * TILE - w / 2, FLOOR, 0], joint);
  for (let i = 1; i < d / TILE; i++) solid.box([w, 0.002, 0.015], [0, FLOOR, i * TILE - d / 2], joint);

  solid.box([w + 2 * WALL, 0.12, d + 2 * WALL], [0, h + 0.06, 0], palette.ceiling);
  const walls = layout.fixtures.filter(f => f.kind === 'wall').map(fixtureRect);
  const rows = Math.round(d / 2.75), perRow = Math.floor(w / 1.5);
  for (let row = 0; row < rows; row++) {
    for (let i = 0; i < perRow; i++) {
      const x = (i + 0.5) * w / perRow - w / 2, z = (row + 0.5) * d / rows - d / 2;
      if (walls.some(wall => x + 0.65 > wall.minX && x - 0.65 < wall.maxX && z + 0.11 > wall.minZ && z - 0.11 < wall.maxZ)) continue;
      solid.box([1.3, 0.04, 0.26], [x, h - 0.02, z], '#aab1b6');
      solid.box([1.2, 0.05, 0.14], [x, h - 0.065, z], '#ffffff');
    }
  }

  solid.box([w + 2 * WALL, h, WALL], [0, h / 2, -d / 2 - WALL / 2], palette.wall);
  for (const side of [-1, 1]) solid.box([WALL, h, d], [side * (w / 2 + WALL / 2), h / 2, 0], palette.wall);
  for (const [tall, up, color] of [[0.3, h - 0.55, palette.accent], [0.12, h - 0.72, palette.secondary]] as [number, number, string][]) {
    for (const side of [-1, 1]) {
      solid.box([w, tall, 0.02], [0, up + tall / 2, side * (d / 2 - 0.01)], color);
      solid.box([0.02, tall, d], [side * (w / 2 - 0.01), up + tall / 2, 0], color);
    }
  }

  const sill = 0.4, head = 2.5, leaf = head - 0.14, z = d / 2 + WALL / 2;
  solid.box([w + 2 * WALL, h - head, WALL], [0, (h + head) / 2, z], palette.wall);
  for (const side of [-1, 1]) {
    const near = door.x + side * DOORWAY / 2, far = side * w / 2, span = Math.abs(far - near);
    solid.box([span, sill, WALL], [(near + far) / 2, sill / 2, z], palette.wall);
    solid.box([span, head - sill, 0.04], [(near + far) / 2, (sill + head) / 2, z], GLASS);
    for (let i = 1; i * PANE < span; i++) solid.box([0.06, head - sill, 0.1], [near + side * i * PANE, (sill + head) / 2, z], FRAME);
    solid.box([0.08, head, 0.12], [near, head / 2, z], FRAME);
    solid.box([DOORWAY / 2 - 0.02, leaf, 0.04], [door.x + side * DOORWAY / 4, leaf / 2, z], '#b9dff0');
  }
  solid.box([0.04, leaf, 0.06], [door.x, leaf / 2, z], FRAME);
  solid.box([DOORWAY, head - leaf, 0.12], [door.x, (head + leaf) / 2, z], FRAME);
  solid.box([DOORWAY - 0.1, 0.08, 0.05], [door.x, 1.05, z], palette.accent);
}

/** Frames the gap between two walls standing in line as a doorway, with the wall carried on above it. */
function doorways(solid: Solid, layout: StoreLayout) {
  const walls = layout.fixtures.filter(f => f.kind === 'wall');
  for (const a of walls) {
    for (const b of walls) {
      const alongZ = a.x === b.x && a.w === b.w, alongX = a.z === b.z && a.d === b.d;
      const before = fixtureRect(a), after = fixtureRect(b);
      const gap = alongZ ? after.minZ - before.maxZ : alongX ? after.minX - before.maxX : 0;
      if (gap <= 0 || gap > WIDEST_DOOR) continue;
      const s = new Stand(solid, alongZ
        ? { x: a.x, z: before.maxZ + gap / 2, w: a.w, d: gap, h: layout.height }
        : { x: before.maxX + gap / 2, z: a.z, w: gap, d: a.d, h: layout.height });
      s.box([gap, s.tall - DOOR_HEAD, s.deep], [0, DOOR_HEAD, 0], layout.palette.wall);
      s.box([gap, 0.07, s.deep + 0.05], [0, DOOR_HEAD - 0.07, 0], FRAME);
      for (const side of [-1, 1]) s.box([0.07, DOOR_HEAD, s.deep + 0.05], [side * (gap / 2 - 0.035), 0, 0], FRAME);
    }
  }
}

/** Hangs from the ceiling every sign that is neither on a wall nor on a fixture, on a board of its own colour. */
function hangSigns(solid: Solid, layout: StoreLayout) {
  for (const sign of layout.signs) {
    const onWall = Math.abs(sign.x) > layout.width / 2 - 0.1 || Math.abs(sign.z) > layout.depth / 2 - 0.1;
    const onFixture = layout.fixtures.some(f => {
      const rect = fixtureRect(f), base = f.y ?? 0;
      return sign.x > rect.minX - 0.1 && sign.x < rect.maxX + 0.1 && sign.z > rect.minZ - 0.1 && sign.z < rect.maxZ + 0.1 &&
        sign.y > base && sign.y < base + f.h;
    });
    if (onWall || onFixture) continue;
    const sideways = sign.face === '+x' || sign.face === '-x', top = sign.y + sign.height / 2;
    const s = new Stand(solid, {
      x: sign.x, z: sign.z, w: sideways ? 0.03 : sign.width, d: sideways ? sign.width : 0.03,
      h: sign.height, y: sign.y - sign.height / 2, face: sign.face,
    });
    s.box([s.across, s.tall, 0.02], [0, 0, -0.012], sign.background);
    for (const side of [-1, 1]) s.box([0.012, layout.height - top, 0.012], [side * (s.across / 2 - 0.1), s.tall, -0.012], STEEL);
  }
}

/** The whole room as one geometry: the shell, every fixture with its goods as coloured boxes, doorways and hung sign boards. */
export function buildRoom(layout: StoreLayout): THREE.BufferGeometry {
  const solid = new Solid();
  shell(solid, layout);
  layout.fixtures.forEach((f, i) => draw[f.kind](new Stand(solid, f), layout.palette, i * 97));
  doorways(solid, layout);
  hangSigns(solid, layout);
  return solid.build();
}
