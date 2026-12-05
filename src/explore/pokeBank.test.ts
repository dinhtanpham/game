import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadBank, PokeDeck, type Branch, type Line } from './pokeBank';
import { CAUGHT, SITUATIONS } from './situations';
import { seededRandom } from './surfaces';

const line = (over: Partial<Line> = {}): Line => ({ speaker: 'her', tone: 'normal', ja: 'はい。', vi: 'Vâng.', ...over });
const branch = (over: Partial<Branch> = {}): Branch => ({ lines: [line()], ...over });
const entry = (normal: Branch[] = [branch()], wild: Branch[] = [branch()]) => ({ openings: [line({ speaker: 'customer' })], normal, wild });
const raw = (situations: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
  ({ situations, caught: entry(), ping: [[line()]], voicemail: [[line({ speaker: 'manager' })]], ...extra });

test('a well-formed bank loads whole, with no problems', () => {
  const { bank, problems } = loadBank(raw({ 1: entry() }));
  assert.deepEqual(problems, []);
  assert.equal(bank.situations[1].normal.length, 1);
  assert.equal(bank.caught.wild.length, 1);
  assert.equal(bank.ping.length, 1);
});

test('bad lines and branches are dropped, each with a reason, and the rest kept', () => {
  const spoilt: Record<string, Branch> = {
    speaker: branch({ lines: [line({ speaker: 'boss' as never })] }),
    tone: branch({ lines: [line({ tone: 'sing' as never })] }),
    empty: branch({ lines: [] }),
    long: branch({ lines: [line({ ja: 'あ'.repeat(81) })] }),
    many: branch({ lines: [line(), line(), line(), line(), line()] }),
    gesture: branch({ gesture: 'dance' as never }),
    noVi: branch({ lines: [line({ vi: '' })] }),
  };
  for (const [name, bad] of Object.entries(spoilt)) {
    const { bank, problems } = loadBank(raw({ 1: entry([branch(), bad]) }));
    assert.equal(bank.situations[1].normal.length, 1, name);
    assert.equal(problems.length, 1, `${name}: ${problems}`);
  }
  assert.ok(loadBank(raw({ 99: entry() })).problems.length > 0, 'unknown situation');
  assert.ok(loadBank('nonsense').problems.length > 0);
  assert.deepEqual(loadBank('nonsense').bank.situations, {});
});

test('a branch must act out a choice of its own side, so no words can do what the rules do not allow', () => {
  const closing = SITUATIONS.find(s => s.id === 7)!;
  assert.ok(closing.wrong.some(c => c.effect === 'punchOut'));
  const ok = loadBank(raw({ 7: entry([branch()], [branch({ effect: 'punchOut' }), branch()]) }));
  assert.deepEqual(ok.problems, []);
  assert.equal(loadBank(raw({ 7: entry([branch({ effect: 'punchOut' })]) })).problems.length, 1, 'Normal cannot punch out at closing');
  assert.equal(loadBank(raw({ 1: entry([branch()], [branch({ effect: 'freeForAll' })]) })).problems.length, 1);
  for (const minor of SITUATIONS.filter(s => s.minor)) {
    for (const handsOver of ['alcohol', 'tobacco'] as const) {
      const { problems } = loadBank(raw({ [minor.id]: entry([branch({ handsOver })], [branch({ handsOver })]) }));
      assert.equal(problems.length, 2, `${minor.id} ${handsOver}`);
    }
  }
  assert.equal(loadBank(raw({}, { caught: entry([branch({ effect: 'punchOut' })]) })).problems.length, 1);
});

test('the deck draws a branch with the choice it acts out, and not one of the last three again while others are left', () => {
  const wild = [0, 1, 2, 3, 4].map(i => branch({ lines: [line({ ja: `${i}` })] }));
  const { bank } = loadBank(raw({ 1: entry([branch()], wild) }));
  const deck = new PokeDeck(bank, seededRandom(3)), seen: string[] = [];
  for (let i = 0; i < 40; i++) {
    const { branch: drawn, choice } = deck.branch(1, 'wild');
    assert.ok(SITUATIONS[0].wrong.includes(choice));
    seen.push(drawn.lines[0].ja);
  }
  for (let i = 3; i < seen.length; i++) assert.ok(!seen.slice(i - 3, i).includes(seen[i]), `repeat at ${i}: ${seen.slice(i - 3, i + 1)}`);
  assert.equal(new Set(seen).size, 5);
});

test('with nothing in the bank the deck still answers, in Vietnamese from the situation itself', () => {
  const deck = new PokeDeck(loadBank({}).bank, seededRandom(1));
  const { branch: drawn, choice } = deck.branch(1, 'normal');
  assert.equal(choice, SITUATIONS[0].right);
  assert.equal(drawn.lines[0].vi, SITUATIONS[0].right.reply);
  assert.equal(drawn.lines[0].ja, '');
  assert.equal(deck.opening(1).vi, SITUATIONS[0].line);
  assert.equal(deck.caught('wild').choice, CAUGHT.talkBack);
  assert.ok(deck.said('ping').length >= 1);
});

test('the bank Poke keeps loads with no problems and has enough of everything', async () => {
  const raw = (await import('./pokeLines.json', { with: { type: 'json' } })).default;
  const { bank, problems } = loadBank(raw);
  assert.deepEqual(problems, []);
  for (const s of SITUATIONS) {
    const lines = bank.situations[s.id];
    assert.ok(lines, `situation ${s.id}`);
    assert.ok(lines.openings.length >= 2, `${s.id} openings`);
    assert.ok(lines.normal.length >= 5 && lines.wild.length >= 5, `${s.id} branches: ${lines.normal.length} normal, ${lines.wild.length} wild`);
    for (const choice of s.wrong) assert.ok(lines.wild.some(b => (b.effect ?? null) === (choice.effect ?? null) && (b.handsOver ?? null) === (choice.handsOver ?? null)), `${s.id}: no branch acts out "${choice.label}"`);
  }
  assert.ok(bank.caught.openings.length >= 3 && bank.caught.normal.length >= 3 && bank.caught.wild.length >= 3);
  assert.ok(bank.ping.length >= 3 && bank.voicemail.length >= 3);
});

test('a branch can name which choice of its side it acts out, and then that very choice applies', () => {
  const two = SITUATIONS.find(s => s.id === 1)!;
  assert.equal(two.wrong.length, 2);
  const { bank, problems } = loadBank(raw({ 1: entry([branch()], [branch({ choice: 1 }), branch({ choice: 1 })]) }));
  assert.deepEqual(problems, []);
  const deck = new PokeDeck(bank, seededRandom(5));
  for (let i = 0; i < 10; i++) assert.equal(deck.branch(1, 'wild').choice, two.wrong[1]);
  assert.equal(loadBank(raw({ 1: entry([branch()], [branch({ choice: 2 })]) })).problems.length, 1, 'no third way');
  assert.equal(loadBank(raw({ 1: entry([branch({ choice: 1 })]) })).problems.length, 1, 'Normal has one way');
  assert.equal(loadBank(raw({ 7: entry([branch()], [branch({ choice: 1, effect: 'punchOut' })]) })).problems.length, 1, 'the earphones do not punch out');
  assert.deepEqual(loadBank(raw({ 7: entry([branch()], [branch({ choice: 0, effect: 'punchOut' })]) })).problems, []);
});

test('the street and the police have lines enough in the bank Poke keeps', async () => {
  const { STREET_SITUATIONS } = await import('./streetSituations');
  const raw = (await import('./pokeLines.json', { with: { type: 'json' } })).default;
  const { bank, problems } = loadBank(raw);
  assert.deepEqual(problems, []);
  for (const s of STREET_SITUATIONS) {
    const lines = bank.street[s.id];
    assert.ok(lines && lines.openings.length >= 2 && lines.normal.length >= 4 && lines.wild.length >= 4, `street ${s.id}`);
  }
  assert.ok(bank.policeCaught.openings.length >= 3 && bank.policeCaught.normal.length >= 3 && bank.policeCaught.wild.length >= 3);
});

test('the neighbours have a dozen whispered talks, each line said by one of the three', async () => {
  const raw = (await import('./pokeLines.json', { with: { type: 'json' } })).default;
  const { bank } = loadBank(raw);
  assert.ok(bank.gossip.length >= 12);
  for (const talk of bank.gossip) assert.ok(talk.every(l => l.speaker === 'passerby' && ['obachan', 'neighbour', 'parent'].includes(l.kind!)));
});
