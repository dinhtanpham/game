// Reads every Japanese line of Poke's bank aloud into public/voices/, with Microsoft Edge's natural voices through the
// `edge-tts` command (pip install edge-tts; set EDGE_TTS to its path when it is not on PATH). Files already there are
// kept, so a run only reads new lines. Writes public/voices/index.json, the list the game plays from.
//
//   npx tsx scripts/voices.ts
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { voiceJobs, type VoiceJob } from '../src/explore/neuralVoice';
import { POKE_BANK } from '../src/explore/workLife';

const OUT = join(import.meta.dirname, '..', 'public', 'voices'), AT_ONCE = 6, TRIES = 3;
const signed = (n: number, unit: string) => `${n >= 0 ? '+' : ''}${n}${unit}`;

function read(job: VoiceJob): Promise<boolean> {
  return new Promise(resolve => {
    const child = spawn(process.env.EDGE_TTS ?? 'edge-tts', [
      '--voice', job.voice, `--rate=${signed(job.rate, '%')}`, `--pitch=${signed(job.pitch, 'Hz')}`, `--volume=${signed(job.volume, '%')}`,
      '--text', job.text, '--write-media', join(OUT, job.file),
    ], { stdio: 'ignore' });
    child.on('error', () => resolve(false));
    child.on('exit', code => resolve(code === 0));
  });
}

mkdirSync(OUT, { recursive: true });
const jobs = voiceJobs(POKE_BANK), todo = jobs.filter(j => !existsSync(join(OUT, j.file)));
console.log(`${jobs.length} lines, ${todo.length} to read`);
let done = 0, failed = 0;
await Promise.all(Array.from({ length: AT_ONCE }, async () => {
  for (let job = todo.shift(); job; job = todo.shift()) {
    let ok = false;
    for (let i = 0; i < TRIES && !ok; i++) ok = await read(job);
    if (ok) done++;
    else failed++;
  }
}));
const wanted = new Set(jobs.map(j => j.file));
const files = readdirSync(OUT).filter(f => wanted.has(f)).sort();
writeFileSync(join(OUT, 'index.json'), JSON.stringify(files));
console.log(`read ${done}, failed ${failed}; ${files.length} of ${jobs.length} lines have a voice`);
