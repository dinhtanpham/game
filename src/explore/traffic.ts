import * as THREE from 'three';
import { StreetMap } from '../engine/streetMap';
import { VISIT_RADIUS } from './visitStreet';
import { distance, nearestOnLine, type Point } from '../engine/worldCoords';
import { roadClass, type DistrictData, type Road, type WalkableDistrict } from './district';
import { homeSpawn } from './home';
import { hasOwadaDistrict } from './owadaDistrict';
import { stationParking } from './stationLayout';
import { storeParking } from './store';
import { seededRandom } from './surfaces';
import { vehicleModels, wheelModel } from './vehicleModels';

/** How far away a vehicle is still drawn, in metres: just past where the haze closes in. */
const SIGHT = 275;
type Kind = { label: string; twoWheel?: boolean; length: number; width: number; pace: number; wheels: [radius: number, x: number, z: number][]; tyre: number; paint?: string[] };
const axles = (radius: number, x: number, front: number, rear: number): Kind['wheels'] =>
  [[radius, -x, front], [radius, x, front], [radius, -x, rear], [radius, x, rear]];
const paints = ['#f2f2ee', '#d9dcdd', '#b9bdc0', '#2b2d31', '#f2f2ee', '#8fa3b8', '#a03a34', '#d8cfb8', '#5a6b63', '#f1dbe0', '#e9e9e4'];
/** Vehicles seen on Kadoma streets, in the order `vehicleModels` shapes them. Left-hand traffic. */
const kinds: Kind[] = [
  { label: 'xe kei', length: 3.4, width: 1.48, pace: 1, tyre: 0.18, wheels: axles(0.28, 0.66, -1.15, 1.15) },
  { label: 'ô tô', length: 4.3, width: 1.7, pace: 1.05, tyre: 0.2, wheels: axles(0.31, 0.76, -1.4, 1.35) },
  { label: 'taxi', length: 4.5, width: 1.7, pace: 1, tyre: 0.2, wheels: axles(0.31, 0.76, -1.465, 1.413), paint: ['#1d1f22', '#1d1f22', '#f2f2ee'] },
  { label: 'xe van', length: 4.7, width: 1.7, pace: 0.95, tyre: 0.2, wheels: axles(0.32, 0.76, -1.6, 1.4), paint: ['#f2f2ee', '#f2f2ee', '#c9ccce', '#dfe1e2'] },
  { label: 'xe tải nhỏ', length: 3.4, width: 1.46, pace: 0.9, tyre: 0.17, wheels: axles(0.27, 0.64, -1.15, 1.0), paint: ['#f2f2ee', '#f2f2ee', '#dfe3e6'] },
  { label: 'xe tải', length: 5.4, width: 2, pace: 0.85, tyre: 0.24, wheels: axles(0.38, 0.84, -1.9, 1.5), paint: ['#3d8b63', '#f2f2ee', '#3f6fa8', '#d9c78a'] },
  { label: 'xe tay ga', twoWheel: true, length: 1.7, width: 0.62, pace: 0.95, tyre: 0.11, wheels: [[0.24, 0, -0.6], [0.24, 0, 0.6]], paint: ['#3f6fa8', '#b3261e', '#e9e9e4', '#2b2d31'] },
  { label: 'siêu xe', length: 4.55, width: 1.98, pace: 1.25, tyre: 0.24, wheels: axles(0.34, 0.86, -1.42, 1.38), paint: ['#e8261b', '#f2c230', '#1d1f22', '#f2f2ee', '#2f6fd1'] },
  { label: 'xe thể thao', length: 4.4, width: 1.85, pace: 1.15, tyre: 0.22, wheels: axles(0.33, 0.8, -1.38, 1.32), paint: ['#ff6b1a', '#3ec46d', '#d9dcdd', '#1d1f22', '#8b1e2d'] },
  { label: 'xe đạp phố', twoWheel: true, length: 1.75, width: 0.6, pace: 1, tyre: 0.035, wheels: [[0.33, 0, -0.56], [0.33, 0, 0.56]], paint: ['#7d8c94', '#b3261e', '#3f6fa8', '#d8cfb8', '#5a6b63'] },
];
const mix = [0, 0, 0, 0, 1, 1, 1, 3, 3, 4, 5, 2, 6, 6, 7, 8];
const CYCLIST = kinds.length - 1;
/** How long into a red light a reckless driver still goes through. Shorter than the all-red gap between phases. */
export const LATE = 1.6;

