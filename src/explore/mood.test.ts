import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MOOD, Mood, Wanted } from './mood';
import { clearSave, loadSave, SAVE_KEY, writeSave, type Save, type Store } from './saveGame';

function memory(): Store & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => { map.set(key, value); },
    removeItem: (key) => { map.delete(key); },
  };
}
function sample(): Save {
  return {
    v: 1,
    clock: { day: 3, minute: 612.5 },
    shift: { day: 3, phase: 'working', pinged: true, inAt: 530, late: false },
    mood: { value: 35, lightDays: 2, lightToday: false },
    yen: 12400,
    items: { onigiri: 2, matcha: 1 },
  };
}
/** What `loadSave` makes of the sample after `change` has spoilt it. */
function spoilt(change: (save: any) => void): Save | null {
  const store = memory(), save: any = sample();
  change(save);
  store.map.set(SAVE_KEY, JSON.stringify(save));
  return loadSave(store);
}
function unseen(wanted: Wanted, seconds: number): void {
  for (let i = 0; i < seconds; i++) wanted.update(1, false);
}

test('she starts every morning at 60', () => {
  const mood = new Mood();
  assert.equal(mood.value, MOOD.start);
  assert.equal(mood.value, 60);
  assert.equal(mood.lightDays, 0);
  assert.equal(mood.canBurst, false);
  mood.endure(7);
  mood.newDay();
  assert.equal(mood.value, 60);
});
test('enduring fills the meter to 100 at most, and then she can burst', () => {
  const mood = new Mood();
  mood.endure(8);
  assert.equal(mood.value, 68);
  assert.equal(mood.canBurst, false);
  mood.endure(50);
  assert.equal(mood.value, 100);
  assert.equal(mood.canBurst, true);
});
test('bursting at 100 drops the meter to 40, and below 100 does nothing', () => {
  const mood = new Mood();
  assert.equal(mood.burst(), false);
  assert.equal(mood.value, 60);
  mood.endure(50);
  assert.equal(mood.burst(), true);
  assert.equal(mood.value, MOOD.burstTo);
  assert.equal(mood.value, 40);
  assert.equal(mood.burst(), false);
  assert.equal(mood.value, 40);
});
test('venting empties the meter to 0 at least, and the first time in a day is a light day', () => {
  const mood = new Mood();
  assert.equal(mood.vent(25), false);
  assert.equal(mood.value, 35);
  assert.equal(mood.lightDays, 0);
  mood.endure(25);
  assert.equal(mood.vent(70), true);
  assert.equal(mood.value, 0);
  assert.equal(mood.lightDays, 1);
  assert.equal(mood.vent(10), false);
  mood.endure(5);
  assert.equal(mood.vent(10), false);
  assert.equal(mood.value, 0);
  assert.equal(mood.lightDays, 1);
});
test('the next day reaching 0 again is another light day', () => {
  const mood = new Mood();
  mood.vent(70);
  mood.newDay();
  assert.equal(mood.value, 60);
  assert.equal(mood.lightDays, 1);
  assert.equal(mood.vent(60), true);
  assert.equal(mood.lightDays, 2);
});
test('a mood is restored from its state', () => {
  const mood = new Mood();
  mood.vent(70);
  mood.endure(12);
  const saved = JSON.parse(JSON.stringify(mood.state()));
  assert.deepEqual(saved, { value: 12, lightDays: 1, lightToday: true });
  const again = new Mood(saved);
  assert.equal(again.value, 12);
  assert.equal(again.lightDays, 1);
  assert.equal(again.vent(12), false);
  assert.equal(again.lightDays, 1);
  assert.deepEqual(again.state(), { value: 0, lightDays: 1, lightToday: true });
});

