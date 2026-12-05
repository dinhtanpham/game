import { distance, type Point } from '../engine/worldCoords';
import { GameClock } from './gameClock';
import type { WalletState } from './interiors';
import { MOOD, Mood, Wanted } from './mood';
import { loadBank, PokeDeck, type Bank, type Branch, type Line, type Side } from './pokeBank';
import POKE_LINES from './pokeLines.json';
import type { Save } from './saveGame';
import { Shift, type PaySlip, type ShiftEvent } from './shift';
import { ShiftDirector, type Raised } from './shiftDirector';
import { CAUGHT, MISCHIEF, type Choice, type Gesture, type Mischief, type Who } from './situations';
import type { StoreCrowd } from './storeCrowd';
import type { StoreLayout } from './storeLayout';
import { CHASE_STARS, type StoreStaff } from './storeStaff';
import type { StreetSituation } from './streetSituations';

export type SpotId = 'exit' | 'shop' | 'rest' | 'eat' | 'clock' | 'nap' | 'mic' | 'snack' | 'pick';
/** What her life tells the game to show: `pick` of a `choice` applies the choice at `index` of `labels`, once, and gives what follows. */
export type LifeEvent =
  | { type: 'toast'; text: string }
  | { type: 'phone'; text: string; route: boolean; lines: Line[] }
  | { type: 'choice'; title: string; line: string; opening: Line; kind?: string; labels: string[]; pick(index: number): LifeEvent[] }
  | { type: 'speech'; lines: Line[]; kind?: string }
  | { type: 'slip'; slip: PaySlip; lightDays: number }
  | { type: 'gesture'; gesture: Gesture }
  | { type: 'light' };
/** The work store as it is built each time she walks in. */
export type WorkStore = { layout: StoreLayout; crowd: StoreCrowd; staff: StoreStaff };

const TALK_BACK_STARS = 2, HEAD_START = 3, BURST_STILL = 2, TILL_REACH = 1, NAP = 30, JUST_IN = 2;

const WHO: Record<Who, { title: string; name: string }> = {
  customer: { title: 'Khách hàng', name: 'khách' },
  manager: { title: 'Quản lý (店長)', name: 'quản lý' },
  clerk: { title: 'Đồng nghiệp', name: 'đồng nghiệp' },
  fryer: { title: 'Nồi chiên', name: 'nồi chiên' },
};
/** The two buttons of every card: doing as told, and doing it her way. */
export const LABELS = ['Normal', 'Phá cách'];
/** The lines Poke keeps, as shipped with the game. */
export const POKE_BANK: Bank = loadBank(POKE_LINES).bank;
const BURST = '“AAAAAAA!!!” Xả hết! Cả cửa hàng đứng hình hai giây. Nhẹ hẳn cả người.';

/** What she can eat at home of what she bought, and how much each eases the meter. */
export const FOOD = ['onigiri', 'famichiki', 'bento', 'pudding', 'sushi', 'wagyu', 'strawberry', 'ramen', 'snacks'];
const EASE = 4;
const FOOD_NAMES: Record<string, string> = {
  onigiri: 'cơm nắm', famichiki: 'Famichiki', bento: 'cơm hộp', pudding: 'pudding', sushi: 'sushi', wagyu: 'thịt bò nướng',
  strawberry: 'dâu tây', ramen: 'ramen', snacks: 'Pocky',
};
const NOTHING_TO_EAT = 'Chưa có gì để ăn. Ghé cửa hàng mua chút gì nhé!';

const mischief = (id: Mischief['id']) => MISCHIEF.find(m => m.id === id)!;
const toast = (text: string): LifeEvent => ({ type: 'toast', text });

/**
 * Her working day in one object: the clock, the phone call, punching in, the situations and their choices, the
 * meter, the stars and the manager after her, the payslip, sleep and the save. It shows nothing itself: everything
 * to show comes back as `LifeEvent`s. The store's crowd and staff are moved by the game, before `update`.
 */
export class WorkLife {
  readonly clock: GameClock;
  readonly shift: Shift;
  readonly mood: Mood;
  readonly wanted = new Wanted();
  private store: WorkStore | null = null;
  private director: ShiftDirector | null = null;
  private used: number[];
  private today: number;
  private walkedOut = false;
  private cornered = false;
  /** Counts the catches, so that the card of an earlier one stays dead. */
  private catches = 0;
  private told: number[];
  private deck: PokeDeck;

