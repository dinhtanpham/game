import assert from 'node:assert/strict';
import { test } from 'node:test';
import { StreetEncounters, stepToward, type Encounter } from './streetEncounters';
import { STREET_SITUATIONS } from './streetSituations';
import { seededRandom } from './surfaces';

const OUT = { indoors: false, busy: false, riding: false };

function nextStart(e: StreetEncounters, ctx = OUT, limit = 400): { encounter: Encounter; after: number } {
  for (let t = 0; t < limit; t += 0.5) {
    for (const ev of e.update(0.5, ctx)) if (ev.type === 'start') return { encounter: ev.encounter, after: t + 0.5 };
  }
  throw new Error('no encounter');
}

test('someone stops her every minute or so out on the street, never indoors or while something else is going on', () => {
  const e = new StreetEncounters(seededRandom(2));
  const { after } = nextStart(e);
  assert.ok(after >= 45 && after <= 100, `first after ${after} s`);
  const inside = new StreetEncounters(seededRandom(2));
  for (let t = 0; t < 600; t += 0.5) assert.deepEqual(inside.update(0.5, { ...OUT, indoors: true }), []);
  const busy = new StreetEncounters(seededRandom(2));
  for (let t = 0; t < 600; t += 0.5) assert.deepEqual(busy.update(0.5, { ...OUT, busy: true }), []);
});

test('only one at a time: the next waits until this one is done, ignored or gone', () => {
  const e = new StreetEncounters(seededRandom(3));
  nextStart(e);
  e.arrived();
  for (let t = 0; t < 39; t += 0.5) assert.ok(!e.update(0.5, OUT).some(ev => ev.type === 'start'));
  e.done();
  nextStart(e);
});

test('left waiting 40 s after reaching her, it is let go', () => {
  const e = new StreetEncounters(seededRandom(4));
  const { encounter } = nextStart(e);
  e.arrived();
  let gone = 0;
  for (let t = 0; t < 39; t += 0.5) gone += e.update(0.5, OUT).filter(ev => ev.type === 'ignored').length;
  assert.equal(gone, 0);
  const told = e.update(1.5, OUT);
  assert.deepEqual(told, [{ type: 'ignored', encounter }]);
  assert.equal(e.current, null);
});

test('one that never reaches her is given up after 30 s', () => {
  const e = new StreetEncounters(seededRandom(4));
  nextStart(e);
  let gone = 0;
  for (let t = 0; t < 31; t += 0.5) gone += e.update(0.5, OUT).filter(ev => ev.type === 'ignored').length;
  assert.equal(gone, 1);
});

test('the police stop her about her bicycle only while she rides, and no situation comes again among the last four', () => {
  const e = new StreetEncounters(seededRandom(5)), seen: number[] = [];
  for (let i = 0; i < 40; i++) {
    const riding = i % 2 === 1, { encounter } = nextStart(e, { ...OUT, riding });
    if (encounter.situation.riding) assert.ok(riding, `${encounter.situation.id} on foot`);
    seen.push(encounter.situation.id);
    e.done();
  }
  for (let i = 4; i < seen.length; i++) assert.ok(!seen.slice(i - 4, i).includes(seen[i]), `${seen[i]} again in ${seen.slice(i - 4, i)}`);
  assert.ok(new Set(seen).size >= STREET_SITUATIONS.length - 2);
});

test('a walker goes towards a point, slides along a wall and stops at it', () => {
  let p = { x: 0, z: 0 };
  for (let i = 0; i < 100; i++) p = stepToward(p, { x: 5, z: 0 }, 1.5, 0.1, () => true);
  assert.deepEqual(p, { x: 5, z: 0 });
  const wall = (q: { x: number; z: number }) => q.x < 2;
  p = { x: 0, z: 0 };
  for (let i = 0; i < 100; i++) p = stepToward(p, { x: 5, z: 5 }, 1.5, 0.1, wall);
  assert.ok(p.x < 2 && p.z > 4, `${p.x}, ${p.z}`);
});
