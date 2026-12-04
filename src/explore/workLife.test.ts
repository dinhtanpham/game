import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Point } from '../engine/worldCoords';
import { FAMILYMART_FURUKAWA } from './familyMartLayout';
import type { WalletState } from './interiors';
import { loadSave, writeSave, type Save, type Store } from './saveGame';
import { SHIFT } from './shift';
import type { Raised } from './shiftDirector';
import { CAUGHT, MISCHIEF, SITUATIONS, type Mischief } from './situations';
import { StoreCrowd, type CrowdEvent } from './storeCrowd';
import { StoreNav } from './storeNav';
import { StoreStaff } from './storeStaff';
import { seededRandom } from './surfaces';
import { loadBank } from './pokeBank';
import { LABELS, POKE_BANK, WorkLife, type LifeEvent, type SpotId, type WorkStore } from './workLife';

const L = FAMILYMART_FURUKAWA, NAV = new StoreNav(L);
const CLOCK: Point = { x: L.timeClock.x, z: L.timeClock.z }, FLOOR: Point = { x: -1.2, z: 2.6 }, STREET: Point = { x: 40, z: 40 };
const TILL: Point = { x: L.registers[1].staff.x, z: L.registers[1].staff.z };
const PING = 'Tới ca rồi! Ca 09:00–15:00 ở FamilyMart.';
const CALL: LifeEvent = { type: 'phone', text: PING, route: true, lines: [{ speaker: 'manager', tone: 'normal', ja: '', vi: PING }] };
/** No lines of Poke's: every card then tells the situation's own Vietnamese words, which these tests check. */
const PLAIN = loadBank({}).bank;
/** What a choice says when there are no lines of Poke's: its reply, as her one line. */
const said = (reply: string): LifeEvent => ({ type: 'speech', lines: [{ speaker: 'her', tone: 'normal', ja: '', vi: reply }] });
const NAMES = { customer: 'khách', manager: 'quản lý', clerk: 'đồng nghiệp', fryer: 'nồi chiên' };
const ANYTIME = SITUATIONS.filter(row => !row.when);

type Card = Extract<LifeEvent, { type: 'choice' }>;
type Slip = Extract<LifeEvent, { type: 'slip' }>;

/** Her life with its wallet: `store` is the store she is in, `at` where she stands, `told` everything her life has said, `visits` what the customers did. */
type Day = { life: WorkLife; wallet: WalletState; store: WorkStore | null; at: Point; told: LifeEvent[]; visits: CrowdEvent[] };

function day(save: Save | null = null, seed = 7, bank = PLAIN): Day {
  const wallet: WalletState = { yen: 5000, items: {} };
  return { life: new WorkLife(wallet, save, seededRandom(seed), bank), wallet, store: null, at: STREET, told: [], visits: [] };
}

/** A save in the middle of day 1, at `minute`, punched in at 08:50. */
function working(minute: number): Save {
  return {
    v: 1, clock: { day: 1, minute }, shift: { day: 1, phase: 'working', pinged: true, inAt: 530, late: false },
    mood: { value: 60, lightDays: 0, lightToday: false }, yen: 5000, items: {},
  };
}

/** She walks into the store, built anew with four customers at the shelves, and stands at `at`. */
function enter(d: Day, at: Point = FLOOR, seed = 11): WorkStore {
  const crowd = new StoreCrowd(L, NAV, seededRandom(seed)), staff = new StoreStaff(L, NAV, seededRandom(seed + 1));
  crowd.seed(4);
  d.store = { layout: L, crowd, staff };
  d.at = at;
  d.life.enterStore(d.store);
  return d.store;
}

function leave(d: Day): LifeEvent[] {
  const events = d.life.leaveStore();
  d.store = null;
  d.at = STREET;
  d.told.push(...events);
  return events;
}

/** One step of `dt` seconds: the store first, as the game does, then her life. */
function step(d: Day, dt = 1): LifeEvent[] {
  if (d.store) {
    const { crowd, staff } = d.store;
    staff.update(dt, crowd.customers.filter(c => c.state === 'queueing' || c.state === 'paying').length);
    d.visits.push(...crowd.update(dt, d.at, r => staff.staffed(r)));
  }
  const events = d.life.update(dt, d.at, false);
  d.told.push(...events);
  return events;
}

/** Steps of one second, for `seconds` or until `done` is true of a step; gives everything told. */
function run(d: Day, seconds: number, done: (events: LifeEvent[]) => boolean = () => false): LifeEvent[] {
  const all: LifeEvent[] = [];
  for (let i = 0; i < seconds; i++) {
    const events = step(d);
    all.push(...events);
    if (done(events)) break;
  }
  return all;
}

/** Steps of one second until the clock of the same day shows `minute`. */
function until(d: Day, minute: number): LifeEvent[] {
  const all: LifeEvent[] = [], today = d.life.clock.day;
  while (d.life.clock.day === today && d.life.clock.minute < minute) all.push(...step(d));
  return all;
}

/** From 08:00 she walks in at 08:45 and punches in at `minute`, then stands at `at`. */
function punchedIn(d: Day, minute = 530, at: Point = FLOOR, seed = 11): void {
  until(d, 525);
  enter(d, CLOCK, seed);
  until(d, minute);
  assert.deepEqual(d.life.interact(CLOCK, 'clock')?.map(e => e.type), ['toast']);
  assert.equal(d.life.shift.phase, 'working');
  d.at = at;
}

/** Runs until a situation is waiting for her, and gives it. */
function nextRaised(d: Day, within = 120): Raised {
  const told = run(d, within, () => d.life.raised !== null), raised = d.life.raised;
  assert.ok(raised, `nothing was raised within ${within} s`);
  const { title } = card(d, raised);
  assert.deepEqual(told.filter(e => e.type === 'toast').at(-1), { type: 'toast', text: `${title} đang gọi kìa!` });
  return raised;
}

/** She goes to the situation and presses F: the card she gets. */
function card(d: Day, raised: Raised): Card {
  d.at = { ...raised.at };
  const events = d.life.interact(d.at, null);
  assert.deepEqual(events?.map(e => e.type), ['choice']);
  return events![0] as Card;
}

function pick(d: Day, shown: Card, index: number): LifeEvent[] {
  const events = shown.pick(index);
  d.told.push(...events);
  return events;
}

