import * as THREE from 'three';
import type { Face, Sign, StoreLayout } from './storeLayout';

const PIXELS = 128, FILL = 0.9, LETTER = 0.62;
const FONT = '"Noto Sans CJK JP", "Hiragino Sans", "Yu Gothic", Arial, sans-serif';
const TURN: Record<Face, number> = { '+z': 0, '+x': Math.PI / 2, '-z': Math.PI, '-x': -Math.PI / 2 };

function paint(sign: Sign): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(PIXELS * sign.width / sign.height);
  canvas.height = PIXELS;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = sign.background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = sign.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold ${PIXELS * LETTER}px ${FONT}`;
  const fit = Math.min(1, canvas.width * FILL / ctx.measureText(sign.text).width);
  ctx.font = `bold ${PIXELS * LETTER * fit}px ${FONT}`;
  ctx.fillText(sign.text, canvas.width / 2, canvas.height / 2);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** One lit plane per sign of the layout, its text shrunk to fit; null where there is no canvas to paint on. */
export function makeSigns(layout: StoreLayout): THREE.Group | null {
  if (typeof document === 'undefined') return null;
  const group = new THREE.Group();
  for (const sign of layout.signs) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(sign.width, sign.height), new THREE.MeshBasicMaterial({ map: paint(sign) }));
    mesh.position.set(sign.x, sign.y, sign.z);
    mesh.rotation.y = TURN[sign.face];
    group.add(mesh);
  }
  return group;
}

/** Frees the textures, materials and geometries of a group made by `makeSigns`. */
export function disposeSigns(group: THREE.Group): void {
  for (const child of group.children) {
    const { geometry, material } = child as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
    material.map?.dispose();
    material.dispose();
    geometry.dispose();
  }
}