type Edge = { line: Point[]; lengths: number[]; length: number; nodes: [string, string]; road: Road; main: boolean };
type Leg = { edge: Edge; forward: boolean };
export type StreetVehicle = {
  kind: Kind; color: THREE.Color; leg?: Leg; next?: Leg; along: number; speed: number; cruise: number;
  point: Point; heading: number; direction: Point; stuck: number; ghost: number;
  /** Osaka manners. `wild` drivers speed, tailgate, straddle the centre line and run late ambers; `rogue` cyclists ride against the traffic and ignore the lights. */
  wild?: number; rogue?: boolean;
  /** How far a wrong-way cyclist has pulled in towards the kerb to let a car by, in metres. */
  dodge?: number;
  /** True while the player is driving this vehicle. */
  driven?: boolean;
  /** Seconds it still stands where the player ran into it. */
  dazed?: number;
};
const key = (p: Point) => `${Math.round(p.x * 10)},${Math.round(p.z * 10)}`;
const CYCLE = 34;
/** Lights for north-south and east-west approaches: 0 go, 1 amber, 2 stop. */
export function signalStates(time: number) {
  const t = ((time % CYCLE) + CYCLE) % CYCLE;
  const phase = (offset: number) => {
    const local = (t - offset + CYCLE) % CYCLE;
    return local < 13 ? 0 : local < 15 ? 1 : 2;
  };
  return [phase(0), phase(17)];
}

export class Traffic {
  readonly vehicles: StreetVehicle[] = [];
  readonly lanes: StreetMap;
  private exits = new Map<string, Leg[]>();
  private signalled = new Set<string>();
  /** Bodywork and trim for each kind of vehicle. Only the vehicles near her are drawn. */
  private bodies: THREE.InstancedMesh[][] = [];
  private tyres: THREE.InstancedMesh;
  private lamps: THREE.InstancedMesh;
  private lampAxis: number[] = [];
  private shown = '';
  private random = seededRandom(9143);
  private time = 0;
  private transform = new THREE.Matrix4();
  private part = new THREE.Matrix4();

