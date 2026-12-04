import * as THREE from 'three';
import { distance, type Point } from '../engine/worldCoords';
import { caption } from './home';
import { Person, PeopleMeshes } from './people';
import { StoreCrowd, type Customer, type CustomerKind } from './storeCrowd';
import type { Pose, StoreLayout } from './storeLayout';
import { StoreNav } from './storeNav';
import { StoreStaff } from './storeStaff';

/** `software` halves the customers for a slow renderer; `chime` rings the store's own door chime when she or a customer comes in; `random` makes a run repeatable. */
export type StoreLifeOptions = { software?: boolean; chime?: (brand?: StoreLayout['brand']) => void; random?: () => number; greet?: (moment: 'welcome' | 'thanks') => void };

type Brand = StoreLayout['brand'];

const CHIME_GAP = 8, BUBBLE_TIME = 2, BUBBLE_HEIGHT = 2.1, BUBBLE_WIDTH = 1.7, AT_TILL = 1.6;
const WELCOME = 'いらっしゃいませ！', THANKS = 'ありがとうございました！';
const KID_SCALE = 0.62;
/** The clerk greets aloud at most this often, and then only now and again, so that the same words do not come round and round. */
const GREET_GAP = 25, GREET_CHANCE = 0.45;
const MARK_HEIGHT = 2.7, MARK_BOB = 0.08, MARK_WIDTH = 1.1;

/** Two outfits per kind of customer, as [top, trousers, shoes, unused, hair, build]. */
const LOOKS: Record<CustomerKind, string[][]> = {
  office: [['#262b3a', '#262b3a', '#1f1c1b', '', '#1f1c1c', 'broad'], ['#3a3338', '#3a3338', '#2a2422', '', '#2e2522']],
  student: [['#1f2a4a', '#1f2a4a', '#2a2422', '', '#1c1a1b', 'broad'], ['#24305a', '#24305a', '#e9e4d8', '', '#2a211e']],
  granny: [['#8a6aa8', '#5b5750', '#b29c8e', '', '#c9c6c2'], ['#d99aa8', '#6a6258', '#b29c8e', '', '#d4d1cc']],
  worker: [['#c8b58c', '#b8a47a', '#3c3630', '', '#231f1e', 'broad'], ['#bfae8a', '#a8966f', '#4a4038', '', '#2c2623', 'broad']],
  parent: [['#f2c94c', '#5d6b7a', '#e4dac5', '', '#3b2c25'], ['#8fd0e0', '#4d4a52', '#d9d1b9', '', '#2e2522']],
  tipsy: [['#8a8d92', '#8a8d92', '#2a2422', '', '#2b2726', 'broad'], ['#777b82', '#777b82', '#33291f', '', '#4a4744', 'broad']],
  grandpa: [['#8b6f4e', '#5b5750', '#4a4038', '', '#c9c6c2', 'broad'], ['#6f7f63', '#4f4a44', '#3c3630', '', '#d4d1cc', 'broad']],
  kid: [['#f2542d', '#2f5fa8', '#f3f1ea', '', '#2a211e'], ['#ffd23f', '#2f8f6b', '#e9e4d8', '', '#1c1a1b']],
};

function customerFigure({ kind, seed }: Customer): Person {
  const person = new Person(seed, false, LOOKS[kind][seed % 2]);
  if (kind === 'worker') {
    person.accessory('#f2c230', [0, 1.66, 0.004], [0.215, 0.15, 0.225], 'round');
    person.accessory('#f2c230', [0, 1.64, -0.11], [0.16, 0.014, 0.07]);
  } else if (kind === 'tipsy') {
    person.accessory('#c8322c', [0.012, 1.355, -0.118], [0.045, 0.035, 0.02]);
    person.accessory('#c8322c', [0.03, 1.28, -0.116], [0.045, 0.13, 0.02]);
    person.accessory('#c8322c', [0.054, 1.17, -0.11], [0.045, 0.12, 0.02]);
  } else if (kind === 'kid') {
    person.root.scale.multiplyScalar(KID_SCALE);
  }
  return person;
}

/** Coloured bands across the chest, from the top down. */
function bands(person: Person, colours: string[], width = 0.07, x = -0.082) {
  colours.forEach((colour, i) => person.accessory(colour, [x, 1.324 - i * 0.012, -0.1], [width, 0.012, 0.01]));
}

/** An apron over the front of the body, with its neck strap. */
function apron(person: Person, colour: string) {
  person.accessory(colour, [0, 1.02, -0.112], [0.3, 0.52, 0.016]);
  person.accessory(colour, [0, 1.33, -0.108], [0.16, 0.06, 0.014]);
}

