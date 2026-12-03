import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Point } from '../engine/worldCoords';
import { StreetChase, type ChaseState } from './streetChase';

const OPEN = () => true, HOME: Point = { x: 0, z: 0 };

/** Runs the chase in 0.05 s steps for `seconds`, moving her by `move` each step; gives every state seen. */
function run(chase: StreetChase, seconds: number, at: Point, move: (p: Point, dt: number) => Point = p => p, canStand: (p: Point) => boolean = OPEN) {
  const states: ChaseState[] = [];
  let p = at;
  for (let t = 0; t < seconds; t += 0.05) {
    p = move(p, 0.05);
    states.push(chase.update(0.05, p, canStand));
  }
  return { states, at: p };
}

test('standing still she is caught within 5 s from 10 m', () => {
  const chase = new StreetChase();
  chase.start({ x: 10, z: 0 }, HOME);
  const { states } = run(chase, 5, { x: 0, z: 0 });
  assert.ok(states.includes('caught'));
  assert.equal(chase.active, false);
});

test('running away at 5.55 m/s in open ground she is never caught, and he gives up within 25 s', () => {
  const chase = new StreetChase();
  chase.start({ x: 0, z: 0 }, HOME);
  const { states } = run(chase, 26, { x: 4, z: 0 }, (p, dt) => ({ x: p.x + 5.55 * dt, z: p.z }));
  assert.equal(states.includes('caught'), false);
  assert.ok(states.includes('gaveUp'));
});

test('he gives up after 25 s even near home', () => {
  const chase = new StreetChase();
  chase.start({ x: 0, z: 0 }, HOME);
  const { states } = run(chase, 26, { x: 30, z: 0 }, p => p, p => p.x < 20);
  assert.equal(states.indexOf('gaveUp') >= 0 && states.indexOf('gaveUp') * 0.05 <= 25.1, true, `gave up at ${states.indexOf('gaveUp') * 0.05}`);
});

test('walking at 2.02 m/s she is caught', () => {
  const chase = new StreetChase();
  chase.start({ x: 0, z: 0 }, HOME);
  const { states } = run(chase, 20, { x: 6, z: 0 }, (p, dt) => ({ x: p.x + 2.02 * dt, z: p.z }));
  assert.ok(states.includes('caught'));
});

test('with a wall between them he never steps into it, sliding along it instead', () => {
  const wall = (p: Point) => !(p.x > 4 && p.x < 5 && p.z > -10 && p.z < 10);
  const chase = new StreetChase();
  chase.start({ x: 0, z: 0 }, HOME);
  for (let t = 0; t < 20; t += 0.05) {
    chase.update(0.05, { x: 9, z: 0 }, wall);
    assert.ok(wall(chase.runner), `he stood in the wall at ${chase.runner.x}, ${chase.runner.z}`);
  }
});

test('after he gives up or is stopped the chase stays idle until it starts again', () => {
  const far = new StreetChase();
  far.start({ x: 0, z: 0 }, HOME);
  const { states } = run(far, 30, { x: 5, z: 0 }, (p, dt) => ({ x: p.x + 5.55 * dt, z: p.z }));
  const end = states.findIndex(s => s === 'gaveUp' || s === 'caught');
  assert.ok(end >= 0);
  assert.ok(states.slice(end + 1).every(s => s === 'idle'));
  const stopped = new StreetChase();
  stopped.start({ x: 10, z: 0 }, HOME);
  stopped.stop();
  assert.equal(stopped.active, false);
  assert.deepEqual([...new Set(run(stopped, 3, HOME).states)], ['idle']);
  stopped.start({ x: 10, z: 0 }, HOME);
  assert.equal(stopped.update(0.05, HOME, OPEN), 'chasing');
});

test('more than 60 m from home he gives up', () => {
  const chase = new StreetChase();
  chase.start({ x: 59, z: 0 }, HOME);
  const { states } = run(chase, 3, { x: 80, z: 0 });
  assert.ok(states.includes('gaveUp'));
  assert.equal(states.includes('caught'), false);
});

test('a stall holds him where he is for its seconds, as when she talked back', () => {
  const chase = new StreetChase();
  chase.start({ x: 10, z: 0 }, HOME);
  chase.stall(3);
  run(chase, 2.9, HOME);
  assert.equal(chase.runner.x, 10);
  assert.ok(run(chase, 3, HOME).states.includes('caught'));
});
