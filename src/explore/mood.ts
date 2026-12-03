/** The meter each morning, after "Xả hết!", and what a skipped shift and an ignored situation take off it. */
export const MOOD = { start: 60, burstTo: 40, skipped: 15, ignored: 5 };

/** `lightDays` counts the days the meter reached 0; `lightToday` is whether today is already one of them. */
export type MoodState = { value: number; lightDays: number; lightToday: boolean };

const FULL = 100, MAX_STARS = 5, UNSEEN = 20;

function clamp(value: number, max: number): number {
  return Math.min(max, Math.max(0, value));
}

/** How fed up she is, 0–100: doing right fills the meter, misbehaving empties it. */
export class Mood {
  private now: MoodState;

  constructor(state: MoodState = { value: MOOD.start, lightDays: 0, lightToday: false }) {
    this.now = { ...state };
  }

  get value(): number {
    return this.now.value;
  }

  get lightDays(): number {
    return this.now.lightDays;
  }

  /** A new morning: the meter is back at 60. */
  newDay(): void {
    this.now.value = MOOD.start;
    this.now.lightToday = false;
  }

  /** She did it properly: the meter goes up by `by`, to 100 at most. */
  endure(by: number): void {
    this.now.value = clamp(this.now.value + by, FULL);
  }

  /** She misbehaved: the meter goes down by `by`, to 0 at least. True the first time in a day it reaches 0. */
  vent(by: number): boolean {
    this.now.value = clamp(this.now.value - by, FULL);
    if (this.now.value > 0 || this.now.lightToday) return false;
    this.now.lightToday = true;
    this.now.lightDays += 1;
    return true;
  }

  /** Whether "Xả hết!" is on offer. */
  get canBurst(): boolean {
    return this.now.value >= FULL;
  }

  /** "Xả hết!": at 100 the meter drops to 40 and this is true; below 100 nothing changes. */
  burst(): boolean {
    if (!this.canBurst) return false;
    this.now.value = MOOD.burstTo;
    return true;
  }

  state(): MoodState {
    return { ...this.now };
  }
}

/** Her wanted stars, 0–5, which fade while the manager cannot see her. */
export class Wanted {
  stars = 0;
  private unseen = 0;

  add(by: number): void {
    this.set(this.stars + by);
  }

  /** Sets the stars, and starts the 20 s again. */
  set(to: number): void {
    this.stars = clamp(to, MAX_STARS);
    this.unseen = 0;
  }

  clear(): void {
    this.set(0);
  }

  /** `dt` seconds pass: every 20 s in a row out of the manager's sight take one star; being seen starts the 20 s again. */
  update(dt: number, seen: boolean): void {
    if (seen || this.stars === 0) {
      this.unseen = 0;
      return;
    }
    this.unseen += dt;
    while (this.unseen >= UNSEEN && this.stars > 0) {
      this.unseen -= UNSEEN;
      this.stars -= 1;
    }
    if (this.stars === 0) this.unseen = 0;
  }
}
