import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Point } from '../engine/worldCoords';
import { FAMILYMART_FURUKAWA } from './familyMartLayout';
import { canStandIn } from './storeLayout';
import { StoreNav } from './storeNav';
import { StoreStaff } from './storeStaff';
import { seededRandom } from './surfaces';

const L = FAMILYMART_FURUKAWA;

function staff() {
  return new StoreStaff(L, new StoreNav(L), seededRandom(5));
}

test('the clerk stays at the till while anyone is waiting', () => {
  const s = staff(); for (let t = 0; t < 120; t += 0.05) { s.update(0.05, 2); assert.equal(s.staffed(0), true); }
  assert.equal(s.staffed(1), false);
});
test('with nobody waiting the clerk goes to restock a shelf', () => {
  const s = staff(); const seen = new Set<string>();
  for (let t = 0; t < 60; t += 0.05) { s.update(0.05, 0); seen.add(s.clerk.state); }
  assert.ok(seen.has('working'));
});
// Review Focus 3
test('a customer arriving while the clerk restocks is served within 15 seconds', () => {
  const s = staff(); let t = 0;
  while (s.clerk.state !== 'working' && t < 60) { s.update(0.05, 0); t += 0.05; }
  assert.equal(s.clerk.state, 'working');
  let waited = 0; while (!s.staffed(0) && waited < 30) { s.update(0.05, 1); waited += 0.05; }
  assert.ok(waited < 15, `waited ${waited}`);
});
test('the manager inspects every stop, returns to the office, and never walks through anything', () => {
  const s = staff(); const visited = new Set<number>(); let office = false;
  for (let t = 0; t < 240; t += 0.05) {
    s.update(0.05, 1);
    for (const m of [s.clerk, s.manager]) assert.ok(canStandIn(L, m, 0.25));
    if (s.manager.state === 'working') L.patrol.forEach((p, i) => { if (Math.hypot(p.x - s.manager.x, p.z - s.manager.z) < 0.2) visited.add(i); });
    office ||= t > 30 && s.manager.state === 'backroom';
  }
  assert.equal(visited.size, L.patrol.length); assert.equal(office, true);
});

/** A nav that finds no way while `lost`, and remembers what it was asked. */
class FlakyNav extends StoreNav {
  lost = false;
  readonly asked: { who: Point; from: Point; path: Point[] | null }[] = [];

  override path(from: Point, to: Point): Point[] | null {
    const path = this.lost ? null : super.path(from, to);
    this.asked.push({ who: from, from: { x: from.x, z: from.z }, path: path && [...path] });
    return path;
  }
}

test('a clerk who finds no way back mid-stride carries on to the next waypoint and finds the way from there', () => {
  const nav = new FlakyNav(L), s = new StoreStaff(L, nav, seededRandom(5)), post = L.registers[0].staff;
  const plans = () => nav.asked.filter(a => a.who === s.clerk);
  const at = (p: Point) => p.x === s.clerk.x && p.z === s.clerk.z, state = (): string => s.clerk.state;
  for (let t = 0; t < 60 && state() !== 'walking'; t += 0.05) s.update(0.05, 0);
  for (let i = 0; i < 10; i++) s.update(0.05, 0);
  const out = plans().at(-1)!.path!, turnedAt = { x: s.clerk.x, z: s.clerk.z };
  assert.ok(state() === 'walking' && !out.some(at), 'the clerk is between two waypoints on the way to a shelf');

  nav.lost = true;
  s.update(0.05, 1);
  nav.lost = false;
  assert.equal(plans().at(-1)!.path, null);
  assert.equal(state(), 'walking');

  let waited = 0;
  for (; waited < 15 && state() !== 'post'; waited += 0.05) {
    s.update(0.05, 1);
    assert.ok(canStandIn(L, s.clerk, 0.25));
  }
  assert.equal(state(), 'post', `still ${state()} after ${waited} s`);
  assert.ok(at(post));
  const again = plans().at(-1)!;
  assert.ok(again.path && out.some(p => p.x === again.from.x && p.z === again.from.z), 'the way back was found at a waypoint of the way out');
  assert.notDeepEqual(again.from, turnedAt);
});
