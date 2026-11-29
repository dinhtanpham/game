import * as THREE from 'three';
import type { Point } from '../engine/worldCoords';
import { damp } from './people';
import { buildHead, LID_SHUT } from './playerHead';
import { RIG } from './playerProportions';
import { HAIR, type PlayerMaterials } from './playerShapes';
import { seededRandom } from './surfaces';

const SHOULDER = RIG.shoulder[0];
// How her ponytail hangs at rest: each link's turn about x (negative swings it out behind her) and about z.
const TAIL_REST = [[-0.4, -0.2], [0.22, -0.05], [0.15, 0]];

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

function shirtTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  // Deep petrol teal FamilyMart staff T-shirt.
  ctx.fillStyle = '#13535b';
  ctx.fillRect(0, 0, 512, 256);
  // Subtle fabric fold shading.
  const shade = ctx.createLinearGradient(0, 0, 0, 256);
  shade.addColorStop(0, 'rgba(255,255,255,0.06)');
  shade.addColorStop(0.5, 'rgba(0,0,0,0)');
  shade.addColorStop(1, 'rgba(0,0,0,0.14)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 512, 256);
  // Front chest sits around u = 0.5 (x = 256). Right chest (viewer's left) has "FamilyMart Staff".
  ctx.fillStyle = '#f2f5f4';
  ctx.textAlign = 'center';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText('FamilyMart', 216, 86);
  ctx.font = 'italic 15px sans-serif';
  ctx.fillText('Staff', 224, 104);
  // Left chest (viewer's right) has the green-white-blue FamilyMart logo badge.
  const bx = 282, by = 71, bw = 42, bh = 28;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
  ctx.fillStyle = '#16a34a';
  ctx.fillRect(bx, by, bw, 11);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(bx, by + 11, bw, 3);
  ctx.fillStyle = '#1a88cf';
  ctx.fillRect(bx, by + 14, bw, 14);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function lathe(profile: [number, number][], segments = 16) {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments);
}

/**
 * High-detail 3D protagonist matching the user's reference: dark teal FamilyMart Staff T-shirt tucked into
 * high-waisted wide black trousers, cream sneakers with gum-brown soles, low black ponytail with wispy bangs,
 * and thin metal round glasses.
 */
export class PlayerModel {
  root = new THREE.Group();
  heading = 0;
  private upper = new THREE.Group();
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

