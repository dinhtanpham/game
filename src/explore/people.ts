import * as THREE from 'three';
import { distance, type Point } from '../engine/worldCoords';
import { pavement, type DistrictData, type WalkableDistrict } from './district';
import { seededRandom } from './surfaces';

export function damp(current: number, target: number, rate: number, dt: number) {
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}

export function turn(current: number, target: number, rate: number, dt: number) {
  return current + Math.atan2(Math.sin(target - current), Math.cos(target - current)) * (1 - Math.exp(-rate * dt));
}

type Part = { object: THREE.Object3D; color: THREE.Color; shape: 'round' | 'box' | 'fabric' };
const outfits = [
  ['#494d3c', '#baaa90', '#36352d', '#b37849'],
  ['#a9483e', '#383943', '#d9d1b9', '#4f594c'],
  ['#e5d9bb', '#4f6072', '#4c413e', '#a04f3a'],
  ['#417169', '#555044', '#b29c8e', '#4d4037'],
  ['#345269', '#b6a68a', '#5c5048', '#967253'],
  ['#d69a48', '#47444a', '#d7d2be', '#665140'],
  ['#97868c', '#535452', '#e4dac5', '#5b4138'],
  ['#676c80', '#3f3a36', '#b08468', '#a08356'],
];
const complexions = ['#e2b79b', '#be8b69', '#d2a080', '#9b684f', '#eac5a3'];
const hairColors = ['#272525', '#32291e', '#49372d', '#262525', '#655147'];

export class Person {
  root = new THREE.Object3D();
  parts: Part[] = [];
  heading = 0;
  private upper = new THREE.Object3D();
  private legs: THREE.Object3D[] = [];
  private knees: THREE.Object3D[] = [];
  private arms: THREE.Object3D[] = [];
  private elbows: THREE.Object3D[] = [];
  private phase = 0;
  private gait = 0;
  private running = 0;
  private riding = 0;

