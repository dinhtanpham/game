import type { Line, Speaker, Tone } from './pokeBank';

/** What `SpeechSynthesisUtterance` takes: pitch 0–2, rate around 1, volume 0–1. */
export type VoiceSettings = { pitch: number; rate: number; volume: number };
/** The part of a browser voice the choice needs. */
export type VoiceInfo = { name: string; lang: string };

const BASE: Record<Speaker, VoiceSettings> = {
  her: { pitch: 1.25, rate: 1.05, volume: 1 },
  customer: { pitch: 1.0, rate: 1.0, volume: 1 },
  manager: { pitch: 0.7, rate: 1.1, volume: 1 },
  clerk: { pitch: 1.15, rate: 1.0, volume: 1 },
};
const KIND: Record<string, Partial<VoiceSettings>> = {
  granny: { pitch: 1.1, rate: 0.8 }, grandpa: { pitch: 0.65, rate: 0.8 }, student: { pitch: 1.3, rate: 1.1 },
  kid: { pitch: 1.7, rate: 1.1 }, tipsy: { pitch: 0.85, rate: 0.85 }, office: { rate: 1.15 }, worker: { pitch: 0.8 },
  parent: { pitch: 1.2 },
};
const TONE: Record<Tone, VoiceSettings> = {
  normal: { pitch: 1, rate: 1, volume: 1 },
  angry: { pitch: 1.05, rate: 1.15, volume: 1 },
  sarcastic: { pitch: 0.95, rate: 0.85, volume: 1 },
  happy: { pitch: 1.12, rate: 1.05, volume: 1 },
  scared: { pitch: 1.15, rate: 1.2, volume: 0.9 },
  whisper: { pitch: 1, rate: 0.9, volume: 0.45 },
  shout: { pitch: 1.1, rate: 1.2, volume: 1 },
};
const MALE = /ichiro|keita|otoya|hattori|daichi|naoki|male/i, FEMALE = /kyoko|nanami|haruka|ayumi|sayaka|o-ren|mizuki|female/i;
const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));

/** How `speaker` says a line in `tone`; `kind` is the kind of customer, which changes their voice. */
export function voiceFor(speaker: Speaker, tone: Tone, kind?: string): VoiceSettings {
  const base = { ...BASE[speaker], ...(speaker === 'customer' && kind ? KIND[kind] : {}) }, t = TONE[tone];
  return { pitch: clamp(base.pitch * t.pitch, 0, 2), rate: clamp(base.rate * t.rate, 0.5, 2), volume: clamp(base.volume * t.volume, 0.05, 1) };
}

/** The Japanese voice for `speaker`: a man's for the manager and a woman's for her when the machine has them; null without any. */
export function pickVoice<V extends VoiceInfo>(voices: V[], speaker: Speaker): V | null {
  const japanese = voices.filter(v => v.lang.toLowerCase().replace('_', '-').startsWith('ja'));
  if (!japanese.length) return null;
  const male = japanese.filter(v => MALE.test(v.name)), female = japanese.filter(v => FEMALE.test(v.name));
  const other = japanese.filter(v => !male.includes(v) && !female.includes(v));
  const order: Record<Speaker, V[]> = {
    her: [...female, ...other, ...male], manager: [...male, ...other, ...female],
    clerk: [...female.slice(1), ...other, ...female, ...male], customer: [...other, ...male, ...female],
  };
  return order[speaker][0] ?? null;
}

/** Seconds a subtitle of `ja` stays when nothing is spoken. */
export function subtitleTime(ja: string): number {
  return Math.min(7, 1.8 + [...ja].length * 0.07);
}

/**
 * Says lines one after another in Japanese through the browser's voices, telling `show` each line as it starts and
 * `show(null)` at the end. Without a Japanese voice, when muted, or for a line without Japanese, the subtitle alone
 * stays for a while. A new `say` stops what was being said.
 */
export class Voices {
  muted = false;
  private turn = 0;
  private timer: number | undefined;

  constructor(private show: (line: Line | null) => void) {}

  say(lines: Line[], kind?: string): void {
    this.stop();
    const turn = this.turn;
    const next = (i: number) => {
      if (turn !== this.turn) return;
      const line = lines[i];
      if (!line) {
        this.show(null);
        return;
      }
      this.show(line);
      const synth = typeof speechSynthesis === 'undefined' ? null : speechSynthesis;
      const voice = synth && pickVoice(synth.getVoices(), line.speaker);
      if (!synth || !voice || this.muted || !line.ja) {
        this.timer = window.setTimeout(() => next(i + 1), subtitleTime(line.ja || line.vi) * 1000);
        return;
      }
      const utterance = new SpeechSynthesisUtterance(line.ja);
      Object.assign(utterance, voiceFor(line.speaker, line.tone, kind), { voice, lang: voice.lang });
      let done = false;
      const end = () => {
        if (done) return;
        done = true;
        this.timer = window.setTimeout(() => next(i + 1), 250);
      };
      utterance.onend = end;
      utterance.onerror = end;
      this.timer = window.setTimeout(end, (subtitleTime(line.ja) + 6) * 1000);
      synth.speak(utterance);
    };
    next(0);
  }

  stop(): void {
    this.turn++;
    clearTimeout(this.timer);
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  }
}
