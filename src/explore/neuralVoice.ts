import type { Bank, Line, Speaker, Tone } from './pokeBank';
import { SITUATIONS } from './situations';
import { STREET_SITUATIONS } from './streetSituations';

/**
 * The recorded voices: every Japanese line of Poke's bank is read once, before the game is published, by one of two
 * natural Japanese voices, a little faster, slower, higher or lower for who says it and how. The game plays the file
 * and falls back to the browser's own voice when there is none.
 */
export type NeuralVoice = { voice: 'ja-JP-NanamiNeural' | 'ja-JP-KeitaNeural'; rate: number; pitch: number; volume: number };
export type VoiceJob = NeuralVoice & { file: string; text: string };

const NANAMI = 'ja-JP-NanamiNeural', KEITA = 'ja-JP-KeitaNeural';
type Shift = { rate?: number; pitch?: number; volume?: number };
const SPEAKER: Record<Speaker, NeuralVoice> = {
  her: { voice: NANAMI, rate: 5, pitch: 0, volume: 0 },
  clerk: { voice: NANAMI, rate: 0, pitch: 12, volume: 0 },
  manager: { voice: KEITA, rate: 5, pitch: -8, volume: 0 },
  customer: { voice: KEITA, rate: 0, pitch: 4, volume: 0 },
  passerby: { voice: KEITA, rate: 0, pitch: 0, volume: 0 },
  police: { voice: KEITA, rate: 0, pitch: -4, volume: 0 },
};
const KIND: Record<string, Partial<NeuralVoice>> = {
  granny: { voice: NANAMI, rate: -15, pitch: -10 }, parent: { voice: NANAMI, pitch: -4 }, kid: { voice: NANAMI, rate: 5, pitch: 30 },
  grandpa: { voice: KEITA, rate: -15, pitch: -14 }, tipsy: { voice: KEITA, rate: -12, pitch: -4 }, student: { voice: KEITA, rate: 8, pitch: 16 },
  office: { voice: KEITA, rate: 8 }, worker: { voice: KEITA, pitch: -10 },
  obachan: { voice: NANAMI, rate: 10, pitch: -6 }, neighbour: { voice: NANAMI, rate: -10, pitch: -12 }, tourist: { voice: KEITA, rate: -5, pitch: 6 },
  scout: { voice: KEITA, rate: 12, pitch: 8 }, cyclist: { voice: KEITA, rate: 8, pitch: -4 },
};
const TONE: Record<Tone, Shift> = {
  normal: {}, angry: { rate: 10, volume: 10 }, sarcastic: { rate: -10, pitch: -3 }, happy: { rate: 5, pitch: 8 },
  scared: { rate: 12, pitch: 10, volume: -10 }, whisper: { rate: -8, volume: -45 }, shout: { rate: 10, pitch: 8, volume: 20 },
};

/** Who reads a line said by `speaker` in `tone`; `kind` is the kind of customer. */
export function neuralVoice(speaker: Speaker, tone: Tone, kind?: string): NeuralVoice {
  const base = { ...SPEAKER[speaker], ...((speaker === 'customer' || speaker === 'passerby') && kind ? KIND[kind] : {}) }, t = TONE[tone];
  return { voice: base.voice, rate: base.rate + (t.rate ?? 0), pitch: base.pitch + (t.pitch ?? 0), volume: base.volume + (t.volume ?? 0) };
}

/** FNV-1a over the UTF-8 bytes of `text`, as eight hex digits. */
export function fnv1a(text: string): string {
  let hash = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(text)) hash = Math.imul(hash ^ byte, 0x01000193) >>> 0;
  return hash.toString(16).padStart(8, '0');
}

/** The file of `line` read in its voice, or null for a line with nothing in Japanese. */
export function voiceFile(line: Line, kind?: string): string | null {
  if (!line.ja) return null;
  const v = neuralVoice(line.speaker, line.tone, kind ?? line.kind);
  return `${fnv1a(`${v.voice}|${v.rate}|${v.pitch}|${v.volume}|${line.ja}`)}.mp3`;
}

/** What the clerks say as customers come and go, a few ways each. */
export const GREETINGS: Line[] = [
  ['いらっしゃいませー。', 'Xin chào quý khách.'], ['いらっしゃいませ、こんにちはー。', 'Xin chào, chào buổi trưa ạ.'],
  ['いらっしゃいませー！', 'Kính chào quý khách!'], ['ありがとうございましたー。', 'Cảm ơn quý khách.'],
  ['ありがとうございました、またお越しくださいませー。', 'Cảm ơn, hẹn gặp lại quý khách.'], ['ありがとうございましたー！', 'Cảm ơn quý khách ạ!'],
].map(([ja, vi]) => ({ speaker: 'clerk', tone: 'happy', ja, vi }));

/** Every line to be read, each file once: the bank's, with the kind of customer of its situation, and the greetings. */
export function voiceJobs(bank: Bank): VoiceJob[] {
  const jobs = new Map<string, VoiceJob>();
  const add = (line: Line, kind?: string) => {
    const file = voiceFile(line, kind);
    if (file && !jobs.has(file)) jobs.set(file, { ...neuralVoice(line.speaker, line.tone, kind ?? line.kind), file, text: line.ja });
  };
  for (const s of SITUATIONS) {
    const lines = bank.situations[s.id];
    if (!lines) continue;
    for (const line of [...lines.openings, ...lines.normal.flatMap(b => b.lines), ...lines.wild.flatMap(b => b.lines)]) add(line, s.kind);
  }
  for (const s of STREET_SITUATIONS) {
    const lines = bank.street[s.id];
    if (!lines) continue;
    for (const line of [...lines.openings, ...lines.normal.flatMap(b => b.lines), ...lines.wild.flatMap(b => b.lines)]) add(line, s.kind);
  }
  const { caught, ping, voicemail, policeCaught } = bank;
  for (const line of [...policeCaught.openings, ...policeCaught.normal.flatMap(b => b.lines), ...policeCaught.wild.flatMap(b => b.lines)]) add(line);
  for (const line of [...caught.openings, ...caught.normal.flatMap(b => b.lines), ...caught.wild.flatMap(b => b.lines), ...ping.flat(), ...voicemail.flat(), ...GREETINGS, ...bank.gossip.flat()]) add(line);
  return [...jobs.values()];
}