test('stars go from 0 to 5', () => {
  const wanted = new Wanted();
  assert.equal(wanted.stars, 0);
  wanted.add(2);
  assert.equal(wanted.stars, 2);
  wanted.add(7);
  assert.equal(wanted.stars, 5);
  wanted.set(3);
  assert.equal(wanted.stars, 3);
  wanted.set(9);
  assert.equal(wanted.stars, 5);
  wanted.set(-2);
  assert.equal(wanted.stars, 0);
  wanted.add(1);
  wanted.clear();
  assert.equal(wanted.stars, 0);
});
test('out of sight a star is lost every 20 seconds', () => {
  const wanted = new Wanted();
  wanted.set(4);
  unseen(wanted, 19);
  assert.equal(wanted.stars, 4);
  unseen(wanted, 1);
  assert.equal(wanted.stars, 3);
  unseen(wanted, 19);
  assert.equal(wanted.stars, 3);
  unseen(wanted, 1);
  assert.equal(wanted.stars, 2);
});
test('60 seconds out of sight lose three stars, in small steps or in one', () => {
  const stepped = new Wanted();
  stepped.set(5);
  unseen(stepped, 60);
  assert.equal(stepped.stars, 2);
  const once = new Wanted();
  once.set(5);
  once.update(60, false);
  assert.equal(once.stars, 2);
});
test('being seen starts the 20 seconds again', () => {
  const wanted = new Wanted();
  wanted.set(2);
  unseen(wanted, 19);
  wanted.update(1, true);
  unseen(wanted, 19);
  assert.equal(wanted.stars, 2);
  unseen(wanted, 1);
  assert.equal(wanted.stars, 1);
  for (let i = 0; i < 300; i++) wanted.update(1, true);
  assert.equal(wanted.stars, 1);
});
test('stars never go below 0, and a new star gets its full 20 seconds', () => {
  const wanted = new Wanted();
  wanted.set(1);
  unseen(wanted, 500);
  assert.equal(wanted.stars, 0);
  unseen(wanted, 19);
  wanted.add(1);
  unseen(wanted, 19);
  assert.equal(wanted.stars, 1);
  unseen(wanted, 1);
  assert.equal(wanted.stars, 0);
});
test('setting or clearing the stars starts the 20 seconds again', () => {
  const wanted = new Wanted();
  wanted.set(3);
  unseen(wanted, 19);
  wanted.set(2);
  unseen(wanted, 19);
  assert.equal(wanted.stars, 2);
  unseen(wanted, 1);
  assert.equal(wanted.stars, 1);
  unseen(wanted, 19);
  wanted.add(1);
  unseen(wanted, 19);
  assert.equal(wanted.stars, 2);
  wanted.clear();
  wanted.stars = 1;
  unseen(wanted, 19);
  assert.equal(wanted.stars, 1);
  unseen(wanted, 1);
  assert.equal(wanted.stars, 0);
});

