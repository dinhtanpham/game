import * as THREE from 'three';
import { ARM_HANG, WAIST } from './playerBody';
import { RIG } from './playerProportions';

/** Her joints as empty groups to hang her parts on; pairs are [left, right]. The chest turns at the waist over `upper`, which carries the hips. */
export type Skeleton = {
  upper: THREE.Group; chest: THREE.Group;
  arms: THREE.Group[]; elbows: THREE.Group[]; legs: THREE.Group[]; knees: THREE.Group[];
};

const ARM_HANG_ON_GRIPS = 0.08, SADDLE_LIFT = 0.035, SADDLE_LEAN = -0.07, PALMS_DOWN = 1.15;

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
    skeleton.legs.push(leg);
    skeleton.knees.push(joint(leg, 0, -RIG.thigh));
  }
  return skeleton;
}

function reach(forward: number, down: number, upperLength: number, lowerLength: number) {
  const length = Math.min(Math.hypot(forward, down), (upperLength + lowerLength) * 0.995);
  const bend = Math.PI - Math.acos(THREE.MathUtils.clamp((upperLength ** 2 + lowerLength ** 2 - length ** 2) / (2 * upperLength * lowerLength), -1, 1));
  const lead = Math.acos(THREE.MathUtils.clamp((upperLength ** 2 + length ** 2 - lowerLength ** 2) / (2 * upperLength * length), -1, 1));
  return { aim: Math.atan2(forward, down), lead, bend };
}

/**
 * Blends her pose by `weight` (0 to 1) towards sitting on the bicycle: hands to `hold` and feet to `pedals`, each a
 * [right, up, forward] point for her left and her right, measured from the model's origin in its own units.
 */
export function seatOnBicycle({ upper, arms, elbows, legs, knees }: Skeleton, weight: number, hold: number[][], pedals: number[][]) {
  const mix = THREE.MathUtils.lerp;
  if (weight > 0.001 && pedals.length === 2) {
    upper.position.y = mix(upper.position.y, SADDLE_LIFT, weight);
    upper.rotation.set(mix(upper.rotation.x, SADDLE_LEAN, weight), upper.rotation.y * (1 - weight), upper.rotation.z * (1 - weight));
    for (let i = 0; i < 2; i++) {
      const [, up, forward] = pedals[i];
      const foot = reach(forward, RIG.hip[1] + upper.position.y - up, RIG.thigh, RIG.shin);
      legs[i].rotation.x = mix(legs[i].rotation.x, foot.aim + foot.lead, weight);
      knees[i].rotation.x = mix(knees[i].rotation.x, -foot.bend, weight);
    }
  }
  for (let i = 0; i < 2; i++) {
    const side = i ? 1 : -1;
    elbows[i].rotation.y = 0;
    if (weight < 0.001 || !hold[i]) continue;
    const [right, up, forward] = hold[i];
    const hand = reach(forward, RIG.shoulder[1] + upper.position.y - up, RIG.upperArm, RIG.forearm);
    arms[i].rotation.x = mix(arms[i].rotation.x, hand.aim - hand.lead, weight);
    arms[i].rotation.z = mix(arms[i].rotation.z, side * ARM_HANG_ON_GRIPS + Math.atan2(right - side * RIG.shoulder[0], 0.45), weight);
    elbows[i].rotation.x = mix(elbows[i].rotation.x, hand.bend, weight);
    elbows[i].rotation.y = side * PALMS_DOWN * weight;
  }
}