  constructor(scene: THREE.Scene) {
    const skinMat = new THREE.MeshStandardMaterial({ color: '#ecc5a7', roughness: 0.68, metalness: 0.02 });
    const shirtMat = new THREE.MeshStandardMaterial({ map: shirtTexture(), roughness: 0.78, metalness: 0.02 });
    const sleeveMat = new THREE.MeshStandardMaterial({ color: '#13535b', roughness: 0.78, metalness: 0.02 });
    const pantMat = new THREE.MeshStandardMaterial({ color: '#1b1b1e', roughness: 0.82, metalness: 0.02 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: '#e6dfd0', roughness: 0.72, metalness: 0.02 });
    const soleMat = new THREE.MeshStandardMaterial({ color: '#a86d3b', roughness: 0.85, metalness: 0.02 });
    const rimMat = new THREE.MeshStandardMaterial({ color: '#3b3533', roughness: 0.35, metalness: 0.6 });
    const streaks = hairTexture();
    const materials: PlayerMaterials = {
      skin: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }),
      cloth: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
      hair: new THREE.MeshStandardMaterial({ color: HAIR, map: streaks, bumpMap: streaks, bumpScale: 1.2, roughness: 0.42 }),
      metal: new THREE.MeshStandardMaterial({ color: '#5b5450', roughness: 0.32, metalness: 0.85 }),
      lens: new THREE.MeshStandardMaterial({ color: '#e4f0f6', roughness: 0.06, transparent: true, opacity: 0.13, depthWrite: false }),
      eye: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.14 }),
      print: new THREE.MeshStandardMaterial({ roughness: 0.85 }),
    };

    const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    };

    this.root.add(this.upper);
    this.root.scale.setScalar(0.97);

    // High-waisted black trousers pelvis + waistband + button.
    const pelvis = mesh(lathe([[0, 0.82], [0.135, 0.84], [0.155, 0.91], [0.145, 0.99], [0.125, 1.06], [0, 1.07]], 18), pantMat, this.upper);
    pelvis.scale.set(1.06, 1, 0.72);
    mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.008, 10), rimMat, this.upper, 0, 1.045, -0.092).rotation.x = Math.PI / 2;

    // Sculpted tucked-in FamilyMart Staff T-shirt torso.
    const torsoGeo = lathe([[0, 1.04], [0.122, 1.05], [0.134, 1.14], [0.156, 1.24], [0.162, 1.33], [0.142, 1.375], [0.052, 1.39], [0, 1.39]], 20);
    const torso = mesh(torsoGeo, shirtMat, this.upper);
    torso.scale.set(1.04, 1, 0.68);
    // LatheGeometry places u = 0.5 (phi = PI) directly at -z (front).

    // Neck.
    mesh(new THREE.CylinderGeometry(0.041, 0.046, 0.12, 14), skinMat, this.upper, 0, 1.43, 0);

    this.head = buildHead(materials);
    this.upper.add(this.head.group);

    // Arms & legs.
    const sleeveGeo = lathe([[0.046, -0.15], [0.048, -0.06], [0.052, 0.02], [0, 0.05]], 14);
    const upperArmGeo = new THREE.CylinderGeometry(0.033, 0.028, 0.23, 12);
    const forearmGeo = new THREE.CylinderGeometry(0.027, 0.022, 0.23, 12);
    const thighGeo = lathe([[0.084, -0.4], [0.088, -0.2], [0.092, 0.0], [0.06, 0.04], [0, 0.04]], 14);
    const shinGeo = lathe([[0.096, -0.4], [0.088, -0.22], [0.084, -0.02], [0.072, 0.03], [0, 0.03]], 14);

    for (const side of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(side * SHOULDER, 1.335, 0);
      arm.rotation.z = side * 0.08;
      this.upper.add(arm);
      mesh(new THREE.SphereGeometry(0.054, 12, 10), sleeveMat, arm, 0, 0.005, 0);
      mesh(sleeveGeo, sleeveMat, arm, side * 0.008, -0.01, 0);
      mesh(upperArmGeo, skinMat, arm, side * 0.006, -0.16, 0);
      const elbow = new THREE.Group();
      elbow.position.set(side * 0.006, -0.273, 0);
      arm.add(elbow);
      mesh(forearmGeo, skinMat, elbow, 0, -0.115, 0);
      const hand = mesh(new THREE.SphereGeometry(0.027, 10, 8), skinMat, elbow, 0, -0.25, -0.004);
      hand.scale.set(0.85, 1.45, 0.95);

      const thigh = new THREE.Group();
      thigh.position.set(side * 0.082, 0.873, 0);
      this.upper.add(thigh);
      mesh(thighGeo, pantMat, thigh, 0, 0, 0);
      const knee = new THREE.Group();
      knee.position.set(0, -0.395, 0);
      thigh.add(knee);
      mesh(shinGeo, pantMat, knee, 0, 0, 0.004);
      // Cream sneaker upper + chunky gum-brown outsole.
      const shoe = mesh(new THREE.SphereGeometry(0.064, 12, 10), shoeMat, knee, 0, -0.415, -0.048);
      shoe.scale.set(0.95, 0.82, 2.05);
      const sole = mesh(new THREE.BoxGeometry(0.115, 0.032, 0.255), soleMat, knee, 0, -0.452, -0.048);
      sole.castShadow = false;
      const toe = mesh(new THREE.SphereGeometry(0.042, 10, 8), soleMat, knee, 0, -0.43, -0.158);
      toe.scale.set(1.15, 0.65, 0.72);

      this.arms.push(arm);
      this.elbows.push(elbow);
      this.legs.push(thigh);
      this.knees.push(knee);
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
    this.upper.position.y = 0.004 * Math.sin(elapsed * 2.1) + this.gait * (0.016 + this.running * 0.051) * (1 - Math.cos(this.phase * 2));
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
        this.arms[i].rotation.x = -step * stride * 0.79;
        this.arms[i].rotation.z = (i ? 1 : -1) * 0.08;
        this.elbows[i].rotation.x = 0.1 + this.gait * (0.26 + this.running * 0.85) * (0.8 - step * 0.22);
      }
    }

    const mix = THREE.MathUtils.lerp;
    if (this.riding > 0.001 && pedals.length === 2) {
      const seat = this.riding;
      this.upper.position.y = mix(this.upper.position.y, 0.035, seat);
      this.upper.rotation.set(mix(this.upper.rotation.x, -0.07, seat), this.upper.rotation.y * (1 - seat), this.upper.rotation.z * (1 - seat));
      for (let i = 0; i < 2; i++) {
        const [, up, forward] = pedals[i];
        const foot = this.reach(forward, 0.873 + this.upper.position.y - up, 0.395, 0.45);
        this.legs[i].rotation.x = mix(this.legs[i].rotation.x, foot.aim + foot.lead, seat);
        this.knees[i].rotation.x = mix(this.knees[i].rotation.x, -foot.bend, seat);
      }
    }
    for (let i = 0; i < 2; i++) {
      const weight = this.riding;
      if (weight < 0.001 || !hold[i]) continue;
      const [right, up, forward] = hold[i];
      const hand = this.reach(forward, 1.335 + this.upper.position.y - up, 0.273, 0.24);
      this.arms[i].rotation.x = mix(this.arms[i].rotation.x, hand.aim - hand.lead, weight);
      this.arms[i].rotation.z = mix((i ? 1 : -1) * 0.08, (i ? 1 : -1) * 0.08 + Math.atan2(right - (i ? SHOULDER : -SHOULDER), 0.45), weight);
      this.elbows[i].rotation.x = mix(this.elbows[i].rotation.x, hand.bend, weight);
    }
    this.enliven(pace, dt, altitude);
    this.root.updateMatrixWorld(true);
  }

  /** Blinks, and lets the ponytail trail behind every movement of her head. */
  private enliven(speed: number, dt: number, altitude: number) {
    this.blink -= dt;
    if (this.blink < -0.12) this.blink = 3 + this.random() * 3;
    const shut = this.blink < 0 ? Math.sin(Math.PI * -this.blink / 0.12) : 0;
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
