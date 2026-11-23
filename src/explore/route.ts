import { distance, nearestOnLine, remainingAlong, type Point } from '../engine/worldCoords';

type Segment = { a: number; b: number };
const key = (p: Point) => `${Math.round(p.x * 10)},${Math.round(p.z * 10)}`;
const project = (p: Point, a: Point, b: Point) => nearestOnLine(p, [a, b]);

/** The stretches of each street where `keep` holds, cut to the metre where it stops holding. */
export function stretches(roads: { line: Point[] }[], keep: (p: Point) => boolean) {
  const kept: { line: Point[] }[] = [];
  for (const { line } of roads) {
    let run: Point[] = [];
    const cut = () => { if (run.length > 1) kept.push({ line: run }); run = []; };
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i], steps = Math.max(1, Math.ceil(distance(a, b)));
      const at = (k: number) => k === 0 ? a : k === steps ? b : { x: a.x + (b.x - a.x) * k / steps, z: a.z + (b.z - a.z) * k / steps };
      for (let k = i === 1 ? 0 : 1; k <= steps; k++) {
        const p = at(k);
        if (!keep(p)) cut();
        // Between corners, only the ends of a kept stretch are needed.
        else if (k === 0 || k === steps || !run.length || !keep(at(k + 1))) run.push(p);
      }
    }
    cut();
  }
  return kept;
}

/** Every mapped street and footpath as a graph, for finding the way to a place picked on the map. */
export class RoadGraph {
  private nodes: Point[] = [];
  private links: { to: number; length: number }[][] = [];
  private segments: Segment[] = [];

  constructor(roads: { line: Point[] }[]) {
    const ids = new Map<string, number>();
    const id = (p: Point) => {
      let node = ids.get(key(p));
      if (node === undefined) {
        ids.set(key(p), node = this.nodes.length);
        this.nodes.push(p);
        this.links.push([]);
      }
      return node;
    };
    const all: Segment[] = [];
    for (const { line } of roads) for (let i = 1; i < line.length; i++) {
      const a = id(line[i - 1]), b = id(line[i]), length = distance(line[i - 1], line[i]);
      if (a === b) continue;
      this.links[a].push({ to: b, length });
      this.links[b].push({ to: a, length });
      all.push({ a, b });
    }
    // Only the largest connected network is routable, so a route never ends on an isolated scrap of road.
    const group = new Int32Array(this.nodes.length).fill(-1);
    let largest = -1, size = 0;
    for (let start = 0; start < this.nodes.length; start++) {
      if (group[start] >= 0) continue;
      const stack = [start];
      let count = 0;
      group[start] = start;
      while (stack.length) {
        const node = stack.pop()!;
        count++;
        for (const { to } of this.links[node]) if (group[to] < 0) { group[to] = start; stack.push(to); }
      }
      if (count > size) { size = count; largest = start; }
    }
    this.segments = all.filter(({ a }) => group[a] === largest);
  }

  private nearest(p: Point) {
    let best = { segment: this.segments[0], point: p, distance: Infinity };
    for (const segment of this.segments) {
      const hit = project(p, this.nodes[segment.a], this.nodes[segment.b]);
      if (hit.distance < best.distance) best = { segment, point: hit.point, distance: hit.distance };
    }
    return best;
  }

  /** The shortest way along the streets, from the street nearest `from` to the street nearest `to`. */
  route(from: Point, to: Point): Point[] {
    if (!this.segments.length) return [];
    const start = this.nearest(from), goal = this.nearest(to);
    if (start.segment === goal.segment) return [start.point, goal.point];
    const cost = new Float64Array(this.nodes.length).fill(Infinity);
    const previous = new Int32Array(this.nodes.length).fill(-1);
    const heap: [number, number][] = [];
    const push = (node: number, value: number, via: number) => {
      if (value >= cost[node]) return;
      cost[node] = value;
      previous[node] = via;
      let i = heap.push([value, node]) - 1;
      while (i > 0) {
        const parent = (i - 1) >> 1;
        if (heap[parent][0] <= heap[i][0]) break;
        [heap[parent], heap[i]] = [heap[i], heap[parent]];
        i = parent;
      }
    };
    const pop = () => {
      const top = heap[0], last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        for (let i = 0; ;) {
          const left = i * 2 + 1, right = left + 1;
          let least = i;
          if (left < heap.length && heap[left][0] < heap[least][0]) least = left;
          if (right < heap.length && heap[right][0] < heap[least][0]) least = right;
          if (least === i) break;
          [heap[least], heap[i]] = [heap[i], heap[least]];
          i = least;
        }
      }
      return top;
    };
    for (const end of [start.segment.a, start.segment.b]) push(end, distance(start.point, this.nodes[end]), -1);
    const ends = [goal.segment.a, goal.segment.b];
    const settled = new Set<number>();
    while (heap.length && settled.size < 2) {
      const [value, node] = pop();
      if (value > cost[node]) continue;
      if (ends.includes(node)) settled.add(node);
      for (const { to: next, length } of this.links[node]) push(next, value + length, node);
    }
    const total = (end: number) => cost[end] + distance(this.nodes[end], goal.point);
    const path = [goal.point];
    for (let node = total(ends[0]) <= total(ends[1]) ? ends[0] : ends[1]; node >= 0; node = previous[node]) path.push(this.nodes[node]);
    path.push(start.point);
    return path.reverse();
  }
}

export type Guidance = { remaining: number; turn: 'left' | 'right' | 'straight'; ahead: number; off: number };

/** How far is left, how far `point` has strayed, and the next real corner on the way. */
export function guidance(route: Point[], point: Point): Guidance {
  const near = nearestOnLine(point, route);
  const remaining = remainingAlong(point, route);
  let ahead = distance(near.point, route[near.index + 1]);
  for (let i = near.index + 1; i < route.length - 1; i++) {
    const a = route[i - 1], b = route[i], c = route[i + 1];
    const inX = b.x - a.x, inZ = b.z - a.z, outX = c.x - b.x, outZ = c.z - b.z;
    // z points south, so a positive cross product is a clockwise, right-hand turn.
    const angle = Math.atan2(inX * outZ - inZ * outX, inX * outX + inZ * outZ);
    if (Math.abs(angle) > 0.6) return { remaining, turn: angle > 0 ? 'right' : 'left', ahead, off: near.distance };
    ahead += distance(b, c);
  }
  return { remaining, turn: 'straight', ahead: remaining, off: near.distance };
}
