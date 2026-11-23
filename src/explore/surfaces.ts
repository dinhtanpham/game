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

export function grain(seed: number, base = 213, amount = 50) {
  return texture(128, 128, ctx => {
    const random = seededRandom(seed);
    const pixels = ctx.createImageData(128, 128);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const value = base + (random() - 0.5) * amount;
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = value;
      pixels.data[i + 3] = 255;
    }
    ctx.putImageData(pixels, 0, 0);
    for (let i = 0; i < 1100; i++) {
      ctx.fillStyle = i % 2 ? '#12161618' : '#fff2db27';
      ctx.fillRect(random() * 128, random() * 128, random() * 3 + 0.5, 0.8);
    }
  });
}

export function roofTiles() {
  return texture(96, 96, ctx => {
    const random = seededRandom(972);
    ctx.fillStyle = '#d0cfcc';
    ctx.fillRect(0, 0, 96, 96);
    for (let y = 0; y < 96; y += 12) {
      ctx.fillStyle = '#33343680';
      ctx.fillRect(0, y, 96, 2);
      for (let x = -12; x < 96; x += 12) {
        const offset = y % 24 ? 6 : 0;
        ctx.fillStyle = `rgba(39,45,54,${random() * 0.25})`;
        ctx.fillRect(x + offset, y + 2, 12, 10);
        ctx.fillStyle = '#303d482e';
        ctx.fillRect(x + offset + 3, y + 2, 2, 10);
      }
    }
  });
}

export function facadeTexture(variant: number) {
  return texture(128, 128, ctx => {
    const random = seededRandom(113 + variant);
    ctx.fillStyle = '#eae8e5';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 1000; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#5049400d' : '#ffffff35';
      ctx.fillRect(random() * 128, random() * 128, 2, 2);
    }
    if (variant === 3) {
      ctx.fillStyle = '#6f675d38';
      for (let y = 0; y < 128; y += 7) ctx.fillRect(0, y, 128, 1);
    }
    ctx.fillStyle = '#37383240';
    ctx.fillRect(0, 125, 128, 3);
    const x = variant % 2 ? 26 : 36;
    const y = variant === 1 ? 16 : 32;
    const width = 128 - 2 * x;
    const height = variant === 1 ? 95 : 67;
    ctx.fillStyle = '#41433d5e';
    ctx.fillRect(x - 5, y - 5, width + 10, height + 11);
    ctx.fillStyle = '#252927';
    ctx.fillRect(x, y, width, height);
    const glass = ctx.createLinearGradient(x, y, x + width, y + height);
    glass.addColorStop(0, '#7c8b90');
    glass.addColorStop(0.57, '#455a67');
    glass.addColorStop(1, '#2d383a');
    ctx.fillStyle = glass;
    ctx.fillRect(x + 3, y + 3, width - 6, height - 6);
    ctx.fillStyle = '#bed0d05c';
    ctx.fillRect(x + 5, y + 5, width * 0.32, height - 11);
    ctx.fillStyle = '#2b302e';
    ctx.fillRect(62, y, 4, height);
    if (variant === 2) ctx.fillRect(x, y + height * 0.45, width, 3);
    ctx.fillStyle = '#f1e9ddab';
    ctx.fillRect(x - 3, y + height, width + 6, 4);
  });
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