  /** `look` dresses a named character: [top, trousers, shoes, unused, hair]. */
  constructor(index: number, player = false, look?: string[]) {
    // The player wears the convenience-store staff outfit: teal T-shirt, wide black trousers and cream trainers.
    const [jacket, trousers, shoes, bag] = player ? ['#1f5f6e', '#17181b', '#efe6d0', ''] : look ?? outfits[index % outfits.length];
    const skin = player ? '#e9bf9f' : complexions[index % complexions.length];
    const hair = player ? '#161415' : look?.[4] ?? hairColors[(index + 1) % hairColors.length];
    const leg = player ? 0.212 : 0.154;
    const pivot = (parent: THREE.Object3D, x: number, y: number, z = 0) => {
      const joint = new THREE.Object3D();
      joint.position.set(x, y, z);
      parent.add(joint);
      return joint;
    };
    const part = (
      parent: THREE.Object3D, color: string, x: number, y: number, z: number,
      sx: number, sy: number, sz: number, shape: Part['shape'] = 'round',
    ) => {
      const object = pivot(parent, x, y, z);
      object.scale.set(sx, sy, sz);
      this.parts.push({ object, color: new THREE.Color(color), shape });
      return object;
    };
    this.root.add(this.upper);
    this.root.scale.setScalar(player ? 0.97 : 0.91 + (index % 5) * 0.035);
    part(this.upper, trousers, 0, 0.899, 0.01, 0.34, 0.24, 0.22);
    if (player) {
      // Slim, with the loose T-shirt tucked into high-waisted trousers.
      part(this.upper, trousers, 0, 1.0, 0.004, 0.305, 0.2, 0.2, 'fabric');
      part(this.upper, '#c9b98c', 0, 1.062, -0.101, 0.02, 0.02, 0.012);
      part(this.upper, jacket, 0, 1.2, 0, 0.345, 0.4, 0.222, 'fabric');
      part(this.upper, jacket, 0, 1.31, 0.006, 0.39, 0.22, 0.25);
    } else {
      part(this.upper, jacket, 0, 1.17, 0, 0.382, 0.49, 0.243, 'fabric');
      part(this.upper, jacket, 0, 1.31, 0.006, 0.42, 0.23, 0.25);
    }
    part(this.upper, skin, 0, 1.42, 0, 0.115, 0.15, 0.112);
    part(this.upper, skin, 0, 1.563, -0.015, 0.182, 0.226, 0.19);
    part(this.upper, hair, 0, 1.618, 0.022, 0.195, 0.19, 0.205);
    if (player) part(this.upper, hair, 0, 1.652, 0, 0.192, 0.11, 0.19);
    else part(this.upper, hair, 0, 1.711 - 0.08, -0.039, 0.186, 0.129, 0.167);
    part(this.upper, skin, 0, 1.547, -0.102, 0.054, 0.058, 0.062);
    for (const side of [-1, 1]) {
      part(this.upper, skin, side * 0.087, 1.56, -0.004, 0.041, 0.065, 0.041);
      const arm = pivot(this.upper, side * 0.203, 1.324);
      arm.rotation.z = side * 0.12;
      if (player) {
        part(arm, jacket, side * 0.014, -0.085, 0, 0.15, 0.23, 0.15, 'fabric');
        part(arm, skin, side * 0.014, -0.19, 0, 0.098, 0.21, 0.098, 'fabric');
      } else part(arm, jacket, side * 0.014, -0.131, 0, 0.139, 0.318, 0.143, 'fabric');
      const elbow = pivot(arm, side * 0.014, -0.273);
      part(elbow, player ? skin : jacket, 0, -0.096, 0, player ? 0.09 : 0.116, 0.256, player ? 0.09 : 0.116, 'fabric');
      if (player && side < 0) part(elbow, '#d9b561', 0, -0.185, 0, 0.082, 0.014, 0.082);
      part(elbow, skin, 0, -0.233, -0.012, 0.087, 0.116, 0.087);
      const thigh = pivot(this.upper, side * 0.097, 0.873);
      part(thigh, trousers, 0, -0.183, 0, player ? 0.205 : 0.18, 0.47, player ? 0.2 : 0.179, 'fabric');
      const knee = pivot(thigh, 0, -0.395, 0);
      part(knee, trousers, 0, player ? -0.19 : -0.167, 0.014, leg, player ? 0.5 : 0.477, leg, 'fabric');
      if (player) {
        // Chunky cream trainers on tan soles.
        part(knee, shoes, 0, -0.405, -0.05, 0.168, 0.135, 0.3);
        part(knee, '#c9a877', 0, -0.447, -0.05, 0.162, 0.042, 0.285, 'box');
        part(knee, '#d8b98c', 0, -0.392, -0.165, 0.11, 0.05, 0.06);
      } else {
        part(knee, shoes, 0, -0.411, -0.044, 0.146, 0.113, 0.26);
        part(knee, '#b6ad98', 0, -0.448, -0.046, 0.14, 0.028, 0.243, 'box');
      }
      this.arms.push(arm);
      this.elbows.push(elbow);
      this.legs.push(thigh);
      this.knees.push(knee);
    }
    if (player) {
      // Centre parting swept back to a low ponytail, wisps at the cheeks, round glasses, a smile, and the staff print.
      part(this.upper, hair, 0, 1.585, 0.105, 0.105, 0.1, 0.09);
      part(this.upper, hair, 0, 1.43, 0.128, 0.07, 0.33, 0.065, 'fabric').rotation.x = 0.12;
      for (const side of [-1, 1]) {
        part(this.upper, hair, side * 0.062, 1.648, -0.06, 0.105, 0.05, 0.1).rotation.z = side * -0.55;
        part(this.upper, hair, side * 0.097, 1.535, -0.05, 0.02, 0.21, 0.028, 'fabric').rotation.z = side * 0.06;
        part(this.upper, '#241e1c', side * 0.043, 1.585, -0.096, 0.02, 0.02, 0.012);
        part(this.upper, '#2a2220', side * 0.044, 1.622, -0.1, 0.04, 0.006, 0.008, 'box').rotation.z = side * -0.1;
        part(this.upper, '#efb3a6', side * 0.066, 1.538, -0.083, 0.036, 0.022, 0.02);
        const rim = '#3d3836';
        for (const [x, y, w, h] of [[0, 0.03, 0.078, 0.006], [0, -0.03, 0.078, 0.006], [-0.037, 0, 0.006, 0.062], [0.037, 0, 0.006, 0.062]]) {
          part(this.upper, rim, side * 0.047 + x, 1.585 + y, -0.119, w, h, 0.006, 'box');
        }
        part(this.upper, rim, side * 0.088, 1.59, -0.06, 0.006, 0.006, 0.118, 'box');
      }
      part(this.upper, '#3d3836', 0, 1.592, -0.119, 0.018, 0.006, 0.006, 'box');
      part(this.upper, '#b9545a', 0, 1.508, -0.096, 0.07, 0.022, 0.016);
      part(this.upper, '#fbf8f1', 0, 1.511, -0.103, 0.046, 0.009, 0.008);
      part(this.upper, '#f3f1ea', 0.082, 1.318, -0.123, 0.086, 0.013, 0.008, 'box');
      part(this.upper, '#f3f1ea', 0.09, 1.298, -0.123, 0.046, 0.011, 0.008, 'box');
      part(this.upper, '#2f9c57', -0.088, 1.324, -0.123, 0.066, 0.015, 0.008, 'box');
      part(this.upper, '#f3f1ea', -0.088, 1.314, -0.123, 0.066, 0.005, 0.009, 'box');
      part(this.upper, '#3f8ecb', -0.088, 1.304, -0.123, 0.066, 0.015, 0.008, 'box');
    } else if (!look && index % 4 === 0) {
      part(this.upper, bag, 0.035, 1.14, 0.179, 0.285, 0.38, 0.143, 'box').rotation.z = -0.13;
      part(this.upper, '#4a4236', 0.018, 1.154, 0.257, 0.255, 0.025, 0.017, 'box').rotation.z = -0.13;
      part(this.upper, '#564a3a', -0.046, 1.297, 0.132, 0.05, 0.239, 0.041, 'box').rotation.z = -0.49;
    }
  }

