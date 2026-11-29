export type PlayerAction = 'scan' | 'carry' | 'shoo' | 'eat' | 'shout' | 'flee';

/**
 * Joint angles in radians, pairs as [left, right]. A negative pitch raises: an arm forwards and up, the head and the
 * torso backwards. `armsOut` lifts an arm away from her side; a negative value folds the forearm across her chest
 * instead. `elbows` bend the forearm up. A positive yaw turns to her right.
 */
export type ActionPose = {
  arms: [number, number];
  armsOut: [number, number];
  elbows: [number, number];
  head: [pitch: number, yaw: number];
  torso: [pitch: number, yaw: number];
  /** 0 closed to 1 wide open. */
  mouth: number;
  /** 0 to 1: how much the action overrides the base pose. */
  weight: number;
};

export const ACTIONS: Record<PlayerAction, { duration: number; loop: boolean }> = {
  scan: { duration: 1.2, loop: false },
  carry: { duration: 1, loop: true },
  shoo: { duration: 1.6, loop: false },
  eat: { duration: 2.4, loop: false },
  shout: { duration: 1.8, loop: false },
  flee: { duration: 1, loop: true },
};

const TURN = Math.PI * 2;

function smooth(from: number, to: number, t: number) {
  const x = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return x * x * (3 - 2 * x);
}

/** 0 before `from`, 1 between `up` and `down`, 0 again after `to`. */
function hold(from: number, up: number, down: number, to: number, t: number) {
  return smooth(from, up, t) * (1 - smooth(down, to, t));
}

const poses: Record<PlayerAction, (t: number) => ActionPose> = {
  // The right hand pushes the scanner at what the left hand holds up, and she looks down at it.
  scan: t => {
    const poke = hold(0.3, 0.55, 0.65, 0.95, t);
    return {
      arms: [-0.15, -0.35 - 0.3 * poke],
      armsOut: [-0.3, -0.25],
      elbows: [1.25, 1.25 - 0.35 * poke],
      head: [0.36, 0.1],
      torso: [0.08 + 0.04 * poke, -0.06],
      mouth: 0,
      weight: hold(0, 0.25, 0.9, 1.2, t),
    };
  },
  // Both forearms level under a box, which rocks a little as she goes.
  carry: t => {
    const sway = Math.sin(TURN * t);
    return {
      arms: [-0.4 + 0.03 * sway, -0.4 + 0.03 * sway],
      armsOut: [-0.1, -0.1],
      elbows: [1.3 - 0.04 * sway, 1.3 - 0.04 * sway],
      head: [0.05, 0],
      torso: [-0.06, 0.02 * sway],
      mouth: 0,
      weight: 1,
    };
  },
  // The right arm held out in front flaps sideways from the elbow, twice a second.
  shoo: t => ({
    arms: [0.05, -1.15],
    armsOut: [0.05, 0.45 + 0.4 * Math.sin(TURN * 2 * t)],
    elbows: [0.25, 0.75 + 0.35 * Math.sin(TURN * 2 * t + 1.2)],
    head: [0.1, 0.12],
    torso: [0.12, -0.12],
    mouth: 0.3 + 0.2 * Math.sin(TURN * 2 * t + 0.5),
    weight: hold(0, 0.25, 1.3, 1.6, t),
  }),
  // The right hand comes up to the mouth for a bite, then she chews as it goes down.
  eat: t => {
    const raise = hold(0.1, 0.6, 1.5, 2.2, t);
    const bite = hold(0.35, 0.6, 0.75, 0.95, t);
    const chew = hold(0.95, 1.15, 1.9, 2.3, t);
    return {
      arms: [-0.1, -0.4 - 0.7 * raise],
      armsOut: [0, -0.2 - 0.5 * raise],
      elbows: [0.4, 1.3 + 1.1 * raise],
      head: [0.14 * raise, 0],
      torso: [0.03, 0],
      mouth: 0.75 * bite + chew * (0.1 + 0.12 * (1 + Math.sin(TURN * 3 * t))),
      weight: hold(0, 0.35, 1.95, 2.4, t),
    };
  },
  // Both hands cup her mouth; she leans back to breathe in, then forwards into the shout.
  shout: t => {
    const cup = hold(0.05, 0.4, 1.3, 1.75, t);
    return {
      arms: [-0.4 - 0.62 * cup, -0.4 - 0.62 * cup],
      armsOut: [-0.2 - 0.15 * cup, -0.2 - 0.15 * cup],
      elbows: [1.2 + 1.1 * cup, 1.2 + 1.1 * cup],
      head: [-0.12 * cup, 0],
      torso: [-0.08 * smooth(0.05, 0.3, t) + 0.2 * smooth(0.3, 0.55, t) - 0.12 * smooth(1.3, 1.7, t), 0],
      mouth: 0.95 * hold(0.3, 0.5, 1.2, 1.5, t),
      weight: hold(0, 0.3, 1.4, 1.8, t),
    };
  },
  // Arms thrown up and flailing in turn while she looks back over each shoulder.
  flee: t => {
    const a = TURN * t;
    return {
      arms: [-2.7 + 0.3 * Math.sin(2 * a), -2.7 - 0.3 * Math.sin(2 * a)],
      armsOut: [0.4 + 0.15 * Math.cos(2 * a), 0.4 - 0.15 * Math.cos(2 * a)],
      elbows: [0.7 + 0.3 * Math.sin(2 * a + 1), 0.7 - 0.3 * Math.sin(2 * a + 1)],
      head: [-0.1, 0.35 * Math.sin(a)],
      torso: [0.16, 0.06 * Math.sin(a)],
      mouth: 0.6 + 0.25 * Math.sin(2 * a),
      weight: 0.9,
    };
  },
};

/** Her pose `t` seconds into an action; a one-shot has weight 0 outside its duration. */
export function actionPose(action: PlayerAction, t: number): ActionPose {
  return poses[action](t);
}