const isCard = (e: LifeEvent): e is Card => e.type === 'choice';
const slips = (events: LifeEvent[]) => events.filter((e): e is Slip => e.type === 'slip');
const count = (events: LifeEvent[], type: LifeEvent['type']) => events.filter(e => e.type === type).length;
const mischief = (id: Mischief['id']) => MISCHIEF.find(m => m.id === id)!;
const state = (d: Day) => ({ ...d.life.save(), stars: d.life.wanted.stars });

function memory(): Store {
  const map = new Map<string, string>();
  return { getItem: key => map.get(key) ?? null, setItem: (key, value) => { map.set(key, value); }, removeItem: key => { map.delete(key); } };
}

test('a whole day: the call, punching in, a wrong choice, being caught, the payslip and the next morning', () => {
  const d = day(), { life, wallet } = d;
  assert.deepEqual(life.clock.state(), { day: 1, minute: 480 });
  assert.deepEqual(until(d, SHIFT.ping - 1), []);
  assert.deepEqual(step(d), [CALL]);
  assert.deepEqual(until(d, 525), []);
  enter(d, CLOCK);
  assert.deepEqual(until(d, 530), []);
  assert.equal(life.raised, null);
  assert.equal(life.prompt(CLOCK, 'clock'), 'Bấm thẻ vào ca');
  assert.deepEqual(life.interact(CLOCK, 'clock')?.map(e => e.type), ['toast']);
  assert.equal(life.shift.phase, 'working');
  assert.equal(life.shift.late, false);

  d.at = FLOOR;
  const raised = nextRaised(d), { situation } = raised;
  assert.equal(situation.when, undefined);
  assert.equal(life.prompt({ ...raised.at }, null), `Nói chuyện với ${NAMES[situation.who]}`);
  assert.equal(life.prompt({ x: raised.at.x, z: raised.at.z + 1.7 }, 'exit'), `Nói chuyện với ${NAMES[situation.who]}`);
  assert.equal(life.prompt({ x: raised.at.x + 3, z: raised.at.z }, null), null);
  assert.equal(life.interact({ x: raised.at.x + 3, z: raised.at.z }, null), null);
  const asked = card(d, raised);
  assert.equal(asked.line, situation.line);
  assert.deepEqual(asked.labels, LABELS);
  assert.equal(life.raised, raised);
  assert.deepEqual([life.mood.value, life.wanted.stars], [60, 0]);

  const done = pick(d, asked, 1), wrong = situation.wrong.find(c => life.mood.value === 60 - c.vent!)!;
  assert.ok(wrong, `the meter is at ${life.mood.value}, which no wrong choice gives`);
  assert.equal(life.wanted.stars, wrong.stars);
  assert.deepEqual(done.filter(e => e.type === 'speech'), [said(wrong.reply)]);
  assert.equal(count(done, 'gesture'), wrong.gesture ? 1 : 0);
  assert.equal(life.raised, null);
  assert.equal(life.prompt(d.at, null), null);
  const after = state(d);
  for (const index of [1, 0, 1]) assert.deepEqual(asked.pick(index), []);
  assert.deepEqual(state(d), after);

  life.wanted.set(3);
  d.at = FLOOR;
  const cards = run(d, 60, events => events.some(isCard)).filter(isCard);
  assert.equal(cards.length, 1);
  const [cornered] = cards;
  assert.equal(cornered.line, CAUGHT.line);
  assert.deepEqual(cornered.labels, LABELS);
  assert.ok(life.wanted.stars >= 3, `${life.wanted.stars} stars when he caught her`);
  const fedUp = life.mood.value;
  const fled = pick(d, cornered, 1);
  assert.equal(life.wanted.stars, 2);
  assert.equal(life.mood.value, fedUp - 15);
  assert.deepEqual(fled.slice(0, 2), [{ type: 'gesture', gesture: 'flee' }, said(CAUGHT.talkBack.reply)]);
  assert.deepEqual(cornered.pick(0), []);
  assert.equal(life.wanted.stars, 2);

  d.at = TILL;
  until(d, SHIFT.end);
  assert.deepEqual(slips(d.told), [{ type: 'slip', slip: { day: 1, minutes: 370, pay: 7400, late: false, leftEarly: false }, lightDays: life.mood.lightDays }]);
  assert.equal(wallet.yen, 5000 + 7400);
  assert.equal(life.shift.phase, 'done');
  assert.equal(life.raised, null);
  assert.equal(count(until(d, 960), 'slip'), 0);

  assert.deepEqual(leave(d), []);
  assert.deepEqual(life.sleep().map(e => e.type), ['toast']);
  assert.deepEqual(life.update(0, STREET, false), []);
  assert.deepEqual([life.clock.day, life.clock.label(), life.mood.value, life.wanted.stars], [2, '08:00', 60, 0]);
  assert.equal(life.shift.phase, 'before');
  assert.deepEqual(until(d, SHIFT.ping), [CALL]);
  assert.equal(wallet.yen, 5000 + 7400);
});

test('doing nothing for a whole day is no trouble: one call, one voicemail, and the next morning as usual', () => {
  const d = day(), { life, wallet } = d;
  assert.deepEqual(until(d, SHIFT.end - 1), [CALL]);
  assert.equal(life.mood.value, 60);
  const [voicemail, ...more] = step(d);
  assert.ok(voicemail.type === 'phone' && !voicemail.route && voicemail.text.includes('Quản lý (店長)'), JSON.stringify(voicemail));
  assert.deepEqual(more, []);
  assert.equal(life.mood.value, 45);
  assert.equal(life.prompt(CLOCK, 'clock'), null);
  assert.deepEqual(until(d, 1440), []);
  assert.deepEqual([life.clock.day, life.clock.label(), life.mood.value], [2, '00:00', 60]);
  assert.deepEqual(until(d, SHIFT.ping - 1), []);
  assert.deepEqual(step(d), [CALL]);
  assert.equal(life.shift.phase, 'before');
  assert.equal(life.shift.canPunchIn(life.clock), true);
  assert.deepEqual(wallet, { yen: 5000, items: {} });
  assert.equal(life.wanted.stars, 0);
  assert.equal(count(d.told, 'slip') + count(d.told, 'light') + count(d.told, 'choice'), 0);
});