  /** Two-bone reach in the body's vertical plane: angles that put the end of the limb `forward` and `down` from its root. */
  private reach(forward: number, down: number, upperLength: number, lowerLength: number) {
    const length = Math.min(Math.hypot(forward, down), (upperLength + lowerLength) * 0.995);
    const bend = Math.PI - Math.acos(THREE.MathUtils.clamp((upperLength ** 2 + lowerLength ** 2 - length ** 2) / (2 * upperLength * lowerLength), -1, 1));
    const lead = Math.acos(THREE.MathUtils.clamp((upperLength ** 2 + length ** 2 - lowerLength ** 2) / (2 * upperLength * length), -1, 1));
    return { aim: Math.atan2(forward, down), lead, bend };
  }

  /**
   * `stance` chooses between walking, cycling, and standing about talking with one hand.
   * `hold` is where the hands go and `pedals` where the feet go, in body-local metres as [right, up, forward].
   */
  pose(point: Point, speed: number, elapsed: number, dt: number, stance: 'walk' | 'ride' | 'chat' = 'walk',
    hold: number[][] = [], pedals: number[][] = []) {
    this.riding = damp(this.riding, Number(stance === 'ride'), 9, dt);
    if (stance === 'ride') speed = 0;
    this.gait = damp(this.gait, Math.min(1, speed / 1.7), 11, dt);
    this.running = damp(this.running, THREE.MathUtils.smoothstep(speed, 2.6, 5), 7, dt);
    this.phase += dt * (4.6 + speed * 1.32);
    this.root.position.set(point.x, 0.053, point.z);
    this.root.rotation.y = -this.heading;
    const cycle = Math.sin(this.phase);
    const stride = this.gait * (0.43 + 0.29 * this.running);
    this.upper.position.y = 0.004 * Math.sin(elapsed * 2.1) + this.gait * (0.016 + this.running * 0.051) * (1 - Math.cos(this.phase * 2));
    this.upper.rotation.set(-this.running * 0.105, cycle * stride * 0.08, cycle * stride * 0.045);
    for (let i = 0; i < 2; i++) {
      const step = cycle * (i ? 1 : -1);
      const lift = Math.max(0, Math.cos(this.phase) * (i ? 1 : -1));
      this.legs[i].rotation.x = step * stride;
      this.knees[i].rotation.x = -Math.max(lift - 0.22, 0) * this.gait * (0.65 + this.running * 0.63);
      this.arms[i].rotation.x = -step * stride * 0.79;
      this.elbows[i].rotation.x = 0.1 + this.gait * (0.26 + this.running * 0.85) * (0.8 - step * 0.22);
    }
    if (stance === 'chat') {
      this.arms[1].rotation.x = 0.5 + 0.12 * Math.sin(this.phase * 0.6);
      this.elbows[1].rotation.x = 1.55 + 0.4 * Math.sin(this.phase * 1.3);
      this.upper.rotation.y = 0.12 * Math.sin(this.phase * 0.31);
    }
    const mix = THREE.MathUtils.lerp;
    if (this.riding > 0.001) {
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
      const hand = this.reach(forward, 1.324 + this.upper.position.y - up, 0.273, 0.24);
      this.arms[i].rotation.x = mix(this.arms[i].rotation.x, hand.aim - hand.lead, weight);
      this.arms[i].rotation.z = mix((i ? 1 : -1) * 0.12, (i ? 1 : -1) * 0.12 + Math.atan2(right - (i ? 0.217 : -0.217), 0.45), weight);
      this.elbows[i].rotation.x = mix(this.elbows[i].rotation.x, hand.bend, weight);
    }
    this.root.updateMatrixWorld(true);
  }
}

