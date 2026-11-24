import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Point } from '../engine/worldCoords';
import { damp } from './people';

/** The base figure is 1.78 m; she is about 1.6 m. */
const SCALE = 0.9;
/** Metres covered by one full stride cycle of each gait at this height. */
const STRIDE = { walk: 1.5, jog: 2.5, sprint: 3.6 };
const SIDES = ['l', 'r'] as const;

type Limb = { upper: THREE.Object3D; lower: THREE.Object3D; end: THREE.Object3D };
type Rig = {
  mixer: THREE.AnimationMixer;
  actions: Record<'idle' | 'walk' | 'jog' | 'sprint' | 'jump' | 'sit', THREE.AnimationAction>;
  pelvis: THREE.Object3D;
  spine: THREE.Object3D;
  legs: Limb[];
  arms: Limb[];
  /** Orientation of each foot and hand, relative to the figure, when flat on a pedal or closed on a grip. */
  flatFeet: THREE.Quaternion[];
  grips: THREE.Quaternion[];
  ponytail: THREE.Object3D;
};

const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
const toTarget = new THREE.Vector3(), bend = new THREE.Vector3(), from = new THREE.Vector3(), to = new THREE.Vector3();
const swing = new THREE.Quaternion(), parentTurn = new THREE.Quaternion(), ownTurn = new THREE.Quaternion();

/** Turns a bone by a rotation given in world space. */
function turnInWorld(bone: THREE.Object3D, rotation: THREE.Quaternion) {
  bone.parent!.getWorldQuaternion(parentTurn);
  bone.getWorldQuaternion(ownTurn).premultiply(rotation);
  bone.quaternion.copy(parentTurn.invert().multiply(ownTurn));
  bone.updateWorldMatrix(false, true);
}

function faceInWorld(bone: THREE.Object3D, orientation: THREE.Quaternion) {
  bone.parent!.getWorldQuaternion(parentTurn);
  bone.quaternion.copy(parentTurn.invert().multiply(orientation));
  bone.updateWorldMatrix(false, true);
}

/** Two-bone reach: puts the limb's end on the target with the middle joint bending towards the pole. */
function reach({ upper, lower, end }: Limb, target: THREE.Vector3, pole: THREE.Vector3) {
  upper.getWorldPosition(a);
  lower.getWorldPosition(b);
  end.getWorldPosition(c);
  const first = a.distanceTo(b), second = b.distanceTo(c);
  toTarget.subVectors(target, a);
  const span = THREE.MathUtils.clamp(toTarget.length(), Math.abs(first - second) + 1e-3, (first + second) * 0.999);
  toTarget.normalize();
  const along = (first * first - second * second + span * span) / (2 * span);
  const out = Math.sqrt(Math.max(0, first * first - along * along));
  bend.copy(pole).addScaledVector(toTarget, -pole.dot(toTarget)).normalize();
  to.copy(toTarget).multiplyScalar(along).addScaledVector(bend, out).normalize();
  turnInWorld(upper, swing.setFromUnitVectors(from.subVectors(b, a).normalize(), to));
  lower.getWorldPosition(b);
  end.getWorldPosition(c);
  to.copy(a).addScaledVector(toTarget, span).sub(b).normalize();
  turnInWorld(lower, swing.setFromUnitVectors(from.subVectors(c, b).normalize(), to));
}

function tinted(geometry: THREE.BufferGeometry, color: string, matrix?: THREE.Matrix4) {
  const part = geometry.index ? geometry.toNonIndexed() : geometry;
  if (matrix) part.applyMatrix4(matrix);
  const { r, g, b: blue } = new THREE.Color(color);
  const colors = new Float32Array(part.getAttribute('position').count * 3);
  for (let i = 0; i < colors.length; i += 3) colors.set([r, g, blue], i);
  part.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  part.deleteAttribute('uv');
  return part;
}

const placed = (position: [number, number, number], scale: [number, number, number], tilt = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(...position), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, 0, 0)), new THREE.Vector3(...scale));