test('sleeping through a shift she never started is one voicemail, and she wakes at 60', () => {
  const d = day(), { life } = d;
  until(d, 600);
  life.sleep();
  const told = step(d);
  assert.deepEqual(told.map(e => e.type), ['phone']);
  assert.ok(told[0].type === 'phone' && !told[0].route);
  assert.deepEqual([life.clock.day, life.mood.value, life.shift.phase], [2, 60, 'before']);
  assert.deepEqual(until(d, SHIFT.ping), [CALL]);
});

test('three days of always misbehaving never cost her a yen, every shift pays in full, and each day is light once', () => {
  const d = day(null, 21), { life, wallet } = d, rows: number[] = [], lights: number[] = [];
  let answered = 0, cornered = 0;
  for (let n = 1; n <= 3; n++) {
    punchedIn(d, 530, TILL, 30 + n);
    let yen = wallet.yen;
    const before = count(d.told, 'light');
    while (life.clock.minute < 960) {
      for (const e of step(d)) {
        if (!isCard(e)) continue;
        assert.equal(e.line, CAUGHT.line);
        pick(d, e, 1);
        cornered++;
      }
      const raised = life.raised;
      if (raised) {
        rows.push(raised.situation.id);
        pick(d, card(d, raised), 1);
        answered++;
        assert.equal(life.raised, null);
      }
      assert.ok(wallet.yen >= yen, `the wallet went from ¥${yen} to ¥${wallet.yen} on day ${n} at ${life.clock.label()}`);
      yen = wallet.yen;
    }
    lights.push(count(d.told, 'light') - before);
    assert.equal(life.mood.value, 0);
    leave(d);
    life.sleep();
  }
  assert.deepEqual(slips(d.told).map(e => [e.slip.day, e.slip.minutes, e.slip.pay, e.lightDays]), [[1, 370, 7400, 1], [2, 370, 7400, 2], [3, 370, 7400, 3]]);
  assert.equal(wallet.yen, 5000 + 3 * 7400);
  assert.deepEqual(wallet.items, {});
  assert.deepEqual(lights, [1, 1, 1]);
  assert.equal(life.mood.lightDays, 3);
  assert.ok(answered >= 20 && cornered >= 1, `${answered} situations answered, caught ${cornered} times`);
  const once = rows.filter(id => !SITUATIONS[id - 1].when).slice(0, ANYTIME.length);
  assert.ok(once.length >= 25, `only ${once.length} rows in three days`);
  assert.equal(new Set(once).size, once.length, `a row came twice among ${once}`);
});

test('walking out on the manager at closing time pays the shift in full, once', () => {
  const walkingOut = loadBank({ situations: { 7: { wild: [{ lines: [{ speaker: 'her', tone: 'shout', ja: '無理です！', vi: 'Không ạ!' }], effect: 'punchOut' }] } } }).bank;
  const d = day(working(868), 7, walkingOut), { life, wallet } = d;
  enter(d);
  const raised = nextRaised(d, 30), { situation } = raised, walkOut = situation.wrong[0];
  assert.equal(situation.when, 'closing');
  assert.equal(walkOut.effect, 'punchOut');
  assert.ok(life.clock.minute < SHIFT.end - 10);
  const done = pick(d, card(d, raised), 1);
  assert.deepEqual(slips(done), [{ type: 'slip', slip: { day: 1, minutes: 370, pay: 7400, late: false, leftEarly: true }, lightDays: 0 }]);
  assert.deepEqual(done.filter(e => e.type === 'speech'), [{ type: 'speech', lines: [{ speaker: 'her', tone: 'shout', ja: '無理です！', vi: 'Không ạ!' }] }]);
  assert.equal(wallet.yen, 5000 + 7400);
  assert.deepEqual([life.shift.phase, life.mood.value, life.wanted.stars], ['done', 35, 2]);
  assert.equal(life.raised, null);
  assert.equal(life.prompt(CLOCK, 'clock'), null);
  assert.equal(life.interact(CLOCK, 'clock'), null);
  until(d, 960);
  assert.deepEqual(leave(d), []);
  assert.equal(count(d.told, 'slip'), 1);
  assert.equal(count(d.told, 'phone'), 0);
  assert.equal(wallet.yen, 5000 + 7400);
});

test('a card still open when the shift ends at 15:00 does nothing more: there is no second payslip', () => {
  const d = day(working(868)), { life, wallet } = d;
  enter(d);
  const raised = nextRaised(d, 30), asked = card(d, raised);
  assert.equal(raised.situation.when, 'closing');
  until(d, SHIFT.end);
  assert.deepEqual(slips(d.told).map(e => e.slip), [{ day: 1, minutes: 370, pay: 7400, late: false, leftEarly: false }]);
  assert.equal(life.raised, null);
  const after = state(d);
  for (const index of [1, 2, 0]) assert.deepEqual(asked.pick(index), []);
  assert.deepEqual(state(d), after);
  assert.equal(wallet.yen, 5000 + 7400);
  assert.equal(count(until(d, 960), 'slip'), 0);
});

test('announcing that everything is free sends the queue back to the shelves, the customer at the till too', () => {
  const free = SITUATIONS.find(row => row.wrong.some(c => c.effect === 'freeForAll'))!;
  const d = day({ ...working(600), used: ANYTIME.filter(row => row !== free).map(row => row.id) });
  enter(d, TILL);
  const raised = nextRaised(d, 300), { crowd } = d.store!;
  assert.equal(raised.situation, free);
  const waiting = crowd.customers.filter(c => c.state === 'queueing' || c.state === 'paying'), asker = waiting.find(c => c.id === raised.customer);
  assert.ok(asker, 'the customer who asked is at the till');
  d.visits.length = 0;
  const done = pick(d, card(d, raised), 1);
  assert.deepEqual(done.map(e => e.type), ['gesture', 'speech']);
  d.at = TILL;
  step(d);
  assert.deepEqual(waiting.map(c => c.state), waiting.map(() => 'browsing'));
  assert.deepEqual(d.visits.filter(e => e.type === 'paid'), []);
  assert.equal(d.life.raised, null);
});

