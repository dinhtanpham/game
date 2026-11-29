import * as THREE from 'three';
import { ARM_HANG, BALL_OF_FOOT, HAND, KNEE_TO_SOLE, WAIST } from './playerBody';
import { RIG } from './playerProportions';

/** Her joints as empty groups to hang her parts on; pairs are [left, right]. The chest turns at the waist over `upper`, which carries the hips. */
export type Skeleton = {
  upper: THREE.Group; chest: THREE.Group;
  arms: THREE.Group[]; elbows: THREE.Group[]; legs: THREE.Group[]; knees: THREE.Group[];
};

/** How far beside the point given for it each pedal's middle lies, in the bicycle's units; `pedals` carries no sideways offset of its own. */
export const PEDAL_OUT = 0.132;

const SADDLE_LIFT = 0.035, SADDLE_LEAN = -0.07, PALMS_DOWN = 1.15, FULL_STRETCH = 0.995;

export function buildSkeleton(): Skeleton {
  const joint = (parent: THREE.Object3D, x: number, y: number) => {
    const group = new THREE.Group();
    group.position.set(x, y, 0);
    parent.add(group);
    return group;
  };
  const upper = new THREE.Group(), chest = joint(upper, 0, WAIST);
  const skeleton: Skeleton = { upper, chest, arms: [], elbows: [], legs: [], knees: [] };
  for (const side of [-1, 1]) {
    const arm = joint(chest, side * RIG.shoulder[0], RIG.shoulder[1] - WAIST);
    arm.rotation.z = side * ARM_HANG;
    skeleton.arms.push(arm);
    skeleton.elbows.push(joint(arm, side * 0.006, -RIG.upperArm));
    const leg = joint(upper, side * RIG.hip[0], RIG.hip[1]);
    leg.rotation.order = 'ZXY';
    skeleton.legs.push(leg);
    skeleton.knees.push(joint(leg, 0, -RIG.thigh));
  }
  return skeleton;
}

const wrapped = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/**
 * The turns that bring the end of a two-part limb to `target`, a point measured from the limb's joint in the frame that
 * joint turns in: `swing` about x and `out` about z at the joint, `bend` about x at the middle joint, which sits at
 * `middle` in the upper part; `end` is the point to place, in the lower part. `order` is the joint's Euler order: 'XYZ'
 * leans the limb out before it swings, 'ZXY' swings it and then leans it. A limb too short stretches towards the target.
 */
export function limbReach(target: THREE.Vector3, middle: THREE.Vector3, end: THREE.Vector3, bendsForward: boolean, order: 'XYZ' | 'ZXY' = 'XYZ') {
  const beside = middle.x + end.x, upperLength = -middle.y, lowerLength = Math.hypot(end.y, end.z), lowerAngle = Math.atan2(end.z, end.y);
  const distance = Math.min(target.length(), Math.hypot(beside, upperLength + lowerLength) * FULL_STRETCH), shorten = distance / target.length();
  const [x, y, z] = [target.x * shorten, target.y * shorten, target.z * shorten];
  const fold = Math.acos(THREE.MathUtils.clamp((beside ** 2 + upperLength ** 2 + lowerLength ** 2 - distance ** 2) / (2 * upperLength * lowerLength), -1, 1));
  const either = [wrapped(fold - lowerAngle), wrapped(-fold - lowerAngle)];
  const bend = bendsForward ? Math.max(...either) : Math.min(...either);
  const down = -upperLength + end.y * Math.cos(bend) - end.z * Math.sin(bend), behind = end.y * Math.sin(bend) + end.z * Math.cos(bend);
  if (order === 'XYZ') {
    const out = -Math.acos(THREE.MathUtils.clamp(x / Math.hypot(beside, down), -1, 1)) - Math.atan2(down, beside);
    return { swing: wrapped(Math.atan2(z, y) - Math.atan2(behind, beside * Math.sin(out) + down * Math.cos(out))), out, bend };
  }
  const swing = wrapped(Math.PI - Math.asin(THREE.MathUtils.clamp(z / Math.hypot(down, behind), -1, 1)) - Math.atan2(behind, down));
  const out = wrapped(Math.atan2(y, x) - Math.atan2(down * Math.cos(swing) - behind * Math.sin(swing), beside));
  return { swing, out, bend };
}

const toJointFrame = new THREE.Matrix4(), target = new THREE.Vector3(), end = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

/**
 * Blends her pose by `weight` (0 to 1) towards sitting on the bicycle, the middle of each palm on `hold` and the ball
 * of each foot at `pedals`: [right, up, forward] points for her left and her right, measured from the model's origin
 * in its own units. A pedal lies PEDAL_OUT beside the point given for it, and the sole stays its own thickness below.
 */
export function seatOnBicycle({ upper, chest, arms, elbows, legs, knees }: Skeleton, weight: number, hold: number[][], pedals: number[][]) {
  const mix = THREE.MathUtils.lerp;
  for (let i = 0; i < 2; i++) legs[i].rotation.z = elbows[i].rotation.y = 0;
  if (weight < 0.001) return;
  if (pedals.length === 2) {
    upper.position.y = mix(upper.position.y, SADDLE_LIFT, weight);
    upper.rotation.set(mix(upper.rotation.x, SADDLE_LEAN, weight), upper.rotation.y * (1 - weight), upper.rotation.z * (1 - weight));
    upper.updateMatrix();
    toJointFrame.copy(upper.matrix).invert();
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1, [right, up, forward] = pedals[i];
      target.set(right + side * PEDAL_OUT / RIG.scale, up - (KNEE_TO_SOLE - RIG.shin), -forward).applyMatrix4(toJointFrame).sub(legs[i].position);
      const foot = limbReach(target, knees[i].position, end.set(side * BALL_OF_FOOT.out, -BALL_OF_FOOT.below, -BALL_OF_FOOT.ahead), false, 'ZXY');
      legs[i].rotation.x = mix(legs[i].rotation.x, foot.swing, weight);
      legs[i].rotation.z = foot.out * weight;
      knees[i].rotation.x = mix(knees[i].rotation.x, foot.bend, weight);
    }
  }
  upper.updateMatrix();
  chest.updateMatrix();
  toJointFrame.multiplyMatrices(upper.matrix, chest.matrix).invert();
  for (let i = 0; i < 2; i++) {
    if (!hold[i]) continue;
    const side = i ? 1 : -1, [right, up, forward] = hold[i];
    target.set(right, up, -forward).applyMatrix4(toJointFrame).sub(arms[i].position);
    const hand = limbReach(target, elbows[i].position, end.set(-side * HAND.palm, -RIG.forearm, 0).applyAxisAngle(UP, side * PALMS_DOWN), true);
    arms[i].rotation.x = mix(arms[i].rotation.x, hand.swing, weight);
    arms[i].rotation.z = mix(arms[i].rotation.z, hand.out, weight);
    elbows[i].rotation.x = mix(elbows[i].rotation.x, hand.bend, weight);
    elbows[i].rotation.y = side * PALMS_DOWN * weight;
  }
}
