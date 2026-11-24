import * as THREE from 'three';
import { SHOP_CATALOG, type ActiveInterior, type BuildingEntrance } from './interiors';
import { Solid } from './solid';

// A standard Japanese convenience store: glass front with the magazine rack along the window, the
// register counter on the side wall beside the door, chilled meals on the far wall, drink coolers
// across the back and low island shelves in between.
const W = 12, D = 9.6, H = 3;
const HALF_W = W / 2, HALF_D = D / 2;
const DOOR_X = -2.3;

type Shape = 'bag' | 'box' | 'cup' | 'bottle' | 'can' | 'triangle' | 'tray' | 'cover' | 'pack' | 'blob';
type Goods = { rows: number; width: number; backdrop: string; shapes: Shape[][]; colours: string[] };
const priceOf = (id: string) => '¥' + SHOP_CATALOG.konbini.find(item => item.id === id)!.price;
const BRIGHT = ['#e03131', '#f08c00', '#ffd43b', '#2f9e44', '#1c7ed6', '#e64980', '#7048e8', '#f76707'];
const GOODS = {
  snack: { rows: 4, width: 34, backdrop: '#cfd3cf', shapes: [['bag'], ['bag', 'box']], colours: BRIGHT },
  sweets: { rows: 4, width: 26, backdrop: '#cfd3cf', shapes: [['box', 'bag'], ['box'], ['cup', 'box']], colours: ['#7a4a2b', '#e64980', '#f8f0e3', '#c92a2a', '#ffd43b', '#5c3d2e', '#74c0fc'] },
  noodle: { rows: 4, width: 32, backdrop: '#cfd3cf', shapes: [['cup'], ['cup'], ['bag', 'cup']], colours: ['#e03131', '#f8f9fa', '#ffd43b', '#f76707', '#2f9e44', '#212529'] },
  daily: { rows: 4, width: 24, backdrop: '#cfd3cf', shapes: [['box', 'bottle'], ['bottle', 'box'], ['box']], colours: ['#a5d8ff', '#f8f9fa', '#fcc2d7', '#b2f2bb', '#d0bfff', '#ffe066', '#4dabf7'] },
  drink: { rows: 5, width: 18, backdrop: '#1d2a33', shapes: [['bottle'], ['bottle'], ['bottle', 'can'], ['can'], ['bottle']], colours: ['#2f9e44', '#f8f9fa', '#e8590c', '#1c7ed6', '#c92a2a', '#5c940d', '#fab005', '#3b2a20', '#74c0fc'] },
  meal: { rows: 5, width: 36, backdrop: '#d5dde2', shapes: [['triangle'], ['triangle'], ['box', 'triangle'], ['tray'], ['tray']], colours: ['#e03131', '#2f9e44', '#f08c00', '#1c7ed6', '#e64980', '#ffd43b'] },
  magazine: { rows: 3, width: 46, backdrop: '#c5c9c6', shapes: [['cover']], colours: ['#e03131', '#f8f9fa', '#1c7ed6', '#ffd43b', '#e64980', '#212529', '#2f9e44', '#f76707'] },
  tobacco: { rows: 6, width: 14, backdrop: '#e9ecef', shapes: [['pack']], colours: ['#f8f9fa', '#1c4587', '#c92a2a', '#2b2b2b', '#b08d2e', '#2f9e44', '#dee2e6', '#5f3dc4'] },
  fried: { rows: 2, width: 40, backdrop: '#f5c542', shapes: [['blob']], colours: ['#a8641f', '#c27a2c', '#8f5318', '#b86b25'] },
  buns: { rows: 2, width: 44, backdrop: '#dfe6ea', shapes: [['blob']], colours: ['#fdfdfb', '#f6efe2', '#fdfdfb', '#f3d9b1'] },
} satisfies Record<string, Goods>;
type GoodsName = keyof typeof GOODS;

function seeded(seed: number) {
  let state = seed % 2147483647 || 1;
  return () => (state = state * 16807 % 2147483647) / 2147483647;
}