test('the time clock takes her card from 08:30, and lets her out early paid to the minute', () => {
  const d = day(), { life, wallet } = d;
  enter(d, CLOCK);
  until(d, SHIFT.ping - 1);
  assert.equal(life.prompt(CLOCK, 'clock'), null);
  assert.equal(life.interact(CLOCK, 'clock'), null);
  assert.equal(life.shift.phase, 'before');
  until(d, SHIFT.start);
  assert.equal(life.prompt(CLOCK, 'clock'), 'Bấm thẻ vào ca');
  life.interact(CLOCK, 'clock');
  assert.equal(life.shift.late, false);

  assert.equal(life.prompt(CLOCK, 'clock'), null);
  assert.equal(life.interact(CLOCK, 'clock'), null);
  assert.equal(life.shift.phase, 'working');
  until(d, SHIFT.start + 2);
  assert.equal(life.prompt(CLOCK, 'clock'), 'Bấm thẻ về sớm');

  until(d, 660);
  assert.deepEqual(life.interact(CLOCK, 'clock'), [{ type: 'slip', slip: { day: 1, minutes: 120, pay: 2400, late: false, leftEarly: true }, lightDays: 0 }]);
  assert.equal(wallet.yen, 5000 + 2400);
  assert.equal(life.shift.phase, 'done');
  assert.equal(life.raised, null);
  assert.equal(life.prompt(CLOCK, 'clock'), null);
  assert.equal(life.interact(CLOCK, 'clock'), null);
  assert.equal(count(until(d, 1000), 'slip') + count(d.told, 'phone'), 1);
  assert.equal(wallet.yen, 5000 + 2400);
});

test('after a late punch-in the manager speaks of it first, and the payslip says so', () => {
  const d = day(), { life, wallet } = d;
  punchedIn(d, 570);
  assert.equal(life.shift.late, true);
  const raised = nextRaised(d, 30);
  assert.equal(raised.situation.when, 'late');
  assert.equal(life.prompt({ ...raised.at }, null), 'Nói chuyện với quản lý');
  assert.equal(card(d, raised).title, 'Quản lý (店長)');
  pick(d, card(d, raised), 0);
  assert.equal(life.mood.value, 60 + raised.situation.right.endure!);
  assert.equal(life.wanted.stars, 0);
  const seen: number[] = [];
  for (let i = 0; i < 6; i++) {
    if (i === 3) {
      leave(d);
      run(d, 20);
      enter(d, FLOOR, 51);
    }
    const next = nextRaised(d);
    assert.equal(next.situation.when, undefined);
    assert.ok(!seen.includes(next.situation.id), `situation ${next.situation.id} came again after ${seen}`);
    seen.push(next.situation.id);
    pick(d, card(d, next), 0);
  }
  until(d, SHIFT.end);
  assert.deepEqual(slips(d.told).map(e => e.slip), [{ day: 1, minutes: 330, pay: 6600, late: true, leftEarly: false }]);
  assert.equal(wallet.yen, 5000 + 6600);
});

test('a situation left alone is ignored after 40 s: the meter drops by 5 and she gets a star', () => {
  const d = day(), { life } = d;
  punchedIn(d);
  const raised = nextRaised(d);
  d.at = FLOOR;
  const told = run(d, 45, () => life.raised === null);
  assert.equal(life.raised, null);
  assert.deepEqual(told.map(e => e.type), ['toast']);
  assert.ok(told[0].type === 'toast' && told[0].text.includes(NAMES[raised.situation.who]));
  assert.deepEqual([life.mood.value, life.wanted.stars], [55, 1]);
});

test('the snack shelf, the crates and the microphone are hers only while she works', () => {
  const d = day(), { life, wallet } = d, spots: SpotId[] = ['snack', 'nap', 'mic'];
  enter(d);
  until(d, 520);
  for (const spot of spots) {
    assert.equal(life.prompt(FLOOR, spot), null);
    assert.equal(life.interact(FLOOR, spot), null);
  }
  for (const spot of ['exit', 'shop', null] as const) {
    assert.equal(life.prompt(FLOOR, spot), null);
    assert.equal(life.interact(FLOOR, spot), null);
  }
  assert.equal(life.prompt(FLOOR, 'rest'), null);
  punchedIn(d);
  for (const spot of spots) {
    const m = mischief(spot as Mischief['id']), meter = life.mood.value, stars = life.wanted.stars, minute = life.clock.minute;
    assert.equal(life.prompt(FLOOR, spot), m.label);
    const told = life.interact(FLOOR, spot)!;
    assert.deepEqual(told.filter(e => e.type === 'toast'), [{ type: 'toast', text: m.reply }]);
    assert.deepEqual(told.filter(e => e.type === 'gesture'), m.gesture ? [{ type: 'gesture', gesture: m.gesture }] : []);
    assert.equal(life.mood.value, meter - m.vent);
    assert.equal(life.wanted.stars, Math.min(5, stars + m.stars));
    assert.equal(life.clock.minute, minute + (spot === 'nap' ? 30 : 0));
  }
  assert.deepEqual(wallet, { yen: 5000, items: { onigiri: 1 } });
  life.interact(FLOOR, 'snack');
  assert.deepEqual(wallet, { yen: 5000, items: { onigiri: 2 } });
  assert.notEqual(loadSave(saved(d)), null);

  until(d, SHIFT.end);
  for (const spot of spots) {
    assert.equal(life.prompt(FLOOR, spot), null);
    assert.equal(life.interact(FLOOR, spot), null);
  }
  assert.deepEqual(wallet, { yen: 5000 + 7400, items: { onigiri: 2 } });
});

test('the meter reaching 0 is told as light once a day, however much more she gets up to', () => {
  const d = day(), { life } = d;
  punchedIn(d);
  const told: LifeEvent[] = [];
  for (let i = 0; i < 4; i++) told.push(...life.interact(FLOOR, 'mic')!);
  assert.equal(life.mood.value, 0);
  assert.equal(told.at(-1)?.type, 'light');
  assert.equal(count(told, 'light'), 1);
  for (let i = 0; i < 4; i++) assert.equal(count(life.interact(FLOOR, 'mic')!, 'light'), 0);
  assert.equal(life.mood.lightDays, 1);

  leave(d);
  life.sleep();
  punchedIn(d);
  assert.equal(life.mood.value, 60);
  const again: LifeEvent[] = [];
  for (let i = 0; i < 6; i++) again.push(...life.interact(FLOOR, 'mic')!);
  assert.equal(count(again, 'light'), 1);
  assert.equal(life.mood.lightDays, 2);
});