export class PeopleMeshes {
  private round: THREE.InstancedMesh;
  private box: THREE.InstancedMesh;
  private fabric: THREE.InstancedMesh;
  private contact: THREE.InstancedMesh;
  private shadowTransform = new THREE.Matrix4();

  constructor(scene: THREE.Scene, capacity: number) {
    const extra = 40;
    const material = new THREE.MeshLambertMaterial();
    this.round = new THREE.InstancedMesh(new THREE.SphereGeometry(0.5, 9, 7), material, capacity * 17 + extra);
    this.box = new THREE.InstancedMesh(new THREE.BoxGeometry(), material, capacity * 5 + extra);
    const fabric = new THREE.CapsuleGeometry(0.5, 0.58, 3, 8).scale(1, 1 / 1.58, 1);
    this.fabric = new THREE.InstancedMesh(fabric, material, capacity * 9 + extra);
    for (const mesh of [this.round, this.box, this.fabric]) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(mesh);
    }
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 32;
    const ctx = canvas.getContext('2d')!;
    const fade = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    fade.addColorStop(0, '#1b201ba0');
    fade.addColorStop(0.58, '#1b201b55');
    fade.addColorStop(1, '#1b201b00');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, 32, 32);
    const shadow = new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false, opacity: 0.74,
    });
    this.contact = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.89, 0.73).rotateX(-Math.PI / 2), shadow, capacity);
    this.contact.frustumCulled = false;
    this.contact.count = 0;
    this.contact.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.contact.renderOrder = 1;
    scene.add(this.contact);
  }

  update(people: Person[]) {
    this.round.count = this.box.count = this.fabric.count = 0;
    for (const person of people) for (const part of person.parts) {
      const mesh = this[part.shape];
      const index = mesh.count++;
      mesh.setMatrixAt(index, part.object.matrixWorld);
      mesh.setColorAt(index, part.color);
    }
    for (const mesh of [this.round, this.box, this.fabric]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    this.contact.count = people.length;
    people.forEach(({ root }, index) => {
      this.shadowTransform.makeTranslation(root.position.x, 0.052, root.position.z);
      this.contact.setMatrixAt(index, this.shadowTransform);
    });
    this.contact.instanceMatrix.needsUpdate = true;
  }
}

type Route = { points: Point[]; lengths: number[]; length: number };
type Pedestrian = { person: Person; route: Route; pace: number; offset: number; point: Point; heading: number };
export const MAX_PEDESTRIANS = 24;

export class Pedestrians {
  private crowd: Pedestrian[] = [];
  private active: Pedestrian[] = [];
  private lastSelection = -1;

