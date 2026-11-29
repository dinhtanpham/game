import type { ClockState } from './gameClock';

/** Minutes of the day of the phone call, the start, the manager's last request and the end; `wage` is yen per game hour. */
export const SHIFT = { ping: 510, start: 540, closing: 870, end: 900, wage: 1200 };

/** `minutes` are the whole game minutes she was punched in; `pay` is never docked. */
export type PaySlip = { day: number; minutes: number; pay: number; late: boolean; leftEarly: boolean };
export type ShiftEvent = { type: 'ping' } | { type: 'ended'; slip: PaySlip } | { type: 'skipped' };
/** `inAt` is the minute she punched in, 0 until she does. */
export type ShiftState = { day: number; phase: 'before' | 'working' | 'done'; pinged: boolean; inAt: number; late: boolean };

function fresh(day: number): ShiftState {
  return { day, phase: 'before', pinged: false, inAt: 0, late: false };
}

/** One day's shift: the call at 08:30, punching in and out, and the payslip. Call `update` after every move of the clock. */
export class Shift {
  private now: ShiftState;

  constructor(state: ShiftState = fresh(1)) {
    this.now = { ...state };
  }

  get phase(): ShiftState['phase'] {
    return this.now.phase;
  }

  get late(): boolean {
    return this.now.late;
  }

  /** What happened up to `clock`: yesterday's shift is closed first, then today's call and today's end. Each is told once. */
  update(clock: ClockState): ShiftEvent[] {
    const events: ShiftEvent[] = [];
    if (clock.day !== this.now.day) {
      this.close(events);
      this.now = fresh(clock.day);
    }
    if (this.now.phase === 'before' && !this.now.pinged && clock.minute >= SHIFT.ping && clock.minute < SHIFT.end) {
      this.now.pinged = true;
      events.push({ type: 'ping' });
    }
    if (clock.minute >= SHIFT.end) this.close(events);
    return events;
  }

  /** Whether the time clock takes her card: not yet punched in today, from 08:30 until just before 15:00. */
  canPunchIn(clock: ClockState): boolean {
    return this.now.phase === 'before' && clock.minute >= SHIFT.ping && clock.minute < SHIFT.end;
  }

  /** Starts her shift, late once the clock shows 09:01; does nothing when she cannot punch in. */
  punchIn(clock: ClockState): void {
    if (!this.canPunchIn(clock)) return;
    this.now.phase = 'working';
    this.now.inAt = clock.minute;
    this.now.late = Math.floor(clock.minute) > SHIFT.start;
  }

  /** She leaves early and is paid for what she worked, or to 15:00 when `inFull`; an empty slip when she is not working. */
  punchOut(clock: ClockState, inFull = false): PaySlip {
    if (this.now.phase !== 'working') return { day: this.now.day, minutes: 0, pay: 0, late: this.now.late, leftEarly: true };
    const slip = this.slip(!inFull && clock.day === this.now.day ? Math.min(clock.minute, SHIFT.end) : SHIFT.end, true);
    this.now.phase = 'done';
    return slip;
  }

  /** Game minutes to 15:00 while she is working, otherwise 0. */
  remaining(clock: ClockState): number {
    return this.now.phase === 'working' && clock.day === this.now.day ? Math.max(0, SHIFT.end - clock.minute) : 0;
  }

  state(): ShiftState {
    return { ...this.now };
  }

  private close(events: ShiftEvent[]): void {
    if (this.now.phase === 'working') events.push({ type: 'ended', slip: this.slip(SHIFT.end, false) });
    else if (this.now.phase === 'before') events.push({ type: 'skipped' });
    this.now.phase = 'done';
  }

  private slip(until: number, leftEarly: boolean): PaySlip {
    const minutes = Math.round(Math.max(0, until - this.now.inAt));
    return { day: this.now.day, minutes, pay: Math.round(minutes * SHIFT.wage / 60), late: this.now.late, leftEarly };
  }
}
