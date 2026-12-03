import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FAMILYMART_FURUKAWA } from './familyMartLayout';
import { validateLayout } from './storeLayout';
import { StoreNav } from './storeNav';

const nav = new StoreNav(FAMILYMART_FURUKAWA);

test('the FamilyMart layout is valid and everything can be walked to', () =>
  assert.deepEqual(validateLayout(FAMILYMART_FURUKAWA, (a, b) => nav.reachable(a, b)), []));

test('it has what a FamilyMart has', () => {
  const count = (kind: string) => FAMILYMART_FURUKAWA.fixtures.filter(f => f.kind === kind).length;
  for (const kind of ['hotCase', 'steamer', 'oden', 'coffee', 'atm', 'copier', 'bins', 'magazines', 'tobacco', 'beerCooler', 'iceCream', 'timeClock'])
    assert.equal(count(kind) >= 1, true, kind);
  assert.equal(count('register'), 2); assert.equal(count('gondola'), 3);
  assert.equal(count('drinkCooler'), 7); assert.equal(count('openChiller'), 4);
  assert.equal(FAMILYMART_FURUKAWA.maxCustomers, 8);
  assert.ok(FAMILYMART_FURUKAWA.signs.some(s => s.text.includes('20歳以上')));
});

test('customers cannot be sent into the back room', () => {
  const { browse, queue } = FAMILYMART_FURUKAWA;
  assert.ok([...browse, ...queue].every(p => p.x < 6.1));
});
