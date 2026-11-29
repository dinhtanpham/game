import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canStandIn, validateLayout, type StoreLayout } from './storeLayout';
import { tinyLayout } from './storeLayoutFixture';

test('a clean layout has no problems', () => assert.deepEqual(validateLayout(tinyLayout(), () => true), []));

test('standing is refused inside fixtures and outside the walls', () => {
  assert.equal(canStandIn(tinyLayout(), { x: 0, z: 0 }), false);
  assert.equal(canStandIn(tinyLayout(), { x: 2.9, z: 0 }), false);
  assert.equal(canStandIn(tinyLayout(), { x: 2, z: 2 }), true);
});

test('non-solid fixtures do not block', () => {
  const layout = tinyLayout(); layout.fixtures[0].solid = false;
  assert.equal(canStandIn(layout, { x: 0, z: 0 }), true);
});

test('each kind of mistake is reported', () => {
  const cases: [string, (l: StoreLayout) => void][] = [
    ['outside', l => { l.fixtures[0].x = 5; }],
    ['overlap', l => { l.fixtures.push({ ...l.fixtures[0] }); }],
    ['stand', l => { l.browse[0] = { x: 0, z: 0, heading: 0 }; }],
    ['apart', l => { l.browse[1] = { ...l.browse[0], x: l.browse[0].x + 0.2 }; }],
    ['few', l => { l.browse.length = 2; }],
    ['short queue', l => { l.queue.length = 2; }],
    ['no register', l => { l.registers = []; }],
  ];
  for (const [name, spoil] of cases) { const l = tinyLayout(); spoil(l); assert.ok(validateLayout(l, () => true).length > 0, name); }
  assert.ok(validateLayout(tinyLayout(), () => false).length > 0, 'unreachable');
  const { door } = tinyLayout();
  assert.ok(validateLayout(tinyLayout(), from => from.x === door.x && from.z === door.z).length > 0, 'staff unreachable');
});
