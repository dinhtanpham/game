import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DAY, GameClock, WAKE } from './gameClock';
import { SHIFT, Shift, type PaySlip, type ShiftEvent, type ShiftState } from './shift';

const at = (hour: number, minute = 0, day = 1) => ({ day, minute: hour * 60 + minute });

/** Ticks one game minute at a time until `until` (a minute of the clock's current day), collecting what the shift says. */
function run(shift: Shift, clock: GameClock, until: number): ShiftEvent[] {
  const events: ShiftEvent[] = [];
  while (clock.minute < until) { clock.tick(1); events.push(...shift.update(clock)); }
  return events;
}
function slips(events: ShiftEvent[]): PaySlip[] {
  return events.flatMap((e) => (e.type === 'ended' ? [e.slip] : []));
}
const count = (events: ShiftEvent[], type: ShiftEvent['type']) => events.filter((e) => e.type === type).length;

test('the clock starts on day 1 at 08:00 and one real second is one game minute', () => {
  const clock = new GameClock();
  assert.deepEqual(clock.state(), { day: 1, minute: WAKE });
  assert.equal(clock.label(), '08:00');
  assert.equal(clock.hour, 8);
  clock.tick(65);
  assert.equal(clock.label(), '09:05');
  assert.equal(clock.hour, 9);
  clock.tick(0.5);
  assert.equal(clock.label(), '09:05');
});
test('the clock rolls into the next day at midnight', () => {
  const clock = new GameClock(at(23, 59));
  clock.tick(0.5);
  assert.equal(clock.day, 1);
  clock.tick(1);
  assert.equal(clock.day, 2);
  assert.equal(clock.label(), '00:00');
  assert.equal(clock.hour, 0);
  clock.tick(DAY);
  assert.equal(clock.day, 3);
  assert.ok(clock.minute >= 0 && clock.minute < DAY);
});
test('the clock is restored from its state', () => {
  const clock = new GameClock(at(13, 7, 4));
  clock.tick(0.25);
  const again = new GameClock(clock.state());
  assert.deepEqual(again.state(), { day: 4, minute: 787.25 });
  assert.equal(again.label(), '13:07');
});
test('sleeping in the afternoon wakes her at 08:00 the next day', () => {
  const clock = new GameClock(at(16));
  clock.sleep();
  assert.deepEqual(clock.state(), { day: 2, minute: WAKE });
});
test('sleeping after midnight wakes her at 08:00 the same day', () => {
  const clock = new GameClock(at(2, 0, 3));
  clock.sleep();
  assert.deepEqual(clock.state(), { day: 3, minute: WAKE });
});