test('"Xả hết!" does nothing below 100, and at 100 drops the meter to 40 and stops the store for two seconds', () => {
  const d = day(), { life } = d;
  punchedIn(d);
  run(d, 20);
  const before = state(d);
  assert.deepEqual(life.burst(), []);
  assert.deepEqual(state(d), before);

  const { crowd, staff } = d.store!;
  d.at = TILL;
  life.wanted.set(2);
  run(d, 2);
  assert.ok(staff.manager.speed > 0, 'the manager is on his way to her');
  life.mood.endure(100);
  assert.equal(life.mood.value, 100);
  const told = life.burst();
  assert.deepEqual(told.map(e => e.type), ['gesture', 'toast']);
  assert.deepEqual(told[0], { type: 'gesture', gesture: 'shout' });
  assert.equal(life.mood.value, 40);
  const where = () => JSON.stringify([crowd.customers.map(c => [c.id, c.x, c.z]), [staff.clerk, staff.manager].map(m => [m.x, m.z])]);
  const stood = where();
  for (let i = 0; i < 19; i++) step(d, 0.1);
  assert.equal(where(), stood);
  run(d, 10);
  assert.notEqual(where(), stood);
  assert.deepEqual(life.burst(), []);
  assert.equal(life.mood.value, 40);

  leave(d);
  life.mood.endure(100);
  assert.deepEqual(life.burst().map(e => e.type), ['gesture', 'toast']);
  assert.equal(life.mood.value, 40);
});

test('leaving the store lets a held customer go and leaves nothing raised; walking out on shift is mischief once', () => {
  const d = day(), { life } = d;
  punchedIn(d);
  let raised = nextRaised(d);
  for (let i = 0; i < 20 && raised.customer === undefined; i++) {
    pick(d, card(d, raised), 0);
    raised = nextRaised(d);
  }
  const { crowd, staff } = d.store!, held = raised.customer, walkout = mischief('walkout');
  assert.ok(held !== undefined, 'no customer raised anything');
  life.wanted.set(2);
  const meter = life.mood.value;
  run(d, 5);
  assert.equal(life.raised, raised);

  const told = leave(d);
  assert.deepEqual(told, [{ type: 'toast', text: walkout.reply }]);
  assert.equal(life.mood.value, meter - walkout.vent);
  assert.equal(life.wanted.stars, 3);
  assert.equal(life.raised, null);
  assert.equal(life.prompt(raised.at, null), null);
  assert.equal(life.interact(raised.at, null), null);
  d.visits.length = 0;
  for (let t = 0; t < 180; t += 0.1) {
    staff.update(0.1, 0);
    d.visits.push(...crowd.update(0.1, null, () => true));
    assert.notEqual(staff.manager.state, 'chasing');
    assert.notEqual(staff.manager.state, 'scolding');
  }
  assert.ok(d.visits.some(e => e.type === 'left' && e.customer.id === held), `customer ${held} is still in the store`);

  run(d, 30);
  enter(d, FLOOR, 51);
  assert.equal(life.raised, null);
  assert.deepEqual(leave(d), []);
  assert.equal(life.raised, null);
  assert.deepEqual(leave(d), []);
});

test('after she walks back in, the situations come from the people of the store as it is rebuilt', () => {
  const d = day(working(600)), { life } = d;
  enter(d, FLOOR, 51);
  for (let i = 0; i < 2; i++) {
    const next = nextRaised(d, 300), { who } = next.situation, rebuilt = d.store!;
    const by = who === 'fryer' ? TILL : who === 'customer' ? rebuilt.crowd.customers.find(c => c.id === next.customer) : rebuilt.staff[who];
    assert.deepEqual(next.at, { x: by?.x, z: by?.z }, `situation ${next.situation.id} is not with the ${who} of the store she is in`);
    pick(d, card(d, next), 0);
    leave(d);
    run(d, 5);
    enter(d, FLOOR, 61 + i);
  }
  leave(d);
  assert.equal(life.raised, null);
});

test('walking out is mischief once a shift and again the next day, and the shift is still paid in full', () => {
  const d = day(), { life, wallet } = d, walkout = [{ type: 'toast', text: mischief('walkout').reply }];
  punchedIn(d);
  assert.deepEqual(leave(d), walkout);
  enter(d, FLOOR, 51);
  assert.deepEqual(leave(d), []);
  assert.deepEqual([life.mood.value, life.wanted.stars], [50, 1]);
  until(d, SHIFT.end);
  assert.deepEqual(slips(d.told).map(e => e.slip), [{ day: 1, minutes: 370, pay: 7400, late: false, leftEarly: false }]);
  assert.equal(wallet.yen, 5000 + 7400);
  enter(d, FLOOR, 52);
  assert.deepEqual(leave(d), []);
  life.sleep();
  punchedIn(d, 530, FLOOR, 53);
  assert.deepEqual(leave(d), walkout);
});

test('when the shift ends with a customer waiting for her, the customer is let go', () => {
  const d = day(working(861)), { life } = d;
  enter(d);
  const raised = nextRaised(d, 10), held = raised.customer, { crowd } = d.store!;
  assert.ok(held !== undefined, `situation ${raised.situation.id} is not a customer's`);
  d.at = FLOOR;
  until(d, SHIFT.end);
  assert.equal(count(d.told, 'slip'), 1);
  assert.equal(life.raised, null);
  assert.deepEqual([life.mood.value, life.wanted.stars], [60, 0]);
  d.visits.length = 0;
  for (let t = 0; t < 180; t += 0.1) d.visits.push(...crowd.update(0.1, null, () => true));
  assert.ok(d.visits.some(e => e.type === 'left' && e.customer.id === held), `customer ${held} is still in the store`);
});

test('a card of the manager who caught her in the store goes dead when she leaves', () => {
  const d = day(), { life } = d;
  enter(d);
  life.wanted.set(3);
  const [cornered] = run(d, 60, events => events.some(isCard)).filter(isCard);
  leave(d);
  const after = state(d);
  assert.deepEqual(cornered.pick(0), []);
  assert.deepEqual(state(d), after);
  assert.equal(life.wanted.stars, 3);
});

