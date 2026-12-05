import { voiceFile } from './neuralVoice';
import type { Line, Speaker, Tone } from './pokeBank';

/** What `SpeechSynthesisUtterance` takes: pitch 0–2, rate around 1, volume 0–1. */
export type VoiceSettings = { pitch: number; rate: number; volume: number };
/** The part of a browser voice the choice needs. */
export type VoiceInfo = { name: string; lang: string };

const BASE: Record<Speaker, VoiceSettings> = {
  her: { pitch: 1.1, rate: 1.03, volume: 1 },
  customer: { pitch: 1.0, rate: 1.0, volume: 1 },
  manager: { pitch: 0.88, rate: 1.05, volume: 1 },
  clerk: { pitch: 1.06, rate: 1.0, volume: 1 },
  passerby: { pitch: 1.0, rate: 1.0, volume: 1 },
  police: { pitch: 0.92, rate: 1.0, volume: 1 },
};
const KIND: Record<string, Partial<VoiceSettings>> = {
  obachan: { pitch: 1.04, rate: 1.1 }, neighbour: { pitch: 0.97, rate: 0.9 }, tourist: { rate: 0.95 }, scout: { pitch: 1.05, rate: 1.12 },
  cyclist: { rate: 1.1 },
  granny: { pitch: 0.97, rate: 0.88 }, grandpa: { pitch: 0.84, rate: 0.88 }, student: { pitch: 1.12, rate: 1.06 },
  kid: { pitch: 1.3, rate: 1.04 }, tipsy: { pitch: 0.93, rate: 0.9 }, office: { rate: 1.08 }, worker: { pitch: 0.9 },
  parent: { pitch: 1.08 },
};
const TONE: Record<Tone, VoiceSettings> = {
  normal: { pitch: 1, rate: 1, volume: 1 },
  angry: { pitch: 1.03, rate: 1.08, volume: 1 },
  sarcastic: { pitch: 0.97, rate: 0.92, volume: 1 },
  happy: { pitch: 1.06, rate: 1.03, volume: 1 },
  scared: { pitch: 1.07, rate: 1.1, volume: 0.9 },
  whisper: { pitch: 1, rate: 0.94, volume: 0.5 },
  shout: { pitch: 1.05, rate: 1.1, volume: 1 },
};
const NATURAL = /natural|online|neural|google|enhanced|premium/i;
const MALE = /ichiro|keita|otoya|hattori|daichi|naoki|male/i, FEMALE = /kyoko|nanami|haruka|ayumi|sayaka|o-ren|mizuki|female/i;
const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));

/** How `speaker` says a line in `tone`; `kind` is the kind of customer, which changes their voice. */
export function voiceFor(speaker: Speaker, tone: Tone, kind?: string): VoiceSettings {
  const base = { ...BASE[speaker], ...((speaker === 'customer' || speaker === 'passerby') && kind ? KIND[kind] : {}) }, t = TONE[tone];
  return { pitch: clamp(base.pitch * t.pitch, 0, 2), rate: clamp(base.rate * t.rate, 0.5, 2), volume: clamp(base.volume * t.volume, 0.05, 1) };
}

/** The Japanese voice for `speaker`: a man's for the manager and a woman's for her when the machine has them; null without any. */
export function pickVoice<V extends VoiceInfo>(voices: V[], speaker: Speaker): V | null {
  const japanese = voices.filter(v => v.lang.toLowerCase().replace('_', '-').startsWith('ja'))
    .sort((a, b) => Number(NATURAL.test(b.name)) - Number(NATURAL.test(a.name)));
  if (!japanese.length) return null;
  const male = japanese.filter(v => MALE.test(v.name)), female = japanese.filter(v => FEMALE.test(v.name));
  const other = japanese.filter(v => !male.includes(v) && !female.includes(v));
  const order: Record<Speaker, V[]> = {
    her: [...female, ...other, ...male], manager: [...male, ...other, ...female],
    clerk: [...female.slice(1), ...other, ...female, ...male], customer: [...other, ...male, ...female],
    passerby: [...other, ...female, ...male], police: [...male, ...other, ...female],
  };
  return order[speaker][0] ?? null;
}

/** Whether this machine can speak Japanese: `unknown` while its voices have not loaded yet, which is worth trying. */
export function japaneseVoices(voices: VoiceInfo[]): 'yes' | 'no' | 'unknown' {
  if (!voices.length) return 'unknown';
  return voices.some(v => v.lang.toLowerCase().replace('_', '-').startsWith('ja')) ? 'yes' : 'no';
}

/** Seconds a subtitle of `ja` stays when nothing is spoken. */
export function subtitleTime(ja: string): number {
  return Math.min(7, 1.8 + [...ja].length * 0.07);
}