  /** A `save` puts the clock, the shift, the meter and `wallet` back as they were; the stars are not kept. */
  constructor(private wallet: WalletState, save: Save | null, private random: () => number, bank: Bank = POKE_BANK) {
    this.deck = new PokeDeck(bank, random);
    this.clock = new GameClock(save?.clock);
    this.shift = new Shift(save?.shift);
    this.mood = new Mood(save?.mood);
    this.used = [...save?.used ?? []];
    this.told = save && save.shift.day === save.clock.day ? [...save.told ?? []] : [];
    this.today = save ? save.shift.day : this.clock.day;
    if (!save) return;
    wallet.yen = save.yen;
    wallet.items = { ...save.items };
  }

  /** The situation waiting for her in the store, to mark where it is; null when there is none. */
  get raised(): Raised | null {
    return this.director?.raised ?? null;
  }

  /** She walked into the work store, which was built anew. */
  enterStore(store: WorkStore): void {
    this.store = store;
    this.director?.rebind(store.crowd, store.staff);
  }

  /** She walked out or was moved out: nothing stays raised or after her in there. Walking out on her shift is mischief, once a shift. */
  leaveStore(): LifeEvent[] {
    const store = this.store;
    if (!store) return [];
    this.director?.close();
    store.staff.pursue(null, 0);
    store.staff.tend(1, false);
    this.store = null;
    this.cornered = false;
    if (this.shift.phase !== 'working' || this.walkedOut) return [];
    this.walkedOut = true;
    return this.act(mischief('walkout'));
  }

  /** Moves her day on by `dt` seconds with her at `player`; nothing moves while `paused`. */
  update(dt: number, player: Point, paused: boolean): LifeEvent[] {
    if (paused) return [];
    const events: LifeEvent[] = [];
    this.clock.tick(dt);
    if (this.clock.day !== this.today) {
      this.hear(this.shift.update({ day: this.clock.day, minute: 0 }), events);
      this.mood.newDay();
      this.today = this.clock.day;
      this.told = [];
    }
    this.hear(this.shift.update(this.clock), events);
    const store = this.store;
    if (!store) {
      this.wanted.update(dt, false);
      return events;
    }
    const { staff } = store, working = this.shift.phase === 'working';
    if (working) this.direct(dt, store, events);
    const second = store.layout.registers[1];
    staff.tend(1, working && second !== undefined && distance(player, second.staff) <= TILL_REACH);
    staff.pursue(player, this.wanted.stars);
    this.wanted.update(dt, this.wanted.stars >= CHASE_STARS && staff.sees(player));
    if (!staff.caught) this.cornered = false;
    else if (!this.cornered) events.push(...this.caught());
    return events;
  }

  /** What F would do with her at `player` and the game's `spot` there, or null to leave the prompt to the game. */
  prompt(player: Point, spot: SpotId | null): string | null {
    const raised = this.near(player);
    if (raised) return `Nói chuyện với ${WHO[raised.situation.who].name}`;
    const working = this.shift.phase === 'working';
    if (spot === 'clock') return this.shift.canPunchIn(this.clock) ? 'Bấm thẻ vào ca' : this.canLeave() ? 'Bấm thẻ về sớm' : null;
    if (spot === 'snack' || spot === 'nap' || spot === 'mic') return working ? mischief(spot).label : null;
    return null;
  }

  /** Does what `prompt` offered, and sleeps at `rest`; null when the press is for the game to handle. */
  interact(player: Point, spot: SpotId | null): LifeEvent[] | null {
    const raised = this.near(player);
    if (raised) return [this.ask(raised)];
    if (spot === 'rest') return this.sleep();
    if (spot === 'eat') return this.eat();
    if (spot === 'clock') {
      if (this.shift.canPunchIn(this.clock)) return this.punchIn();
      return this.canLeave() ? this.punchOut(false) : null;
    }
    if ((spot !== 'snack' && spot !== 'nap' && spot !== 'mic') || this.shift.phase !== 'working') return null;
    if (spot === 'snack') this.wallet.items.onigiri = (this.wallet.items.onigiri ?? 0) + 1;
    if (spot === 'nap') this.clock.tick(NAP);
    return this.act(mischief(spot));
  }

