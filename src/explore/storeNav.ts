import { distance, type Point } from '../engine/worldCoords';
import { clearOf, layoutBounds, layoutObstacles, type Rect, type StoreLayout } from './storeLayout';

const SNAP = 0.5, SAMPLE = 0.1, STRAIGHT = 1e-9;
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/** Finds the way for a body of `radius` between the fixtures of a store, over a grid of `cell` m squares centred on the room. */
export class StoreNav {
  private bounds: Rect;
  private obstacles: Rect[];
  private halfCols: number;
  private halfRows: number;
  private cols: number;
  private rows: number;
  private free: boolean[];

  constructor(layout: StoreLayout, private radius = 0.3, private cell = 0.25) {
    this.bounds = layoutBounds(layout);
    this.obstacles = layoutObstacles(layout);
    this.halfCols = Math.floor(layout.width / 2 / cell);
    this.halfRows = Math.floor(layout.depth / 2 / cell);
    this.cols = this.halfCols * 2 + 1;
    this.rows = this.halfRows * 2 + 1;
    this.free = Array.from({ length: this.cols * this.rows }, (_, i) => this.clear(this.centre(i)));
  }

  /** The points to walk through after `from`, ending exactly at `to`; null when there is no way. */
  path(from: Point, to: Point): Point[] | null {
    const start = this.snap(from), goal = this.snap(to);
    if (start < 0 || goal < 0) return null;
    const cells = this.search(start, goal);
    if (!cells) return null;
    const points = [from];
    for (const p of [...cells.map(i => this.centre(i)), to]) {
      while (points.length > 1 && straight(points[points.length - 2], points[points.length - 1], p)) points.pop();
      points.push(p);
    }
    return points.slice(1);
  }

  reachable(from: Point, to: Point): boolean {
    return this.path(from, to) !== null;
  }

  private centre(i: number): Point {
    return { x: (i % this.cols - this.halfCols) * this.cell, z: (Math.floor(i / this.cols) - this.halfRows) * this.cell };
  }

  private clear(p: Point): boolean {
    return clearOf(this.bounds, this.obstacles, p, this.radius);
  }

  private isFree(col: number, row: number): boolean {
    return col >= 0 && col < this.cols && row >= 0 && row < this.rows && this.free[row * this.cols + col];
  }

  private clearBetween(a: Point, b: Point): boolean {
    const samples = Math.max(1, Math.ceil(distance(a, b) / SAMPLE));
    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      if (!this.clear({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t })) return false;
    }
    return true;
  }

  private snap(p: Point): number {
    const reach = Math.ceil(SNAP / this.cell);
    const col = Math.round(p.x / this.cell) + this.halfCols, row = Math.round(p.z / this.cell) + this.halfRows;
    let best = -1, nearest = Infinity;
    for (let r = row - reach; r <= row + reach; r++) {
      for (let c = col - reach; c <= col + reach; c++) {
        if (!this.isFree(c, r)) continue;
        const i = r * this.cols + c, centre = this.centre(i), d = distance(p, centre);
        if (d <= SNAP && d < nearest && this.clearBetween(p, centre)) { best = i; nearest = d; }
      }
    }
    return best;
  }

  private search(start: number, goal: number): number[] | null {
    const { cols } = this, goalCol = goal % cols, goalRow = Math.floor(goal / cols);
    const cost = new Array<number>(this.free.length).fill(Infinity), came = new Array<number>(this.free.length).fill(-1);
    const score = (i: number) => {
      const dx = Math.abs(i % cols - goalCol), dz = Math.abs(Math.floor(i / cols) - goalRow);
      return cost[i] + Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
    };
    const open = [start];
    cost[start] = 0;
    while (open.length) {
      let best = 0;
      for (let i = 1; i < open.length; i++) if (score(open[i]) < score(open[best])) best = i;
      const at = open.splice(best, 1)[0];
      if (at === goal) {
        const cells = [goal];
        while (cells[0] !== start) cells.unshift(came[cells[0]]);
        return cells;
      }
      const col = at % cols, row = Math.floor(at / cols);
      // A step needs no clearBetween: both cells are free, a diagonal cuts no corner, and an obstacle grown by the radius is at least 0.6 m across, too wide to lie between cells 0.25 m apart.
      for (const [dx, dz] of STEPS) {
        if (!this.isFree(col + dx, row + dz) || (dx && dz && !(this.isFree(col + dx, row) && this.isFree(col, row + dz)))) continue;
        const next = at + dz * cols + dx, reached = cost[at] + (dx && dz ? Math.SQRT2 : 1);
        if (reached >= cost[next]) continue;
        if (cost[next] === Infinity) open.push(next);
        cost[next] = reached;
        came[next] = at;
      }
    }
    return null;
  }
}

function straight(a: Point, b: Point, c: Point): boolean {
  return Math.abs((b.x - a.x) * (c.z - b.z) - (b.z - a.z) * (c.x - b.x)) < STRAIGHT;
}
