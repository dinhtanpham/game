import * as THREE from 'three';
import { distance, type Point } from '../engine/worldCoords';
import { homeFacing, homePoint } from './home';
import { KANSAI_SUPER, SEVEN_ELEVEN } from './owadaDistrict';
import { buildKonbini } from './konbiniInterior';
import { Solid } from './solid';
import { STORE, storeFacing, storePoint } from './store';

export type InteriorKind = 'home' | 'konbini' | 'supermarket' | 'drugstore';

export type BuildingEntrance = {
  id: string;
  kind: InteriorKind;
  name: string;
  point: Point;
  exitPoint: Point;
  exitHeading: number;
  accent: string;
  secondary: string;
};

export type ShopItem = {
  id: string;
  name: string;
  price: number;
  category: string;
  note: string;
};

export type WalletState = {
  yen: number;
  items: Record<string, number>;
};

export const INITIAL_YEN = 5000;

export const SHOP_CATALOG: Record<Exclude<InteriorKind, 'home'>, ShopItem[]> = {
  konbini: [
    { id: 'onigiri', name: 'Cơm nắm cá hồi (Onigiri)', price: 160, category: 'Đồ ăn nhanh', note: 'Ngon chuẩn vị cửa hàng tiện lợi' },
    { id: 'famichiki', name: 'Gà rán Famichiki', price: 230, category: 'Đồ nóng', note: 'Món bán chạy nhất ở FamilyMart' },
    { id: 'bento', name: 'Cơm hộp Bento', price: 540, category: 'Bữa chính', note: 'Cơm gà teriyaki kèm trứng cuộn' },
    { id: 'matcha', name: 'Trà xanh Matcha lạnh', price: 150, category: 'Đồ uống', note: 'Chai 500 ml mát lạnh' },
    { id: 'coffee', name: 'Cà phê sữa đá', price: 210, category: 'Đồ uống', note: 'Pha máy tại quầy' },
    { id: 'pudding', name: 'Bánh Pudding trứng', price: 260, category: 'Tráng miệng', note: 'Mềm mịn vị caramel' },
  ],
  supermarket: [
    { id: 'sushi', name: 'Khay Sushi tổng hợp', price: 780, category: 'Thực phẩm tươi', note: 'Cá hồi, cá ngừ và tôm tươi' },
    { id: 'wagyu', name: 'Thịt bò nướng Yakiniku', price: 1280, category: 'Thực phẩm tươi', note: 'Khay 250 g cho bữa tối' },
    { id: 'strawberry', name: 'Hộp dâu tây Nhật', price: 650, category: 'Trái cây', note: 'Ngọt thơm theo mùa' },
    { id: 'milk', name: 'Sữa tươi Hokkaido 1L', price: 270, category: 'Đồ uống', note: 'Béo ngậy nguyên chất' },
    { id: 'ramen', name: 'Mì Ramen gói (lốc 5)', price: 480, category: 'Đồ khô', note: 'Nước dùng tonkotsu đậm đà' },
  ],
  drugstore: [
    { id: 'vitamin', name: 'Nước tăng lực Vitamin C', price: 140, category: 'Sức khỏe', note: 'Tỉnh táo suốt ca làm' },
    { id: 'mask', name: 'Khẩu trang y tế (hộp 30)', price: 490, category: 'Chăm sóc', note: 'Mềm nhẹ thoáng khí' },
    { id: 'sunscreen', name: 'Kem chống nắng Nhật', price: 890, category: 'Mỹ phẩm', note: 'SPF50+ nhẹ mặt' },
    { id: 'snacks', name: 'Bánh que Pocky trà xanh', price: 180, category: 'Đồ ăn vặt', note: 'Giòn thơm vị Uji matcha' },
  ],
};

export function createWallet(yen = INITIAL_YEN): WalletState {
  return { yen, items: {} };
}

export function buyShopItem(wallet: WalletState, item: ShopItem): { ok: boolean; reason?: string } {
  if (wallet.yen < item.price) return { ok: false, reason: 'Không đủ tiền yên (¥).' };
  wallet.yen -= item.price;
  wallet.items[item.id] = (wallet.items[item.id] ?? 0) + 1;
  return { ok: true };
}

export function totalItems(wallet: WalletState): number {
  return Object.values(wallet.items).reduce((sum, count) => sum + count, 0);
}