function drawItem(ctx: CanvasRenderingContext2D, shape: Shape, x: number, y: number, w: number, h: number, colour: string, accent: string) {
  const round = (px: number, py: number, pw: number, ph: number, radius: number) => {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(px, py, pw, ph, radius); else ctx.rect(px, py, pw, ph);
    ctx.fill();
  };
  ctx.fillStyle = colour;
  if (shape === 'bottle') {
    round(x + w * 0.1, y + h * 0.12, w * 0.8, h * 0.88, w * 0.22);
    ctx.fillRect(x + w * 0.33, y + h * 0.04, w * 0.34, h * 0.12);
    ctx.fillStyle = '#f8f9fa';
    ctx.fillRect(x + w * 0.3, y, w * 0.4, h * 0.06);
    ctx.fillStyle = accent;
    ctx.fillRect(x + w * 0.1, y + h * 0.44, w * 0.8, h * 0.3);
  } else if (shape === 'can') {
    round(x + w * 0.08, y + h * 0.3, w * 0.84, h * 0.7, 2);
    ctx.fillStyle = accent;
    ctx.fillRect(x + w * 0.08, y + h * 0.5, w * 0.84, h * 0.22);
    ctx.fillStyle = '#ced4da';
    ctx.fillRect(x + w * 0.14, y + h * 0.28, w * 0.72, h * 0.04);
  } else if (shape === 'cup') {
    ctx.beginPath();
    ctx.moveTo(x + w * 0.04, y + h * 0.26);
    ctx.lineTo(x + w * 0.96, y + h * 0.26);
    ctx.lineTo(x + w * 0.82, y + h);
    ctx.lineTo(x + w * 0.18, y + h);
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.fillRect(x, y + h * 0.16, w, h * 0.13);
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h * 0.64, w * 0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (shape === 'triangle') {
    ctx.fillStyle = '#fafaf7';
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y + h * 0.08);
    ctx.lineTo(x + w * 0.96, y + h);
    ctx.lineTo(x + w * 0.04, y + h);
    ctx.fill();
    ctx.fillStyle = '#20281f';
    ctx.fillRect(x + w * 0.3, y + h * 0.62, w * 0.4, h * 0.38);
    ctx.fillStyle = colour;
    ctx.fillRect(x + w * 0.36, y + h * 0.4, w * 0.28, h * 0.2);
  } else if (shape === 'tray') {
    ctx.fillStyle = '#26282b';
    round(x, y + h * 0.3, w, h * 0.7, 3);
    ctx.fillStyle = '#fbfbf8';
    ctx.fillRect(x + w * 0.06, y + h * 0.4, w * 0.42, h * 0.5);
    ctx.fillStyle = colour;
    ctx.fillRect(x + w * 0.54, y + h * 0.4, w * 0.4, h * 0.24);
    ctx.fillStyle = accent;
    ctx.fillRect(x + w * 0.54, y + h * 0.68, w * 0.4, h * 0.22);
    ctx.fillStyle = '#ffe066';
    ctx.fillRect(x + w * 0.1, y + h * 0.3, w * 0.34, h * 0.14);
  } else if (shape === 'cover') {
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = accent;
    ctx.fillRect(x + w * 0.06, y + h * 0.05, w * 0.88, h * 0.2);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(x + w * 0.2, y + h * 0.32, w * 0.6, h * 0.42);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    for (let line = 0; line < 2; line++) ctx.fillRect(x + w * 0.1, y + h * (0.8 + line * 0.08), w * 0.7, h * 0.03);
  } else if (shape === 'pack') {
    ctx.fillRect(x, y + h * 0.1, w, h * 0.9);
    ctx.fillStyle = accent;
    ctx.fillRect(x + w * 0.15, y + h * 0.24, w * 0.7, h * 0.3);
  } else if (shape === 'blob') {
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h * 0.62, w * 0.46, h * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.ellipse(x + w * 0.4, y + h * 0.5, w * 0.2, h * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    if (shape === 'bag') round(x, y, w, h, 4); else ctx.fillRect(x, y + h * 0.12, w, h * 0.88);
    ctx.fillStyle = accent;
    if (shape === 'bag') {
      ctx.beginPath();
      ctx.ellipse(x + w / 2, y + h * 0.56, w * 0.32, h * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(x, y, w, h * 0.07);
    } else {
      ctx.fillRect(x, y + h * 0.2, w, h * 0.26);
    }
  }
}

const materials = new Map<string, THREE.Material>();
function painted(key: string, width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  let material = materials.get(key);
  if (!material) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    paint(canvas.getContext('2d')!);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    material = new THREE.MeshBasicMaterial({ map });
    materials.set(key, material);
  }
  return material;
}

/** A stocked shelf front: rows of repeated facings standing on shelf edges with price tags. */
function shelfMaterial(name: GoodsName, variant = 0) {
  return painted('shelf-' + name + variant, 512, 256, ctx => {
    const { rows, width, backdrop, shapes, colours } = GOODS[name] as Goods;
    const random = seeded(name.length * 7919 + name.charCodeAt(0) * 31 + variant * 104729);
    const pick = <T>(list: T[]) => list[Math.floor(random() * list.length)];
    ctx.fillStyle = backdrop;
    ctx.fillRect(0, 0, 512, 256);
    const rowHeight = 256 / rows;
    for (let row = 0; row < rows; row++) {
      const base = (row + 1) * rowHeight - 7;
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.fillRect(0, row * rowHeight, 512, 5);
      ctx.fillStyle = '#f6f7f4';
      ctx.fillRect(0, base, 512, 7);
      const options = shapes[row % shapes.length];
      for (let x = 3; x < 506;) {
        const shape = pick(options), colour = pick(colours);
        let accent = pick(colours);
        if (accent === colour) accent = '#f8f9fa';
        const itemWidth = width * (0.82 + random() * 0.36);
        const itemHeight = (rowHeight - 15) * (shape === 'tray' ? 0.62 : 0.74 + random() * 0.24);
        ctx.fillStyle = random() < 0.2 ? '#ffd43b' : '#ffffff';
        ctx.fillRect(x + 2, base + 1, Math.min(14, itemWidth - 4), 5);
        for (let facing = 1 + Math.floor(random() * 3); facing > 0 && x + itemWidth < 510; facing--) {
          drawItem(ctx, shape, x, base - itemHeight, itemWidth, itemHeight, colour, accent);
          x += itemWidth + 2;
        }
        x += 2;
      }
    }
  });
}

function signMaterial(text: string, background: string, ink: string, note = '') {
  return painted('sign-' + text + background + note, 256, 96, ctx => {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, 256, 96);
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 ' + (note ? 40 : 50) + 'px system-ui, sans-serif';
    ctx.fillText(text, 128, note ? 36 : 50, 236);
    if (note) {
      ctx.font = '700 24px system-ui, sans-serif';
      ctx.fillText(note, 128, 74, 236);
    }
  });
}