test('with one or two stars the manager comes to scold her and the stars still fade; from three he catches her', () => {
  const d = day(), { life } = d;
  enter(d);
  until(d, 500);
  life.wanted.set(2);
  const states = new Set<string>();
  const told = run(d, 30, () => { states.add(d.store!.staff.manager.state); return false; });
  assert.ok(states.has('scolding') && !states.has('chasing'), `he was ${[...states]}`);
  assert.equal(life.wanted.stars, 1);
  run(d, 15);
  assert.equal(life.wanted.stars, 0);
  assert.equal(count([...told, ...d.told], 'choice'), 0);
  run(d, 20);
  assert.notEqual(d.store!.staff.manager.state, 'scolding');

  life.wanted.set(3);
  const cards = run(d, 60, events => events.some(isCard)).filter(isCard);
  assert.equal(cards.length, 1);
  assert.equal(life.wanted.stars, 3);
  assert.equal(count(run(d, 30), 'choice'), 0);
  assert.equal(life.wanted.stars, 3);
  const meter = life.mood.value;
  assert.deepEqual(pick(d, cards[0], 0), [said(CAUGHT.meek.reply)]);
  assert.deepEqual([life.wanted.stars, life.mood.value], [0, meter + 5]);
  assert.deepEqual(cards[0].pick(1), []);
  assert.equal(count(run(d, 30), 'choice'), 0);
  assert.notEqual(d.store!.staff.manager.state, 'chasing');
});

test('talking back leaves two stars and holds the staff for three seconds', () => {
  const d = day(), { life } = d;
  enter(d);
  life.wanted.set(5);
  const [cornered] = run(d, 60, events => events.some(isCard)).filter(isCard);
  const { clerk, manager } = d.store!.staff, where = () => JSON.stringify([clerk.x, clerk.z, manager.x, manager.z]);
  pick(d, cornered, 1);
  assert.equal(life.wanted.stars, 2);
  const stood = where();
  for (let i = 0; i < 29; i++) step(d, 0.1);
  assert.equal(where(), stood);
  d.at = TILL;
  run(d, 5);
  assert.notEqual(where(), stood);
});

test('out of the store the stars fade one per 20 s, and a chaser on the street can catch her or give up', () => {
  const d = day(), { life } = d;
  life.wanted.set(4);
  run(d, 39);
  assert.equal(life.wanted.stars, 3);
  run(d, 1);
  assert.equal(life.wanted.stars, 2);

  life.wanted.set(4);
  const [first] = life.caught().filter(isCard), [second] = life.caught().filter(isCard);
  assert.deepEqual(second.labels, LABELS);
  assert.equal(second.title, 'Quản lý (店長)');
  assert.deepEqual(second.pick(5), []);
  assert.deepEqual(second.pick(1).map(e => e.type), ['gesture', 'speech']);
  assert.deepEqual([life.wanted.stars, life.mood.value], [2, 45]);
  assert.deepEqual(first.pick(0), []);
  assert.deepEqual([life.wanted.stars, life.mood.value], [2, 45]);

  life.wanted.set(4);
  const [third] = life.caught().filter(isCard);
  assert.deepEqual(second.pick(0), []);
  assert.deepEqual(life.escaped(), []);
  assert.equal(life.wanted.stars, 0);
  assert.deepEqual(third.pick(1), []);
  assert.deepEqual([life.wanted.stars, life.mood.value], [0, 45]);

  life.wanted.set(4);
  const [fourth] = life.caught().filter(isCard);
  life.sleep();
  assert.deepEqual(fourth.pick(1), []);
  assert.deepEqual([life.wanted.stars, life.mood.value], [0, 45]);
});

test('sleeping in the middle of a chase clears the stars, and the shift is paid in full the next morning', () => {
  const d = day(), { life, wallet } = d;
  punchedIn(d);
  nextRaised(d);
  life.wanted.set(4);
  d.at = TILL;
  run(d, 3);
  const { staff } = d.store!;
  assert.equal(staff.manager.state, 'chasing');
  const [asked] = life.interact({ ...life.raised!.at }, null)!.filter(isCard);

  assert.deepEqual(life.sleep().map(e => e.type), ['toast']);
  assert.equal(life.wanted.stars, 0);
  assert.equal(life.raised, null);
  assert.deepEqual(asked.pick(1), []);
  for (let t = 0; t < 5; t += 0.1) staff.update(0.1, 0);
  assert.notEqual(staff.manager.state, 'chasing');

  const told = step(d);
  assert.deepEqual(told, [{ type: 'slip', slip: { day: 1, minutes: 370, pay: 7400, late: false, leftEarly: false }, lightDays: 0 }]);
  assert.deepEqual([life.clock.day, life.mood.value, life.wanted.stars, life.shift.phase, wallet.yen], [2, 60, 0, 'before', 12400]);
  assert.equal(count(until(d, 960), 'slip'), 0);
});

test('she stands in for the second till while she works: within a metre of its place it is staffed', () => {
  const d = day(), { life } = d;
  enter(d, TILL);
  until(d, 520);
  assert.equal(d.store!.staff.staffed(1), false);
  punchedIn(d, 530, TILL);
  step(d);
  assert.equal(d.store!.staff.staffed(1), true);
  d.at = { x: TILL.x, z: TILL.z - 0.9 };
  step(d);
  assert.equal(d.store!.staff.staffed(1), true);
  d.at = { x: TILL.x, z: TILL.z - 1.2 };
  step(d);
  assert.equal(d.store!.staff.staffed(1), false);
  d.at = TILL;
  step(d);
  const { staff } = d.store!;
  assert.equal(staff.staffed(1), true);
  leave(d);
  assert.equal(staff.staffed(1), false);
  enter(d, TILL);
  until(d, SHIFT.end);
  step(d);
  assert.equal(life.shift.phase, 'done');
  assert.equal(d.store!.staff.staffed(1), false);
});

/** The save of `d` as the browser would keep it. */
function saved(d: Day): Store {
  const store = memory();
  writeSave(store, d.life.save());
  return store;
}