test('the shift pings exactly once, at 08:30', () => {
  const shift = new Shift(), clock = new GameClock();
  assert.deepEqual(run(shift, clock, SHIFT.ping - 1), []);
  assert.deepEqual(run(shift, clock, SHIFT.ping), [{ type: 'ping' }]);
  assert.deepEqual(run(shift, clock, SHIFT.end - 1), []);
});
test('she can punch in from 08:30 until just before 15:00', () => {
  assert.equal(new Shift().canPunchIn(at(8)), false);
  assert.equal(new Shift().canPunchIn(at(8, 29)), false);
  assert.equal(new Shift().canPunchIn(at(8, 30)), true);
  assert.equal(new Shift().canPunchIn(at(14, 59)), true);
  assert.equal(new Shift().canPunchIn(at(15)), false);
  const shift = new Shift();
  shift.punchIn(at(8));
  assert.equal(shift.phase, 'before');
  shift.punchIn(at(8, 30));
  assert.equal(shift.phase, 'working');
  assert.equal(shift.canPunchIn(at(9)), false);
});
test('punching in at 08:50 and working to 15:00 pays 370 minutes', () => {
  const shift = new Shift(), clock = new GameClock();
  run(shift, clock, 530);
  shift.punchIn(clock);
  assert.equal(shift.phase, 'working');
  assert.equal(shift.late, false);
  assert.equal(shift.remaining(clock), 370);
  assert.deepEqual(run(shift, clock, SHIFT.end - 1), []);
  assert.equal(shift.remaining(clock), 1);
  const events = run(shift, clock, DAY - 1);
  assert.deepEqual(events, [{ type: 'ended', slip: { day: 1, minutes: 370, pay: 7400, late: false, leftEarly: false } }]);
  assert.equal(shift.phase, 'done');
  assert.equal(shift.remaining(clock), 0);
});
test('punching in at 09:00 sharp is on time, at 09:30 it is late', () => {
  const sharp = new Shift();
  sharp.punchIn(at(9));
  assert.equal(sharp.late, false);
  const shift = new Shift(), clock = new GameClock();
  run(shift, clock, 570);
  shift.punchIn(clock);
  assert.equal(shift.late, true);
  assert.deepEqual(slips(run(shift, clock, SHIFT.end)), [{ day: 1, minutes: 330, pay: 6600, late: true, leftEarly: false }]);
});
test('while the clock still shows 09:00 she is on time, and from 09:01 she is late', () => {
  const showing = new Shift();
  showing.punchIn({ day: 1, minute: 540.9 });
  assert.equal(showing.late, false);
  const after = new Shift();
  after.punchIn({ day: 1, minute: 541 });
  assert.equal(after.late, true);
});
test('punching out at 11:00 pays what she worked and the shift does not end again', () => {
  const shift = new Shift(), clock = new GameClock();
  run(shift, clock, SHIFT.start);
  shift.punchIn(clock);
  run(shift, clock, 660);
  assert.deepEqual(shift.punchOut(clock), { day: 1, minutes: 120, pay: 2400, late: false, leftEarly: true });
  assert.equal(shift.phase, 'done');
  assert.equal(shift.canPunchIn(clock), false);
  assert.equal(shift.remaining(clock), 0);
  assert.deepEqual(run(shift, clock, DAY - 1), []);
});
test('a punch-out paid in full pays to 15:00 whenever it comes, and still says she left early', () => {
  for (const out of [at(11), at(14, 40), at(15, 30), at(9, 0, 2)]) {
    const shift = new Shift();
    shift.punchIn(at(8, 50));
    assert.deepEqual(shift.punchOut(out, true), { day: 1, minutes: 370, pay: 7400, late: false, leftEarly: true });
    assert.equal(shift.phase, 'done');
    assert.deepEqual(shift.update(at(15)), []);
  }
  const late = new Shift();
  late.punchIn(at(9, 30));
  assert.deepEqual(late.punchOut(at(10), true), { day: 1, minutes: 330, pay: 6600, late: true, leftEarly: true });
  assert.deepEqual(new Shift().punchOut(at(10), true), { day: 1, minutes: 0, pay: 0, late: false, leftEarly: true });
});
test('punching out when she is not working pays nothing and changes nothing', () => {
  const shift = new Shift();
  assert.deepEqual(shift.punchOut(at(10)), { day: 1, minutes: 0, pay: 0, late: false, leftEarly: true });
  assert.equal(shift.phase, 'before');
});
test('pay is a whole number of yen for a whole number of minutes', () => {
  const shift = new Shift();
  shift.punchIn({ day: 1, minute: 600.4 });
  const slip = shift.punchOut({ day: 1, minute: 700.1 });
  assert.deepEqual(slip, { day: 1, minutes: 100, pay: 2000, late: true, leftEarly: true });
});
test('never punching in is one skipped shift at 15:00 and nothing after', () => {
  const shift = new Shift(), clock = new GameClock();
  assert.equal(count(run(shift, clock, SHIFT.end - 1), 'skipped'), 0);
  assert.deepEqual(run(shift, clock, SHIFT.end), [{ type: 'skipped' }]);
  assert.equal(shift.phase, 'done');
  assert.deepEqual(run(shift, clock, DAY - 1), []);
  clock.tick(1);
  assert.equal(clock.day, 2);
  assert.deepEqual(shift.update(clock), []);
  assert.equal(shift.phase, 'before');
  const next = run(shift, clock, DAY - 1);
  assert.deepEqual(next, [{ type: 'ping' }, { type: 'skipped' }]);
});
test('sleeping through a shift she never started skips it once', () => {
  const shift = new Shift(), clock = new GameClock();
  run(shift, clock, 600);
  clock.sleep();
  assert.deepEqual(shift.update(clock), [{ type: 'skipped' }]);
  assert.equal(shift.phase, 'before');
  assert.deepEqual(shift.update(clock), []);
});
test('sleeping while working ends the shift paid to 15:00, and the new day starts before the shift', () => {
  const shift = new Shift(), clock = new GameClock();
  run(shift, clock, 530);
  shift.punchIn(clock);
  run(shift, clock, 600);
  clock.sleep();
  assert.deepEqual(shift.update(clock), [{ type: 'ended', slip: { day: 1, minutes: 370, pay: 7400, late: false, leftEarly: false } }]);
  assert.equal(shift.phase, 'before');
  assert.equal(shift.late, false);
  assert.equal(shift.state().day, 2);
  assert.deepEqual(run(shift, clock, SHIFT.ping), [{ type: 'ping' }]);
  assert.equal(shift.canPunchIn(clock), true);
});
test('a shift is restored mid-shift from its state', () => {
  const shift = new Shift(), clock = new GameClock();
  run(shift, clock, 575);
  shift.punchIn(clock);
  run(shift, clock, 700);
  const saved: ShiftState = JSON.parse(JSON.stringify(shift.state()));
  assert.deepEqual(saved, { day: 1, phase: 'working', pinged: true, inAt: 575, late: true });
  const again = new Shift(saved), later = new GameClock(clock.state());
  assert.equal(again.phase, 'working');
  assert.equal(again.late, true);
  assert.equal(again.remaining(later), 200);
  assert.deepEqual(again.state(), saved);
  assert.deepEqual(run(again, later, DAY - 1), [{ type: 'ended', slip: { day: 1, minutes: 325, pay: 6500, late: true, leftEarly: false } }]);
});
test('the state handed out is a copy', () => {
  const shift = new Shift();
  shift.state().phase = 'done';
  assert.equal(shift.phase, 'before');
  const given: ShiftState = { day: 1, phase: 'before', pinged: false, inAt: 0, late: false };
  const from = new Shift(given);
  from.punchIn(at(10));
  assert.equal(given.phase, 'before');
});
test('updating again with the same clock says nothing new', () => {
  for (const moment of [at(8), at(8, 30), at(12), at(15), at(23, 59), at(8, 0, 2), at(16, 0, 3)]) {
    const shift = new Shift();
    shift.update(moment);
    for (let i = 0; i < 20; i++) assert.deepEqual(shift.update(moment), [], `${moment.day} ${moment.minute}`);
  }
  const shift = new Shift();
  shift.update(at(8, 40));
  shift.punchIn(at(8, 40));
  for (let i = 0; i < 20; i++) assert.deepEqual(shift.update(at(12)), []);
  assert.equal(count(shift.update(at(15)), 'ended'), 1);
  for (let i = 0; i < 20; i++) assert.deepEqual(shift.update(at(15)), []);
});
test('no ping comes once the shift can no longer be joined', () => {
  assert.deepEqual(new Shift().update(at(16)), [{ type: 'skipped' }]);
});
