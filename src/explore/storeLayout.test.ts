import assert from 'node:assert/strict';
import { test } from 'node:test';
import { beside, canStandIn, validateLayout, type StoreLayout } from './storeLayout';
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

test('the place beside a pose is on the standable side farther from the head of the queue', () => {
  const layout = tinyLayout(), { door, registers, timeClock } = layout;
  assert.deepEqual(beside(layout, door, 0.8), { x: 0.8, z: 2.4 });
  assert.deepEqual(beside(layout, registers[0].customer, 0.7), { x: -1.5 - 0.7, z: -1.7 });
  const acrossZ = beside(layout, timeClock, 0.5);
  assert.ok(Math.abs(acrossZ.x - 2.4) < 1e-9 && Math.abs(acrossZ.z - -1.1) < 1e-9, `beside the time clock is ${acrossZ.x}, ${acrossZ.z}`);
});

test('the place beside a pose avoids a blocked side, and is the pose itself when both are blocked', () => {
  const layout = tinyLayout(), { door } = layout;
  layout.fixtures.push({ kind: 'bins', x: 1.2, z: 2.4, w: 0.6, d: 0.6, h: 0.9 });
  assert.deepEqual(beside(layout, door, 0.8), { x: -0.8, z: 2.4 });
  layout.fixtures.push({ kind: 'bins', x: -1.2, z: 2.4, w: 0.6, d: 0.6, h: 0.9 });
  assert.deepEqual(beside(layout, door, 0.8), { x: 0, z: 2.4 });
});
