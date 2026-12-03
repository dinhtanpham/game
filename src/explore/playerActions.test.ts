import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ACTIONS, actionPose, type ActionPose, type PlayerAction } from './playerActions';
import { HEAD_HEIGHT, HEIGHT, RIG } from './playerProportions';

const names = Object.keys(ACTIONS) as PlayerAction[];
const angles = (pose: ActionPose) => [...pose.arms, ...pose.armsOut, ...pose.elbows, ...pose.head, ...pose.torso];
const samples = (action: PlayerAction) => {
  const count = Math.round(ACTIONS[action].duration / 0.02);
  return Array.from({ length: count + 1 }, (_, i) => actionPose(action, i === count ? ACTIONS[action].duration : i * 0.02));
};

test('she stands about seven and a half heads tall', () => {
  const heads = HEIGHT / HEAD_HEIGHT;
  assert.ok(heads >= 7.2 && heads <= 7.8, `${heads} heads`);
});

test('her skeleton is the one the bicycle and the walk were fitted to', () => {
  assert.deepEqual(RIG, {
    scale: 0.97, shoulder: [0.145, 1.335], hip: [0.082, 0.873], upperArm: 0.273, forearm: 0.24, thigh: 0.395, shin: 0.45,
  });
});

test('one-shot gestures last as long as planned and the carried and fleeing ones loop every second', () => {
  assert.deepEqual(ACTIONS, {
    scan: { duration: 1.2, loop: false }, carry: { duration: 1, loop: true }, shoo: { duration: 1.6, loop: false },
    eat: { duration: 2.4, loop: false }, shout: { duration: 1.8, loop: false }, flee: { duration: 1, loop: true },
  });
});

test('every gesture stays within what a joint can do', () => {
  for (const action of names) {
    for (const pose of samples(action)) {
      for (const angle of angles(pose)) assert.ok(Number.isFinite(angle) && Math.abs(angle) <= Math.PI, `${action}: ${angle}`);
      for (const part of [pose.mouth, pose.weight]) assert.ok(part >= 0 && part <= 1, `${action}: ${part}`);
    }
  }
});

test('no gesture jumps between two frames', () => {
  for (const action of names) {
    const poses = samples(action);
    for (let i = 1; i < poses.length; i++) {
      const before = angles(poses[i - 1]), after = angles(poses[i]);
      after.forEach((angle, j) => assert.ok(Math.abs(angle - before[j]) <= 0.35, `${action} at sample ${i}: ${before[j]} to ${angle}`));
    }
  }
});

test('a one-shot gesture starts from and returns to her own pose', () => {
  for (const action of names.filter(name => !ACTIONS[name].loop)) {
    assert.equal(actionPose(action, 0).weight, 0, action);
    assert.equal(actionPose(action, ACTIONS[action].duration).weight, 0, action);
    assert.ok(samples(action).some(pose => pose.weight > 0.9), `${action} never takes over`);
  }
});

test('a looping gesture repeats every second', () => {
  for (const action of names.filter(name => ACTIONS[name].loop)) {
    for (let t = 0; t < 1; t += 0.02) {
      const now = actionPose(action, t), later = actionPose(action, t + 1);
      angles(now).forEach((angle, i) => assert.ok(Math.abs(angle - angles(later)[i]) < 1e-6, `${action} at ${t}`));
      assert.ok(Math.abs(now.mouth - later.mouth) < 1e-6 && Math.abs(now.weight - later.weight) < 1e-6, `${action} at ${t}`);
      assert.ok(now.weight > 0.5, `${action} lets go at ${t}`);
    }
  }
});

test('shouting opens her mouth wide', () => {
  assert.ok(samples('shout').some(pose => pose.mouth > 0.8));
});

test('eating brings her right hand up to her mouth and opens it', () => {
  assert.ok(samples('eat').some(pose => pose.arms[1] < -1 && pose.elbows[1] > 1.5 && pose.weight > 0.9));
  assert.ok(samples('eat').some(pose => pose.mouth > 0.5));
});

test('shooing sweeps her right arm sideways', () => {
  const out = samples('shoo').filter(pose => pose.weight > 0.9).map(pose => pose.armsOut[1]);
  assert.ok(Math.max(...out) - Math.min(...out) >= 0.6, `${Math.min(...out)} to ${Math.max(...out)}`);
});

test('scanning and carrying keep both forearms in front of her', () => {
  for (const action of ['scan', 'carry'] as const) {
    const held = samples(action).filter(pose => pose.weight > 0.9);
    assert.ok(held.length > 0 && held.every(pose => pose.arms[1] < 0 && pose.elbows[1] > 0.8), action);
  }
});