/** Cream canvas sneaker with a gum sole, modelled around the rest-pose foot (toes towards +z). */
function sneaker(side: number) {
  const x = side * 0.124;
  const ball = () => new THREE.SphereGeometry(0.5, 14, 10);
  return mergeGeometries([
    tinted(ball(), '#b07846', placed([x, 0.011, 0.002], [0.094, 0.034, 0.262])),
    tinted(ball(), '#efe9dc', placed([x, 0.026, 0.002], [0.09, 0.026, 0.256])),
    tinted(ball(), '#e4dccb', placed([x, 0.044, 0.05], [0.084, 0.06, 0.158], 0.2)),
    tinted(ball(), '#e4dccb', placed([x, 0.062, -0.046], [0.082, 0.112, 0.142])),
    tinted(ball(), '#f4efe4', placed([x, 0.07, 0.026], [0.042, 0.042, 0.1], 0.5)),
  ]);
}

/** Thin round wire-frame glasses in front of the rest-pose eyes. */
function glasses() {
  const parts: THREE.BufferGeometry[] = [];
  const rod = (start: [number, number, number], end: [number, number, number], radius: number) => {
    const s = new THREE.Vector3(...start), e = new THREE.Vector3(...end);
    const matrix = new THREE.Matrix4().compose(
      s.clone().add(e).multiplyScalar(0.5),
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), e.clone().sub(s).normalize()),
      new THREE.Vector3(1, 1, 1),
    );
    parts.push(new THREE.CylinderGeometry(radius, radius, s.distanceTo(e), 5, 1).applyMatrix4(matrix));
  };
  for (const side of [-1, 1]) {
    parts.push(new THREE.TorusGeometry(0.0285, 0.0019, 5, 26).translate(side * 0.0335, 1.655, 0.1));
    rod([side * 0.062, 1.659, 0.099], [side * 0.081, 1.664, 0.0], 0.0015);
  }
  parts.push(new THREE.TorusGeometry(0.0075, 0.0017, 5, 10, Math.PI).translate(0, 1.657, 0.1));
  return mergeGeometries(parts.map(part => { part.deleteAttribute('uv'); return part.index ? part.toNonIndexed() : part; }));
}

function shadowDisc() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32;
  const ctx = canvas.getContext('2d')!;
  const fade = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  fade.addColorStop(0, '#1b201ba0');
  fade.addColorStop(0.58, '#1b201b55');
  fade.addColorStop(1, '#1b201b00');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 32, 32);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 0.75).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false, opacity: 0.72 }),
  );
  shadow.renderOrder = 1;
  return shadow;
}

/** The heroine: a rigged, animated figure (Quaternius, CC0) dressed as FamilyMart staff by scripts/build-player-assets.mjs. */
export class PlayerModel {
  root = new THREE.Group();
  heading = 0;
  /** Resolves once the figure has been downloaded and dressed. */
  ready: Promise<void>;
  private rig: Rig | null = null;
  private shadow = shadowDisc();
  private stride = 0;
  private weights = { idle: 1, walk: 0, jog: 0, sprint: 0 };
  private airborne = 0;
  private riding = 0;
  /** Bones adjusted after the animation mixer last ran, with the pose the mixer left them in. */
  private adjusted: { bone: THREE.Object3D; turn: THREE.Quaternion; at: THREE.Vector3 }[] = [];

  constructor(scene: THREE.Scene) {
    this.root.scale.setScalar(SCALE);
    scene.add(this.root, this.shadow);
    this.ready = this.load().catch(error => console.error('Heroine model failed to load', error));
  }

