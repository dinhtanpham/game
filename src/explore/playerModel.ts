import * as THREE from 'three';
import type { Point } from '../engine/worldCoords';
import { damp } from './people';

const SHOULDER = 0.145;

function faceTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  // Warm fair skin base.
  ctx.fillStyle = '#ecc5a7';
  ctx.fillRect(0, 0, 512, 256);
  // Subtle forehead/cheek/chin shading.
  const glow = ctx.createRadialGradient(256, 134, 18, 256, 134, 120);
  glow.addColorStop(0, 'rgba(255, 232, 214, 0.35)');
  glow.addColorStop(1, 'rgba(205, 152, 120, 0.18)');
  ctx.fillStyle = glow;
  ctx.fillRect(120, 30, 272, 210);
  // Soft rosy blush on cheeks.
  for (const cx of [205, 307]) {
    const blush = ctx.createRadialGradient(cx, 148, 3, cx, 148, 26);
    blush.addColorStop(0, 'rgba(232, 142, 132, 0.28)');
    blush.addColorStop(1, 'rgba(232, 142, 132, 0)');
    ctx.fillStyle = blush;
    ctx.beginPath(); ctx.arc(cx, 148, 26, 0, Math.PI * 2); ctx.fill();
  }
  // Natural arched dark eyebrows.
  ctx.strokeStyle = '#2d2320';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(198, 101); ctx.quadraticCurveTo(222, 92, 241, 100); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(314, 101); ctx.quadraticCurveTo(290, 92, 271, 100); ctx.stroke();
  // Almond eyes with dark brown irises, lashes and specular highlight.
  for (const [ex, dir] of [[221, 1], [291, -1]] as [number, number][]) {
    ctx.fillStyle = '#faf7f4';
    ctx.beginPath();
    ctx.ellipse(ex, 118, 15, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#36231a';
    ctx.beginPath(); ctx.arc(ex, 118, 6.8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#140d0a';
    ctx.beginPath(); ctx.arc(ex, 118, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(ex - 2.3, 115.5, 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1f1816';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(ex - 16 * dir, 118);
    ctx.quadraticCurveTo(ex, 106, ex + 15 * dir, 119);
    ctx.stroke();
  }
  // Gentle nose shading.
  ctx.strokeStyle = 'rgba(176, 126, 98, 0.45)';
  ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(256, 122); ctx.lineTo(253, 145); ctx.quadraticCurveTo(256, 150, 261, 146); ctx.stroke();
  // Soft natural rose-pink lips with gentle smile.
  ctx.fillStyle = '#c87778';
  ctx.beginPath();
  ctx.moveTo(234, 173);
  ctx.quadraticCurveTo(248, 166, 256, 170);
  ctx.quadraticCurveTo(264, 166, 278, 173);
  ctx.quadraticCurveTo(256, 187, 234, 173);
  ctx.fill();
  ctx.strokeStyle = 'rgba(130, 58, 62, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(235, 173);
  ctx.quadraticCurveTo(256, 178, 277, 173);
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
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
  private ponytail = new THREE.Group();
  private shadow: THREE.Mesh;
  private phase = 0;
  private gait = 0;
  private running = 0;
  private riding = 0;

  constructor(scene: THREE.Scene) {
    const skinMat = new THREE.MeshStandardMaterial({ color: '#ecc5a7', roughness: 0.68, metalness: 0.02 });
    const faceMat = new THREE.MeshStandardMaterial({ map: faceTexture(), roughness: 0.65, metalness: 0.02 });
    const hairMat = new THREE.MeshStandardMaterial({ color: '#1a181a', roughness: 0.42, metalness: 0.08 });
    const shirtMat = new THREE.MeshStandardMaterial({ map: shirtTexture(), roughness: 0.78, metalness: 0.02 });
    const sleeveMat = new THREE.MeshStandardMaterial({ color: '#13535b', roughness: 0.78, metalness: 0.02 });
    const pantMat = new THREE.MeshStandardMaterial({ color: '#1b1b1e', roughness: 0.82, metalness: 0.02 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: '#e6dfd0', roughness: 0.72, metalness: 0.02 });
    const soleMat = new THREE.MeshStandardMaterial({ color: '#a86d3b', roughness: 0.85, metalness: 0.02 });
    const rimMat = new THREE.MeshStandardMaterial({ color: '#3b3533', roughness: 0.35, metalness: 0.6 });
    const lensMat = new THREE.MeshStandardMaterial({ color: '#e6f0f5', roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.16 });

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

    // Sculpted head with painted face texture facing -z.
    const headGeo = lathe([[0, -0.095], [0.036, -0.088], [0.064, -0.058], [0.08, -0.01], [0.084, 0.04], [0.078, 0.085], [0.056, 0.11], [0, 0.118]], 22);
    const head = mesh(headGeo, faceMat, this.upper, 0, 1.565, -0.008);
    head.scale.set(0.95, 1, 1.04);
    // LatheGeometry places u = 0.5 (phi = PI) directly at -z (front).

    // Ears.
    for (const side of [-1, 1]) {
      const ear = mesh(new THREE.SphereGeometry(0.022, 10, 8), skinMat, this.upper, side * 0.08, 1.56, 0.002);
      ear.scale.set(0.55, 1.15, 0.72);
    }

    // Hair cap, parted bangs, wispy face-framing strands, and low ponytail.
    const crown = mesh(new THREE.SphereGeometry(0.095, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.64), hairMat, this.upper, 0, 1.585, 0.006);
    crown.scale.set(0.97, 1.02, 1.06);
    const backHair = mesh(new THREE.SphereGeometry(0.092, 16, 12), hairMat, this.upper, 0, 1.57, 0.024);
    backHair.scale.set(0.95, 1.02, 0.96);
    // Parted forehead bangs sweeping to each side.
    for (const side of [-1, 1]) {
      const bang = mesh(new THREE.SphereGeometry(0.058, 12, 10), hairMat, this.upper, side * 0.048, 1.64, -0.052);
      bang.scale.set(1.05, 0.56, 0.85);
      bang.rotation.z = side * -0.45;
      // Wispy strands framing the cheeks.
      const wisp = mesh(new THREE.ConeGeometry(0.011, 0.14, 8), hairMat, this.upper, side * 0.078, 1.535, -0.044);
      wisp.rotation.z = side * 0.08;
      wisp.rotation.x = Math.PI;
    }
    // Low ponytail gathered at nape.
    this.ponytail.position.set(0, 1.515, 0.092);
    this.upper.add(this.ponytail);
    mesh(new THREE.TorusGeometry(0.024, 0.007, 6, 14), rimMat, this.ponytail, 0, 0, 0).rotation.x = Math.PI / 2;
    const tail = mesh(lathe([[0, -0.22], [0.014, -0.17], [0.028, -0.09], [0.032, -0.02], [0.022, 0.01], [0, 0.02]], 12), hairMat, this.ponytail, 0, -0.01, 0.015);
    tail.rotation.x = 0.22;

    // Thin round/oval wire-frame glasses.
    for (const side of [-1, 1]) {
      const frame = mesh(new THREE.TorusGeometry(0.027, 0.0024, 6, 20), rimMat, this.upper, side * 0.036, 1.576, -0.096);
      frame.scale.set(1.05, 0.96, 1);
      mesh(new THREE.CircleGeometry(0.026, 16), lensMat, this.upper, side * 0.036, 1.576, -0.096);
      mesh(new THREE.BoxGeometry(0.003, 0.003, 0.105), rimMat, this.upper, side * 0.068, 1.578, -0.045);
    }
    mesh(new THREE.BoxGeometry(0.02, 0.003, 0.003), rimMat, this.upper, 0, 1.582, -0.097);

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
    this.ponytail.rotation.x = 0.14 + this.running * 0.35 + (stance === 'jump' ? 0.3 : Math.abs(cycle) * this.gait * 0.15);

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
    this.root.updateMatrixWorld(true);
  }
}
