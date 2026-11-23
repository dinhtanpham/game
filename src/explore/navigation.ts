import * as THREE from 'three';
import { distance, type Point } from '../engine/worldCoords';
import { guidance, RoadGraph } from './route';

const ARRIVE = 6;

/** Leads her along the streets to the place picked on the map: a line on the road, a beacon, and turn-by-turn text. */
export class Navigation {
  route: Point[] = [];
  private graph: RoadGraph;
  private target?: Point;
  private name = '';
  private checked = 0;
  private arrived = -Infinity;
  private ribbon = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({
    color: '#59c7ee', transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
  }));
  private beacon = new THREE.Group();

  constructor(scene: THREE.Scene, roads: { line: Point[] }[], private reachable: (p: Point) => boolean) {
    this.graph = new RoadGraph(roads);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 26, 14, 1, true), new THREE.MeshBasicMaterial({
      color: '#ef5a4c', transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide,
    }));
    beam.position.y = 13;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.09, 6, 28), new THREE.MeshBasicMaterial({ color: '#ef5a4c' }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.2;
    this.beacon.add(beam, ring);
    this.ribbon.visible = this.beacon.visible = false;
    this.ribbon.renderOrder = 2;
    scene.add(this.ribbon, this.beacon);
  }

  /** Set, or with no destination clear, where she is going. */
  go(from: Point, destination?: Point, name = '') {
    this.target = destination;
    this.name = name;
    this.arrived = -Infinity;
    this.plan(from);
  }

  private plan(from: Point) {
    const target = this.target;
    this.route = [];
    if (target) {
      const streets = this.graph.route(from, target);
      // The last steps leave the street for the place itself when she can walk straight to it.
      const last = streets[streets.length - 1];
      const end = last && this.reachable(target) && distance(last, target) < 40 && this.clear(last, target) ? [target] : [];
      this.route = [from, ...streets, ...end];
    }
    const points = this.route, positions: number[] = [], indices: number[] = [];
    for (let i = 0; i < points.length; i++) {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
      const length = Math.max(0.001, distance(a, b));
      const nx = -(b.z - a.z) / length * 0.42, nz = (b.x - a.x) / length * 0.42;
      positions.push(points[i].x + nx, 0.13, points[i].z + nz, points[i].x - nx, 0.13, points[i].z - nz);
      if (i) indices.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
    }
    this.ribbon.geometry.dispose();
    this.ribbon.geometry = new THREE.BufferGeometry();
    this.ribbon.geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    this.ribbon.geometry.setIndex(indices);
    this.ribbon.visible = this.beacon.visible = points.length > 1;
    const end = points[points.length - 1];
    if (end) this.beacon.position.set(end.x, 0, end.z);
  }

  /** False when ground she cannot cross, such as a canal or a building, lies between two places she can stand. */
  private clear(a: Point, b: Point) {
    const steps = Math.ceil(distance(a, b) / 0.5);
    let stood = false, blocked = false;
    for (let i = 0; i <= steps; i++) {
      const t = steps ? i / steps : 0;
      if (!this.reachable({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t })) blocked = stood;
      else if (blocked) return false;
      else stood = true;
    }
    return true;
  }

  /** Advance, and return the instruction to show: [arrow, headline, detail], or nothing when no way is marked. */
  update(point: Point, elapsed: number): [string, string, string] | undefined {
    if (!this.target) return elapsed - this.arrived < 4 ? ['✓', 'Đã đến nơi', this.name] : undefined;
    const end = this.route[this.route.length - 1];
    // Close by, but not across a canal with the bridge still to come.
    if (distance(point, end) < ARRIVE && this.clear(point, end)) {
      this.target = undefined;
      this.arrived = elapsed;
      this.plan(point);
      return ['✓', 'Đã đến nơi', this.name];
    }
    const guide = guidance(this.route, point);
    // Find a new way once she has left the marked one, at most once a second.
    if (guide.off > 14 && elapsed - this.checked > 1) {
      this.checked = elapsed;
      this.plan(point);
    }
    this.beacon.rotation.y = elapsed * 0.8;
    const metres = (m: number) => m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.max(5, Math.round(m / 5) * 5)} m`;
    const left = `Còn ${metres(guide.remaining)}${this.name ? ` · ${this.name}` : ''}`;
    if (guide.turn === 'straight') return ['↑', 'Đi thẳng', left];
    return [guide.turn === 'left' ? '↰' : '↱', `${guide.turn === 'left' ? 'Rẽ trái' : 'Rẽ phải'} sau ${metres(guide.ahead)}`, left];
  }
}