/** The street seen through the shop window: sky, the houses opposite and the road. */
function windowMaterial() {
  return painted('window', 512, 128, ctx => {
    const sky = ctx.createLinearGradient(0, 0, 0, 128);
    sky.addColorStop(0, '#9fd0f2');
    sky.addColorStop(0.55, '#e4f2fb');
    sky.addColorStop(0.56, '#8d9299');
    sky.addColorStop(1, '#6f747b');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 512, 128);
    const random = seeded(4242);
    for (let x = -10; x < 512;) {
      const width = 40 + random() * 60, height = 26 + random() * 34;
      ctx.fillStyle = ['#d9d2c5', '#c7ccd1', '#e6dfd3', '#b9b2a6', '#cfd6cf'][Math.floor(random() * 5)];
      ctx.fillRect(x, 72 - height, width, height);
      ctx.fillStyle = 'rgba(60,80,100,0.45)';
      for (let pane = 8; pane < width - 12; pane += 18) ctx.fillRect(x + pane, 72 - height + 8, 10, 9);
      x += width + random() * 10;
    }
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let x = 10; x < 512; x += 60) ctx.fillRect(x, 100, 30, 3);
  });
}

const facing = { front: 0, back: Math.PI, right: Math.PI / 2, left: -Math.PI / 2 };

