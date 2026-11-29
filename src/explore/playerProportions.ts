/**
 * Her skeleton in model units (metres before `scale`): joints as [x, y] on her right side with y measured from the
 * model's origin, and the length of each limb. The bicycle's grips and pedals and her gait are fitted to these.
 */
export const RIG = {
  scale: 0.97,
  shoulder: [0.145, 1.335] as [number, number],
  hip: [0.082, 0.873] as [number, number],
  upperArm: 0.273,
  forearm: 0.24,
  thigh: 0.395,
  shin: 0.45,
};

/** Height of the underside of her soles above the model's origin. */
export const SOLE = 0.01;
/** From her chin to the top of her hair. */
export const HEAD_HEIGHT = 0.229;
/** From her soles to the top of her hair. */
export const HEIGHT = 1.665;
