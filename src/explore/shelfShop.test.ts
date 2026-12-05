import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FAMILYMART_FURUKAWA } from './familyMartLayout';
import { SHOP_CATALOG } from './interiors';
import { KANSAI_SUPER_LAYOUT } from './kansaiSuperLayout';
import { Basket, shelfSpots } from './shelfShop';
import { canStandIn } from './storeLayout';
import { SUGI_LAYOUT } from './sugiLayout';

test('each store has goods to take from its shelves, from where she can stand, and only what it sells', () => {
  for (const [layout, kind] of [[FAMILYMART_FURUKAWA, 'konbini'], [KANSAI_SUPER_LAYOUT, 'supermarket'], [SUGI_LAYOUT, 'drugstore']] as const) {
    const spots = shelfSpots(layout, SHOP_CATALOG[kind]);
    assert.ok(spots.length >= 6, `${layout.id}: ${spots.length} shelves`);
    assert.ok(new Set(spots.map(s => s.item.id)).size >= 3, layout.id);
    for (const s of spots) {
      assert.ok(canStandIn(layout, s.point), `${layout.id} ${s.item.id}`);
      assert.ok(SHOP_CATALOG[kind].includes(s.item));
    }
  }
});

test('what she takes is paid for at the till all at once, and nothing is taken when the wallet is short', () => {
  const [a, b] = SHOP_CATALOG.konbini, basket = new Basket(), wallet = { yen: 1000, items: {} as Record<string, number> };
  basket.add(a);
  basket.add(b);
  basket.add(a);
  assert.equal(basket.total, a.price * 2 + b.price);
  assert.deepEqual(basket.pay(wallet), { ok: true, paid: a.price * 2 + b.price, count: 3 });
  assert.deepEqual(wallet.items, { [a.id]: 2, [b.id]: 1 });
  assert.equal(basket.items.length, 0);
  const poor = { yen: 10, items: {} as Record<string, number> };
  basket.add(a);
  assert.equal(basket.pay(poor).ok, false);
  assert.deepEqual(poor, { yen: 10, items: {} });
  assert.equal(basket.items.length, 1);
  assert.equal(new Basket().pay(wallet).ok, false);
});