export function buildKonbini(entrance: BuildingEntrance, root: THREE.Group, material: THREE.Material): ActiveInterior {
  const { accent, secondary } = entrance;
  const solid = new Solid(), glow = new Solid();
  const textured = typeof document !== 'undefined';
  /** A flat painted face at 'at', turned to look along 'turn'. */
  const panel = (face: () => THREE.Material, size: [number, number], at: [number, number, number], turn: number) => {
    if (!textured) return;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(...size), face());
    mesh.position.set(...at);
    mesh.rotation.y = turn;
    root.add(mesh);
  };
  const sign = (text: string, size: [number, number], at: [number, number, number], turn: number, background = accent, ink = '#ffffff', note = '') =>
    panel(() => signMaterial(text, background, ink, note), size, at, turn);

  // Shell: pale tiles, white walls with the chain's stripe, glass front.
  solid.box([W, 0.1, D], [0, 0, 0], '#dcdfd9');
  for (let x = -HALF_W + 0.6; x < HALF_W; x += 1.2) solid.box([0.012, 0.004, D], [x, 0.051, 0], '#c2c6c0');
  for (let z = -HALF_D + 0.6; z < HALF_D; z += 1.2) solid.box([W, 0.004, 0.012], [0, 0.051, z], '#c2c6c0');
  solid.box([W, 0.1, D], [0, H, 0], '#f4f5f2');
  solid.box([W, H, 0.16], [0, H / 2, -HALF_D], '#f3f4f1');
  solid.box([0.16, H, D], [-HALF_W, H / 2, 0], '#f3f4f1');
  solid.box([0.16, H, D], [HALF_W, H / 2, 0], '#f3f4f1');
  for (const side of [-1, 1]) {
    solid.box([0.02, 0.2, D], [side * (HALF_W - 0.09), H - 0.3, 0], accent);
    solid.box([0.02, 0.07, D], [side * (HALF_W - 0.09), H - 0.47, 0], secondary);
  }
  solid.box([W, 0.2, 0.02], [0, H - 0.3, -HALF_D + 0.09], accent);
  solid.box([W, 0.07, 0.02], [0, H - 0.47, -HALF_D + 0.09], secondary);
  solid.box([W, 0.3, 0.14], [0, 0.15, HALF_D], '#c9cdcb');
  solid.box([W, 0.5, 0.14], [0, H - 0.25, HALF_D], '#f3f4f1');
  if (textured) panel(windowMaterial, [W, H - 0.8], [0, 0.3 + (H - 0.8) / 2, HALF_D - 0.02], facing.back);
  else solid.box([W, H - 0.8, 0.06], [0, 0.3 + (H - 0.8) / 2, HALF_D], '#b9dff0');
  for (let x = -HALF_W + 1.5; x < HALF_W; x += 1.5) solid.box([0.05, H - 0.8, 0.06], [x, 0.3 + (H - 0.8) / 2, HALF_D - 0.05], '#8b9196');
  // Sliding doors with the entrance mat inside.
  for (const x of [-1, 0, 1]) solid.box([0.07, 2.3, 0.08], [DOOR_X + x, 1.15, HALF_D - 0.07], '#5d6368');
  solid.box([2.07, 0.12, 0.1], [DOOR_X, 2.36, HALF_D - 0.07], '#5d6368');
  solid.box([1.8, 0.014, 1.0], [DOOR_X, 0.057, HALF_D - 0.7], accent);
  solid.box([1.5, 0.016, 0.7], [DOOR_X, 0.057, HALF_D - 0.7], '#3d4246');
  for (const x of [-0.5, 0.5]) solid.box([0.3, 0.08, 0.012], [DOOR_X + x, 1.25, HALF_D - 0.1], accent);

  // Ceiling strip lights.
  for (let x = -4.5; x <= 4.5; x += 2.25) {
    glow.box([0.16, 0.03, D - 1.4], [x, H - 0.065, 0], '#ffffff');
    solid.box([0.26, 0.02, D - 1.3], [x, H - 0.045, 0], '#d9dcda');
  }

  // Register counter along the left wall, staff side behind it.
  const counterX = -4.5, counterZ = -0.1, counterLength = 5;
  solid.box([0.8, 0.95, counterLength], [counterX, 0.475, counterZ], '#eceeea');
  solid.box([0.88, 0.04, counterLength + 0.06], [counterX, 0.97, counterZ], '#cfd3cf');
  solid.box([0.02, 0.18, counterLength], [counterX + 0.41, 0.76, counterZ], accent);
  solid.box([0.02, 0.07, counterLength], [counterX + 0.41, 0.61, counterZ], secondary);
  for (const z of [1.1, -0.5]) {
    solid.box([0.36, 0.1, 0.42], [counterX - 0.05, 1.04, z], '#33373c');
    solid.box([0.05, 0.3, 0.36], [counterX - 0.16, 1.26, z], '#22262b', [0, 0, 0.25]);
    glow.box([0.012, 0.22, 0.28], [counterX - 0.125, 1.265, z], '#9fd8ff', [0, 0, 0.25]);
    solid.box([0.04, 0.2, 0.26], [counterX + 0.3, 1.1, z], '#2b3036', [0, 0, -0.3]);
    solid.box([0.24, 0.02, 0.2], [counterX + 0.22, 1.0, z + 0.42], '#4dabf7');
    solid.box([0.1, 0.12, 0.12], [counterX + 0.2, 1.05, z - 0.36], '#fafafa');
  }
  // Hot snack case, steamed buns and oden beside the registers.
  solid.box([0.62, 0.6, 0.9], [counterX, 1.29, 2.0], '#c5c9cd');
  glow.box([0.64, 0.07, 0.92], [counterX, 1.62, 2.0], '#ffb020');
  panel(() => shelfMaterial('fried'), [0.84, 0.5], [counterX + 0.315, 1.29, 2.0], facing.right);
  sign('HOT SNACK', [0.84, 0.2], [counterX + 0.33, 1.76, 2.0], facing.right, '#d9480f');
  solid.box([0.5, 0.56, 0.52], [counterX, 1.27, -1.5], '#dfe3e6');
  panel(() => shelfMaterial('buns'), [0.46, 0.46], [counterX + 0.255, 1.27, -1.5], facing.right);
  solid.box([0.6, 0.16, 0.56], [counterX, 1.07, -2.2], '#b4b9bd');
  solid.box([0.5, 0.02, 0.46], [counterX, 1.155, -2.2], '#8a5a2b');
  for (const [x, z] of [[-0.12, -0.1], [0.1, 0.08], [0, -0.02], [0.14, -0.14]]) solid.ball([0.1, 0.05, 0.1], [counterX + x, 1.17, -2.2 + z], '#f1e3c6');
  // Self-serve coffee by the door.
  solid.box([0.8, 0.95, 0.9], [counterX, 0.475, 3.1], '#e3e6e2');
  solid.box([0.46, 0.66, 0.52], [counterX - 0.05, 1.28, 3.1], '#25282c');
  glow.box([0.012, 0.16, 0.3], [counterX + 0.185, 1.45, 3.1], '#ffe8a3');
  solid.box([0.14, 0.2, 0.2], [counterX + 0.2, 1.06, 3.1], '#101214');
  for (const z of [2.78, 3.42]) solid.rod([counterX + 0.2, 0.95, z], [counterX + 0.2, 1.2, z], 0.045, '#fafafa', 10);
  sign('COFFEE', [0.8, 0.26], [counterX + 0.41, 0.62, 3.1], facing.right, '#3b2a20', '#ffe8a3', priceOf('coffee'));
  // Back shelf with the cigarette wall, microwave and menu boards.
  solid.box([0.4, 1.0, 4.6], [-HALF_W + 0.28, 0.5, counterZ], '#e6e8e4');
  solid.box([0.3, 1.1, 3.2], [-HALF_W + 0.23, 1.75, 0.3], '#d9dcd9');
  panel(() => shelfMaterial('tobacco'), [3.2, 1.06], [-HALF_W + 0.385, 1.75, 0.3], facing.right);
  solid.box([0.38, 0.3, 0.52], [-HALF_W + 0.3, 1.16, -2.0], '#2c2f33');
  glow.box([0.012, 0.18, 0.3], [-HALF_W + 0.495, 1.16, -2.06], '#3a4a55');
  sign('TOBACCO', [1.4, 0.24], [-HALF_W + 0.1, 2.48, 0.3], facing.right, '#343a40');
  sign('FRIED CHICKEN', [1.2, 0.34], [-HALF_W + 0.1, 2.4, 2.2], facing.right, '#fff3bf', '#c92a2a', priceOf('famichiki'));
  sign('NIKUMAN', [1.2, 0.34], [-HALF_W + 0.1, 2.4, -1.7], facing.right, '#fff3bf', '#c92a2a', '¥160');
  // Clerk at the first register.
  const clerkX = -HALF_W + 0.85, clerkZ = 1.1;
  solid.box([0.22, 0.8, 0.34], [clerkX, 0.45, clerkZ], '#2b2f36');
  solid.box([0.26, 0.56, 0.42], [clerkX, 1.12, clerkZ], accent);
  solid.box([0.27, 0.1, 0.43], [clerkX, 1.2, clerkZ], secondary);
  for (const side of [-1, 1]) solid.box([0.1, 0.5, 0.1], [clerkX + 0.08, 1.1, clerkZ + side * 0.26], '#ebc4a5', [0, 0, 0.5]);
  solid.ball([0.22, 0.25, 0.21], [clerkX, 1.56, clerkZ], '#ebc4a5');
  solid.ball([0.24, 0.2, 0.24], [clerkX - 0.03, 1.63, clerkZ], '#1c1a1b');

  // Magazine rack along the window, baskets by the door, ATM and copier in the front corner.
  solid.box([4, 1.3, 0.45], [2.2, 0.65, HALF_D - 0.42], '#d5d8d4');
  for (const half of [0, 1]) panel(() => shelfMaterial('magazine', half), [2, 1.2], [1.2 + half * 2, 0.68, HALF_D - 0.655], facing.back);
  for (let i = 0; i < 5; i++) solid.box([0.46, 0.09, 0.34], [-0.6, 0.12 + i * 0.1, HALF_D - 0.45], i % 2 ? '#495057' : accent);
  solid.box([0.62, 1.55, 0.6], [HALF_W - 0.5, 0.775, HALF_D - 0.5], '#e7e9ec');
  glow.box([0.4, 0.3, 0.012], [HALF_W - 0.5, 1.15, HALF_D - 0.805], '#2f6fd6');
  solid.box([0.44, 0.1, 0.1], [HALF_W - 0.5, 0.9, HALF_D - 0.84], '#b5bac0', [0.5, 0, 0]);
  sign('ATM', [0.6, 0.22], [HALF_W - 0.5, 1.42, HALF_D - 0.805], facing.back, '#1c4587');
  solid.box([0.66, 1.0, 0.62], [HALF_W - 0.48, 0.5, 3.2], '#eef0f2');
  solid.box([0.62, 0.07, 0.58], [HALF_W - 0.48, 1.04, 3.2], '#3a3f45');
  glow.box([0.012, 0.16, 0.24], [HALF_W - 0.815, 0.86, 3.2], '#74c0fc');
  sign('COPY · PRINT', [0.62, 0.2], [HALF_W - 0.1, 1.5, 3.2], facing.left, '#f8f9fa', '#1c4587');

  // Open chilled cases on the right wall: onigiri, sandwiches and bento.
  const caseFrom = -3.9, caseTo = 2.3, caseX = HALF_W - 0.45;
  solid.box([0.75, 2.05, caseTo - caseFrom], [caseX, 1.025, (caseFrom + caseTo) / 2], '#e9ecee');
  solid.box([0.8, 0.22, caseTo - caseFrom], [caseX - 0.03, 0.11, (caseFrom + caseTo) / 2], '#3f454b');
  glow.box([0.2, 0.03, caseTo - caseFrom - 0.1], [caseX - 0.3, 1.99, (caseFrom + caseTo) / 2], '#ffffff');
  for (let i = 0; i < 3; i++) {
    const length = (caseTo - caseFrom) / 3, z = caseFrom + length * (i + 0.5);
    panel(() => shelfMaterial('meal', i % 2), [length, 1.68], [caseX - 0.38, 1.1, z], facing.left);
    sign(['BENTO', 'ONIGIRI', 'SANDWICH · SALAD'][i], [length - 0.3, 0.22], [HALF_W - 0.1, 2.3, z], facing.left, '#fff9db', '#d9480f');
  }

  // Reach-in drink coolers across the back wall, staff door in the corner.
  const coolerFrom = -3.6, coolerTo = 5.2, doors = 8, doorWidth = (coolerTo - coolerFrom) / doors;
  solid.box([coolerTo - coolerFrom, 2.25, 0.7], [(coolerFrom + coolerTo) / 2, 1.125, -HALF_D + 0.43], '#cfd6db');
  for (let i = 0; i <= doors; i++) {
    const x = coolerFrom + i * doorWidth;
    solid.box([0.06, 2.0, 0.05], [x, 1.1, -HALF_D + 0.79], '#70777d');
    if (i < doors) {
      panel(() => shelfMaterial('drink', i % 3), [doorWidth - 0.06, 1.96], [x + doorWidth / 2, 1.1, -HALF_D + 0.785], facing.front);
      solid.box([0.03, 0.4, 0.04], [x + (i % 2 ? 0.12 : doorWidth - 0.12), 1.1, -HALF_D + 0.82], '#e9ecef');
    }
  }
  solid.box([coolerTo - coolerFrom, 0.1, 0.06], [(coolerFrom + coolerTo) / 2, 2.13, -HALF_D + 0.8], '#70777d');
  sign('DRINKS', [2.2, 0.26], [0.8, 2.45, -HALF_D + 0.1], facing.front, '#1c7ed6');
  solid.box([0.95, 2.05, 0.06], [-4.75, 1.025, -HALF_D + 0.1], '#aab4bb');
  solid.box([0.05, 0.14, 0.05], [-4.42, 1.05, -HALF_D + 0.15], '#5d6368');
  sign('STAFF ONLY', [0.7, 0.2], [-4.75, 1.6, -HALF_D + 0.14], facing.front, '#f8f9fa', '#495057');

  // Island shelves, low enough to see across, with a different range on each half of each side.
  const islands: { x: number; from: number; to: number; left: GoodsName[]; right: GoodsName[]; end: GoodsName }[] = [
    { x: -1.6, from: -1.2, to: 2.4, left: ['sweets', 'snack'], right: ['snack', 'sweets'], end: 'sweets' },
    { x: 0.7, from: -2.4, to: 2.4, left: ['noodle', 'snack'], right: ['daily', 'noodle'], end: 'snack' },
    { x: 3.0, from: -2.4, to: 2.4, left: ['daily', 'sweets'], right: ['noodle', 'daily'], end: 'daily' },
  ];
  islands.forEach(({ x, from, to, left, right, end }, index) => {
    const length = to - from, middle = (from + to) / 2;
    solid.box([0.9, 1.35, length], [x, 0.675, middle], '#dadeda');
    solid.box([0.96, 0.12, length + 0.06], [x, 0.06, middle], '#4a4f55');
    solid.box([0.94, 0.03, length + 0.04], [x, 1.365, middle], '#c9cdc9');
    // Overstock on the top shelf.
    for (let z = from + 0.2, n = index; z < to - 0.1; z += 0.34, n++) {
      for (const side of [-1, 1]) solid.box([0.3, 0.12 + (n * 7 + side) % 3 * 0.04, 0.26], [x + side * 0.22, 1.44 + (n * 7 + side) % 3 * 0.02, z], BRIGHT[(n * 3 + side + 8) % BRIGHT.length]);
    }
    for (const half of [0, 1]) {
      const z = from + length * (half + 0.5) / 2;
      panel(() => shelfMaterial(left[half], index), [length / 2, 1.2], [x - 0.455, 0.74, z], facing.left);
      panel(() => shelfMaterial(right[half], index + 1), [length / 2, 1.2], [x + 0.455, 0.74, z], facing.right);
    }
    panel(() => shelfMaterial(end, index + 2), [0.9, 1.2], [x, 0.74, to + 0.005], facing.front);
    panel(() => shelfMaterial(end, index + 3), [0.9, 1.2], [x, 0.74, from - 0.005], facing.back);
    if (!textured) solid.box([0.94, 0.9, length - 0.2], [x, 0.8, middle], BRIGHT[index]);
  });
  // Ice-cream chest behind the first island.
  solid.box([0.9, 0.82, 1.3], [-1.6, 0.41, -1.95], '#f1f3f5');
  solid.box([0.92, 0.1, 1.32], [-1.6, 0.74, -1.95], '#1c7ed6');
  solid.box([0.78, 0.02, 1.18], [-1.6, 0.8, -1.95], '#a9d3ef');
  BRIGHT.slice(0, 6).forEach((colour, i) => solid.box([0.3, 0.03, 0.3], [-1.6 + (i % 2 ? 0.2 : -0.2), 0.79, -2.35 + Math.floor(i / 2) * 0.4], colour));
  // Sale boards hung over the aisles, readable from the door and from the back.
  for (const [text, x, colour] of [['SALE', -0.45, '#e03131'], ['NEW', 1.85, '#f08c00'], ['POINT x2', 4.2, '#2f9e44']] as const) {
    solid.rod([x - 0.4, H - 0.05, 0.6], [x - 0.4, 2.62, 0.6], 0.006, '#adb5bd');
    solid.rod([x + 0.4, H - 0.05, 0.6], [x + 0.4, 2.62, 0.6], 0.006, '#adb5bd');
    sign(text, [0.9, 0.34], [x, 2.45, 0.605], facing.front, colour);
    sign(text, [0.9, 0.34], [x, 2.45, 0.595], facing.back, colour);
  }

  const body = new THREE.Mesh(solid.build(), material);
  body.receiveShadow = true;
  body.name = 'interior-mesh';
  root.add(body, new THREE.Mesh(glow.build(), glowMaterial));

  return {
    entrance,
    bounds: { minX: -HALF_W + 0.18, maxX: HALF_W - 0.18, minZ: -HALF_D + 0.18, maxZ: HALF_D - 0.18 },
    obstacles: [
      { minX: -HALF_W, maxX: counterX + 0.44, minZ: -2.7, maxZ: 3.6 },
      { minX: 0.2, maxX: 4.2, minZ: HALF_D - 0.68, maxZ: HALF_D },
      { minX: -0.85, maxX: -0.35, minZ: HALF_D - 0.65, maxZ: HALF_D },
      { minX: HALF_W - 0.85, maxX: HALF_W, minZ: caseFrom - 0.05, maxZ: HALF_D },
      { minX: coolerFrom - 0.05, maxX: HALF_W, minZ: -HALF_D, maxZ: -HALF_D + 0.82 },
      { minX: -2.05, maxX: -1.15, minZ: -2.62, maxZ: 2.4 },
      ...islands.slice(1).map(({ x, from, to }) => ({ minX: x - 0.47, maxX: x + 0.47, minZ: from, maxZ: to })),
    ],
    spawn: { x: DOOR_X, z: HALF_D - 1.1 },
    facing: 0,
    spots: [
      { id: 'exit', label: 'Ra ngoài phố', point: { x: DOOR_X, z: HALF_D - 0.7 }, radius: 0.95 },
      { id: 'shop', label: 'Mua sắm tại ' + entrance.name, point: { x: counterX + 1.05, z: 0.3 }, radius: 1.5 },
    ],
  };
}

const glowMaterial = new THREE.MeshBasicMaterial({ vertexColors: true });