test('a save in the middle of a shift brings her back to the same minute, still working, with her meter, wallet and rows used', () => {
  const d = day(), { life, wallet } = d;
  punchedIn(d);
  const seen: number[] = [];
  for (let i = 0; i < 3; i++) {
    const raised = nextRaised(d);
    seen.push(raised.situation.id);
    pick(d, card(d, raised), i === 0 ? 1 : 0);
  }
  life.interact(FLOOR, 'snack');
  step(d, 0.25);
  const kept = loadSave(saved(d));
  assert.deepEqual(kept, JSON.parse(JSON.stringify(life.save())));
  assert.ok(kept && kept.clock.minute > 560 && kept.clock.minute % 1 === 0.25);
  assert.deepEqual([...kept.used!].sort((a, b) => a - b), [...seen].sort((a, b) => a - b));
  assert.ok(life.wanted.stars > 0);

  const again = day(kept, 9);
  assert.deepEqual(again.life.clock.state(), life.clock.state());
  assert.deepEqual(again.life.shift.state(), { day: 1, phase: 'working', pinged: true, inAt: 530, late: false });
  assert.deepEqual(again.life.mood.state(), life.mood.state());
  assert.deepEqual(again.wallet, wallet);
  assert.notEqual(again.wallet.items, kept.items);
  assert.equal(again.life.wanted.stars, 0);
  assert.deepEqual(again.life.save(), kept);

  enter(again, FLOOR, 61);
  const later: number[] = [];
  while (again.life.clock.minute < SHIFT.closing - 10) {
    step(again);
    const raised = again.life.raised;
    if (!raised) continue;
    later.push(raised.situation.id);
    pick(again, card(again, raised), 0);
  }
  assert.ok(later.length >= 6, `${later.length} situations after the save`);
  const once = [...seen, ...later].slice(0, ANYTIME.length);
  assert.equal(new Set(once).size, once.length, `a row came twice among ${once}`);
  until(again, SHIFT.end);
  assert.deepEqual(slips(again.told).map(e => e.slip), [{ day: 1, minutes: 370, pay: 7400, late: false, leftEarly: false }]);
  assert.equal(count(again.told, 'phone'), 0);
  const used = again.life.save().used!;
  assert.ok(used.length > 0 && used.every(id => ANYTIME.some(row => row.id === id)), `used ${used}`);
  assert.notEqual(loadSave(saved(again)), null);
});

test('a save whose shift is of an earlier day starts the new day cleanly', () => {
  const morning = (phase: 'before' | 'working' | 'done'): Save => ({
    v: 1, clock: { day: 4, minute: 480 }, shift: { day: 3, phase, pinged: true, inAt: phase === 'before' ? 0 : 530, late: false },
    mood: { value: 20, lightDays: 1, lightToday: true }, yen: 9000, items: { matcha: 1 }, used: [4, 12],
  });
  const paid = day(morning('working'));
  assert.deepEqual(step(paid), [{ type: 'slip', slip: { day: 3, minutes: 370, pay: 7400, late: false, leftEarly: false }, lightDays: 1 }]);
  assert.deepEqual(paid.wallet, { yen: 16400, items: { matcha: 1 } });

  const skipped = day(morning('before'));
  assert.deepEqual(step(skipped).map(e => e.type), ['phone']);
  assert.equal(skipped.wallet.yen, 9000);

  const over = day(morning('done'));
  assert.deepEqual(step(over), []);

  for (const d of [paid, skipped, over]) {
    assert.deepEqual(d.life.mood.state(), { value: 60, lightDays: 1, lightToday: false });
    assert.deepEqual(d.life.shift.state(), { day: 4, phase: 'before', pinged: false, inAt: 0, late: false });
    assert.deepEqual(d.life.save().used, [4, 12]);
    assert.deepEqual(until(d, SHIFT.ping), [CALL]);
    assert.equal(d.life.shift.canPunchIn(d.life.clock), true);
  }
});

test('a save without the rows used, and no save at all, both start without error', () => {
  const old = working(700);
  assert.equal(old.used, undefined);
  const d = day(old);
  assert.deepEqual(d.life.save().used, []);
  enter(d);
  pick(d, card(d, nextRaised(d)), 0);
  assert.equal(d.life.save().used!.length, 1);
  assert.deepEqual(day().life.save(), {
    v: 1, clock: { day: 1, minute: 480 }, shift: { day: 1, phase: 'before', pinged: false, inAt: 0, late: false },
    mood: { value: 60, lightDays: 0, lightToday: false }, yen: 5000, items: {}, used: [],
  });
});

test('while the game is paused nothing moves: not the clock, the situation, the stars or the store', () => {
  const d = day(), { life } = d;
  punchedIn(d);
  const raised = nextRaised(d);
  d.at = FLOOR;
  life.wanted.set(4);
  step(d);
  const { staff } = d.store!, before = state(d), age = raised.age, target = JSON.stringify(staff.manager);
  for (let i = 0; i < 600; i++) assert.deepEqual(life.update(1, TILL, true), []);
  assert.deepEqual(state(d), before);
  assert.equal(life.raised, raised);
  assert.equal(raised.age, age);
  assert.equal(JSON.stringify(staff.manager), target);
  assert.equal(staff.staffed(1), false);
  step(d);
  assert.equal(raised.age, age + 1);

  const street = day();
  until(street, 500);
  street.life.wanted.set(1);
  for (let i = 0; i < 600; i++) assert.deepEqual(street.life.update(1, STREET, true), []);
  assert.deepEqual(state(street), { ...street.life.save(), stars: 1 });
  assert.equal(street.life.clock.minute, 500);
});

test('a card of a catch she walked away from stays dead when the manager catches her again', () => {
  const d = day(), { life } = d;
  enter(d);
  life.wanted.set(3);
  const [first] = run(d, 60, events => events.some(isCard)).filter(isCard);
  leave(d);
  enter(d);
  life.wanted.set(3);
  const [second] = run(d, 60, events => events.some(isCard)).filter(isCard);
  assert.ok(second, 'he caught her a second time');
  const before = state(d);
  assert.deepEqual(first.pick(0), []);
  assert.deepEqual(state(d), before);
  assert.notDeepEqual(second.pick(0), []);
  assert.equal(life.wanted.stars, 0);
});

test('what falls due while the game is paused comes as soon as it runs again', () => {
  const d = day(), { life } = d;
  until(d, SHIFT.ping - 1);
  for (let i = 0; i < 600; i++) assert.deepEqual(life.update(1, STREET, true), []);
  assert.deepEqual(step(d), [CALL]);

  const w = day();
  punchedIn(w);
  const raised = nextRaised(w);
  w.at = FLOOR;
  run(w, 39 - Math.ceil(raised.age));
  for (let i = 0; i < 600; i++) assert.deepEqual(w.life.update(1, FLOOR, true), []);
  assert.equal(w.life.raised, raised);
  const after = run(w, 3);
  assert.equal(w.life.raised, null);
  assert.ok(after.some(e => e.type === 'toast' && e.text.startsWith('Lờ ')), 'the ignored toast came after the pause');
});