  /** A chaser reached her, in the store or on the street: she answers meekly, or talks back and gets a head start. */
  caught(): LifeEvent[] {
    this.cornered = true;
    const catchId = ++this.catches;
    return [this.card(WHO.manager.title, this.deck.caughtOpening(), () => this.cornered && this.catches === catchId, side => {
      this.cornered = false;
      const { branch, choice } = this.deck.caught(side);
      const events = this.act(choice, branch);
      if (choice === CAUGHT.meek) this.wanted.clear();
      else {
        this.wanted.set(TALK_BACK_STARS);
        this.store?.staff.stall(HEAD_START);
      }
      return events;
    })];
  }

  /** Someone stopped her on the street with `situation`: a card of Normal and Phá cách, answered once. */
  streetCard(situation: StreetSituation): LifeEvent {
    const title = situation.who === 'police' ? 'Cảnh sát' : 'Người qua đường';
    let open = true;
    return this.card(title, this.deck.streetOpening(situation.id), () => open, side => {
      open = false;
      const { branch, choice } = this.deck.street(situation.id, side);
      return this.act(choice, branch, situation.kind);
    }, situation.kind);
  }

  /** The police caught her on the street: saying sorry clears the stars; talking back keeps two. No fine, ever. */
  policeCaught(): LifeEvent[] {
    let open = true;
    return [this.card('Cảnh sát', this.deck.policeOpening(), () => open, side => {
      open = false;
      const { branch, choice } = this.deck.policeCaught(side);
      const events = this.act(choice, branch);
      if (side === 'normal') this.wanted.clear();
      else this.wanted.set(TALK_BACK_STARS);
      return events;
    })];
  }

  /** The chase on the street gave up: the stars are gone. */
  escaped(): LifeEvent[] {
    this.wanted.clear();
    this.cornered = false;
    return [];
  }

  /** "Xả hết!": at 100 the meter drops to 40 and the store stands still for two seconds; below 100 nothing happens. */
  burst(): LifeEvent[] {
    if (!this.mood.burst()) return [];
    this.store?.crowd.freeze(BURST_STILL);
    this.store?.staff.stall(BURST_STILL);
    return [{ type: 'gesture', gesture: 'shout' }, toast(BURST)];
  }

  /** At home she eats one thing she bought, which eases the meter a little; it costs nothing more. */
  eat(): LifeEvent[] {
    const food = FOOD.find(id => (this.wallet.items[id] ?? 0) > 0);
    if (!food) return [toast(NOTHING_TO_EAT)];
    this.wallet.items[food] -= 1;
    if (!this.wallet.items[food]) delete this.wallet.items[food];
    const light = this.vent(EASE);
    return [{ type: 'gesture', gesture: 'eat' }, toast(`Măm măm... ${FOOD_NAMES[food] ?? food} ngon quá! Nhẹ người hơn một chút.`), ...light];
  }

  /** She sleeps until 08:00: the stars are gone, and a shift left unfinished is settled by the next `update`. */
  sleep(): LifeEvent[] {
    this.director?.close();
    this.store?.staff.pursue(null, 0);
    this.wanted.clear();
    this.cornered = false;
    this.clock.sleep();
    return [toast(`Ngủ một mạch tới sáng. Ngày ${this.clock.day}, ${this.clock.label()} rồi!`)];
  }

  save(): Save {
    return {
      v: 1, clock: this.clock.state(), shift: this.shift.state(), mood: this.mood.state(),
      yen: this.wallet.yen, items: { ...this.wallet.items }, used: this.director ? this.director.used : [...this.used],
      ...(this.toldToday().length ? { told: this.toldToday() } : {}),
    };
  }

  /** Turns what the shift says into what the game shows: the call, the payslip, the manager's voicemail. */
  private hear(told: ShiftEvent[], events: LifeEvent[]) {
    for (const e of told) {
      if (e.type === 'ping') events.push(this.phone('ping', true));
      else if (e.type === 'ended') events.push(...this.pay(e.slip));
      else events.push(...this.vent(MOOD.skipped), this.phone('voicemail', false));
    }
  }

  private phone(kind: 'ping' | 'voicemail', route: boolean): LifeEvent {
    const lines = this.deck.said(kind);
    return { type: 'phone', text: lines.map(l => l.vi).join(' '), route, lines };
  }