  private async load() {
    const loader = new GLTFLoader();
    const base = import.meta.env.BASE_URL + 'models/';
    const [figure, motion] = await Promise.all([loader.loadAsync(base + 'heroine.glb'), loader.loadAsync(base + 'heroine-anims.glb')]);
    const body = figure.scene;
    // The figure faces +z; everything in the game faces -z.
    body.rotation.y = Math.PI;
    this.root.add(body);
    body.traverse(part => {
      if (!(part instanceof THREE.Mesh)) return;
      part.castShadow = true;
      part.frustumCulled = false;
      (part.material as THREE.MeshStandardMaterial).envMapIntensity = 0.55;
    });
    const bone = (name: string) => {
      const found = body.getObjectByName(name);
      if (!found) throw new Error('Missing bone ' + name);
      return found;
    };

    // Accessories are modelled around the rest pose and then handed to the bone that carries them.
    const worn = (mesh: THREE.Object3D, carrier: THREE.Object3D) => {
      if (mesh instanceof THREE.Mesh) mesh.castShadow = true;
      body.add(mesh);
      carrier.attach(mesh);
      return mesh;
    };
    this.root.updateWorldMatrix(true, true);
    const head = bone('Head');
    const hair = bone('Hair') as THREE.Mesh;
    worn(hair, head);
    // The head bone has its own axes, so the tail swings inside a holder that keeps the figure's.
    const ponytail = new THREE.Group(), holder = new THREE.Group();
    holder.position.set(0, 1.618, -0.118);
    holder.add(ponytail);
    const tail = new THREE.Mesh(
      new THREE.LatheGeometry([[0.001, -0.225], [0.019, -0.19], [0.031, -0.13], [0.034, -0.07], [0.026, -0.02], [0.02, 0.004], [0.001, 0.012]].map(([x, y]) => new THREE.Vector2(x, y)), 10),
      hair.material,
    );
    tail.scale.set(1.15, 1, 0.8);
    tail.castShadow = true;
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.006, 5, 10).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#2a2a30', roughness: 0.8 }));
    tie.position.y = -0.012;
    ponytail.add(tail, tie);
    worn(holder, head);
    worn(new THREE.Mesh(glasses(), new THREE.MeshStandardMaterial({ color: '#2f2a28', roughness: 0.32, metalness: 0.7 })), head);
    const shoeMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
    // The base figure is eight heads tall; she is nearer seven.
    head.scale.setScalar(1.09);
    SIDES.forEach((side, i) => worn(new THREE.Mesh(sneaker(i ? -1 : 1), shoeMaterial), bone('foot_' + side)));

