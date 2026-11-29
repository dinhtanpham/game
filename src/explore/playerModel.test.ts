import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PlayerModel } from './playerModel';

test('whether her model is shown can be read as well as set', () => {
  const visible = Object.getOwnPropertyDescriptor(PlayerModel.prototype, 'visible');
  assert.equal(typeof visible?.get, 'function');
  assert.equal(typeof visible?.set, 'function');
});
