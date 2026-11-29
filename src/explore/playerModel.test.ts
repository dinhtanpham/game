import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PlayerModel } from './playerModel';

test('whether her model is shown can be read as well as set', () => {
  const visible = Object.getOwnPropertyDescriptor(PlayerModel.prototype, 'visible');
  assert.equal(typeof visible?.get, 'function');
  assert.equal(typeof visible?.set, 'function');
});

test('a gesture she does not know leaves her as she is', () => {
  const play = PlayerModel.prototype.play as (this: unknown, action: string | null) => void;
  const her = { action: null as string | null, actionTime: 0, stopping: false };
  for (const name of ['dance', 'toString', '']) play.call(her, name);
  assert.deepEqual(her, { action: null, actionTime: 0, stopping: false });
  play.call(her, 'scan');
  her.actionTime = 0.5;
  play.call(her, 'moonwalk');
  assert.deepEqual(her, { action: 'scan', actionTime: 0.5, stopping: false });
});