/** A long white coat open over the front. */
function whiteCoat(person: Person) {
  person.accessory('#f7f7f2', [-0.075, 1.05, -0.112], [0.12, 0.62, 0.016]);
  person.accessory('#f7f7f2', [0.075, 1.05, -0.112], [0.12, 0.62, 0.016]);
  person.accessory('#cfd6dd', [0.088, 1.3, -0.122], [0.06, 0.03, 0.01]);
}

/** A clerk in the uniform of `brand`. */
function clerkFigure(brand: Brand = 'familymart', seed = 2): Person {
  if (brand === 'seven') {
    const person = new Person(seed, false, ['#f4f3ee', '#2a2b30', '#2a2422', '', '#2a2523']);
    bands(person, ['#e85d22', '#15803d', '#c8202a'], 0.3, 0);
    return person;
  }
  if (brand === 'kansai') {
    const person = new Person(seed, false, ['#f4f3ee', '#2a2b30', '#2a2422', '', '#2a2523']);
    apron(person, '#c82828');
    return person;
  }
  if (brand === 'sugi') {
    const person = new Person(seed, false, ['#1d4ed8', '#2a2b30', '#e6dfd0', '', '#2a2523']);
    person.accessory('#ffffff', [-0.082, 1.31, -0.1], [0.07, 0.03, 0.01]);
    return person;
  }
  const person = new Person(seed, false, ['#13535b', '#1b1b1e', '#e6dfd0', '', '#2a2523']);
  bands(person, ['#2f9c57', '#f3f1ea', '#3f8ecb']);
  return person;
}

/** The pharmacist: a white coat over a blue shirt. */
function pharmacistFigure(): Person {
  const person = new Person(6, false, ['#c9d8ee', '#3a3d44', '#e6dfd0', '', '#2a2523']);
  whiteCoat(person);
  return person;
}

/** The manager in his white shirt, tie and name badge; at Kansai Super with an apron, at Sugi in a white coat. */
export function managerFigure(brand: Brand = 'familymart'): Person {
  const person = new Person(4, false, ['#f1f0ea', '#2b2d33', '#1f1c1b', '', '#4a4644', 'broad']);
  person.accessory('#27324a', [0, 1.355, -0.118], [0.045, 0.035, 0.02]);
  person.accessory('#27324a', [0, 1.22, -0.116], [0.05, 0.25, 0.02]);
  if (brand === 'kansai') apron(person, '#7a1d1d');
  if (brand === 'sugi') whiteCoat(person);
  person.accessory('#ffffff', [0.088, 1.3, -0.124], [0.07, 0.03, 0.012]);
  return person;
}

/** The people of one store, drawn: its customers, the clerk and the manager, with the door chime and the clerk's greetings. */
export class StoreLife {
  readonly crowd: StoreCrowd;
  readonly staff: StoreStaff;
  private meshes: PeopleMeshes;
  private figures = new Map<number, Person>();
  private clerk: Person;
  private manager: Person;
  /** The fixed cashiers and the extras, each standing at its post. */
  private posted: { person: Person; at: Pose }[] = [];
  private brand: Brand;
  private shown = 0;
  private bubbles: Record<'welcome' | 'thanks', THREE.Sprite> | null = null;
  private spoken: THREE.Sprite | null = null;
  private silentAt = 0;
  private chimedAt = -Infinity;
  private chime?: (brand?: Brand) => void;
  private greet?: (moment: 'welcome' | 'thanks') => void;
  private random: () => number;
  private greetedAt = -Infinity;
  private till: Point;
  private greeted = false;
  private marker: THREE.Sprite | null = null;
  private marked: Point | null = null;

