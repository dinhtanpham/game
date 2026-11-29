import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { bike, Bicycle } from './bicycle';
import { ARM_HANG, BALL_OF_FOOT, HAND, KNEE_TO_SOLE } from './playerBody';
import { RIG } from './playerProportions';
import { buildSkeleton, PEDAL_OUT, seatOnBicycle, type Skeleton } from './playerSkeleton';

const MODEL_ABOVE_GROUND = 0.053, BICYCLE_AHEAD = 0.1, IN_MODEL_UNITS = 1 / RIG.scale, HALF_PEDAL_THICKNESS = 0.012;
const mm = (metres: number) => `${(metres * 1000).toFixed(1)} mm`;

function standing() {
  const root = new THREE.Group(), skeleton = buildSkeleton();
  root.position.y = MODEL_ABOVE_GROUND;
  root.scale.setScalar(RIG.scale);
  root.add(skeleton.upper);
  return { root, skeleton };
}

function riding(crank: number, weight = 1) {
  const { root, skeleton } = standing(), bicycle = new Bicycle();
  bicycle.place(0, -BICYCLE_AHEAD, 0, 0, crank);
  const [gripX, gripY, gripZ] = bike.grip;
  const hold = [-1, 1].map(hand => [hand * gripX * IN_MODEL_UNITS, gripY * IN_MODEL_UNITS, (BICYCLE_AHEAD - gripZ) * IN_MODEL_UNITS]);
  const pedals = [Math.PI, 0].map(offset => [0, (bike.crank[0] + Math.cos(crank + offset) * bike.crankLength + 0.03) * IN_MODEL_UNITS,
    (BICYCLE_AHEAD - bike.crank[1] + Math.sin(crank + offset) * bike.crankLength) * IN_MODEL_UNITS]);
  seatOnBicycle(skeleton, weight, hold, pedals);
  root.updateMatrixWorld(true);
  bicycle.root.updateMatrixWorld(true);
  return { skeleton, bicycle };
}

function pedalMiddle(bicycle: Bicycle, side: number) {
  const cranks = bicycle.root.children.find(part => part.position.y === bike.crank[0] && part.position.z === bike.crank[1]) as THREE.Mesh;
  const position = cranks.geometry.getAttribute('position'), plate = new THREE.Box3(), corner = new THREE.Vector3();
  for (let k = 0; k < position.count; k++) {
    corner.fromBufferAttribute(position, k);
    if (corner.x * side > 0.08 && Math.abs(corner.z) > 0.02) plate.expandByPoint(corner);
  }
  return cranks.localToWorld(plate.getCenter(new THREE.Vector3()));
}

function aheadOutsideAbove(point: THREE.Vector3, from: THREE.Vector3, side: number) {
  return [from.z - point.z, (point.x - from.x) * side, point.y - from.y];
}

function angles({ upper, arms, elbows, legs, knees }: Skeleton) {
  return [upper.position.y, upper.rotation.x, ...[arms, elbows, legs, knees].flatMap(pair => pair.flatMap(({ rotation }) => [rotation.x, rotation.y, rotation.z]))];
}

test('riding, the middle of each palm lies on the middle of its grip', () => {
  for (const crank of [0, 2]) {
    const { skeleton, bicycle } = riding(crank);
    skeleton.elbows.forEach((elbow, i) => {
      const side = i ? 1 : -1;
      const palm = elbow.localToWorld(new THREE.Vector3(-side * HAND.palm, -RIG.forearm, 0));
      const grip = bicycle.root.localToWorld(new THREE.Vector3(side * bike.grip[0], bike.grip[1], bike.grip[2]));
      const [ahead, outside, above] = aheadOutsideAbove(palm, grip, side);
      const where = `her ${i ? 'right' : 'left'} palm is ${mm(ahead)} ahead of the grip, ${mm(outside)} outside it and ${mm(above)} above it`;
      assert.ok(Math.max(Math.abs(ahead), Math.abs(outside), Math.abs(above)) <= 0.01, where);
    });
  }
});

test('riding, her palms face down onto the grips', () => {
  const { skeleton } = riding(0);
  skeleton.elbows.forEach((elbow, i) => {
    const side = i ? 1 : -1;
    const facing = new THREE.Vector3(-side, 0, 0).transformDirection(elbow.matrixWorld);
    assert.ok(facing.y < -0.75, `her ${i ? 'right' : 'left'} palm faces ${facing.toArray().map(part => part.toFixed(2))}`);
  });
});

