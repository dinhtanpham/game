import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CUSTOMERS, FRY_ZONE, ONIGIRI, SHOP_ITEMS, judgeFry, orderMatches, orderTotal, shuffle } from './storeTasks';

test('frying only succeeds inside the golden window',()=>{
  assert.equal(judgeFry(0.3),'raw');
  assert.equal(judgeFry(FRY_ZONE.start),'perfect');
  assert.equal(judgeFry((FRY_ZONE.start+FRY_ZONE.end)/2),'perfect');
  assert.equal(judgeFry(FRY_ZONE.end+0.01),'burnt');
});

test('checkout needs exactly the items the customer asked for',()=>{
  assert.equal(orderMatches(['famichiki','ume'],['famichiki','ume']),true);
  assert.equal(orderMatches(['ume','famichiki'],['famichiki','ume']),true);
  assert.equal(orderMatches(['famichiki'],['famichiki','ume']),false);
  assert.equal(orderMatches(['famichiki','ume','tea'],['famichiki','ume']),false);
  assert.equal(orderTotal(['famichiki','ume']),360);
  for(const customer of CUSTOMERS)for(const id of customer.order)assert.ok(SHOP_ITEMS.some(item=>item.id===id));
});

test('the onigiri tray keeps every piece when shuffled',()=>{
  const tray=ONIGIRI.flatMap(kind=>[kind.id,kind.id]);
  let seed=1;const random=()=>(seed=(seed*16807)%2147483647)/2147483647;
  assert.deepEqual([...shuffle(tray,random)].sort(),[...tray].sort());
});
