import * as THREE from 'three';
import type { Point } from '../engine/worldCoords';
import { damp } from './people';
import { ARM_HANG, buildBody, printTextures, WAIST } from './playerBody';
import { ACTIONS, actionPose, type PlayerAction } from './playerActions';
import { buildHead, JAW_OPEN, LID_SHUT } from './playerHead';
import { RIG } from './playerProportions';
import { HAIR, type PlayerMaterials } from './playerShapes';
import { seededRandom } from './surfaces';

// The turn about z that her arms had when the reach for the bicycle's grips was fitted.
const GRIP_HANG = 0.08;
// How her ponytail hangs at rest: each link's turn about x (negative swings it out behind her) and about z.
const TAIL_REST = [[-0.36, -0.2], [0.14, -0.05], [0.08, 0]];

/** Fine light and dark streaks that run along her hair. */
function hairTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 16;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#8c8c8c';
  ctx.fillRect(0, 0, 256, 16);
  const random = seededRandom(11);
  for (let k = 0; k < 170; k++) {
    const light = random() < 0.45;
    ctx.fillStyle = `rgba(${light ? '250, 250, 250' : '20, 20, 20'}, ${0.15 + random() * 0.5})`;
    ctx.fillRect(random() * 256, 0, 0.6 + random() * 2.6, 16);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/**
 * The protagonist, as in the author's picture: a slim woman in round metal glasses with her black hair parted in the
 * middle and tied low, in a petrol-teal FamilyMart Staff T-shirt tucked into wide black trousers, and cream trainers.
 */
export class PlayerModel {
  root = new THREE.Group();
  heading = 0;
  private upper = new THREE.Group();
  private chest = new THREE.Group();
  private torso: THREE.Group;
  private legs: THREE.Group[] = [];
  private knees: THREE.Group[] = [];
  private arms: THREE.Group[] = [];
  private elbows: THREE.Group[] = [];
  private head: ReturnType<typeof buildHead>;
  private shadow: THREE.Mesh;
  private phase = 0;
  private gait = 0;
  private running = 0;
  private riding = 0;
  private random = seededRandom(7);
  private blink = 3;
  private tail = TAIL_REST.map(([x, z]) => ({ x, z, vx: 0, vz: 0 }));
  private last = { heading: 0, lift: 0 };
  private action: PlayerAction | null = null;
  private actionTime = 0;
  private stopping = false;
  private acting = 0;

  constructor(scene: THREE.Scene) {
    const streaks = hairTexture();
    const materials: PlayerMaterials = {
      skin: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }),
      cloth: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
      hair: new THREE.MeshStandardMaterial({ color: HAIR, map: streaks, bumpMap: streaks, bumpScale: 1.2, roughness: 0.42 }),
      metal: new THREE.MeshStandardMaterial({ color: '#7b706a', roughness: 0.38, metalness: 0.7 }),
      lens: new THREE.MeshStandardMaterial({ color: '#e4f0f6', roughness: 0.06, transparent: true, opacity: 0.13, depthWrite: false }),
      eye: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.14 }),
      print: new THREE.MeshStandardMaterial({
        ...printTextures(), transparent: true, depthWrite: false, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      }),
    };
    const joint = (parent: THREE.Object3D, x: number, y: number, ...parts: THREE.Object3D[]) => {
      const group = new THREE.Group();
      group.position.set(x, y, 0);
      group.add(...parts);
      parent.add(group);
      return group;
    };

    this.root.add(this.upper);
    this.root.scale.setScalar(RIG.scale);
    const body = buildBody(materials);
    this.head = buildHead(materials);
    this.torso = body.torso;
    this.chest.position.y = WAIST;
    body.torso.position.y = -WAIST;
    this.head.group.position.y -= WAIST;
    this.chest.add(body.torso, this.head.group);
    this.upper.add(body.hips, this.chest);

    for (const side of [-1, 1] as const) {
      const { upper, fore } = body.arm(side), { thigh, shin } = body.leg(side);
      const arm = joint(this.chest, side * RIG.shoulder[0], RIG.shoulder[1] - WAIST, upper);
      arm.rotation.z = side * ARM_HANG;
      this.arms.push(arm);
      this.elbows.push(joint(arm, side * 0.006, -RIG.upperArm, fore));
      const leg = joint(this.upper, side * RIG.hip[0], RIG.hip[1], thigh);
      this.legs.push(leg);
      this.knees.push(joint(leg, 0, -RIG.thigh, shin));
    }

    // Ground contact shadow disc.
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 32;
    const ctx = canvas.getContext('2d')!;
    const fade = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    fade.addColorStop(0, '#1b201ba0');
    fade.addColorStop(0.58, '#1b201b55');
    fade.addColorStop(1, '#1b201b00');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, 32, 32);
    this.shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.9, 0.75).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false, opacity: 0.72 }),
    );
    this.shadow.renderOrder = 1;
    scene.add(this.root, this.shadow);
  }

  get visible() {
    return this.root.visible;
  }

  set visible(value: boolean) {
    this.root.visible = value;
    this.shadow.visible = value;
  }

  /** Starts a work gesture from its beginning; null lets the one being played fade out, and a name that is no gesture is ignored. */
  play(action: PlayerAction | null) {
    if (action !== null && !Object.hasOwn(ACTIONS, action)) return;
    this.stopping = !action;
    if (!action) return;
    this.action = action;
    this.actionTime = 0;
  }

  private reach(forward: number, down: number, upperLength: number, lowerLength: number) {
    const length = Math.min(Math.hypot(forward, down), (upperLength + lowerLength) * 0.995);
    const bend = Math.PI - Math.acos(THREE.MathUtils.clamp((upperLength ** 2 + lowerLength ** 2 - length ** 2) / (2 * upperLength * lowerLength), -1, 1));
    const lead = Math.acos(THREE.MathUtils.clamp((upperLength ** 2 + length ** 2 - lowerLength ** 2) / (2 * upperLength * length), -1, 1));
    return { aim: Math.atan2(forward, down), lead, bend };
  }

  pose(
    point: Point, speed: number, elapsed: number, dt: number,
    stance: 'walk' | 'ride' | 'jump' = 'walk',
    hold: number[][] = [], pedals: number[][] = [], altitude = 0,
  ) {
    const pace = speed;
    this.riding = damp(this.riding, Number(stance === 'ride'), 9, dt);
    if (stance === 'ride') speed = 0;
    this.gait = damp(this.gait, stance === 'jump' ? 0 : Math.min(1, speed / 1.7), 11, dt);
    this.running = damp(this.running, THREE.MathUtils.smoothstep(speed, 2.6, 5), 7, dt);
    this.phase += dt * (4.6 + speed * 1.32);
    this.root.position.set(point.x, 0.053 + altitude, point.z);
    this.root.rotation.y = -this.heading;

    this.shadow.position.set(point.x, 0.052, point.z);
    const shadowScale = Math.max(0.45, 1 - altitude * 0.32);
    this.shadow.scale.setScalar(shadowScale);

    const cycle = Math.sin(this.phase);
    const stride = this.gait * (0.43 + 0.29 * this.running);
    const fleeing = this.action === 'flee' ? this.acting : 0;
    this.upper.position.y = this.gait * (0.016 + this.running * 0.051) * (1 - Math.cos(this.phase * 2));
    this.upper.rotation.set(-this.running * 0.105, cycle * stride * 0.08, cycle * stride * 0.045);

    for (let i = 0; i < 2; i++) {
      const step = cycle * (i ? 1 : -1);
      const lift = Math.max(0, Math.cos(this.phase) * (i ? 1 : -1));
      if (stance === 'jump') {
        this.legs[i].rotation.x = i ? 0.42 : -0.22;
        this.knees[i].rotation.x = i ? -0.78 : -0.35;
        this.arms[i].rotation.x = i ? -0.45 : 0.45;
        this.arms[i].rotation.z = (i ? 1 : -1) * 0.28;
        this.elbows[i].rotation.x = 0.65;
      } else {
        this.legs[i].rotation.x = step * stride;
        this.knees[i].rotation.x = -Math.max(lift - 0.22, 0) * this.gait * (0.65 + this.running * 0.63);
        this.arms[i].rotation.x = -step * stride * (0.79 + 1.4 * fleeing);
        this.arms[i].rotation.z = (i ? 1 : -1) * ARM_HANG;
        this.elbows[i].rotation.x = 0.1 + this.gait * (0.26 + this.running * 0.85) * (0.8 - step * 0.22);
      }
    }

    const mix = THREE.MathUtils.lerp;
    // Standing still she breathes, settles her weight on one leg and then the other, and looks about a little.
    const calm = stance === 'walk' ? (1 - this.gait) * (1 - this.riding) : 0;
    const breath = Math.sin(elapsed * Math.PI * 0.5) * (1 + this.running);
    const settle = Math.tanh(2.2 * Math.sin(elapsed * 0.8 + 0.9 * Math.sin(elapsed * 0.23))) * calm;
    const free = settle > 0 ? 1 : 0;
    this.upper.rotation.z += settle * 0.026;
    this.legs[free].rotation.x += Math.abs(settle) * 0.09;
    this.knees[free].rotation.x -= Math.abs(settle) * 0.2;
    this.chest.position.y = WAIST + 0.003 * breath * (1 - this.riding);
    this.chest.rotation.set(0, 0, -settle * 0.046);
    this.torso.scale.set(1 + 0.006 * breath, 1, 1 + 0.018 * breath);
    this.head.group.rotation.set(
      this.running * 0.07 + calm * 0.03 * Math.sin(elapsed * 0.47),
      -this.upper.rotation.y * 0.7 + calm * 0.16 * Math.sin(elapsed * 0.31 + 1.7 * Math.sin(elapsed * 0.13)),
      settle * 0.016,
    );
    this.head.jaw.rotation.x = 0;
    for (const arm of this.arms) arm.rotation.y = 0;

    // A work gesture takes over her arms, chest, head and mouth while she walks or stands; riding and jumping ignore it.
    if (this.action) {
      this.actionTime += dt;
      const { duration, loop } = ACTIONS[this.action];
      if (this.stopping ? this.acting < 0.01 : !loop && this.actionTime >= duration) this.action = null;
    }
    this.acting = stance === 'walk' ? damp(this.acting, Number(this.action && !this.stopping), 12, dt) : 0;
    if (this.action && this.acting > 0) {
      const now = actionPose(this.action, ACTIONS[this.action].loop ? this.actionTime % ACTIONS[this.action].duration : this.actionTime);
      const weight = now.weight * this.acting * (1 - this.riding);
      for (let i = 0; i < 2; i++) {
        const side = i ? 1 : -1, out = now.armsOut[i];
        this.arms[i].rotation.x = mix(this.arms[i].rotation.x, -now.arms[i], weight);
        this.arms[i].rotation.y = side * Math.max(0, -out) * weight;
        this.arms[i].rotation.z = mix(this.arms[i].rotation.z, side * (ARM_HANG + Math.max(0, out)), weight);
        this.elbows[i].rotation.x = mix(this.elbows[i].rotation.x, now.elbows[i], weight);
      }
      this.chest.rotation.x = -now.torso[0] * weight;
      this.chest.rotation.y = -now.torso[1] * weight;
      this.head.group.rotation.x = mix(this.head.group.rotation.x, -now.head[0], weight);
      this.head.group.rotation.y = mix(this.head.group.rotation.y, -now.head[1], weight);
      this.head.jaw.rotation.x = JAW_OPEN * now.mouth * weight;
    }

    if (this.riding > 0.001 && pedals.length === 2) {
      const seat = this.riding;
      this.upper.position.y = mix(this.upper.position.y, 0.035, seat);
      this.upper.rotation.set(mix(this.upper.rotation.x, -0.07, seat), this.upper.rotation.y * (1 - seat), this.upper.rotation.z * (1 - seat));
      for (let i = 0; i < 2; i++) {
        const [, up, forward] = pedals[i];
        const foot = this.reach(forward, RIG.hip[1] + this.upper.position.y - up, RIG.thigh, RIG.shin);
        this.legs[i].rotation.x = mix(this.legs[i].rotation.x, foot.aim + foot.lead, seat);
        this.knees[i].rotation.x = mix(this.knees[i].rotation.x, -foot.bend, seat);
      }
    }
    for (let i = 0; i < 2; i++) {
      const weight = this.riding;
      this.elbows[i].rotation.y = 0;
      if (weight < 0.001 || !hold[i]) continue;
      const [right, up, forward] = hold[i];
      const hand = this.reach(forward, RIG.shoulder[1] + this.upper.position.y - up, RIG.upperArm, RIG.forearm);
      this.arms[i].rotation.x = mix(this.arms[i].rotation.x, hand.aim - hand.lead, weight);
      this.arms[i].rotation.z = mix(this.arms[i].rotation.z, (i ? 1 : -1) * GRIP_HANG + Math.atan2(right - (i ? 1 : -1) * RIG.shoulder[0], 0.45), weight);
      this.elbows[i].rotation.x = mix(this.elbows[i].rotation.x, hand.bend, weight);
      this.elbows[i].rotation.y = (i ? 1 : -1) * 1.15 * weight;
    }
    this.enliven(pace, dt, altitude);
    this.root.updateMatrixWorld(true);
  }

  /** Blinks every three to six seconds, and lets the ponytail trail behind every movement of her head. */
  private enliven(speed: number, dt: number, altitude: number) {
    this.blink -= dt;
    if (this.blink < -0.12) this.blink = 3 + this.random() * 3;
    const shut = this.blink < 0 && this.blink > -0.12 ? Math.sin(Math.PI * -this.blink / 0.12) : 0;
    for (const lid of this.head.lids) lid.rotation.x = LID_SHUT * shut;

    const lift = altitude + this.upper.position.y;
    const climb = THREE.MathUtils.clamp((lift - this.last.lift) / dt, -6, 6);
    const swerve = THREE.MathUtils.clamp(Math.atan2(Math.sin(this.heading - this.last.heading), Math.cos(this.heading - this.last.heading)) / dt, -6, 6);
    this.last = { heading: this.heading, lift };
    const streaming = Math.min(0.55, speed * 0.075), sway = Math.sin(this.phase) * this.gait * (0.1 + this.running * 0.16);
    const steps = Math.ceil(dt / 0.012);
    for (let step = 0; step < steps; step++) {
      this.tail.forEach((link, i) => {
        const stiff = 95 - i * 22, loose = 0.6 + i * 0.5;
        const x = THREE.MathUtils.clamp(TAIL_REST[i][0] - streaming * (i ? 0.5 : 1) + climb * 0.11 * loose, i ? -1.1 : -1.5, i ? 0.7 : TAIL_REST[0][0] + 0.1);
        const z = THREE.MathUtils.clamp(TAIL_REST[i][1] * (1 - this.gait * 0.6) + swerve * 0.09 * loose + sway * loose, -0.8, 0.8);
        link.vx += ((x - link.x) * stiff - link.vx * 9) * dt / steps;
        link.vz += ((z - link.z) * stiff - link.vz * 7) * dt / steps;
        link.x += link.vx * dt / steps;
        link.z += link.vz * dt / steps;
      });
    }
    this.head.ponytail.forEach((link, i) => link.rotation.set(this.tail[i].x, 0, this.tail[i].z));
  }
}