/**
 * Says lines one after another in Japanese, telling `show` each line as it starts and `show(null)` at the end. A line
 * read beforehand into `voices/` is played from its file; any other is said by the browser's own voice; without a
 * Japanese voice, when muted, or for a line without Japanese, the subtitle alone stays for a while. A new `say` stops
 * what was being said.
 */
export class Voices {
  muted = false;
  private turn = 0;
  private timer: number | undefined;
  private speaking = false;
  private recorded = new Set<string>();
  private audio: HTMLAudioElement | null = null;
  private indexed = false;

  /** `base` is where `voices/` is served from; `missing` is told once when there is no way to speak Japanese at all. */
  constructor(private show: (line: Line | null) => void, private missing?: () => void, private base = '') {
    if (typeof fetch !== 'undefined') {
      fetch(`${base}voices/index.json`).then(r => (r.ok ? r.json() : [])).then((files: unknown) => {
        if (Array.isArray(files)) this.recorded = new Set(files.filter((f): f is string => typeof f === 'string'));
      }).catch(() => {}).finally(() => {
        this.indexed = true;
        this.check();
      });
    }
    if (typeof speechSynthesis === 'undefined') return;
    speechSynthesis.addEventListener?.('voiceschanged', () => this.check());
  }

  /** What the machine can do: `yes`, `no`, or `unknown` before its voices load; `none` with no speech at all. */
  get status(): 'yes' | 'no' | 'unknown' | 'none' {
    if (this.recorded.size) return 'yes';
    return typeof speechSynthesis === 'undefined' ? 'none' : japaneseVoices(speechSynthesis.getVoices());
  }

  say(lines: Line[], kind?: string): void {
    this.stop();
    this.speaking = true;
    const turn = this.turn;
    const next = (i: number) => {
      if (turn !== this.turn) return;
      const line = lines[i];
      if (!line) {
        this.speaking = false;
        this.show(null);
        return;
      }
      this.show(line);
      const after = (seconds: number) => {
        if (turn === this.turn) this.timer = window.setTimeout(() => next(i + 1), seconds * 1000);
      };
      if (this.muted || !line.ja) return after(subtitleTime(line.ja || line.vi));
      this.voice(line, kind ?? line.kind, () => after(0.25), () => after(subtitleTime(line.ja)));
    };
    next(0);
  }

  /** Whether something is being said now. */
  get busy(): boolean {
    return this.speaking;
  }

  /** A short line said in passing, such as the clerk's greeting: only when nothing else is being said, and without a subtitle. */
  aside(line: Line, kind?: string): void {
    if (this.speaking || this.muted || !line.ja || (this.audio && !this.audio.paused)) return;
    if (typeof speechSynthesis !== 'undefined' && speechSynthesis.speaking) return;
    this.voice(line, kind, () => {}, () => {});
  }

  stop(): void {
    this.speaking = false;
    this.turn++;
    clearTimeout(this.timer);
    this.audio?.pause();
    this.audio = null;
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  }

  /** Says `line` from its file when there is one, else with the browser's voice; `spoken` when it is over, `silent` when nothing could say it. */
  private voice(line: Line, kind: string | undefined, spoken: () => void, silent: () => void) {
    const file = voiceFile(line, kind);
    if (file && this.recorded.has(file) && typeof Audio !== 'undefined') {
      const audio = new Audio(`${this.base}voices/${file}`);
      this.audio = audio;
      let over = false;
      const end = (ok: boolean) => {
        if (over) return;
        over = true;
        if (ok) spoken();
        else this.synth(line, kind, spoken, silent);
      };
      audio.onended = () => end(true);
      audio.onerror = () => end(false);
      audio.play().catch(() => end(false));
      return;
    }
    this.synth(line, kind, spoken, silent);
  }

  private synth(line: Line, kind: string | undefined, spoken: () => void, silent: () => void) {
    const synth = typeof speechSynthesis === 'undefined' ? null : speechSynthesis;
    const voices = synth ? synth.getVoices() : [];
    if (!synth || japaneseVoices(voices) === 'no') return silent();
    const utterance = new SpeechSynthesisUtterance(line.ja), voice = pickVoice(voices, line.speaker);
    Object.assign(utterance, voiceFor(line.speaker, line.tone, kind), { lang: voice?.lang ?? 'ja-JP' });
    if (voice) utterance.voice = voice;
    let done = false;
    const end = () => {
      if (done) return;
      done = true;
      spoken();
    };
    utterance.onend = end;
    utterance.onerror = end;
    window.setTimeout(end, (subtitleTime(line.ja) + 6) * 1000);
    synth.speak(utterance);
  }

  private check() {
    if (!this.indexed || !this.missing || this.status !== 'no') return;
    this.missing();
    this.missing = undefined;
  }
}