    const limb = (upper: string, lower: string, end: string, side: string): Limb =>
      ({ upper: bone(upper + side), lower: bone(lower + side), end: bone(end + side) });
    const legs = SIDES.map(side => limb('thigh_', 'calf_', 'foot_', side));
    const arms = SIDES.map(side => limb('upperarm_', 'lowerarm_', 'hand_', side));
    const figureTurn = body.getWorldQuaternion(new THREE.Quaternion()).invert();
    const flatFeet = legs.map(leg => figureTurn.clone().multiply(leg.end.getWorldQuaternion(new THREE.Quaternion())));
    // T-pose palms face down along the arm; on the handlebar the hands point forwards, palms down.
    const grips = arms.map((arm, i) => figureTurn.clone()
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (i ? 1 : -1) * 1.25))
      .multiply(body.getWorldQuaternion(new THREE.Quaternion()))
      .multiply(figureTurn.clone().multiply(arm.end.getWorldQuaternion(new THREE.Quaternion()))));

    // Standing still: the modelled pose with her arms hanging at her sides.
    const axis = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyQuaternion(body.getWorldQuaternion(new THREE.Quaternion()));
    arms.forEach((arm, i) => {
      const side = i ? -1 : 1;
      turnInWorld(arm.upper, new THREE.Quaternion().setFromAxisAngle(axis(0, 0, 1), -side * 1.41));
      turnInWorld(arm.lower, new THREE.Quaternion().setFromAxisAngle(axis(0, 1, 0), -side * 1.15));
      turnInWorld(arm.lower, new THREE.Quaternion().setFromAxisAngle(axis(1, 0, 0), -0.2));
    });
    const stand = new THREE.AnimationClip('Stand', 1, [...new Set(motion.animations.flatMap(clip => clip.tracks.map(track => track.name)))].map(name => {
      const [part, property] = name.split('.');
      return property === 'position'
        ? new THREE.VectorKeyframeTrack(name, [0], bone(part).position.toArray())
        : new THREE.QuaternionKeyframeTrack(name, [0], bone(part).quaternion.toArray());
    }));

    const mixer = new THREE.AnimationMixer(body);
    const action = (name: string) => {
      const clip = [stand, ...motion.animations].find(candidate => candidate.name === name);
      if (!clip) throw new Error('Missing animation ' + name);
      const made = mixer.clipAction(clip);
      made.play();
      made.setEffectiveWeight(0);
      return made;
    };
    this.rig = {
      mixer, legs, arms, flatFeet, grips, ponytail,
      pelvis: bone('pelvis'), spine: bone('spine_02'),
      actions: {
        idle: action('Stand'), walk: action('Walk_Loop'), jog: action('Jog_Fwd_Loop'),
        sprint: action('Sprint_Loop'), jump: action('Jump_Loop'), sit: action('Sitting_Idle_Loop'),
      },
    };
  }

  set visible(value: boolean) {
    this.root.visible = value;
    this.shadow.visible = value;
  }

  get visible() {
    return this.root.visible;
  }

  /**
   * hold and pedals are the handlebar grips and pedal tops as [right, up, forward] from her feet, in her own
   * (unscaled) units; they are only used while riding.
   */
  pose(
    point: Point, speed: number, elapsed: number, dt: number,
    stance: 'walk' | 'ride' | 'jump' = 'walk',
    hold: number[][] = [], pedals: number[][] = [], altitude = 0,
  ) {
    this.root.position.set(point.x, 0.053 + altitude, point.z);
    this.root.rotation.y = -this.heading;
    this.shadow.position.set(point.x, 0.052, point.z);
    this.shadow.scale.setScalar(Math.max(0.45, 1 - altitude * 0.32));
    const rig = this.rig;
    if (!rig) return;

    // The mixer skips bones whose animated value has not changed, so undo last frame's adjustments first.
    for (const { bone, turn, at } of this.adjusted) {
      bone.quaternion.copy(turn);
      bone.position.copy(at);
    }
    this.adjusted.length = 0;
    this.riding = damp(this.riding, Number(stance === 'ride'), 9, dt);
    this.airborne = damp(this.airborne, Number(stance === 'jump'), 16, dt);
    if (stance === 'ride') speed = 0;
    const { smoothstep } = THREE.MathUtils;
    const moving = smoothstep(speed, 0.12, 0.9), jogging = smoothstep(speed, 2.5, 3.5), sprinting = smoothstep(speed, 4.4, 5.4);
    const goal = { idle: 1 - moving, walk: moving * (1 - jogging), jog: moving * jogging * (1 - sprinting), sprint: moving * jogging * sprinting };
    const gaits = ['idle', 'walk', 'jog', 'sprint'] as const;
    for (const gait of gaits) this.weights[gait] = damp(this.weights[gait], goal[gait], 10, dt);
    const total = gaits.reduce((sum, gait) => sum + this.weights[gait], 0) || 1;
    const paced = this.weights.walk + this.weights.jog + this.weights.sprint;
    const length = paced > 0.001
      ? (this.weights.walk * STRIDE.walk + this.weights.jog * STRIDE.jog + this.weights.sprint * STRIDE.sprint) / paced
      : STRIDE.walk;
    this.stride = (this.stride + dt * THREE.MathUtils.clamp(speed / length, 0.55, 2.4)) % 1;

    const grounded = (1 - this.airborne) * (1 - this.riding) / total;
    for (const gait of gaits) {
      const action = rig.actions[gait];
      action.setEffectiveWeight(this.weights[gait] * grounded);
      const duration = action.getClip().duration;
      action.time = gait === 'idle' ? 0 : this.stride * duration;
    }
    rig.actions.jump.setEffectiveWeight(this.airborne * (1 - this.riding));
    rig.actions.jump.time = elapsed % rig.actions.jump.getClip().duration;
    rig.actions.sit.setEffectiveWeight(this.riding);
    rig.actions.sit.time = 0;
    rig.mixer.update(0);
    // Breathing while she stands.
    const still = this.weights.idle * grounded;
    if (still > 0.01) {
      this.root.updateWorldMatrix(true, true);
      this.adjust(rig.spine);
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.root.getWorldQuaternion(swing));
      turnInWorld(rig.spine, new THREE.Quaternion().setFromAxisAngle(right, Math.sin(elapsed * 1.8) * 0.014 * still));
    }
    rig.ponytail.rotation.x = 0.22 + 0.1 * moving + 0.28 * jogging + 0.3 * this.airborne
      + Math.sin(this.stride * Math.PI * 4) * 0.07 * moving;
    rig.ponytail.rotation.z = Math.sin(this.stride * Math.PI * 2) * 0.12 * moving;

    if (this.riding > 0.001 && pedals.length === 2 && hold.length === 2) this.sitOnBicycle(rig, hold, pedals);
    this.root.updateMatrixWorld(true);
  }

  private adjust(bone: THREE.Object3D) {
    if (!this.adjusted.some(entry => entry.bone === bone)) this.adjusted.push({ bone, turn: bone.quaternion.clone(), at: bone.position.clone() });
  }

  /** Seats her on the saddle with her feet following the pedals and her hands on the grips. */
  private sitOnBicycle(rig: Rig, hold: number[][], pedals: number[][]) {
    const weight = this.riding;
    const bones = [rig.pelvis, rig.spine, ...[...rig.legs, ...rig.arms].flatMap(limb => [limb.upper, limb.lower, limb.end])];
    const before = bones.map(part => part.quaternion.clone());
    for (const part of bones) this.adjust(part);
    this.root.updateWorldMatrix(true, true);
    const world = (right: number, up: number, forward: number) => this.root.localToWorld(new THREE.Vector3(right, up, -forward));
    const facing = this.root.getWorldQuaternion(new THREE.Quaternion());
    const direction = (right: number, up: number, forward: number) => new THREE.Vector3(right, up, -forward).applyQuaternion(facing);

    // Hips on the saddle, back leaning a little towards the handlebar.
    const seat = rig.pelvis.parent!.worldToLocal(world(0, 0.93, -0.035));
    rig.pelvis.position.lerp(seat, weight);
    rig.pelvis.updateWorldMatrix(false, true);
    const lean = new THREE.Quaternion().setFromAxisAngle(direction(1, 0, 0), -0.2);
    turnInWorld(rig.pelvis, lean);
    turnInWorld(rig.spine, lean);

    const figure = rig.pelvis.parent!.parent!.getWorldQuaternion(new THREE.Quaternion());
    rig.legs.forEach((leg, i) => {
      const side = i ? 1 : -1;
      const [, up, forward] = pedals[i];
      // The ball of the foot rests on the pedal; the ankle bone is above and behind it.
      reach(leg, world(side * 0.105, up + 0.085, forward - 0.1), direction(side * 0.12, 0.25, 1));
      faceInWorld(leg.end, figure.clone().multiply(rig.flatFeet[i]));
    });
    rig.arms.forEach((arm, i) => {
      const side = i ? 1 : -1;
      const [right, up, forward] = hold[i];
      reach(arm, world(right, up + 0.03, forward - 0.07), direction(side * 0.7, -1, -0.25));
      faceInWorld(arm.end, figure.clone().multiply(rig.grips[i]));
    });
    bones.forEach((part, i) => {
      if (weight < 0.999) part.quaternion.copy(before[i].slerp(part.quaternion, weight));
    });
  }
}
