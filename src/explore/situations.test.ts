import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAUGHT, MISCHIEF, SITUATIONS, type Choice, type Situation } from './situations';

const NAMES = ['Tanaka', 'Sato', 'Suzuki', 'Yamada'];
const LONGEST = 90;

const row = (id: number): Situation => {
  const found = SITUATIONS.find((s) => s.id === id);
  assert.ok(found, `row ${id}`);
  return found;
};
const choices = (s: Situation): Choice[] => [s.right, ...s.wrong];
const between = (value: number | undefined, min: number, max: number) =>
  value !== undefined && Number.isInteger(value) && value >= min && value <= max;

/** Every button and every outcome the player can read, with where it is from. */
function spoken(): [string, { label: string; reply: string }][] {
  return [
    ...SITUATIONS.flatMap((s) => choices(s).map((c, i): [string, Choice] => [`row ${s.id} choice ${i}`, c])),
    ...MISCHIEF.map((m): [string, typeof m] => [`mischief ${m.id}`, m]),
    ['caught meek', CAUGHT.meek], ['caught talkBack', CAUGHT.talkBack],
  ];
}
function texts(): string[] {
  return [...SITUATIONS.map((s) => s.line), CAUGHT.line, ...spoken().flatMap(([, c]) => [c.label, c.reply])];
}

