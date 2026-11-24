import * as THREE from 'three';
import { shops } from './shops';
import { Solid } from './solid';
import type { StreetClearance } from './streetClearance';
import { photo, Surface } from './surfaces';

export const SHOP_PANEL_OFFSET = 0.018;

/** Each shop shares the same ground-floor wall as its collision footprint. Both districts share one atlas. */
export function addShopFronts(scene: THREE.Scene, clearance: StreetClearance) {
  const fronts = shops.filter(shop => shop.front);
  const columns = 8, rows = Math.ceil(fronts.length / columns);
  const panels = new Surface(), trim = new Solid();
  fronts.forEach((shop, index) => {
    const [x, z, degrees, width, height] = shop.front!;
    const yaw = degrees * Math.PI / 180;
    const nx = Math.sin(yaw), nz = Math.cos(yaw);
    const at = (along: number, y: number, out: number): [number, number, number] =>
      [x + nz * along + nx * out, y, z - nx * along + nz * out];
    // Half-texel insets avoid sampling the adjoining storefront at the edge of a panel.
    const u = (t: number) => (index % columns + t) / columns;
    const v = (t: number) => 1 - (Math.floor(index / columns) + t) / rows;
    const half = width / 2;
    panels.quad(at(-half, 0.07, SHOP_PANEL_OFFSET), at(half, 0.07, SHOP_PANEL_OFFSET),
      at(half, height, SHOP_PANEL_OFFSET), at(-half, height, SHOP_PANEL_OFFSET),
      new THREE.Color(0xffffff), [[u(.002), v(.998)], [u(.998), v(.998)], [u(.998), v(.002)], [u(.002), v(.002)]]);
    const inPlan = (along: number, out: number) => ({ x: x + nz * along + nx * out, z: z - nx * along + nz * out });
    const leavesRoom = (half: number, depth: number) =>
      !clearance.overlaps([inPlan(-half, 0), inPlan(half, 0), inPlan(half, depth), inPlan(-half, depth)]);
    if (!leavesRoom(half + 0.03, 0.26)) return;
    const molding = shop.kind === 'bar' ? '#3b393a' : '#756e62';
    trim.box([width + 0.06, .1, .32], at(0, height, .1), molding, [0, yaw, 0]);
    trim.box([width, .09, .27], at(0, height * .75, .11), molding, [0, yaw, 0]);
    for (const side of [-1, 1]) {
      trim.box([.08, height, .14], at(side * (half - .04), height / 2, .07), molding, [0, yaw, 0]);
    }
    if (['izakaya', 'oden', 'yakitori', 'takoyaki'].includes(shop.kind) && leavesRoom(half, 0.38)) {
      const end = half - .26;
      trim.rod(at(end, 2.55, .23), at(end, 2.35, .23), .018, '#49413c');
      trim.ball([.29, .43, .29], at(end, 2.17, .23), '#be563b');
      trim.box([.17, .05, .17], at(end, 1.96, .23), '#493329', [0, yaw, 0]);
    } else if (['cafe', 'bakery', 'burger'].includes(shop.kind) && leavesRoom(half, 0.49)) {
      trim.box([width, .14, .52], at(0, height * .73, .23), shop.board!, [0, yaw, 0]);
    }
  });
  panels.addTo(scene, new THREE.MeshLambertMaterial({ map: photo('shopfronts') }));
  scene.add(new THREE.Mesh(trim.build(), new THREE.MeshLambertMaterial({ vertexColors: true })));
}
