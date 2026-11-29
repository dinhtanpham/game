/** Minutes of the day: when she wakes (08:00), and the length of a day. */
export const WAKE = 480, DAY = 1440;

export type ClockState = { day: number; minute: number };

/** The day and the time of day of her life: one real second is one game minute. */
export class GameClock {
  day: number;
  /** Minute of the day, from 0 up to `DAY`, with its fraction. */
  minute: number;

  constructor(state: ClockState = { day: 1, minute: WAKE }) {
    this.day = state.day;
    this.minute = state.minute;
  }

  /** Moves on by `dt` real seconds, into the next day at midnight. */
  tick(dt: number): void {
    const total = this.minute + dt, days = Math.floor(total / DAY);
    this.day += days;
    this.minute = total - days * DAY;
  }

  /** To 08:00 of the next day; before 08:00, to 08:00 of the same day. */
  sleep(): void {
    if (this.minute >= WAKE) this.day += 1;
    this.minute = WAKE;
  }

  /** The hour of the day, 0–23. */
  get hour(): number {
    return Math.floor(this.minute / 60);
  }

  /** The time as "08:05". */
  label(): string {
    const minute = Math.floor(this.minute);
    return `${String(this.hour).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
  }

  state(): ClockState {
    return { day: this.day, minute: this.minute };
  }
}
