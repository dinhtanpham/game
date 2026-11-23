import * as THREE from 'three';
import type { Point } from '../engine/worldCoords';

export function seededRandom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
}

function texture(width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d')!);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 2;
  return map;
}

/** A photographic texture from `public/textures`. */
export function photo(name: string) {
  const map = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}textures/${name}.jpg`);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

let cachedLeaf: THREE.CanvasTexture | null = null;

/** A mottled leaf cluster drawn once, then shared by the crossed cards on every tree and hedge. */
export function leafTexture() {
  if (cachedLeaf) return cachedLeaf;
  const random = seededRandom(10441);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  for (let i = 0; i < 3900; i++) {
    const x = random() * 2 - 1, y = random() * 2 - 1;
    if (x * x + y * y > 0.69 + Math.sin(Math.atan2(y, x) * 9) * 0.15 + random() * 0.13) continue;
    const lightness = 17 + random() * 24 - y * 6;
    ctx.fillStyle = `hsl(${78 + random() * 38} ${38 + random() * 32}% ${lightness}%)`;
    ctx.beginPath();
    ctx.ellipse(96 + x * 93, 96 + y * 92, 1.1 + random() * 3.4, 0.8 + random() * 1.75, random() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  cachedLeaf = new THREE.CanvasTexture(canvas);
  cachedLeaf.colorSpace = THREE.SRGBColorSpace;
  return cachedLeaf;
}

type Vertex = [number, number, number];
type UV = [number, number];

/** Batches static triangles by material to keep draw calls independent of building count. */
export class Surface {
  private vertices: number[] = [];
  private colors: number[] = [];
  private uvs: number[] = [];

  triangle(a: Vertex, b: Vertex, c: Vertex, color: THREE.Color, uv?: [UV, UV, UV]) {
    this.vertices.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) this.colors.push(color.r, color.g, color.b);
    if (uv) this.uvs.push(...uv[0], ...uv[1], ...uv[2]);
    else for (const [x, , z] of [a, b, c]) this.uvs.push(x / 4, z / 4);
  }

  quad(a: Vertex, b: Vertex, c: Vertex, d: Vertex, color: THREE.Color, uv?: [UV, UV, UV, UV]) {
    this.triangle(a, b, c, color, uv && [uv[0], uv[1], uv[2]]);
    this.triangle(a, c, d, color, uv && [uv[0], uv[2], uv[3]]);
  }

  polygon(rings: Point[][], y: number, color: THREE.Color) {
    const [outline, ...holes] = rings.map(ring => ring.map(p => new THREE.Vector2(p.x, -p.z)));
    const triangles = THREE.ShapeUtils.triangulateShape(outline, holes);
    const points = [outline, ...holes].flat();
    const vertex = (i: number): Vertex => [points[i].x, y, -points[i].y];
    for (const [a, b, c] of triangles) this.triangle(vertex(a), vertex(b), vertex(c), color);
  }

  strip(a: Point, b: Point, width: number, y: number, color: THREE.Color) {
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    if (length < 0.001) return;
    const nx = (b.z - a.z) / length * width / 2;
    const nz = (a.x - b.x) / length * width / 2;
    this.quad([a.x + nx, y, a.z + nz], [a.x - nx, y, a.z - nz],
      [b.x - nx, y, b.z - nz], [b.x + nx, y, b.z + nz], color);
  }

  disc(point: Point, radius: number, y: number, color: THREE.Color, sides = 10) {
    for (let i = 0; i < sides; i++) {
      const a = i * 2 * Math.PI / sides;
      const b = (i + 1) * 2 * Math.PI / sides;
      this.triangle([point.x, y, point.z],
        [point.x + Math.cos(b) * radius, y, point.z + Math.sin(b) * radius],
        [point.x + Math.cos(a) * radius, y, point.z + Math.sin(a) * radius], color);
    }
  }

  addTo(parent: THREE.Object3D, material: THREE.Material, castsShadow = false, tileSize = 0) {
    if (!this.vertices.length) return;
    if (tileSize) {
      const tiles = new Map<string, Surface>();
      for (let i = 0; i < this.vertices.length; i += 9) {
        const x = (this.vertices[i] + this.vertices[i + 3] + this.vertices[i + 6]) / 3;
        const z = (this.vertices[i + 2] + this.vertices[i + 5] + this.vertices[i + 8]) / 3;
        const key = `${Math.floor(x / tileSize)},${Math.floor(z / tileSize)}`;
        let tile = tiles.get(key);
        if (!tile) { tile = new Surface(); tiles.set(key, tile); }
        tile.vertices.push(...this.vertices.slice(i, i + 9));
        tile.colors.push(...this.colors.slice(i, i + 9));
        tile.uvs.push(...this.uvs.slice(i * 2 / 3, i * 2 / 3 + 6));
      }
      for (const tile of tiles.values()) tile.addTo(parent, material, castsShadow);
      return;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.vertices, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = castsShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
  }
}
