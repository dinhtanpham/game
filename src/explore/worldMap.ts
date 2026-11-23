import { distance, type Point } from '../engine/worldCoords';
import { district } from './district';
import { homeFacing, homeSpawn } from './home';
import { drawPlayer, drawRoute, type Minimap } from './minimap';
import { KANSAI_SUPER, OWADA_STATION } from './owadaDistrict';
import { storeFacing, storeSpawn } from './store';
import { shops } from './shops';

export type Place = { name: string; point: Point; color: string; heading?: number };
export const places: Place[] = [
  { name: 'Nhà', point: homeSpawn, color: '#f07a1c', heading: homeFacing },
  { name: 'FamilyMart', point: storeSpawn, color: '#3fae6a', heading: storeFacing },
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
  private mode: 'route' | 'visit' = 'route';
  private readonly hint: HTMLElement;
  private readonly shopSelect: HTMLSelectElement;

  constructor(
    private dialog: HTMLDialogElement,
    private canvas: HTMLCanvasElement,
    private base: Minimap,
    private pick: (destination: Point | undefined, name?: string) => void,
    private visit: (point: Point, heading?: number, named?: boolean) => boolean,
  ) {
    this.ctx = canvas.getContext('2d')!;
    this.hint = dialog.querySelector('[data-map-hint]')!;
    this.shopSelect = dialog.querySelector('[data-shops]')!;
    for (const [area, title] of [['owada', 'Ga Ōwada'], ['furukawa', 'FamilyMart Furukawachō']]) {
      const group = document.createElement('optgroup');
      group.label = title;
      for (const [i, shop] of shops.entries()) {
        if (shop.area === area) group.append(new Option(`${shop.label} · ${shop.name}`, String(i)));
      }
      this.shopSelect.append(group);
    }
    this.shopSelect.addEventListener('change', () => {
      if (!this.shopSelect.value) return;
      const shop = shops[Number(this.shopSelect.value)];
      this.center = shop.pin;
      this.setZoom(4.5);
      this.choose(shop.point, shop.label, shop.heading);
      if (this.open) this.draw();
    });
    const pointers = new Map<number, { x: number; y: number }>();
    let dragged = 0, spread = 0;
    canvas.addEventListener('pointerdown', event => {
      canvas.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.size === 1) dragged = 0;
      else dragged = Infinity; // Lifting the last finger of a pinch must never select a place.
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
      if (!held || event.type !== 'pointerup' || pointers.size || dragged >= 7) return;
      const point = this.world(event.clientX, event.clientY);
      const place = places.find(place => distance(point, place.point) * this.zoom <= 8);
      if (place) return this.choose(place.point, place.name, place.heading);
      let nearest: typeof shops[number] | undefined, best = 9 / this.zoom;
      for (const shop of shops) {
        const d = distance(point, shop.pin);
        if (d < best) { nearest = shop; best = d; }
      }
      this.shopSelect.value = nearest ? String(shops.indexOf(nearest)) : '';
      this.choose(nearest?.point ?? point, nearest?.label, nearest?.heading);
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
      else if (action === 'route' || action === 'visit') this.setMode(action);
      else if (action === 'clear') { this.shopSelect.value = ''; this.pick(undefined); this.draw(); }
      else if (action === 'me') { this.center = { ...this.player }; this.draw(); }
      else if (action) { const place = places[Number(action)]; this.choose(place.point, place.name, place.heading); }
    });
    window.addEventListener('resize', () => { if (dialog.open) this.draw(); });
  }

  get open() { return this.dialog.open; }

  private setMode(mode: 'route' | 'visit') {
    this.mode = mode;
    this.hint.textContent = mode === 'route' ? 'Bấm vào bản đồ để chỉ đường.' : 'Bấm vào một con phố hoặc chọn quán để đến đó đi bộ.';
    for (const button of this.dialog.querySelectorAll<HTMLButtonElement>('.walk-map-modes button')) {
      button.setAttribute('aria-pressed', String(button.dataset.map === mode));
    }
    this.shopSelect.value = '';
  }

  private choose(point: Point, name?: string, heading?: number) {
    if (this.mode === 'route') return this.pick(point, name);
    if (this.visit(point, heading, Boolean(name))) this.dialog.close();
    else this.hint.textContent = 'Không có chỗ đi bộ gần điểm này. Hãy chọn một phố lân cận.';
    this.shopSelect.value = '';
  }

  toggle() {
    if (this.dialog.open) return this.dialog.close();
    this.center = { ...this.player };
    this.setMode('route');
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
    for (const [i, shop] of shops.entries()) {
      const [x, y] = screen(shop.pin);
      if (x < -8 || y < -8 || x > width + 8 || y > height + 8) continue;
      ctx.beginPath();
      ctx.arc(x, y, this.zoom < 2 ? 3 : 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#e0b772';
      ctx.fill();
      ctx.strokeStyle = '#30281c';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      if (this.shopSelect.value === String(i)) {
        ctx.lineWidth = 3;
        ctx.strokeText(shop.label, x + 8, y - 9);
        ctx.fillStyle = '#fff5e2';
        ctx.fillText(shop.label, x + 8, y - 9);
      }
    }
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