/** Enterable buildings in Kadoma: home, FamilyMart Furukawachō, 7-Eleven, Kansai Super, FamilyMart Ōwada & Sugi Pharmacy. */
export function buildEntrances(): BuildingEntrance[] {
  const fmDoor = storePoint(-2.9, STORE.depth / 2 + 1.15);
  const fmExit = storePoint(-2.9, STORE.depth / 2 + 2.4);
  const sevenSin = Math.sin(SEVEN_ELEVEN.yaw), sevenCos = Math.cos(SEVEN_ELEVEN.yaw);
  const sevenFront = SEVEN_ELEVEN.depth / 2 + 1.2;
  const sevenDoor = { x: SEVEN_ELEVEN.center.x - sevenSin * sevenFront, z: SEVEN_ELEVEN.center.z - sevenCos * sevenFront };
  const sevenExit = { x: SEVEN_ELEVEN.center.x - sevenSin * (sevenFront + 1.1), z: SEVEN_ELEVEN.center.z - sevenCos * (sevenFront + 1.1) };
  const owadaFm = { x: 374.2, z: 92.6 };
  const sugi = { x: 360.6, z: 93.0 };

  return [
    {
      id: 'home',
      kind: 'home',
      name: 'Nhà người yêu',
      point: homePoint(0, 1.1),
      exitPoint: homePoint(0, 1.8),
      exitHeading: homeFacing + Math.PI,
      accent: '#d97736',
      secondary: '#f2e6d0',
    },
    {
      id: 'familymart-work',
      kind: 'konbini',
      name: 'FamilyMart Kadoma Furukawachō',
      point: fmDoor,
      exitPoint: fmExit,
      exitHeading: storeFacing + Math.PI,
      accent: '#16a34a',
      secondary: '#1a88cf',
    },
    {
      id: 'seven-eleven',
      kind: 'konbini',
      name: '7-Eleven dưới cầu cạn',
      point: sevenDoor,
      exitPoint: sevenExit,
      exitHeading: 0,
      accent: '#e85d22',
      secondary: '#15803d',
    },
    {
      id: 'kansai-super',
      kind: 'supermarket',
      name: 'Kansai Super Keihan Ōwada',
      point: KANSAI_SUPER,
      exitPoint: { x: KANSAI_SUPER.x, z: KANSAI_SUPER.z + 1.5 },
      exitHeading: Math.PI,
      accent: '#c82828',
      secondary: '#eab308',
    },
    {
      id: 'familymart-owada',
      kind: 'konbini',
      name: 'FamilyMart Ōwada Ekimae',
      point: owadaFm,
      exitPoint: { x: owadaFm.x, z: owadaFm.z + 1.0 },
      exitHeading: Math.PI,
      accent: '#16a34a',
      secondary: '#1a88cf',
    },
    {
      id: 'sugi-pharmacy',
      kind: 'drugstore',
      name: 'Sugi Pharmacy Ōwada',
      point: sugi,
      exitPoint: { x: sugi.x, z: sugi.z + 1.0 },
      exitHeading: Math.PI,
      accent: '#1d4ed8',
      secondary: '#dc2626',
    },
  ];
}

export function nearestEntrance(point: Point, entrances: BuildingEntrance[], maxDistance = 3.4): BuildingEntrance | null {
  let best: BuildingEntrance | null = null;
  let bestDist = maxDistance;
  for (const entrance of entrances) {
    const d = distance(point, entrance.point);
    if (d < bestDist) {
      bestDist = d;
      best = entrance;
    }
  }
  return best;
}

type RectObstacle = { minX: number; maxX: number; minZ: number; maxZ: number };

export type InteriorSpot = {
  id: 'exit' | 'shop' | 'rest';
  label: string;
  point: Point;
  radius: number;
};

export type ActiveInterior = {
  entrance: BuildingEntrance;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  obstacles: RectObstacle[];
  spawn: Point;
  facing: number;
  spots: InteriorSpot[];
};

export function canStandInside(interior: ActiveInterior, point: Point, radius = 0.34): boolean {
  const { bounds, obstacles } = interior;
  if (
    point.x < bounds.minX + radius || point.x > bounds.maxX - radius ||
    point.z < bounds.minZ + radius || point.z > bounds.maxZ - radius
  ) return false;
  return !obstacles.some(box =>
    point.x > box.minX - radius && point.x < box.maxX + radius &&
    point.z > box.minZ - radius && point.z < box.maxZ + radius
  );
}

export function nearestInteriorSpot(interior: ActiveInterior, point: Point): InteriorSpot | null {
  let best: InteriorSpot | null = null;
  let bestDist = Infinity;
  for (const spot of interior.spots) {
    const d = distance(point, spot.point);
    if (d <= spot.radius && d < bestDist) {
      bestDist = d;
      best = spot;
    }
  }
  return best;
}