test('at four turns of the crank the ball of each foot rests on the middle of its pedal', () => {
  for (const crank of [0, Math.PI / 2, Math.PI, 3 * Math.PI / 2]) {
    const { skeleton, bicycle } = riding(crank);
    skeleton.knees.forEach((knee, i) => {
      const side = i ? 1 : -1;
      const sole = knee.localToWorld(new THREE.Vector3(side * BALL_OF_FOOT.out, -KNEE_TO_SOLE, -BALL_OF_FOOT.ahead));
      const top = pedalMiddle(bicycle, side);
      top.y += HALF_PEDAL_THICKNESS;
      const [ahead, outside, above] = aheadOutsideAbove(sole, top, side);
      const where = `crank at ${crank.toFixed(2)}: the sole under the ball of her ${i ? 'right' : 'left'} foot is ${mm(ahead)} ahead of the pedal's top, ${mm(outside)} outside it and ${mm(above)} above it`;
      assert.ok(Math.max(Math.abs(ahead), Math.abs(outside), Math.abs(above)) <= 0.01, where);
    });
  }
});

test('through a full turn of the crank her soles stay on the middle of the pedals', () => {
  let worst = 0, worstAt = '';
  for (let step = 0; step < 24; step++) {
    const crank = step * Math.PI / 12, { skeleton, bicycle } = riding(crank);
    skeleton.knees.forEach((knee, i) => {
      const side = i ? 1 : -1;
      const sole = knee.localToWorld(new THREE.Vector3(side * BALL_OF_FOOT.out, -KNEE_TO_SOLE, -BALL_OF_FOOT.ahead));
      const pedal = pedalMiddle(bicycle, side), away = sole.distanceTo(pedal);
      if (away > worst) {
        const [ahead, outside, above] = aheadOutsideAbove(sole, pedal, side);
        worst = away;
        worstAt = `crank at ${crank.toFixed(2)}: the sole under the ball of her ${i ? 'right' : 'left'} foot is ${mm(away)} from the pedal's middle (${mm(ahead)} ahead, ${mm(outside)} outside, ${mm(above)} above)`;
      }
    });
  }
  assert.ok(worst <= 0.02, worstAt);
});

test('her knees stay clear of each other, of the frame and of her arms through a full turn', () => {
  for (let step = 0; step < 24; step++) {
    const { skeleton } = riding(step * Math.PI / 12);
    const knees = skeleton.knees.map(knee => knee.getWorldPosition(new THREE.Vector3()));
    const elbows = skeleton.elbows.map(elbow => elbow.getWorldPosition(new THREE.Vector3()));
    knees.forEach((knee, i) => {
      const side = i ? 1 : -1;
      assert.ok(knee.x * side > 0.06 && knee.x * side < 0.16, `a knee at x = ${knee.x}`);
      assert.ok(knee.y < elbows[i].y - 0.05, `a knee at ${knee.y} under an elbow at ${elbows[i].y}`);
    });
  }
});

test('the sideways place of a pedal is the one the bicycle is built with', () => {
  const bicycle = new Bicycle();
  bicycle.place(0, 0, 0, 0, 0);
  bicycle.root.updateMatrixWorld(true);
  for (const side of [-1, 1]) assert.ok(Math.abs(pedalMiddle(bicycle, side).x - side * PEDAL_OUT) < 0.001, `${pedalMiddle(bicycle, side).x}`);
});

test('off the bicycle her joints are left exactly as the walk set them', () => {
  const { skeleton } = standing(), before = angles(skeleton);
  skeleton.legs[0].rotation.z = 0.3;
  skeleton.elbows[1].rotation.y = 0.4;
  seatOnBicycle(skeleton, 0, [], []);
  assert.deepEqual(angles(skeleton), before);
  assert.equal(skeleton.arms[1].rotation.z, ARM_HANG);
});

test('mounting, every joint passes midway between standing and riding', () => {
  const stood = angles(standing().skeleton), half = angles(riding(1, 0.5).skeleton), sat = angles(riding(1).skeleton);
  half.forEach((angle, k) => {
    const midway = (stood[k] + sat[k]) / 2;
    assert.ok(Number.isFinite(angle) && Math.abs(angle - midway) < 0.12, `joint value ${k} is ${angle} between ${stood[k]} and ${sat[k]}`);
  });
});
