import { toLngLat, type Point } from '../engine/worldCoords';
import { district, roadClass, type DistrictData } from './district';
import { storeFootprint } from './store';

export class Minimap {
  private map = document.createElement('canvas');
  private ctx: CanvasRenderingContext2D;
  private scale = 2;
  private inset = 240;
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
    const shadow = ctx.createRadialGradient(center, center, center * 0.5, center, center, center);
    shadow.addColorStop(0, '#11161300');
    shadow.addColorStop(1, '#101412bd');
    ctx.fillStyle = shadow;
    ctx.fillRect(0, 0, this.diameter, this.diameter);
    ctx.save();
    ctx.translate(center, center);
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
    const [lng, lat] = toLngLat(point);
    this.coordinates.textContent = `${Math.abs(lat).toFixed(5)}° ${lat >= 0 ? 'N' : 'S'} · ${Math.abs(lng).toFixed(5)}° ${lng >= 0 ? 'E' : 'W'}`;
  }
}