/** Builds glowing GTA-style ground entrance markers outside enterable doors. */
export function makeEntranceMarkers(entrances: BuildingEntrance[]): THREE.Group {
  const group = new THREE.Group();
  const ringGeo = new THREE.RingGeometry(0.46, 0.66, 28).rotateX(-Math.PI / 2);
  const discGeo = new THREE.CircleGeometry(0.45, 24).rotateX(-Math.PI / 2);
  for (const entrance of entrances) {
    const color = entrance.kind === 'home' ? '#f59e0b' : '#22c55e';
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.88, depthWrite: false }));
    ring.position.set(entrance.point.x, 0.08, entrance.point.z);
    const disc = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.24, depthWrite: false }));
    disc.position.set(entrance.point.x, 0.075, entrance.point.z);
    group.add(ring, disc);
  }
  return group;
}

// Replacement colours for the rooms of ordinary houses, keyed by the colour used in her home.
const HOUSE_LOOKS: Record<string, string>[] = [
  {},
  { '#c9a67c': '#a9825a', '#e6a59d': '#8fb3d9', '#467486': '#d9a441', '#c96f53': '#5b8a72', '#c6c997': '#d2c9a2' },
  { '#c9a67c': '#dcc7a3', '#e6a59d': '#a8c99b', '#f2ece0': '#e9e9e4', '#ebe3d5': '#e4e4de', '#eee7da': '#e6e6e0', '#8c6548': '#5d4634', '#6d5039': '#4f3d30' },
  { '#c9a67c': '#b8ab9a', '#e6a59d': '#e8cf7a', '#c6c997': '#b9c4c9', '#526348': '#5b6770', '#8f5f3c': '#6b5a4b', '#467486': '#b0586b' },
];

const interiorMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.06 });

function addMarker(group: THREE.Group, x: number, z: number, color: string) {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.58, 28).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }),
  );
  ring.position.set(x, 0.065, z);
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(0.41, 24).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, depthWrite: false }),
  );
  disc.position.set(x, 0.06, z);
  group.add(ring, disc);
}

/**
 * Walkable 3D interior room manager. Uses lightweight procedural geometry (1 merged mesh + floor markers)
 * centered at the origin when active so it renders fast and cleanly in any browser.
 */
export class InteriorScene {
  root = new THREE.Group();
  active: ActiveInterior | null = null;
  private light: THREE.PointLight;

  constructor(scene: THREE.Scene) {
    this.root.visible = false;
    this.light = new THREE.PointLight('#fff6e5', 1.4, 24);
    this.light.position.set(0, 3.1, 0);
    this.root.add(this.light);
    scene.add(this.root);
  }

