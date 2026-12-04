import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadBank, SPEAKERS, TONES } from './pokeBank';
import { fnv1a, GREETINGS, neuralVoice, voiceFile, voiceJobs } from './neuralVoice';
import { SITUATIONS } from './situations';
import { POKE_BANK } from './workLife';

test('she and the women speak with Nanami, the manager and the men with Keita', () => {
  assert.equal(neuralVoice('her', 'normal').voice, 'ja-JP-NanamiNeural');
  assert.equal(neuralVoice('clerk', 'normal').voice, 'ja-JP-NanamiNeural');
  assert.equal(neuralVoice('manager', 'normal').voice, 'ja-JP-KeitaNeural');
  assert.equal(neuralVoice('customer', 'normal', 'granny').voice, 'ja-JP-NanamiNeural');
  assert.equal(neuralVoice('customer', 'normal', 'grandpa').voice, 'ja-JP-KeitaNeural');
  assert.equal(neuralVoice('customer', 'normal', 'kid').voice, 'ja-JP-NanamiNeural');
});

test('tones and kinds move the voice a little, never far enough to sound like a machine', () => {
  for (const speaker of SPEAKERS) for (const tone of TONES) for (const kind of [undefined, 'granny', 'grandpa', 'kid', 'tipsy', 'student', 'office', 'worker', 'parent']) {
    const v = neuralVoice(speaker, tone, kind);
    assert.ok(Math.abs(v.rate) <= 30 && Math.abs(v.pitch) <= 45 && v.volume >= -50 && v.volume <= 20, `${speaker} ${tone} ${kind}: ${JSON.stringify(v)}`);
  }
  assert.ok(neuralVoice('her', 'whisper').volume < neuralVoice('her', 'normal').volume);
  assert.ok(neuralVoice('her', 'angry').rate > neuralVoice('her', 'normal').rate);
  assert.notDeepEqual(neuralVoice('customer', 'normal', 'granny'), neuralVoice('customer', 'normal', 'parent'));
});

test('a line has one file name, the same every time, and another voice or text gives another', () => {
  assert.equal(fnv1a('a'), 'e40c292c');
  assert.equal(fnv1a('日本'), fnv1a('日本'));
  const line = { speaker: 'her' as const, tone: 'normal' as const, ja: 'はい。', vi: 'Vâng.' };
  assert.match(voiceFile(line)!, /^[0-9a-f]{8}\.mp3$/);
  assert.equal(voiceFile(line), voiceFile({ ...line, vi: 'khác' }));
  assert.notEqual(voiceFile(line), voiceFile({ ...line, tone: 'angry' }));
  assert.notEqual(voiceFile({ ...line, speaker: 'customer' }, 'granny'), voiceFile({ ...line, speaker: 'customer' }, 'kid'));
  assert.equal(voiceFile({ ...line, ja: '' }), null);
});

test('the jobs cover every Japanese line of the bank, with the kind of its customer, and the greetings, each once', () => {
  const jobs = voiceJobs(POKE_BANK), files = new Set(jobs.map(j => j.file));
  assert.equal(files.size, jobs.length);
  for (const s of SITUATIONS) {
    const lines = POKE_BANK.situations[s.id];
    for (const line of [...lines.openings, ...lines.normal.flatMap(b => b.lines), ...lines.wild.flatMap(b => b.lines)]) {
      assert.ok(files.has(voiceFile(line, s.kind)!), `${s.id}: ${line.ja}`);
    }
  }
  for (const line of [...POKE_BANK.caught.openings, ...POKE_BANK.ping.flat(), ...GREETINGS]) assert.ok(files.has(voiceFile(line)!), line.ja);
  assert.equal(voiceJobs(loadBank({}).bank).length, GREETINGS.length);
});