test('there are exactly the forty situations, numbered 1 to 40', () => {
  assert.deepEqual(SITUATIONS.map((s) => s.id), Array.from({ length: 40 }, (_, i) => i + 1));
});
test('every situation says something, can be done properly and can be done badly', () => {
  for (const s of SITUATIONS) {
    assert.ok(s.line.trim().length > 0, `row ${s.id} line`);
    assert.ok(s.right, `row ${s.id} right`);
    assert.ok(s.wrong.length >= 1 && s.wrong.length <= 2, `row ${s.id} wrong`);
  }
});
test('doing it properly fills the meter by 5 to 8 and brings no stars', () => {
  for (const { id, right } of SITUATIONS) {
    assert.ok(between(right.endure, 5, 8), `row ${id} endure ${right.endure}`);
    assert.equal(right.vent, undefined, `row ${id}`);
    assert.equal(right.stars, undefined, `row ${id}`);
    assert.equal(right.effect, undefined, `row ${id}`);
  }
});
test('misbehaving empties the meter by 10 to 25 and brings one or two stars', () => {
  for (const { id, wrong } of SITUATIONS) {
    for (const choice of wrong) {
      assert.ok(between(choice.vent, 10, 25), `row ${id} vent ${choice.vent}`);
      assert.ok(between(choice.stars, 1, 2), `row ${id} stars ${choice.stars}`);
      assert.equal(choice.endure, undefined, `row ${id}`);
    }
  }
});
test('every button and every outcome has words, 90 characters at most', () => {
  for (const [where, { label, reply }] of spoken()) {
    for (const text of [label, reply]) {
      assert.ok(text.trim().length > 0, where);
      assert.ok(text.length <= LONGEST, `${where}: ${text.length} characters`);
      assert.equal(text, text.trim(), where);
      assert.equal(text, text.normalize('NFC'), where);
    }
  }
});
test('no two buttons of one card read the same', () => {
  for (const s of SITUATIONS) assert.equal(new Set(choices(s).map((c) => c.label)).size, choices(s).length, `row ${s.id}`);
  assert.notEqual(CAUGHT.meek.label, CAUGHT.talkBack.label);
});
test('each row is raised by the character the story is about', () => {
  const cast = (s: Situation) => ({ who: s.who, kind: s.kind, at: s.at, when: s.when });
  const expected: Record<number, Partial<Situation>> = {
    1: { who: 'customer', kind: 'office', at: 'till' }, 2: { who: 'customer', kind: 'worker', at: 'till' }, 3: { who: 'customer', kind: 'office', at: 'till' },
    4: { who: 'customer', kind: 'parent', at: 'shelf' }, 5: { who: 'customer', kind: 'tipsy', at: 'shelf' },
    6: { who: 'manager' }, 7: { who: 'manager', when: 'closing' }, 8: { who: 'manager', when: 'late' },
    9: { who: 'fryer' }, 10: { who: 'clerk' }, 11: { who: 'customer', kind: 'office', at: 'till' }, 12: { who: 'customer', kind: 'student', at: 'shelf' },
    13: { who: 'customer', kind: 'grandpa', at: 'till' }, 14: { who: 'customer', kind: 'granny', at: 'till' },
    15: { who: 'customer', kind: 'student', at: 'till' }, 16: { who: 'customer', kind: 'kid', at: 'till' },
    17: { who: 'customer', kind: 'parent', at: 'till' }, 18: { who: 'manager' },
    19: { who: 'customer', kind: 'office', at: 'till' }, 20: { who: 'customer', kind: 'parent', at: 'till' },
    21: { who: 'customer', kind: 'parent', at: 'till' }, 22: { who: 'manager' }, 23: { who: 'clerk' },
    24: { who: 'customer', kind: 'worker', at: 'shelf' }, 25: { who: 'customer', kind: 'granny', at: 'till' },
    26: { who: 'customer', kind: 'student', at: 'shelf' }, 27: { who: 'manager' }, 28: { who: 'clerk' },
    29: { who: 'customer', kind: 'tipsy', at: 'shelf' }, 30: { who: 'customer', kind: 'office', at: 'till' },
    31: { who: 'customer', kind: 'office', at: 'till' }, 32: { who: 'customer', kind: 'parent', at: 'shelf' },
    33: { who: 'manager' }, 34: { who: 'customer', kind: 'worker', at: 'till' }, 35: { who: 'clerk' },
    36: { who: 'customer', kind: 'grandpa', at: 'shelf' }, 37: { who: 'customer', kind: 'office', at: 'till' },
    38: { who: 'manager' }, 39: { who: 'customer', kind: 'student', at: 'shelf' }, 40: { who: 'customer', kind: 'tipsy', at: 'till' },
  };
  for (const s of SITUATIONS) {
    assert.deepEqual(cast(s), { who: undefined, kind: undefined, at: undefined, when: undefined, ...expected[s.id] }, `row ${s.id}`);
  }
});
test('rows with two ways to misbehave in the spec have two here', () => {
  const two = [1, 7, 10, 13, 15, 20, 27];
  for (const s of SITUATIONS) assert.equal(s.wrong.length, two.includes(s.id) ? 2 : 1, `row ${s.id}`);
});
test('exactly one situation is for a late arrival and one for closing time', () => {
  assert.deepEqual(SITUATIONS.filter((s) => s.when === 'late').map((s) => s.id), [8]);
  assert.deepEqual(SITUATIONS.filter((s) => s.when === 'closing').map((s) => s.id), [7]);
});
test('only saying no to overtime punches her out, and only the free-for-all scatters the queue', () => {
  const withEffect = (effect: Choice['effect']) =>
    SITUATIONS.flatMap((s) => choices(s).flatMap((c, i) => (c.effect === effect ? [`${s.id}.${i}`] : [])));
  assert.deepEqual(withEffect('punchOut'), ['7.1']);
  assert.deepEqual(withEffect('freeForAll'), ['11.1']);
  assert.equal(row(11).wrong[0].gesture, 'shout');
});
test('eating the batch of Famichiki is eaten', () => {
  assert.equal(row(9).wrong[0].gesture, 'eat');
});
test('the age-check rows are 13 to 18 and each of their choices says what is handed over', () => {
  const checked = (s: Situation) => s.id >= 13 && s.id <= 18;
  for (const s of SITUATIONS) {
    assert.equal(s.ageCheck === true, checked(s), `row ${s.id}`);
    for (const choice of choices(s)) assert.equal(choice.handsOver !== undefined, checked(s), `row ${s.id} ${choice.label}`);
  }
});
test('nothing hands alcohol or tobacco to a minor', () => {
  assert.deepEqual(SITUATIONS.filter((s) => s.minor).map((s) => s.id), [15, 16]);
  for (const s of SITUATIONS.filter((s) => s.minor)) {
    for (const choice of choices(s)) {
      assert.ok(choice.handsOver === 'tea' || choice.handsOver === 'candy' || choice.handsOver === 'nothing', `row ${s.id} ${choice.handsOver}`);
    }
  }
  assert.equal(row(15).right.handsOver, 'nothing');
  assert.equal(row(16).right.handsOver, 'nothing');
});
test('nobody has a personal name', () => {
  for (const text of texts()) for (const name of NAMES) assert.ok(!text.includes(name), `${name} in: ${text}`);
});
test('the four free mischiefs each let off steam', () => {
  const plain = MISCHIEF.map(({ id, vent, stars, gesture }) => ({ id, vent, stars, gesture }));
  assert.deepEqual(plain, [
    { id: 'snack', vent: 10, stars: 1, gesture: 'eat' },
    { id: 'nap', vent: 12, stars: 1, gesture: undefined },
    { id: 'mic', vent: 15, stars: 2, gesture: 'shout' },
    { id: 'walkout', vent: 10, stars: 1, gesture: undefined },
  ]);
  for (const m of MISCHIEF) assert.ok(m.vent > 0, m.id);
});
test('caught by the manager she can say "Dạ..." or talk back, and neither costs her anything', () => {
  assert.ok(CAUGHT.line.trim().length > 0);
  assert.equal(CAUGHT.meek.label, 'Dạ...');
  assert.equal(CAUGHT.meek.endure, 5);
  assert.equal(CAUGHT.meek.vent, undefined);
  assert.equal(CAUGHT.talkBack.label, 'Cãi lại');
  assert.equal(CAUGHT.talkBack.vent, 15);
  assert.equal(CAUGHT.talkBack.endure, undefined);
  for (const choice of [CAUGHT.meek, CAUGHT.talkBack]) {
    assert.equal(choice.stars, undefined);
    assert.equal(choice.effect, undefined);
  }
});