test('a save comes back as it was written', () => {
  const store = memory();
  assert.equal(loadSave(store), null);
  writeSave(store, sample());
  assert.deepEqual([...store.map.keys()], [SAVE_KEY]);
  assert.deepEqual(loadSave(store), sample());
  clearSave(store);
  assert.equal(loadSave(store), null);
  assert.equal(store.map.size, 0);
});
test('an unspoilt sample loads, so the spoilt ones below fail for their own reason', () => {
  assert.deepEqual(spoilt(() => {}), sample());
});
test('a save that cannot be parsed, or is not a save, is no save', () => {
  for (const text of ['{', '', 'null', '7', '"save"', '[]', '{}']) {
    const store = memory();
    store.map.set(SAVE_KEY, text);
    assert.equal(loadSave(store), null, text);
  }
});
test('a save of another version is no save', () => {
  assert.equal(spoilt((s) => { s.v = 2; }), null);
  assert.equal(spoilt((s) => { s.v = '1'; }), null);
  assert.equal(spoilt((s) => { delete s.v; }), null);
});
test('a save with a field out of range is no save', () => {
  const spoils: Record<string, (s: any) => void> = {
    'negative yen': (s) => { s.yen = -1; },
    'fractional yen': (s) => { s.yen = 10.5; },
    'minute 2000': (s) => { s.clock.minute = 2000; },
    'minute 1440': (s) => { s.clock.minute = 1440; },
    'negative minute': (s) => { s.clock.minute = -1; },
    'day 0': (s) => { s.clock.day = 0; },
    'fractional day': (s) => { s.clock.day = 1.5; },
    'shift day 0': (s) => { s.shift.day = 0; },
    'shift after the clock': (s) => { s.shift.day = 4; },
    'unknown phase': (s) => { s.shift.phase = 'fired'; },
    'punched in at 2000': (s) => { s.shift.inAt = 2000; },
    'punched in before 0': (s) => { s.shift.inAt = -5; },
    'mood 101': (s) => { s.mood.value = 101; },
    'mood -1': (s) => { s.mood.value = -1; },
    'negative light days': (s) => { s.mood.lightDays = -1; },
    'fractional light days': (s) => { s.mood.lightDays = 0.5; },
    'negative item count': (s) => { s.items.onigiri = -1; },
    'fractional item count': (s) => { s.items.onigiri = 1.5; },
  };
  for (const [name, spoil] of Object.entries(spoils)) assert.equal(spoilt(spoil), null, name);
});
test('a save with a field of the wrong type is no save', () => {
  const spoils: Record<string, (s: any) => void> = {
    'yen as text': (s) => { s.yen = '5000'; },
    'yen null (NaN or Infinity written out)': (s) => { s.yen = null; },
    'minute as text': (s) => { s.clock.minute = '600'; },
    'minute null': (s) => { s.clock.minute = null; },
    'clock as number': (s) => { s.clock = 5; },
    'clock null': (s) => { s.clock = null; },
    'shift as list': (s) => { s.shift = []; },
    'pinged as number': (s) => { s.shift.pinged = 1; },
    'late as text': (s) => { s.shift.late = 'no'; },
    'mood as number': (s) => { s.mood = 35; },
    'mood value as text': (s) => { s.mood.value = '35'; },
    'lightToday as number': (s) => { s.mood.lightToday = 0; },
    'items as list': (s) => { s.items = [1, 2]; },
    'items null': (s) => { s.items = null; },
    'item count as text': (s) => { s.items.onigiri = '2'; },
  };
  for (const [name, spoil] of Object.entries(spoils)) assert.equal(spoilt(spoil), null, name);
});
test('a save with a missing field is no save', () => {
  const fields = ['clock', 'shift', 'mood', 'yen', 'items', 'clock.day', 'clock.minute', 'shift.day', 'shift.phase', 'shift.pinged',
    'shift.inAt', 'shift.late', 'mood.value', 'mood.lightDays', 'mood.lightToday'];
  for (const field of fields) {
    const [first, second] = field.split('.');
    assert.equal(spoilt((s) => { if (second) delete s[first][second]; else delete s[first]; }), null, field);
  }
});
test('a save keeps only what the game knows', () => {
  const loaded = spoilt((s) => { s.extra = 1; s.clock.extra = 2; s.items.famichiki = 0; });
  assert.deepEqual(loaded, { ...sample(), items: { onigiri: 2, matcha: 1, famichiki: 0 } });
});
test('a save keeps the rows used when it has them, and loads without them', () => {
  assert.equal(sample().used, undefined);
  assert.equal('used' in spoilt(() => {})!, false);
  assert.deepEqual(spoilt((s) => { s.used = [3, 12, 9]; }), { ...sample(), used: [3, 12, 9] });
  assert.deepEqual(spoilt((s) => { s.used = []; }), { ...sample(), used: [] });
  const store = memory();
  writeSave(store, { ...sample(), used: [1, 4] });
  assert.deepEqual(loadSave(store)?.used, [1, 4]);
});
test('a save whose rows used are not a list of whole numbers is no save', () => {
  const spoils: Record<string, (s: any) => void> = {
    'used as number': (s) => { s.used = 3; },
    'used as text': (s) => { s.used = '3,4'; },
    'used as fields': (s) => { s.used = { 0: 3 }; },
    'used null': (s) => { s.used = null; },
    'fractional id': (s) => { s.used = [3, 4.5]; },
    'id as text': (s) => { s.used = [3, '4']; },
    'id null': (s) => { s.used = [null]; },
    'told as number': (s) => { s.told = 20; },
    'told id as text': (s) => { s.told = ['20']; },
  };
  for (const [name, spoil] of Object.entries(spoils)) assert.equal(spoilt(spoil), null, name);
});
test('a save from the day before the clock loads: the shift is closed on the next update', () => {
  assert.notEqual(spoilt((s) => { s.shift.day = 2; }), null);
});
test('a store that throws is no save and no error', () => {
  const broken: Store = {
    getItem: () => { throw new Error('private mode'); },
    setItem: () => { throw new Error('quota'); },
    removeItem: () => { throw new Error('private mode'); },
  };
  assert.equal(loadSave(broken), null);
  assert.doesNotThrow(() => writeSave(broken, sample()));
  assert.doesNotThrow(() => clearSave(broken));
});
