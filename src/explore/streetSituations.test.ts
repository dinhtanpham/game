import assert from 'node:assert/strict';
import { test } from 'node:test';
import { POLICE_CAUGHT, STREET_SITUATIONS } from './streetSituations';

const between = (v: number | undefined, min: number, max: number) => v !== undefined && Number.isInteger(v) && v >= min && v <= max;

test('the street situations are numbered from 101, and the police stop her only about her bicycle or with a question', () => {
  assert.deepEqual(STREET_SITUATIONS.map(s => s.id), Array.from({ length: STREET_SITUATIONS.length }, (_, i) => 101 + i));
  assert.ok(STREET_SITUATIONS.length >= 12);
  assert.ok(STREET_SITUATIONS.some(s => s.who === 'police' && !s.riding));
  for (const s of STREET_SITUATIONS.filter(s => s.riding)) assert.equal(s.who, 'police', `${s.id}`);
  assert.ok(STREET_SITUATIONS.filter(s => s.who === 'passerby').length >= 8);
});

test('every street situation can be done properly and badly, within the meter and the stars of the rest of the game', () => {
  for (const s of STREET_SITUATIONS) {
    assert.ok(between(s.right.endure, 5, 8) && !s.right.vent && !s.right.stars && !s.right.effect, `${s.id} right`);
    assert.ok(s.wrong.length >= 1);
    for (const w of s.wrong) assert.ok(between(w.vent, 10, 25) && between(w.stars, 1, 2) && !w.effect && !w.handsOver, `${s.id} wrong`);
    for (const c of [s.right, ...s.wrong]) assert.ok(c.label.length <= 90 && c.reply.length <= 90 && c.label.trim() && c.reply.trim(), `${s.id} ${c.label}`);
  }
});

test('being caught by the police is told and never fined', () => {
  assert.equal(POLICE_CAUGHT.meek.endure, 5);
  assert.equal(POLICE_CAUGHT.talkBack.vent, 15);
  assert.equal(POLICE_CAUGHT.talkBack.gesture, 'flee');
});
