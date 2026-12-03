import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FAMILYMART_FURUKAWA } from './familyMartLayout';
import { FAMILYMART_OWADA } from './familyMartOwadaLayout';
import { KANSAI_SUPER_LAYOUT } from './kansaiSuperLayout';
import { SEVEN_ELEVEN_LAYOUT } from './sevenElevenLayout';
import { StoreCrowd } from './storeCrowd';
import { canStandIn, type StoreLayout } from './storeLayout';
import { StoreNav } from './storeNav';
import { StoreStaff } from './storeStaff';
import { SUGI_LAYOUT } from './sugiLayout';
import { seededRandom } from './surfaces';

const NEW = [SEVEN_ELEVEN_LAYOUT, FAMILYMART_OWADA, KANSAI_SUPER_LAYOUT, SUGI_LAYOUT];

test('a crowd follows its store\'s mix of customers', () => {
  const layout: StoreLayout = { ...FAMILYMART_FURUKAWA, mix: { office: 100, student: 0, granny: 0, grandpa: 0, worker: 0, parent: 0, tipsy: 0, kid: 0 } };
  const crowd = new StoreCrowd(layout, new StoreNav(layout), seededRandom(3));
  crowd.seed(6);
  for (let i = 0; i < 2400; i++) crowd.update(0.1, null, () => true);
  assert.ok(crowd.customers.length > 0);
  assert.ok(crowd.customers.every(c => c.kind === 'office'), crowd.customers.map(c => c.kind).join());
});

test('each of the four new stores has its own mix of customers', () => {
  const mixes = NEW.map(l => JSON.stringify(l.mix));
  assert.ok(NEW.every(l => l.mix), 'every new store names its mix');
  assert.equal(new Set(mixes).size, NEW.length);
});

test('in Kansai Super the fixed cashiers mind the other lanes, and customers pay at several of them', () => {
  const L = KANSAI_SUPER_LAYOUT, nav = new StoreNav(L), random = seededRandom(9);
  assert.equal(L.crew?.tills, 4);
  const staff = new StoreStaff(L, nav, random), crowd = new StoreCrowd(L, nav, random);
  for (const r of [1, 2, 3]) assert.equal(staff.staffed(r), true, `lane ${r}`);
  crowd.seed(8);
  const paidAt = new Set<number>();
  for (let i = 0; i < 6000; i++) {
    const waiting = crowd.customers.filter(c => c.state === 'queueing' || c.state === 'paying').length;
    staff.update(0.05, waiting);
    for (const e of crowd.update(0.05, null, r => staff.staffed(r))) {
      if (e.type !== 'paid') continue;
      const lane = L.registers.findIndex(r => Math.hypot(r.customer.x - e.customer.x, r.customer.z - e.customer.z) < 0.05);
      paidAt.add(lane);
    }
  }
  assert.ok(paidAt.size >= 3, `paid at lanes ${[...paidAt]}`);
});

test('a store without fixed cashiers has only the clerk at the first till', () => {
  const staff = new StoreStaff(FAMILYMART_FURUKAWA, new StoreNav(FAMILYMART_FURUKAWA), seededRandom(1));
  assert.equal(staff.staffed(1), false);
});

test('Sugi has a pharmacist behind its counter, and every extra stands where a body fits', () => {
  assert.ok(SUGI_LAYOUT.crew?.extra?.some(e => e.look === 'pharmacist'));
  for (const l of NEW) for (const e of l.crew?.extra ?? []) assert.ok(canStandIn(l, e.at), `${l.id} extra at ${e.at.x}, ${e.at.z}`);
});
