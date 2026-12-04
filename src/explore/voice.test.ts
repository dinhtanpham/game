import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SPEAKERS, TONES } from './pokeBank';
import { japaneseVoices, pickVoice, subtitleTime, voiceFor } from './voice';

test('every speaker in every tone gets a voice the browser accepts', () => {
  for (const speaker of SPEAKERS) for (const tone of TONES) for (const kind of [undefined, 'granny', 'kid', 'tipsy', 'student']) {
    const v = voiceFor(speaker, tone, kind);
    assert.ok(v.pitch >= 0 && v.pitch <= 2 && v.rate >= 0.5 && v.rate <= 2 && v.volume > 0 && v.volume <= 1, `${speaker} ${tone} ${kind}: ${JSON.stringify(v)}`);
  }
});

test('the tone of a line changes how it is said', () => {
  const plain = voiceFor('her', 'normal');
  assert.ok(voiceFor('her', 'whisper').volume < plain.volume);
  assert.ok(voiceFor('her', 'angry').rate > plain.rate);
  assert.ok(voiceFor('her', 'sarcastic').rate < plain.rate);
  assert.ok(voiceFor('her', 'happy').pitch > plain.pitch);
  assert.ok(voiceFor('manager', 'normal').pitch < plain.pitch, 'the manager speaks lower than she does');
  assert.ok(voiceFor('customer', 'normal', 'kid').pitch > voiceFor('customer', 'normal').pitch);
  assert.ok(voiceFor('customer', 'normal', 'granny').rate < voiceFor('customer', 'normal').rate);
});

test('Japanese voices are shared out so that she and the manager sound different when there are two', () => {
  const voices = [{ name: 'Google 日本語', lang: 'ja-JP' }, { name: 'Microsoft Ichiro', lang: 'ja-JP' }, { name: 'Samantha', lang: 'en-US' }, { name: 'Kyoko', lang: 'ja-JP' }];
  assert.equal(pickVoice(voices, 'manager')?.name, 'Microsoft Ichiro');
  assert.equal(pickVoice(voices, 'her')?.name, 'Kyoko');
  assert.ok(pickVoice(voices, 'customer')?.lang.startsWith('ja'));
  assert.equal(pickVoice([{ name: 'Samantha', lang: 'en-US' }], 'her'), null);
  assert.equal(pickVoice([{ name: 'Kyoko', lang: 'ja-JP' }], 'manager')?.name, 'Kyoko');
});

test('a subtitle stays long enough to read, and longer for longer lines', () => {
  assert.ok(subtitleTime('はい') >= 1.8);
  assert.ok(subtitleTime('あ'.repeat(60)) > subtitleTime('はい'));
  assert.ok(subtitleTime('あ'.repeat(80)) <= 7);
});

test('whether Japanese can be spoken: yes with a Japanese voice, worth trying before the voices have loaded, no without one', () => {
  assert.equal(japaneseVoices([{ name: 'Kyoko', lang: 'ja-JP' }]), 'yes');
  assert.equal(japaneseVoices([{ name: 'Google 日本語', lang: 'ja_JP' }]), 'yes');
  assert.equal(japaneseVoices([]), 'unknown');
  assert.equal(japaneseVoices([{ name: 'Samantha', lang: 'en-US' }]), 'no');
});
