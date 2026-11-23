import type { Point } from '../engine/worldCoords';
import { district } from './district';
import { homeSpawn } from './home';
import { drawPlayer, drawRoute, type Minimap } from './minimap';
import { KANSAI_SUPER, OWADA_STATION } from './owadaDistrict';
import { storeSpawn } from './store';

export type Place = { name: string; point: Point; color: string };
export const places: Place[] = [
  { name: 'Nhà', point: homeSpawn, color: '#f07a1c' },
  { name: 'FamilyMart', point: storeSpawn, color: '#3fae6a' },
  { name: 'Kansai Super', point: KANSAI_SUPER, color: '#1859a9' },
  { name: 'Ga Ōwada', point: OWADA_STATION, color: '#c43b31' },
];

/** The big map: drag to pan, scroll or pinch to zoom, and click anywhere to be shown the way there. */
export class WorldMap {
  private ctx: CanvasRenderingContext2D;
  private zoom = 1.6;
  private center: Point = { x: 0, z: 0 };
  private player: Point = { x: 0, z: 0 };
  private heading = 0;
  private route: Point[] = [];

  constructor(
    private dialog: HTMLDialogElement,
    private canvas: HTMLCanvasElement,
    private base: Minimap,
    private pick: (destination: Point | undefined, name?: string) => void,
  ) {
    this.ctx = canvas.getContext('2d')!;
    const pointers = new Map<number, { x: number; y: number }>();
    let dragged = 0, spread = 0;
    canvas.addEventListener('pointerdown', event => {
      canvas.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.size === 1) dragged = 0;
      spread = 0;
    });
    canvas.addEventListener('pointermove', event => {
      const previous = pointers.get(event.pointerId);
      if (!previous) return;
      const dx = event.clientX - previous.x, dy = event.clientY - previous.y;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      dragged += Math.hypot(dx, dy);
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const next = Math.hypot(a.x - b.x, a.y - b.y);
        if (spread) this.setZoom(this.zoom * next / spread);
        spread = next;
      } else {
        this.center = { x: this.center.x - dx / this.zoom, z: this.center.z - dy / this.zoom };
      }
      this.draw();
    });
    const release = (event: PointerEvent) => {
      const held = pointers.delete(event.pointerId);
      if (held && event.type === 'pointerup' && !pointers.size && dragged < 7) this.pick(this.world(event.clientX, event.clientY));
    };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('wheel', event => {
      event.preventDefault();
      const before = this.world(event.clientX, event.clientY);
      this.setZoom(this.zoom * Math.exp(-event.deltaY * 0.0015));
      const after = this.world(event.clientX, event.clientY);
      this.center = { x: this.center.x + before.x - after.x, z: this.center.z + before.z - after.z };
      this.draw();
    }, { passive: false });
    dialog.addEventListener('click', event => {
      const action = (event.target as HTMLElement).closest<HTMLElement>('[data-map]')?.dataset.map;
      if (action === 'close') dialog.close();
      else if (action === 'clear') this.pick(undefined);
      else if (action === 'me') { this.center = { ...this.player }; this.draw(); }
      else if (action) { const place = places[Number(action)]; this.pick(place.point, place.name); }
    });
    window.addEventListener('resize', () => { if (dialog.open) this.draw(); });
  }

  get open() { return this.dialog.open; }

  toggle() {
    if (this.dialog.open) return this.dialog.close();
    this.center = { ...this.player };
    this.dialog.showModal();
    this.draw();
  }

  /** Keep the marker and the marked way current; redraws only while the map is showing. */
  update(player: Point, heading: number, route: Point[]) {
    const changed = route !== this.route || Math.hypot(player.x - this.player.x, player.z - this.player.z) > 0.3;
    this.player = { ...player };
    this.heading = heading;
    this.route = route;
    if (changed && this.dialog.open) this.draw();
  }

  private setZoom(zoom: number) {
    this.zoom = Math.min(6, Math.max(0.45, zoom));
  }

  private world(clientX: number, clientY: number): Point {
    const box = this.canvas.getBoundingClientRect();
    return {
      x: this.center.x + (clientX - box.left - box.width / 2) / this.zoom,
      z: this.center.z + (clientY - box.top - box.height / 2) / this.zoom,
    };
  }

  private draw() {
    const { canvas, ctx, base } = this;
    const ratio = Math.min(2, devicePixelRatio || 1);
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    const [min, max] = district.bounds;
    this.center = {
      x: Math.min(max.x, Math.max(min.x, this.center.x)),
      z: Math.min(max.z, Math.max(min.z, this.center.z)),
    };
    const k = this.zoom * ratio;
    const screen = (p: Point) => [(p.x - this.center.x) * this.zoom + width / 2, (p.z - this.center.z) * this.zoom + height / 2];
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#151917';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(k, 0, 0, k, canvas.width / 2 - this.center.x * k, canvas.height / 2 - this.center.z * k);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(base.map, min.x - base.inset / base.scale, min.z - base.inset / base.scale,
      base.map.width / base.scale, base.map.height / base.scale);
    drawRoute(ctx, this.route, 1 / this.zoom);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.font = '700 13px "DM Sans", system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    for (const { name, point, color } of places) {
      const [x, y] = screen(point);
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#fff5e2';
      ctx.stroke();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#151917';
      ctx.strokeText(name, x + 12, y);
      ctx.fillStyle = '#fff5e2';
      ctx.fillText(name, x + 12, y);
    }
    const [x, y] = screen(this.player);
    drawPlayer(ctx, x, y, this.heading);
  }
}