  /** Runs the one director of this shift, made the first time she is in the store while working. */
  private direct(dt: number, store: WorkStore, events: LifeEvent[]) {
    this.director ??= new ShiftDirector(store.layout, store.crowd, store.staff, this.random, this.used, this.told);
    for (const e of this.director.update(dt, { minute: this.clock.minute, late: this.shift.late })) {
      const who = WHO[e.raised.situation.who];
      if (e.type === 'raised') events.push(toast(`${who.title} đang gọi kìa!`));
      else {
        this.wanted.add(1);
        events.push(toast(`Lờ ${who.name} luôn, coi như không nghe thấy gì.`), ...this.vent(MOOD.ignored));
      }
    }
  }

  /** The ids of the late and closing rows already told this shift. */
  private toldToday(): number[] {
    return this.director ? this.director.told : this.told;
  }

  private near(player: Point): Raised | null {
    return this.director?.near(player) ?? null;
  }

  /** Whether the time clock lets her out early: not in the two minutes after punching in, so that a second press does not undo the first. */
  private canLeave(): boolean {
    const { phase, day, inAt } = this.shift.state();
    return phase === 'working' && (this.clock.day !== day || this.clock.minute - inAt >= JUST_IN);
  }

  private punchIn(): LifeEvent[] {
    this.shift.punchIn(this.clock);
    const at = this.clock.label();
    return [toast(this.shift.late ? `Tít! Vào ca lúc ${at}. Trễ mất rồi, quản lý đang nhìn đồng hồ kìa.` : `Tít! Vào ca lúc ${at}. 「おはようございます！」`)];
  }

  /** She punches out before 15:00, paid to the minute or `inFull`; nothing when she is not working. */
  private punchOut(inFull: boolean): LifeEvent[] {
    return this.shift.phase === 'working' ? this.pay(this.shift.punchOut(this.clock, inFull)) : [];
  }

  /** The shift is over: its pay goes into the wallet, and its director goes, leaving the rows it used. */
  private pay(slip: PaySlip): LifeEvent[] {
    this.wallet.yen += slip.pay;
    if (this.director) {
      this.director.close();
      this.used = this.director.used;
      this.director = null;
    }
    this.told = [];
    this.walkedOut = false;
    return [{ type: 'slip', slip, lightDays: this.mood.lightDays }];
  }

  private vent(by: number): LifeEvent[] {
    return this.mood.vent(by) ? [{ type: 'light' }] : [];
  }

  /**
   * Applies what a choice or a piece of mischief does to the meter and the stars, and tells its gesture and its reply;
   * a choice acted out by Poke's `branch` is told in its lines and with its gesture instead.
   */
  private act(done: { reply: string; endure?: number; vent?: number; stars?: number; gesture?: Gesture }, branch?: Branch, kind?: string): LifeEvent[] {
    const events: LifeEvent[] = [];
    if (done.endure) this.mood.endure(done.endure);
    const light = done.vent ? this.vent(done.vent) : [];
    if (done.stars) this.wanted.add(done.stars);
    const gesture = branch ? branch.gesture ?? done.gesture : done.gesture;
    if (gesture) events.push({ type: 'gesture', gesture });
    events.push(branch ? { type: 'speech', lines: branch.lines, ...(kind ? { kind } : {}) } : toast(done.reply), ...light);
    return events;
  }

  private ask(raised: Raised): LifeEvent {
    const { situation } = raised;
    return this.card(WHO[situation.who].title, this.deck.opening(situation.id), () => this.director?.raised === raised, side => {
      const { branch, choice } = this.deck.branch(situation.id, side);
      const events = this.act(choice, branch, situation.kind);
      if (choice.effect === 'freeForAll') this.store?.crowd.scatter();
      this.director?.settle();
      if (choice.effect === 'punchOut') events.push(...this.punchOut(true));
      return events;
    }, situation.kind);
  }

  /** A card of Normal and Phá cách after `opening`: the first pick made while it is still `open` is applied, and no other. */
  private card(title: string, opening: Line, open: () => boolean, apply: (side: Side) => LifeEvent[], kind?: string): LifeEvent {
    let picked = false;
    return {
      type: 'choice', title, line: opening.vi, opening, ...(kind ? { kind } : {}), labels: [...LABELS],
      pick: index => {
        if (picked || (index !== 0 && index !== 1) || !open()) return [];
        picked = true;
        return apply(index === 0 ? 'normal' : 'wild');
      },
    };
  }
}