  constructor(private root: THREE.Object3D, layout: StoreLayout, options: StoreLifeOptions = {}) {
    const random = options.random ?? Math.random;
    this.random = random;
    const max = options.software ? Math.ceil(layout.maxCustomers / 2) : layout.maxCustomers;
    const nav = new StoreNav(layout);
    this.crowd = new StoreCrowd(layout, nav, random, max);
    this.staff = new StoreStaff(layout, nav, random);
    this.chime = options.chime;
    this.greet = options.greet;
    this.brand = layout.brand;
    this.clerk = clerkFigure(layout.brand);
    this.manager = managerFigure(layout.brand);
    const tills = Math.min(layout.crew?.tills ?? 1, layout.registers.length);
    for (let r = 1; r < tills; r++) this.posted.push({ person: clerkFigure(layout.brand, 10 + r), at: layout.registers[r].staff });
    for (const extra of layout.crew?.extra ?? []) this.posted.push({ person: pharmacistFigure(), at: extra.at });
    this.till = layout.registers[0].customer;
    this.meshes = new PeopleMeshes(root, max + 2 + this.posted.length);
    this.crowd.seed(Math.ceil(max / 2));
    for (const customer of this.crowd.customers) this.figures.set(customer.id, customerFigure(customer));
    if (typeof document === 'undefined') return;
    this.bubbles = { welcome: caption(WELCOME, BUBBLE_WIDTH), thanks: caption(THANKS, BUBBLE_WIDTH) };
    this.bubbles.thanks.scale.x *= THANKS.length / WELCOME.length;
    for (const bubble of Object.values(this.bubbles)) {
      bubble.visible = false;
      root.add(bubble);
    }
    this.marker = caption('!', MARK_WIDTH, '#f2c230f0', '#3b3128');
    this.marker.material.depthTest = false;
    this.marker.renderOrder = 10;
    this.marker.visible = false;
    root.add(this.marker);
  }

  /** A bobbing "!" over `at`, where a situation waits for her; null hides it. */
  mark(at: Point | null): void {
    this.marked = at && { x: at.x, z: at.z };
    if (this.marker && !at) this.marker.visible = false;
  }

  /** Moves everyone on by `dt` seconds and draws them; customers step aside for `player`, and the clerk waits on her at the till. */
  update(player: Point, elapsed: number, dt: number): void {
    const { crowd, staff } = this, { clerk, manager } = staff;
    if (!this.greeted) {
      this.greeted = true;
      this.ring(elapsed);
      this.say('welcome', elapsed);
    }
    const waiting = crowd.customers.filter(c => c.state === 'queueing' || c.state === 'paying').length;
    staff.update(dt, waiting + (distance(player, this.till) <= AT_TILL ? 1 : 0));
    for (const { type, customer } of crowd.update(dt, player, register => staff.staffed(register))) {
      if (type === 'left') {
        this.figures.delete(customer.id);
        continue;
      }
      if (type === 'entered') {
        this.figures.set(customer.id, customerFigure(customer));
        this.ring(elapsed);
      }
      this.say(type === 'entered' ? 'welcome' : 'thanks', elapsed);
    }
    const shown: Person[] = [];
    for (const customer of crowd.customers) {
      const person = this.figures.get(customer.id)!;
      person.heading = customer.heading;
      person.pose(customer.shown, customer.speed, elapsed + customer.id, dt);
      shown.push(person);
    }
    this.clerk.heading = clerk.heading;
    this.clerk.pose({ x: clerk.x, z: clerk.z }, clerk.speed, elapsed, dt);
    this.manager.heading = manager.heading;
    this.manager.pose({ x: manager.x, z: manager.z }, manager.speed, elapsed, dt);
    for (const { person, at } of this.posted) {
      person.heading = at.heading;
      person.pose(at, 0, elapsed + at.x, dt);
    }
    const drawn = [...shown, this.clerk, this.manager, ...this.posted.map(p => p.person)];
    this.shown = drawn.length;
    this.meshes.update(drawn);
    if (this.marker && this.marked) {
      this.marker.visible = true;
      this.marker.position.set(this.marked.x, MARK_HEIGHT + Math.sin(elapsed * 5) * MARK_BOB, this.marked.z);
    }
    if (this.spoken) {
      this.spoken.visible = elapsed < this.silentAt;
      this.spoken.position.set(clerk.x, BUBBLE_HEIGHT, clerk.z);
    }
  }

  /** How many people were drawn on the last update. */
  get drawn(): number {
    return this.shown;
  }

  /** Takes everything this put under the root off it again and frees it. */
  dispose(): void {
    this.meshes.dispose();
    for (const bubble of [...this.bubbles ? Object.values(this.bubbles) : [], ...this.marker ? [this.marker] : []]) {
      this.root.remove(bubble);
      bubble.material.map?.dispose();
      bubble.material.dispose();
    }
  }

  private ring(elapsed: number) {
    if (elapsed - this.chimedAt < CHIME_GAP) return;
    this.chimedAt = elapsed;
    this.chime?.(this.brand);
  }

  private say(line: 'welcome' | 'thanks', elapsed: number) {
    const first = this.greetedAt === -Infinity;
    if (this.greet && elapsed - this.greetedAt >= GREET_GAP && (first || this.random() < GREET_CHANCE)) {
      this.greetedAt = elapsed;
      this.greet(line);
    }
    if (!this.bubbles) return;
    if (this.spoken) this.spoken.visible = false;
    this.spoken = this.bubbles[line];
    this.silentAt = elapsed + BUBBLE_TIME;
  }
}