  enter(entrance: BuildingEntrance): ActiveInterior {
    this.clearMesh();
    if (entrance.kind === 'konbini') {
      const store = buildKonbini(entrance, this.root, interiorMaterial);
      for (const { id, point } of store.spots) addMarker(this.root, point.x, point.z, id === 'exit' ? '#f59e0b' : '#22c55e');
      this.root.visible = true;
      this.active = store;
      return store;
    }
    const solid = new Solid();
    let active: ActiveInterior;

    if (entrance.kind === 'home') {
      const w = 6.6, d = 7.4, h = 3.1;
      // Her own home keeps its look; other houses mirror the room and change the colours.
      const look = entrance.id === 'home' ? 0 : 1 + [...entrance.id].reduce((sum, letter) => sum * 31 + letter.charCodeAt(0) >>> 0, 7) % 3;
      const flip = look % 2 ? -1 : 1, colours = HOUSE_LOOKS[look];
      const put = (size: [number, number, number], at: [number, number, number], color: string) =>
        solid.box(size, [at[0] * flip, at[1], at[2]], colours[color] ?? color);
      // Wood plank floor + genkan entry tile.
      put([w, 0.1, d], [0, 0, 0], '#c9a67c');
      put([2.2, 0.106, 1.3], [0, 0, d / 2 - 0.65], '#8e8a84');
      // Tatami rug in the living area.
      put([3.2, 0.112, 2.4], [-0.4, 0, -0.3], '#c6c997');
      put([3.32, 0.109, 2.52], [-0.4, 0, -0.3], '#526348');
      // Ceiling + cream walls.
      put([w, 0.12, d], [0, h, 0], '#f7f3eb');
      put([w, h, 0.16], [0, h / 2, -d / 2], '#f2ece0');
      put([w, h, 0.16], [0, h / 2, d / 2], '#ebe3d5');
      put([0.16, h, d], [-w / 2, h / 2, 0], '#eee7da');
      put([0.16, h, d], [w / 2, h / 2, 0], '#eee7da');
      // Front door inside genkan.
      put([1.15, 2.2, 0.12], [0, 1.1, d / 2 - 0.08], '#6e4e37');
      // Window with daylight glow on back wall.
      put([2.2, 1.35, 0.08], [-0.5, 1.75, -d / 2 + 0.1], '#d9eefc');
      // Bed on left-back corner.
      put([1.5, 0.45, 2.1], [-2.25, 0.28, -2.2], '#8c6548');
      put([1.42, 0.18, 1.98], [-2.25, 0.56, -2.2], '#f4eee6');
      put([1.44, 0.16, 1.3], [-2.25, 0.62, -1.86], '#e6a59d');
      put([0.65, 0.14, 0.35], [-2.25, 0.66, -2.92], '#ffffff');
      // Low chabudai table + two floor cushions.
      put([1.15, 0.08, 0.78], [-0.3, 0.38, -0.3], '#8f5f3c');
      for (const [lx, lz] of [[-0.48, -0.3], [0.48, -0.3], [-0.48, 0.3], [0.48, 0.3]]) {
        put([0.07, 0.35, 0.07], [-0.3 + lx, 0.18, -0.3 + lz], '#7a4f30');
      }
      put([0.48, 0.08, 0.48], [-0.3, 0.09, 0.48], '#467486');
      put([0.48, 0.08, 0.48], [-0.3, 0.09, -1.08], '#c96f53');
      // TV console + TV on right wall.
      put([0.55, 0.52, 1.65], [2.85, 0.31, -0.4], '#6d5039');
      put([0.08, 0.68, 1.18], [2.9, 0.92, -0.4], '#1e2126');
      // Kitchen counter + fridge on right-back corner.
      put([0.72, 0.88, 1.75], [2.75, 0.49, -2.45], '#e5e2db');
      put([0.68, 1.72, 0.68], [2.78, 0.91, -3.2], '#d4dae0');
      // Shoe cabinet near genkan.
      put([0.42, 0.95, 1.05], [-2.95, 0.52, 2.6], '#8f6747');

      addMarker(this.root, 0, 2.75, '#f59e0b');
      addMarker(this.root, -1.05 * flip, -2.0, '#38bdf8');

      active = {
        entrance,
        bounds: { minX: -w / 2 + 0.15, maxX: w / 2 - 0.15, minZ: -d / 2 + 0.15, maxZ: d / 2 - 0.15 },
        obstacles: [
          { minX: -3.1, maxX: -1.45, minZ: -3.35, maxZ: -1.1 }, // bed
          { minX: -0.92, maxX: 0.32, minZ: -0.72, maxZ: 0.12 }, // table
          { minX: 2.35, maxX: 3.25, minZ: -3.6, maxZ: 0.55 },   // kitchen + TV
          { minX: -3.25, maxX: -2.68, minZ: 2.0, maxZ: 3.2 },   // shoe rack
        ].map(box => flip > 0 ? box : { ...box, minX: -box.maxX, maxX: -box.minX }),
        spawn: { x: 0, z: 2.45 },
        facing: 0,
        spots: [
          { id: 'exit', label: 'Ra khỏi nhà', point: { x: 0, z: 2.85 }, radius: 1.35 },
          { id: 'rest', label: look ? 'Ngồi nghỉ một lát' : 'Nghỉ ngơi tại nhà', point: { x: -1.05 * flip, z: -2.0 }, radius: 1.45 },
        ],
      };
    } else {
      const w = 10.2, d = 9.0, h = 3.4;
      // Bright konbini tiled floor.
      solid.box([w, 0.1, d], [0, 0, 0], '#eaece9');
      // Branded entrance mat.
      solid.box([2.2, 0.11, 1.15], [0, 0, d / 2 - 0.72], entrance.accent);
      // Bright ceiling + walls with brand stripe.
      solid.box([w, 0.12, d], [0, h, 0], '#f5f7f6');
      solid.box([w, h, 0.16], [0, h / 2, -d / 2], '#f5f6f3');
      solid.box([w, 0.32, 0.18], [0, h - 0.42, -d / 2 + 0.02], entrance.accent);
      solid.box([w, 0.16, 0.18], [0, h - 0.68, -d / 2 + 0.02], entrance.secondary);
      solid.box([w, h, 0.16], [0, h / 2, d / 2], '#eef2f5');
      solid.box([0.16, h, d], [-w / 2, h / 2, 0], '#f3f4f0');
      solid.box([0.16, h, d], [w / 2, h / 2, 0], '#f3f4f0');
      // Sliding glass entry doors.
      solid.box([2.3, 2.35, 0.1], [0, 1.22, d / 2 - 0.08], '#b9dff0');
      // Checkout counter (レジ) on the left-front side + register + clerk figure.
      solid.box([3.2, 0.96, 0.82], [-2.9, 0.53, 1.55], '#e9ece8');
      solid.box([3.24, 0.12, 0.86], [-2.9, 1.02, 1.55], entrance.accent);
      solid.box([0.45, 0.34, 0.38], [-2.4, 1.22, 1.55], '#30343a');
      // Friendly clerk behind the register.
      solid.box([0.36, 0.56, 0.24], [-2.9, 1.24, 2.28], entrance.accent);
      solid.ball([0.22, 0.24, 0.22], [-2.9, 1.66, 2.28], '#ebc4a5');
      solid.ball([0.23, 0.16, 0.23], [-2.9, 1.74, 2.3], '#1e1c1e');
      // Back wall chilled drink coolers.
      for (let i = -3.4; i <= 3.4; i += 1.7) {
        solid.box([1.52, 2.15, 0.68], [i, 1.12, -d / 2 + 0.45], '#dbe7ee');
        solid.box([1.36, 0.24, 0.72], [i, 1.65, -d / 2 + 0.47], '#2e8bc0');
        solid.box([1.36, 0.24, 0.72], [i, 1.15, -d / 2 + 0.47], '#38a169');
        solid.box([1.36, 0.24, 0.72], [i, 0.65, -d / 2 + 0.47], '#d97706');
      }
      // Two center merchandise gondola aisles stocked with colorful goods.
      const productColors = ['#e05a47', '#2f9e44', '#f08c00', '#1c7ed6', '#e64980', '#f59f00'];
      for (const ax of [1.2, 3.35]) {
        solid.box([0.78, 1.52, 3.6], [ax, 0.81, -0.4], '#d7dbd8');
        for (let row = 0; row < 3; row++) {
          for (let col = 0; col < 5; col++) {
            const c = productColors[(row * 5 + col) % productColors.length];
            solid.box([0.84, 0.22, 0.5], [ax, 0.42 + row * 0.42, -1.7 + col * 0.68], c);
          }
        }
      }
      // Hot-food / bento showcase near checkout.
      solid.box([1.15, 1.25, 0.72], [-3.8, 0.67, -1.4], '#e8d8b5');
      solid.box([1.05, 0.35, 0.76], [-3.8, 1.05, -1.4], '#d97706');

      addMarker(this.root, 0, 3.45, '#f59e0b');
      addMarker(this.root, -2.55, 0.55, '#22c55e');

      active = {
        entrance,
        bounds: { minX: -w / 2 + 0.18, maxX: w / 2 - 0.18, minZ: -d / 2 + 0.18, maxZ: d / 2 - 0.18 },
        obstacles: [
          { minX: -4.55, maxX: -1.25, minZ: 1.1, maxZ: 2.65 },  // checkout counter + clerk
          { minX: -4.45, maxX: -3.15, minZ: -1.8, maxZ: -1.0 }, // bento showcase
          { minX: 0.76, maxX: 1.64, minZ: -2.25, maxZ: 1.45 },  // aisle 1
          { minX: 2.91, maxX: 3.79, minZ: -2.25, maxZ: 1.45 },   // aisle 2
          { minX: -4.8, maxX: 4.8, minZ: -4.45, maxZ: -3.65 },  // drink coolers
        ],
        spawn: { x: 0, z: 3.05 },
        facing: 0,
        spots: [
          { id: 'exit', label: 'Ra ngoài phố', point: { x: 0, z: 3.55 }, radius: 1.35 },
          { id: 'shop', label: `Mua sắm tại ${entrance.name}`, point: { x: -2.55, z: 0.55 }, radius: 1.75 },
        ],
      };
    }

    const mesh = new THREE.Mesh(solid.build(), interiorMaterial);
    mesh.receiveShadow = true;
    mesh.name = 'interior-mesh';
    this.root.add(mesh);
    this.root.visible = true;
    this.active = active;
    return active;
  }

  leave() {
    this.root.visible = false;
    this.active = null;
    this.clearMesh();
  }

  private clearMesh() {
    for (const child of [...this.root.children]) {
      if (child === this.light) continue;
      this.root.remove(child);
      if (child instanceof THREE.Mesh) child.geometry.dispose();
    }
  }
}
