import type { Point } from '../engine/worldCoords';
import type { ShopItem, WalletState } from './interiors';
import { canStandIn, type Fixture, type StoreLayout } from './storeLayout';

/** Which goods each kind of shelf holds, by the ids of the shop's catalogue; the first of them that the shop sells is put there. */
const GOODS: Partial<Record<Fixture['kind'], string[]>> = {
  openChiller: ['onigiri', 'bento', 'pudding', 'milk', 'sushi'], drinkCooler: ['matcha', 'vitamin', 'milk', 'coffee'],
  beerCooler: ['matcha'], hotCase: ['famichiki'], coffee: ['coffee'], gondola: ['snacks', 'ramen', 'pudding', 'mask'],
  iceCream: ['pudding'], fishCase: ['sushi'], meatCase: ['wagyu'], deliCase: ['bento', 'sushi'], produce: ['strawberry'],
  medicineShelf: ['vitamin', 'mask'], cosmetics: ['sunscreen'],
};
const FACING: Record<string, Point> = { '+x': { x: 1, z: 0 }, '-x': { x: -1, z: 0 }, '+z': { x: 0, z: 1 }, '-z': { x: 0, z: -1 } };

/** A place before a shelf where she can take one thing from it. */
export type ShelfSpot = { item: ShopItem; point: Point };

/** One spot before each shelf of `layout` that holds something of `catalog`, taking turns among what fits; only where she can stand. */
export function shelfSpots(layout: StoreLayout, catalog: ShopItem[]): ShelfSpot[] {
  const spots: ShelfSpot[] = [], turns = new Map<string, number>();
  for (const f of layout.fixtures) {
    const fits = (GOODS[f.kind] ?? []).map(id => catalog.find(item => item.id === id)).filter((i): i is ShopItem => !!i);
    if (!fits.length) continue;
    const turn = turns.get(f.kind) ?? 0;
    turns.set(f.kind, turn + 1);
    const sides = f.face ? [FACING[f.face]] : [FACING['+x'], FACING['-x'], FACING['+z'], FACING['-z']];
    for (const n of sides) {
      const reach = (n.x ? f.w : f.d) / 2 + 0.5, point = { x: f.x + n.x * reach, z: f.z + n.z * reach };
      if (!canStandIn(layout, point)) continue;
      spots.push({ item: fits[turn % fits.length], point });
      break;
    }
  }
  return spots;
}

/** What she has picked up and not paid for yet. */
export class Basket {
  readonly items: ShopItem[] = [];

  add(item: ShopItem): void {
    this.items.push(item);
  }

  get total(): number {
    return this.items.reduce((sum, item) => sum + item.price, 0);
  }

  /** Pays at the till for all of it, or for nothing when the wallet is short; the basket is then empty either way only when paid. */
  pay(wallet: WalletState): { ok: boolean; paid: number; count: number } {
    const paid = this.total, count = this.items.length;
    if (!count || wallet.yen < paid) return { ok: false, paid: 0, count };
    wallet.yen -= paid;
    for (const item of this.items) wallet.items[item.id] = (wallet.items[item.id] ?? 0) + 1;
    this.items.length = 0;
    return { ok: true, paid, count };
  }

  clear(): void {
    this.items.length = 0;
  }
}
