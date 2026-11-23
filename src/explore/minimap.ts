import { toLngLat, type Point } from '../engine/worldCoords';
import { district, roadClass, type DistrictData } from './district';
import { homeFootprint } from './home';
import { storeFootprint } from './store';

/** Draws the marked way and the pin at its end; the caller has set the transform to world metres. */
export function drawRoute(ctx: CanvasRenderingContext2D, route: Point[], pixel: number) {
  if (route.length < 2) return;
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(route[0].x, route[0].z);
  for (const p of route.slice(1)) ctx.lineTo(p.x, p.z);
  ctx.strokeStyle = '#1b2a33';
  ctx.lineWidth = 7 * pixel;
  ctx.stroke();
  ctx.strokeStyle = '#59c7ee';
  ctx.lineWidth = 4 * pixel;
  ctx.stroke();
  const end = route[route.length - 1];
  ctx.beginPath();
  ctx.arc(end.x, end.z, 6.5 * pixel, 0, Math.PI * 2);
  ctx.fillStyle = '#ef5a4c';
  ctx.fill();
  ctx.lineWidth = 2 * pixel;
  ctx.strokeStyle = '#fff5e2';
  ctx.stroke();
}

export function drawPlayer(ctx: CanvasRenderingContext2D, x: number, y: number, heading: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(heading);
  ctx.beginPath();
  ctx.moveTo(0, -14);
  ctx.lineTo(9, 9);
  ctx.lineTo(0, 5);
  ctx.lineTo(-9, 9);
  ctx.closePath();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#161917';
  ctx.stroke();
  ctx.fillStyle = '#f2c77a';
  ctx.fill();
  ctx.restore();
}

export class Minimap {
  /** The whole district drawn once, at `scale` pixels a metre with `inset` pixels of margin. */
  readonly map = document.createElement('canvas');
  private ctx: CanvasRenderingContext2D;
  readonly scale = 2;
  readonly inset = 240;
  private route: Point[] = [];
  private diameter = 336;
  private last: Point = { x: Infinity, z: Infinity };
  private lastHeading = Infinity;

  constructor(canvas: HTMLCanvasElement, private coordinates: HTMLElement, data: DistrictData) {
    canvas.width = canvas.height = this.diameter;
    this.ctx = canvas.getContext('2d')!;
    const [min, max] = district.bounds;
    this.map.width = Math.ceil((max.x - min.x) * this.scale + this.inset * 2);
    this.map.height = Math.ceil((max.z - min.z) * this.scale + this.inset * 2);
    const ctx = this.map.getContext('2d')!;
    ctx.setTransform(this.scale, 0, 0, this.scale, this.inset - min.x * this.scale, this.inset - min.z * this.scale);
    const path = (line: Point[]) => {
      ctx.moveTo(line[0].x, line[0].z);
      for (const p of line.slice(1)) ctx.lineTo(p.x, p.z);
    };
    ctx.fillStyle = '#20251f';
    ctx.fillRect(min.x, min.z, max.x - min.x, max.z - min.z);
    ctx.fillStyle = '#3a4532';
    for (const rings of data.parks) {
      ctx.beginPath();
      for (const ring of rings) { path(ring); ctx.closePath(); }
      ctx.fill('evenodd');
    }
    ctx.fillStyle = '#3f433a';
    for (const { rings } of data.buildings) {
      ctx.beginPath();
      for (const ring of rings) { path(ring); ctx.closePath(); }
      ctx.fill('evenodd');
    }
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.strokeStyle = '#345158';
    ctx.lineWidth = 5.4;
    for (const line of data.waterways) {
      ctx.beginPath();
      path(line);
      ctx.stroke();
    }
    for (const road of data.roads) {
      ctx.beginPath();
      path(road.line);
      ctx.strokeStyle = roadClass(road) === 'main' ? '#92947b' : '#6f7363';
      ctx.lineWidth = road.width * 0.83;
      ctx.stroke();
    }
    ctx.strokeStyle = '#b9b39a';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([7, 4]);
    for (const line of data.rails) {
      ctx.beginPath();
      path(line);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.fillStyle = '#3fae6a';
    ctx.beginPath();
    path(storeFootprint());
    ctx.fill();
    const home = homeFootprint(data);
    if (home) {
      ctx.fillStyle = '#f07a1c';
      ctx.beginPath();
      path(home);
      ctx.fill();
    }
  }

  /** Show the way to the place picked on the big map; an empty route clears it. */
  setRoute(route: Point[]) {
    this.route = route;
    this.last = { x: Infinity, z: Infinity };
  }

  draw(point: Point, heading: number) {
    if (Math.hypot(point.x - this.last.x, point.z - this.last.z) < 0.35 && Math.abs(heading - this.lastHeading) < 0.04) return;
    this.last = { ...point };
    this.lastHeading = heading;
    const [min] = district.bounds;
    const ctx = this.ctx, center = this.diameter / 2;
    ctx.fillStyle = '#151917';
    ctx.fillRect(0, 0, this.diameter, this.diameter);
    ctx.drawImage(this.map, center - this.inset - (point.x - min.x) * this.scale, center - this.inset - (point.z - min.z) * this.scale);
    ctx.save();
    ctx.setTransform(this.scale, 0, 0, this.scale, center - point.x * this.scale, center - point.z * this.scale);
    drawRoute(ctx, this.route, 1 / this.scale);
    ctx.restore();
    const shadow = ctx.createRadialGradient(center, center, center * 0.5, center, center, center);
    shadow.addColorStop(0, '#11161300');
    shadow.addColorStop(1, '#101412bd');
    ctx.fillStyle = shadow;
    ctx.fillRect(0, 0, this.diameter, this.diameter);
    drawPlayer(ctx, center, center, heading);
    const [lng, lat] = toLngLat(point);
    this.coordinates.textContent = `${Math.abs(lat).toFixed(5)}° ${lat >= 0 ? 'N' : 'S'} · ${Math.abs(lng).toFixed(5)}° ${lng >= 0 ? 'E' : 'W'}`;
  }
}