test('after a reload the manager does not speak again of a late arrival he has already told her of', () => {
  const d = day();
  punchedIn(d, 570);
  const late = nextRaised(d, 30);
  assert.equal(late.situation.when, 'late');
  pick(d, card(d, late), 0);
  const kept = loadSave(saved(d));
  assert.ok(kept);
  const again = day(kept, 9);
  enter(again, FLOOR, 61);
  for (let i = 0; i < 4; i++) {
    const next = nextRaised(again);
    assert.notEqual(next.situation.when, 'late', `the late row came again after the reload`);
    pick(again, card(again, next), 0);
  }
});

test('at home she eats one thing she bought: the meter eases by 4 and no yen goes', () => {
  const d = day(), { life, wallet } = d;
  wallet.items = { famichiki: 2, mask: 1 };
  const before = life.mood.value, yen = wallet.yen;
  const told = life.interact(STREET, 'eat')!;
  assert.deepEqual(told.map(e => e.type), ['gesture', 'toast']);
  assert.deepEqual(told[0], { type: 'gesture', gesture: 'eat' });
  assert.deepEqual(wallet.items, { famichiki: 1, mask: 1 });
  assert.equal(wallet.yen, yen);
  assert.equal(life.mood.value, before - 4);
});

test('with nothing to eat at home nothing changes but a word', () => {
  const d = day(), { life, wallet } = d;
  wallet.items = { mask: 1, sunscreen: 0 };
  const before = state(d);
  assert.deepEqual(life.interact(STREET, 'eat'), [{ type: 'toast', text: 'Chưa có gì để ăn. Ghé cửa hàng mua chút gì nhé!' }]);
  assert.deepEqual(state(d), before);
});

test('eating the meter down to 0 is a light day like any other', () => {
  const d = day({ ...working(600), shift: { day: 1, phase: 'before', pinged: true, inAt: 0, late: false }, mood: { value: 3, lightDays: 0, lightToday: false } });
  d.wallet.items = { onigiri: 1 };
  assert.ok(d.life.interact(STREET, 'eat')!.some(e => e.type === 'light'));
  assert.equal(d.life.mood.value, 0);
});

test('with Poke\'s lines every card asks Normal or Phá cách, opens on a line of Poke\'s and is answered in Poke\'s words', () => {
  const d = day(null, 7, POKE_BANK), { life } = d;
  punchedIn(d);
  for (let i = 0; i < 6; i++) {
    const raised = nextRaised(d), { situation } = raised, shown = card(d, raised), lines = POKE_BANK.situations[situation.id];
    assert.deepEqual(shown.labels, ['Normal', 'Phá cách']);
    assert.ok(lines.openings.includes(shown.opening), `${situation.id}: the opening is not one of Poke's`);
    assert.equal(shown.line, shown.opening.vi);
    const side = i % 2 === 0 ? 'normal' : 'wild', before = life.mood.value, stars = life.wanted.stars;
    const told = pick(d, shown, side === 'normal' ? 0 : 1);
    const speech = told.find((e): e is Extract<LifeEvent, { type: 'speech' }> => e.type === 'speech');
    assert.ok(speech && lines[side].some(b => b.lines === speech.lines), `${situation.id} ${side}: not Poke's words`);
    const choices = side === 'normal' ? [situation.right] : situation.wrong;
    assert.ok(choices.some(c => (c.endure ? Math.min(100, before + c.endure) : Math.max(0, before - (c.vent ?? 0))) === life.mood.value), `${situation.id} ${side}: meter ${before} → ${life.mood.value}`);
    assert.ok(life.wanted.stars >= stars);
    if (life.wanted.stars) life.wanted.set(0);
  }
});

test('with Poke\'s lines the 08:30 call and the voicemail are spoken in Poke\'s words', () => {
  const d = day(null, 7, POKE_BANK);
  const [call] = until(d, SHIFT.ping);
  assert.equal(call.type, 'phone');
  if (call.type !== 'phone') return;
  assert.ok(POKE_BANK.ping.includes(call.lines));
  assert.equal(call.text, call.lines.map(l => l.vi).join(' '));
  const mail = until(d, SHIFT.end + 1).find(e => e.type === 'phone');
  assert.ok(mail && mail.type === 'phone' && POKE_BANK.voicemail.includes(mail.lines) && !mail.route);
});

test('on the street a passer-by\'s card asks Normal or Phá cách, and its choice moves the meter and the stars, once', async () => {
  const { STREET_SITUATIONS } = await import('./streetSituations');
  const d = day(null, 7, POKE_BANK), { life, wallet } = d, s = STREET_SITUATIONS[0];
  const shown = life.streetCard(s);
  assert.equal(shown.type, 'choice');
  if (shown.type !== 'choice') return;
  assert.deepEqual(shown.labels, LABELS);
  assert.equal(shown.kind, s.kind);
  const told = shown.pick(1);
  assert.equal(life.mood.value, 60 - s.wrong[0].vent!);
  assert.equal(life.wanted.stars, s.wrong[0].stars);
  assert.ok(told.some(e => e.type === 'speech'));
  assert.deepEqual(shown.pick(0), []);
  assert.equal(wallet.yen, 5000);
});

test('caught by the police she can say sorry and the stars go, or talk back and keep two; neither costs a yen', () => {
  const d = day(null, 7, POKE_BANK), { life, wallet } = d;
  life.wanted.set(4);
  const [meek] = life.policeCaught();
  assert.equal(meek.type, 'choice');
  if (meek.type !== 'choice') return;
  assert.equal(meek.title, 'Cảnh sát');
  assert.deepEqual(meek.labels, LABELS);
  meek.pick(0);
  assert.equal(life.wanted.stars, 0);
  life.wanted.set(4);
  const [bold] = life.policeCaught();
  if (bold.type !== 'choice') return;
  const told = bold.pick(1);
  assert.equal(life.wanted.stars, 2);
  assert.ok(told.some(e => e.type === 'gesture' && e.gesture === 'flee'));
  assert.equal(wallet.yen, 5000);
});