  constructor(scene: THREE.Scene, data: DistrictData, walkable: WalkableDistrict) {
    // The dead-end lane outside her door is mapped as a street but is too narrow for cars.
    const drivable = data.roads.filter(road => ['primary', 'secondary', 'tertiary', 'unclassified', 'residential'].includes(road.kind) && road.width >= 4.5
      && nearestOnLine(homeSpawn, road.line).distance > 3);
    this.lanes = new StreetMap(drivable.map(road => ({ line: road.line, halfWidth: road.width / 2 })), [], VISIT_RADIUS);
    const uses = new Map<string, number>();
    for (const { line } of drivable) for (const p of new Set(line.map(key))) uses.set(p, (uses.get(p) ?? 0) + 1);
    const edges: Edge[] = [];
    const signalled = (p: Point) => data.signals.some(signal => distance(signal, p) < 3);
    for (const road of drivable) {
      let start = 0;
      for (let i = 1; i < road.line.length; i++) {
        // Split at junctions, and at signals mapped part-way along a road such as stop lines and crossings.
        if (i < road.line.length - 1 && uses.get(key(road.line[i]))! < 2 && !signalled(road.line[i])) continue;
        const line = road.line.slice(start, i + 1);
        const lengths = [0];
        for (let j = 1; j < line.length; j++) lengths.push(lengths[j - 1] + distance(line[j - 1], line[j]));
        if (lengths.at(-1)! > 0.5) edges.push({ line, lengths, length: lengths.at(-1)!, nodes: [key(line[0]), key(line.at(-1)!)], road, main: roadClass(road) === 'main' });
        start = i;
      }
    }
    for (const edge of edges) for (const forward of [true, false]) {
      const node = edge.nodes[forward ? 0 : 1];
      this.exits.set(node, [...this.exits.get(node) ?? [], { edge, forward }]);
    }
    for (const edge of edges) for (const [i, node] of edge.nodes.entries()) {
      if (signalled(i ? edge.line.at(-1)! : edge.line[0])) this.signalled.add(node);
    }

    // Busier on the prefectural roads than in the back streets.
    const weights = edges.map(edge => edge.length * (edge.main ? 1 : edge.road.kind === 'unclassified' ? 0.22 : 0.07));
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    const count = Math.round(THREE.MathUtils.clamp(total / 62, 24, 96));
    for (let i = 0; i < count; i++) {
      let pick = this.random() * total, index = 0;
      while (index < edges.length - 1 && (pick -= weights[index]) > 0) index++;
      const kind = kinds[mix[Math.floor(this.random() * mix.length)]];
      const leg = { edge: edges[index], forward: this.random() < 0.5 };
      const vehicle: StreetVehicle = {
        kind, color: new THREE.Color((kind.paint ?? paints)[Math.floor(this.random() * (kind.paint ?? paints).length)]),
        leg, along: this.random() * edges[index].length, speed: 0, cruise: 0.86 + this.random() * 0.3,
        point: { x: 0, z: 0 }, heading: 0, direction: { x: 0, z: -1 }, stuck: 0, ghost: 0,
      };
      this.enter(vehicle);
    }
    // Osaka: about one driver in three is in a hurry, and cyclists come the wrong way down the kerb.
    const manners = seededRandom(5871);
    for (const vehicle of this.vehicles) {
      if (manners() > 0.34) continue;
      vehicle.wild = 1 + manners() * 6;
      vehicle.cruise *= 1.32;
    }
    const cyclists = Math.round(count * 0.3);
    for (let i = 0; i < cyclists; i++) {
      const kind = kinds[CYCLIST], edge = edges[Math.floor(manners() * edges.length)];
      this.enter({
        kind, color: new THREE.Color(kind.paint![Math.floor(manners() * kind.paint!.length)]), rogue: true,
        leg: { edge, forward: manners() < 0.5 }, along: manners() * edge.length, speed: 0, cruise: 0.8 + manners() * 0.45,
        point: { x: 0, z: 0 }, heading: 0, direction: { x: 0, z: -1 }, stuck: 0, ghost: 0,
      });
    }
    const parked: { point: Point; heading: number; kind: number; color?: string }[] =
      hasOwadaDistrict(data) ? [...storeParking, ...stationParking] : storeParking;
    parked.forEach(({ point, heading, kind, color }, i) => this.vehicles.push({
      kind: kinds[kind], color: new THREE.Color(color ?? ['#f2f2ee', '#8fa3b8', '#b9bdc0'][i % 3]), along: 0, speed: 0, cruise: 0,
      point, heading, direction: { x: Math.sin(heading), z: -Math.cos(heading) }, stuck: 0, ghost: 0,
    }));

    const paint = new THREE.MeshStandardMaterial({ metalness: 0.35, roughness: 0.36 });
    const trim = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.15, roughness: 0.32, side: THREE.DoubleSide });
    const wheels = this.vehicles.reduce((sum, { kind }) => sum + kind.wheels.length, 0);
    this.tyres = new THREE.InstancedMesh(wheelModel(), new THREE.MeshLambertMaterial({ vertexColors: true }), wheels);
    const models = vehicleModels();
    kinds.forEach((kind, i) => {
      const fleet = this.vehicles.filter(vehicle => vehicle.kind === kind);
      const meshes = [new THREE.InstancedMesh(models[i].paint, paint, fleet.length), new THREE.InstancedMesh(models[i].trim, trim, fleet.length)];
      fleet.forEach((vehicle, slot) => meshes[0].setColorAt(slot, vehicle.color));
      this.bodies.push(meshes);
    });
    for (const mesh of [...this.bodies.flat(), this.tyres]) {
      // The bodywork alone throws the shadow.
      mesh.castShadow = mesh.material === paint;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(mesh);
    }

    // Signal posts: four horizontal heads, each facing one approach.
    const posts: THREE.Matrix4[] = [], heads: THREE.Matrix4[] = [], lenses: THREE.Matrix4[] = [];
    const object = new THREE.Object3D();
    const at = (list: THREE.Matrix4[], x: number, y: number, z: number, sx: number, sy: number, sz: number, yaw = 0) => {
      object.position.set(x, y, z);
      object.rotation.set(0, yaw, 0);
      object.scale.set(sx, sy, sz);
      object.updateMatrix();
      list.push(object.matrix.clone());
    };
    for (const signal of data.signals) {
      const post = [[1, -1], [-1, 1], [1, 1], [-1, -1]].map(([x, z]) => ({ x: signal.x + x * 6.2, z: signal.z + z * 6.2 }))
        .find(corner => walkable.canStand(corner, 0.5));
      if (!post) continue;
      at(posts, post.x, 2.9, post.z, 0.2, 5.8, 0.2);
      for (let face = 0; face < 4; face++) {
        const yaw = face * Math.PI / 2, sin = Math.sin(yaw), cos = Math.cos(yaw);
        at(heads, post.x + sin * 0.32, 5.35, post.z + cos * 0.32, 1.3, 0.44, 0.3, yaw);
        for (let light = 0; light < 3; light++) {
          const across = (light - 1) * 0.4;
          at(lenses, post.x + sin * 0.48 + cos * across, 5.35, post.z + cos * 0.48 - sin * across, 0.29, 0.29, 0.05, yaw);
          // Heads facing north or south are read by north-south traffic.
          this.lampAxis.push(face % 2 ? 1 : 0);
        }
      }
    }
    const fixed = (matrices: THREE.Matrix4[], material: THREE.Material) => {
      const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), material, Math.max(1, matrices.length));
      mesh.count = matrices.length;
      matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
      scene.add(mesh);
      return mesh;
    };
    fixed(posts, new THREE.MeshLambertMaterial({ color: '#8f948f' }));
    fixed(heads, new THREE.MeshLambertMaterial({ color: '#2b3030' }));
    this.lamps = fixed(lenses, new THREE.MeshBasicMaterial());
  }

  private enter(vehicle: StreetVehicle) {
    vehicle.next = this.choose(vehicle);
    const lane = this.lane(vehicle);
    vehicle.point = lane.point;
    vehicle.direction = lane.direction;
    vehicle.heading = Math.atan2(lane.direction.x, -lane.direction.z);
    this.vehicles.push(vehicle);
  }

  private choose({ leg }: StreetVehicle): Leg | undefined {
    if (!leg) return;
    const end = leg.edge.nodes[leg.forward ? 1 : 0];
    const out = this.heading(leg, leg.edge.length);
    const options = (this.exits.get(end) ?? []).filter(option => option.edge !== leg.edge);
    if (!options.length) return { edge: leg.edge, forward: !leg.forward };
    const scores = options.map(option => {
      const turn = this.heading(option, 0);
      return Math.exp(3.2 * (turn.x * out.x + turn.z * out.z)) * (option.edge.main ? 2.4 : 1);
    });
    let pick = this.random() * scores.reduce((sum, score) => sum + score, 0), index = 0;
    while (index < options.length - 1 && (pick -= scores[index]) > 0) index++;
    return options[index];
  }

  /**
   * A stop-line signal mapped part-way along a road guards its nearest junction. When that junction is the one
   * this leg has just left, the signal faces the oncoming approach and does not apply.
   */
  private behind({ edge, forward }: Leg) {
    const degree = (node: string) => this.exits.get(node)?.length ?? 0;
    const [from, to] = forward ? edge.nodes : [edge.nodes[1], edge.nodes[0]];
    if (degree(to) !== 2 || degree(from) < 3 || edge.length >= 25) return false;
    const onward = this.exits.get(to)!.find(option => option.edge !== edge);
    return !onward || onward.edge.length > edge.length || degree(onward.edge.nodes[onward.forward ? 1 : 0]) < 3;
  }

  /** Centre-line point and travel direction `along` metres into a leg. */
  private locate({ edge, forward }: Leg, along: number) {
    const s = THREE.MathUtils.clamp(forward ? along : edge.length - along, 0, edge.length);
    let i = 1;
    while (i < edge.lengths.length - 1 && edge.lengths[i] < s) i++;
    const a = edge.line[i - 1], b = edge.line[i], span = edge.lengths[i] - edge.lengths[i - 1] || 1;
    const t = (s - edge.lengths[i - 1]) / span, sign = forward ? 1 : -1;
    return { point: { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, direction: { x: (b.x - a.x) / span * sign, z: (b.z - a.z) / span * sign } };
  }

  private heading(leg: Leg, along: number) {
    return this.locate(leg, along).direction;
  }

  /** Keep left: offset the centre-line point into the nearside lane. */
  private lane(vehicle: StreetVehicle) {
    const { point, direction } = this.locate(vehicle.leg!, vehicle.along);
    const { road, main } = vehicle.leg!.edge;
    let offset = main ? road.width / 4 - 0.1 : Math.min(1.25, road.width / 4);
    // Wrong-way cyclists hug the right-hand edge; drivers in a hurry drift out over the centre line.
    if (vehicle.rogue) offset = 0.25 - road.width / 2 - (vehicle.dodge ?? 0);
    else if (vehicle.wild) offset -= (main ? 1.05 : 0.35) * (0.5 + 0.5 * Math.sin(this.time * 0.8 + vehicle.wild));
    return { point: { x: point.x + direction.z * offset, z: point.z - direction.x * offset }, direction };
  }

  /** True when a walker of `radius` at `point` would be inside a vehicle. */
  blocks(point: Point, radius = 0.3) {
    return this.vehicles.some(({ kind, point: at, direction, driven }) => {
      if (driven) return false;
      const x = point.x - at.x, z = point.z - at.z;
      return Math.abs(x * direction.x + z * direction.z) < kind.length / 2 + radius
        && Math.abs(x * direction.z - z * direction.x) < kind.width / 2 + radius;
    });
  }

  /** The first vehicle other than the driven one that any of `points` runs into, with `radius` around each. */
  hitBy(points: Point[], radius: number): StreetVehicle | null {
    return this.vehicles.find(v => !v.driven && points.some(p => {
      const x = p.x - v.point.x, z = p.z - v.point.z;
      return Math.abs(x * v.direction.x + z * v.direction.z) < v.kind.length / 2 + radius
        && Math.abs(x * v.direction.z - z * v.direction.x) < v.kind.width / 2 + radius;
    })) ?? null;
  }

  /** The player ran into `vehicle`: it stops where it is for four seconds, as a driver would after a crash. */
  knock(vehicle: StreetVehicle) {
    vehicle.dazed = 4;
    vehicle.speed = 0;
  }

  /** Closest non-driven street vehicle within `maxDistance` metres of `point`. */
  nearestVehicle(point: Point, maxDistance = 3.8): { vehicle: StreetVehicle; distance: number; label: string } | null {
    let best: StreetVehicle | null = null;
    let bestDist = maxDistance;
    for (const vehicle of this.vehicles) {
      if (vehicle.driven) continue;
      const edgeDist = Math.max(0, distance(point, vehicle.point) - Math.max(vehicle.kind.length, vehicle.kind.width) * 0.42);
      if (edgeDist < bestDist) {
        bestDist = edgeDist;
        best = vehicle;
      }
    }
    return best ? { vehicle: best, distance: bestDist, label: best.kind.label } : null;
  }

  /** Claim a street vehicle for player control (detaches it from AI traffic). */
  enterVehicle(vehicle: StreetVehicle) {
    vehicle.driven = true;
    vehicle.leg = undefined;
    vehicle.next = undefined;
    vehicle.rogue = false;
    vehicle.speed = 0;
  }

  /** Update a player-driven vehicle's pose. */
  syncDriven(vehicle: StreetVehicle, point: Point, heading: number, speed: number) {
    vehicle.point = { x: point.x, z: point.z };
    vehicle.heading = heading;
    vehicle.direction = { x: Math.sin(heading), z: -Math.cos(heading) };
    vehicle.speed = speed;
  }

  /** Leave the vehicle parked at its current spot and return a safe dismount point beside it. */
  exitVehicle(vehicle: StreetVehicle, canStand: (p: Point) => boolean): Point {
    vehicle.driven = false;
    vehicle.speed = 0;
    const sin = Math.sin(vehicle.heading), cos = Math.cos(vehicle.heading);
    const side = vehicle.kind.width / 2 + 0.72;
    const end = vehicle.kind.length / 2 + 0.72;
    const candidates: Point[] = [
      { x: vehicle.point.x - cos * side, z: vehicle.point.z - sin * side },
      { x: vehicle.point.x + cos * side, z: vehicle.point.z + sin * side },
      { x: vehicle.point.x - sin * end, z: vehicle.point.z + cos * end },
      { x: vehicle.point.x + sin * end, z: vehicle.point.z - cos * end },
    ];
    const clear = candidates.find(p => canStand(p) && !this.blocks(p));
    if (clear) return clear;
    // If boxed in against a wall or coin-park bay, search expanding rings for a standable spot.
    for (let ring = 1.4; ring <= 4.6; ring += 0.8) {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const p = { x: vehicle.point.x + Math.cos(a) * ring, z: vehicle.point.z + Math.sin(a) * ring };
        if (canStand(p) && !this.blocks(p)) return p;
      }
    }
    const standable = candidates.find(p => canStand(p));
    if (standable) return standable;
    if (canStand(vehicle.point)) return { ...vehicle.point };
    return candidates[0];
  }

  update(player: Point, walkers: Point[], time: number, dt: number) {
    this.time = time;
    const states = signalStates(time), late = signalStates(time - LATE);
    const shown = states.join();
    if (shown !== this.shown) {
      this.shown = shown;
      const on = ['#39e6a8', '#ffd23e', '#ff4b3a'], off = ['#18302a', '#332c16', '#351a17'];
      const color = new THREE.Color();
      this.lampAxis.forEach((axis, i) => this.lamps.setColorAt(i, color.set(states[axis] === i % 3 ? on[i % 3] : off[i % 3])));
      if (this.lamps.instanceColor) this.lamps.instanceColor.needsUpdate = true;
    }
    const people = [player, ...walkers];
    const cyclists = this.vehicles.filter(({ rogue }) => rogue);
    let wheel = 0;
    const drawn = kinds.map(() => 0);
    for (const vehicle of this.vehicles) {
      const { kind, leg } = vehicle;
      if (leg) {
        const d = vehicle.direction, reach = kind.length / 2;
        const remaining = leg.edge.length - vehicle.along;
        const { rogue, wild } = vehicle;
        let limit = (rogue ? 4.3 : leg.edge.main ? 10.2 : leg.edge.road.kind === 'unclassified' ? 6.4 : 4.6) * vehicle.cruise * kind.pace;
        // Ease off for a corner, and stop short of a junction on amber or red.
        if (vehicle.next && remaining < 11) {
          const turn = this.heading(vehicle.next, 0);
          if (turn.x * d.x + turn.z * d.z < 0.82) limit = Math.min(limit, 3.2 + remaining * 0.45);
        }
        const node = leg.edge.nodes[leg.forward ? 1 : 0];
        if (!rogue && this.signalled.has(node) && remaining < 34 && !this.behind(leg)) {
          const axis = Math.abs(d.x) > Math.abs(d.z) ? 1 : 0, gap = remaining - 6.5 - reach;
          let state = states[axis];
          // A driver in a hurry treats amber as green, and runs the first moments of red when sure to be through
          // before the cross street opens. That is within 2 s, so anyone 4 s or more away is too late.
          const through = Math.min(4, (remaining + reach) / Math.max(1, vehicle.speed));
          if (wild && late[axis] !== 2 && (state === 1 || signalStates(time + through)[1 - axis] !== 0)) state = 0;
          if (gap > -1.5 && (state === 2 || state === 1 && gap > 5)) limit = Math.min(limit, Math.max(0, gap) * 1.1);
        }
        const ahead = (other: Point, range: number, clearance: number, half: number) => {
          const x = other.x - vehicle.point.x, z = other.z - vehicle.point.z;
          const gap = x * d.x + z * d.z - reach - clearance;
          return gap > -clearance - reach && gap < range && Math.abs(x * d.z - z * d.x) < half ? Math.max(0, gap) : Infinity;
        };
        // Brake hard enough to stop short of anyone in the lane.
        let hazard = Infinity;
        for (const person of people) hazard = Math.min(hazard, ahead(person, 18, 1.6, kind.width / 2 + 0.75));
        // Drivers give way to a cyclist coming at them where the street is too narrow to pass.
        if (!rogue) for (const cyclist of cyclists) hazard = Math.min(hazard, ahead(cyclist.point, 14, 1.2, kind.width / 2 + 0.4));
        let queued = false;
        if (rogue) {
          // Cyclists pull in to the kerb for a car coming at them, and wait for one across their path.
          let room: number | undefined;
          if (vehicle.ghost <= 0) for (const other of this.vehicles) {
            if (other.rogue) continue;
            const x = other.point.x - vehicle.point.x, z = other.point.z - vehicle.point.z;
            const facing = other.direction.x * d.x + other.direction.z * d.z, turned = Math.sqrt(Math.max(0, 1 - facing * facing));
            // The other vehicle's extent along and across the cyclist's way.
            const deep = (other.kind.length * Math.abs(facing) + other.kind.width * turned) / 2;
            const wide = (other.kind.width * Math.abs(facing) + other.kind.length * turned) / 2 + kind.width / 2;
            const along = x * d.x + z * d.z, gap = along - deep - reach, left = x * d.z - z * d.x;
            if (gap > 9 || along < -deep - reach) continue;
            if (facing < -0.7 && left > 0) room = Math.max(room ?? -Infinity, wide + 0.3 - left);
            if (along > 0 && Math.abs(left) < wide + 0.05 && gap < 6) {
              hazard = Math.min(hazard, Math.max(0, gap - 0.3));
              queued = queued || gap < 0.8;
            }
          }
          const dodge = vehicle.dodge ?? 0;
          vehicle.dodge = dodge + ((room === undefined ? 0 : THREE.MathUtils.clamp(dodge + room, 0, 0.6)) - dodge) * (1 - Math.exp(-dt * 3));
        }
        limit = Math.min(limit, Math.sqrt(11 * hazard));
        // A car edging through a jam never edges through the one she drives.
        if (!rogue) for (const other of this.vehicles) {
          if (vehicle.ghost > 0 && !other.driven) continue;
          if (other === vehicle || other.rogue || other.direction.x * d.x + other.direction.z * d.z < -0.35) continue;
          // Tailgaters close right up before they brake.
          const gap = ahead(other.point, 17, other.kind.length / 2 + (wild ? 0.8 : 1.5), (kind.width + other.kind.width) / 2 + 0.15);
          if (gap < Infinity) {
            limit = Math.min(limit, gap * (wild ? 2 : 1.2));
            queued = queued || gap < 0.6;
          }
        }
        // Two waiting on each other at a junction: let one edge through.
        vehicle.stuck = queued && vehicle.speed < 0.3 ? vehicle.stuck + dt : 0;
        if (vehicle.stuck > 5) { vehicle.ghost = 3; vehicle.stuck = 0; }
        vehicle.ghost -= dt;
        vehicle.speed += THREE.MathUtils.clamp(limit - vehicle.speed, (hazard < 18 ? -14 : -9) * dt, 2.1 * dt);
        if ((vehicle.dazed ?? 0) > 0) {
          vehicle.dazed! -= dt;
          vehicle.speed = 0;
        }
        vehicle.along += vehicle.speed * dt;
        if (vehicle.along >= leg.edge.length && vehicle.next) {
          vehicle.along -= leg.edge.length;
          vehicle.leg = vehicle.next;
          vehicle.next = this.choose(vehicle);
        }
        const lane = this.lane(vehicle);
        // Ease between lanes and round corners rather than snapping to the next way.
        const ease = 1 - Math.exp(-dt * (2.2 + vehicle.speed * 0.75));
        vehicle.point = { x: vehicle.point.x + (lane.point.x - vehicle.point.x) * ease, z: vehicle.point.z + (lane.point.z - vehicle.point.z) * ease };
        const target = Math.atan2(lane.direction.x, -lane.direction.z);
        vehicle.heading += Math.atan2(Math.sin(target - vehicle.heading), Math.cos(target - vehicle.heading)) * (1 - Math.exp(-dt * (1.5 + vehicle.speed * 0.6)));
        vehicle.direction = { x: Math.sin(vehicle.heading), z: -Math.cos(vehicle.heading) };
      }
      this.transform.makeRotationY(-vehicle.heading).setPosition(vehicle.point.x, 0.05, vehicle.point.z);
      // Beyond the haze nothing can be seen of it.
      if (distance(vehicle.point, player) > SIGHT) continue;
      const model = kinds.indexOf(kind), slot = drawn[model]++;
      for (const mesh of this.bodies[model]) mesh.setMatrixAt(slot, this.transform);
      this.bodies[model][0].setColorAt(slot, vehicle.color);
      for (const [radius, x, z] of kind.wheels) {
        this.part.makeScale(kind.tyre, radius * 2, radius * 2).setPosition(x, radius, z).premultiply(this.transform);
        this.tyres.setMatrixAt(wheel++, this.part);
      }
    }
    this.tyres.count = wheel;
    this.bodies.forEach((meshes, model) => {
      for (const mesh of meshes) mesh.count = drawn[model];
      // A kind with no vehicles on the road has no colours to refresh.
      if (meshes[0].instanceColor) meshes[0].instanceColor.needsUpdate = true;
    });
    for (const mesh of [...this.bodies.flat(), this.tyres]) mesh.instanceMatrix.needsUpdate = true;
  }
}
