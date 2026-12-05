import type { Point } from '../engine/worldCoords';

export const JUMP_SPEED = 5.4;
export const GRAVITY = 15.5;

export type JumpState = {
  altitude: number;
  vy: number;
  grounded: boolean;
};

export function createJumpState(): JumpState {
  return { altitude: 0, vy: 0, grounded: true };
}

export function triggerJump(state: JumpState): boolean {
  if (!state.grounded) return false;
  state.vy = JUMP_SPEED;
  state.grounded = false;
  return true;
}

export function stepJump(state: JumpState, dt: number): void {
  if (state.grounded && state.vy === 0) return;
  state.vy -= GRAVITY * dt;
  state.altitude += state.vy * dt;
  if (state.altitude <= 0) {
    state.altitude = 0;
    state.vy = 0;
    state.grounded = true;
  }
}

export type DriveState = {
  point: Point;
  heading: number;
  speed: number;
};

export type DriveControl = {
  throttle: number; // -1..1 (forward positive)
  steer: number;    // -1..1 (right positive)
  handbrake: boolean;
};

export type DriveSpec = {
  maxSpeed: number;
  reverseSpeed: number;
  accel: number;
  brake: number;
  turnRate: number;
  radius: number;
};

export const CAR_SPEC: DriveSpec = {
  maxSpeed: 16.5,
  reverseSpeed: 4.8,
  accel: 10.5,
  brake: 18,
  turnRate: 2.35,
  radius: 0.72,
};

export const SCOOTER_SPEC: DriveSpec = {
  maxSpeed: 12.2,
  reverseSpeed: 2.8,
  accel: 9.5,
  brake: 16,
  turnRate: 2.8,
  radius: 0.45,
};

/**
 * GTA-style arcade driving step: smooth throttle/reverse, speed-sensitive steering,
 * handbrake deceleration, and sliding collision against walls/buildings.
 */
export function stepDrive(
  state: DriveState,
  control: DriveControl,
  dt: number,
  canMove: (point: Point, radius: number, heading: number) => boolean,
  spec: DriveSpec = CAR_SPEC,
): DriveState {
  let { speed, heading } = state;
  const { throttle, steer, handbrake } = control;

  if (handbrake) {
    const decel = spec.brake * 1.45 * dt;
    speed = Math.abs(speed) <= decel ? 0 : speed - Math.sign(speed) * decel;
  } else if (throttle > 0.05) {
    const rate = speed < 0 ? spec.brake : spec.accel;
    speed = Math.min(spec.maxSpeed, speed + throttle * rate * dt);
  } else if (throttle < -0.05) {
    const rate = speed > 0 ? spec.brake : spec.accel * 0.75;
    speed = Math.max(-spec.reverseSpeed, speed + throttle * rate * dt);
  } else {
    const drag = Math.min(Math.abs(speed), (2.4 + Math.abs(speed) * 0.45) * dt);
    speed -= Math.sign(speed) * drag;
  }

  // Only turn while moving; steering reverses when backing up.
  const prevHeading = heading;
  if (Math.abs(speed) > 0.15 && Math.abs(steer) > 0.02) {
    const speedFactor = Math.min(1, Math.abs(speed) / 3.8);
    const dir = speed >= 0 ? 1 : -1;
    heading += steer * spec.turnRate * speedFactor * dir * dt;
  }

  const dx = Math.sin(heading) * speed * dt;
  const dz = -Math.cos(heading) * speed * dt;
  let { x, z } = state.point;
  const target = { x: x + dx, z: z + dz };

  if (canMove(target, spec.radius, heading)) {
    x = target.x;
    z = target.z;
  } else if (canMove({ x: target.x, z }, spec.radius, heading)) {
    x = target.x;
    speed *= 0.55;
  } else if (canMove({ x, z: target.z }, spec.radius, heading)) {
    z = target.z;
    speed *= 0.55;
  } else {
    // Keep the previous heading when rotating in place would wedge the bumper into an obstacle.
    heading = prevHeading;
    speed *= -0.18;
  }

  return { point: { x, z }, heading, speed };
}

/** From this speed in m/s, running into another vehicle is a crash rather than a nudge. */
export const CRASH_SPEED = 2.5;

/** What running into another vehicle at `speed` does: a crash bounces the car back at a third of its speed and shakes the camera; a nudge just stops it. */
export function crashBounce(speed: number): { crash: boolean; speed: number; shake?: number } {
  if (Math.abs(speed) < CRASH_SPEED) return { crash: false, speed: 0 };
  return { crash: true, speed: -speed * 0.35, shake: Math.min(0.6, Math.abs(speed) * 0.03) };
}