  constructor(data: DistrictData, private walkable: WalkableDistrict) {
    const random = seededRandom(551);
    const routes: Route[] = [];
    const paths = data.roads.filter(road => road.kind !== 'service');
    for (const road of paths) {
      const curb = pavement(road);
      for (const side of curb ? [-1, 1] : [0]) {
        const lateral = side * (road.width / 2 + curb * 0.44);
        let points: Point[] = [];
        function flush() {
          if (points.length < 5) { points = []; return; }
          const lengths = [0];
          for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + distance(points[i - 1], points[i]));
          const length = lengths.at(-1)!;
          if (length >= 9) routes.push({ points, lengths, length });
          points = [];
        }
        for (let i = 1; i < road.line.length; i++) {
          const a = road.line[i - 1], b = road.line[i];
          const length = distance(a, b);
          if (length < 0.06) continue;
          const dx = (b.x - a.x) / length, dz = (b.z - a.z) / length;
          const steps = Math.ceil(length / 1.6);
          for (let j = 0; j <= steps; j++) {
            const t = length * j / steps;
            const p = { x: a.x + dx * t - dz * lateral, z: a.z + dz * t + dx * lateral };
            const last = points.at(-1);
            if (!walkable.canStand(p, 0.36)) { flush(); continue; }
            if (last) {
              if (distance(last, p) < 0.14) continue;
              const middle = { x: (last.x + p.x) / 2, z: (last.z + p.z) / 2 };
              if (!walkable.canStand(middle, 0.36)) flush();
            }
            points.push(p);
          }
        }
        flush();
      }
    }
    for (const route of routes) {
      const closeToSpawn = route.points.some(p => distance(p, walkable.spawn) < 30);
      if (!closeToSpawn && random() >= Math.min(0.75, route.length / 70)) continue;
      const count = Math.max(1, Math.round(route.length / 64));
      for (let i = 0; i < count; i++) {
        this.crowd.push({
          person: new Person(1 + Math.floor(random() * 130)),
          route,
          pace: 0.82 + random() * 0.65,
          offset: (i + random()) / count * route.length * 2,
          point: route.points[0],
          heading: 0,
        });
      }
    }
  }

  update(player: Point, time: number, dt: number) {
    if (time - this.lastSelection > 0.4) {
      for (const npc of this.crowd) this.locate(npc, time);
      const nearby = this.crowd.map(npc => ({ npc, range: distance(npc.point, player) }));
      this.active = nearby.filter(({ range }) => range < 105).sort((a, b) => a.range - b.range).slice(0, MAX_PEDESTRIANS).map(({ npc }) => npc);
      this.lastSelection = time;
    }
    return this.active.map(npc => {
      this.locate(npc, time);
      const d = distance(npc.point, player);
      let position = npc.point;
      if (d < 1.35) {
        const bias = (1.35 - d) * 0.62;
        const side = Math.cos(npc.heading) * (player.x - position.x) + Math.sin(npc.heading) * (player.z - position.z) > 0 ? -1 : 1;
        const sidestep = { x: position.x + Math.cos(npc.heading) * side * bias, z: position.z + Math.sin(npc.heading) * side * bias };
        if (this.walkable.canStand(sidestep)) position = sidestep;
      }
      npc.person.heading = turn(npc.person.heading, npc.heading, 10, dt);
      npc.person.pose(position, npc.pace, time + npc.offset, dt);
      return npc.person;
    });
  }

  private locate(npc: Pedestrian, time: number) {
    const { length, lengths, points } = npc.route;
    const progress = (time * npc.pace + npc.offset) % (length * 2);
    const along = progress <= length ? progress : length * 2 - progress;
    let index = 1;
    while (index < lengths.length - 1 && lengths[index] < along) index++;
    const a = points[index - 1], b = points[index];
    const t = (along - lengths[index - 1]) / (lengths[index] - lengths[index - 1]);
    npc.point = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
    const direction = progress <= length ? 1 : -1;
    npc.heading = Math.atan2((b.x - a.x) * direction, (a.z - b.z) * direction);
  }
}
