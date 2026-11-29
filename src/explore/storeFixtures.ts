import * as THREE from 'three';
import { Solid } from './solid';
import { fixtureDrawings, FLOOR, FRAME, GLASS, Stand, STEEL } from './storeFixtureKinds';
import { fixtureRect, type StoreLayout } from './storeLayout';

const WALL = 0.16, TILE = 0.9, PANE = 1.75, DOORWAY = 2.3, DOOR_HEAD = 2.1, WIDEST_DOOR = 2;

/** Floor, ceiling with its strip lights, the walls with the brand stripes and the glazed front with its sliding doors. */
function shell(solid: Solid, layout: StoreLayout) {
  const { width: w, depth: d, height: h, palette, door } = layout;
  const joint = `#${new THREE.Color(palette.floor).multiplyScalar(0.86).getHexString()}`;
  solid.box([w, 2 * FLOOR, d], [0, 0, 0], palette.floor);
  for (let i = 1; i < w / TILE; i++) solid.box([0.015, 0.002, d], [i * TILE - w / 2, FLOOR, 0], joint);
  for (let i = 1; i < d / TILE; i++) solid.box([w, 0.002, 0.015], [0, FLOOR, i * TILE - d / 2], joint);

  solid.box([w + 2 * WALL, 0.12, d + 2 * WALL], [0, h + 0.06, 0], palette.ceiling);
  const walls = layout.fixtures.filter(f => f.kind === 'wall').map(fixtureRect);
  const rows = Math.round(d / 2.75), perRow = Math.floor(w / 1.5);
  for (let row = 0; row < rows; row++) {
    for (let i = 0; i < perRow; i++) {
      const x = (i + 0.5) * w / perRow - w / 2, z = (row + 0.5) * d / rows - d / 2;
      if (walls.some(wall => x + 0.65 > wall.minX && x - 0.65 < wall.maxX && z + 0.11 > wall.minZ && z - 0.11 < wall.maxZ)) continue;
      solid.box([1.3, 0.04, 0.26], [x, h - 0.02, z], '#aab1b6');
      solid.box([1.2, 0.05, 0.14], [x, h - 0.065, z], '#ffffff');
    }
  }

  solid.box([w + 2 * WALL, h, WALL], [0, h / 2, -d / 2 - WALL / 2], palette.wall);
  for (const side of [-1, 1]) solid.box([WALL, h, d], [side * (w / 2 + WALL / 2), h / 2, 0], palette.wall);
  const bands: [tall: number, up: number, color: string][] = [[0.3, h - 0.55, palette.accent], [0.12, h - 0.72, palette.secondary]];
  if (palette.stripe) bands.push([0.1, h - 0.87, palette.stripe]);
  for (const [tall, up, color] of bands) {
    for (const side of [-1, 1]) {
      solid.box([w, tall, 0.02], [0, up + tall / 2, side * (d / 2 - 0.01)], color);
      solid.box([0.02, tall, d], [side * (w / 2 - 0.01), up + tall / 2, 0], color);
    }
  }

  const sill = 0.4, head = 2.5, leaf = head - 0.14, z = d / 2 + WALL / 2;
  solid.box([w + 2 * WALL, h - head, WALL], [0, (h + head) / 2, z], palette.wall);
  for (const side of [-1, 1]) {
    const near = door.x + side * DOORWAY / 2, far = side * w / 2, span = Math.abs(far - near);
    solid.box([span, sill, WALL], [(near + far) / 2, sill / 2, z], palette.wall);
    solid.box([span, head - sill, 0.04], [(near + far) / 2, (sill + head) / 2, z], GLASS);
    for (let i = 1; i * PANE < span; i++) solid.box([0.06, head - sill, 0.1], [near + side * i * PANE, (sill + head) / 2, z], FRAME);
    solid.box([0.08, head, 0.12], [near, head / 2, z], FRAME);
    solid.box([DOORWAY / 2 - 0.02, leaf, 0.04], [door.x + side * DOORWAY / 4, leaf / 2, z], '#b9dff0');
  }
  solid.box([0.04, leaf, 0.06], [door.x, leaf / 2, z], FRAME);
  solid.box([DOORWAY, head - leaf, 0.12], [door.x, (head + leaf) / 2, z], FRAME);
  solid.box([DOORWAY - 0.1, 0.08, 0.05], [door.x, 1.05, z], palette.accent);
}

/** Frames the gap between two walls standing in line as a doorway, with the wall carried on above it. */
function doorways(solid: Solid, layout: StoreLayout) {
  const walls = layout.fixtures.filter(f => f.kind === 'wall');
  for (const a of walls) {
    for (const b of walls) {
      const alongZ = a.x === b.x && a.w === b.w, alongX = a.z === b.z && a.d === b.d;
      const before = fixtureRect(a), after = fixtureRect(b);
      const gap = alongZ ? after.minZ - before.maxZ : alongX ? after.minX - before.maxX : 0;
      if (gap <= 0 || gap > WIDEST_DOOR) continue;
      const s = new Stand(solid, alongZ
        ? { x: a.x, z: before.maxZ + gap / 2, w: a.w, d: gap, h: layout.height }
        : { x: before.maxX + gap / 2, z: a.z, w: gap, d: a.d, h: layout.height });
      s.box([gap, s.tall - DOOR_HEAD, s.deep], [0, DOOR_HEAD, 0], layout.palette.wall);
      s.box([gap, 0.07, s.deep + 0.05], [0, DOOR_HEAD - 0.07, 0], FRAME);
      for (const side of [-1, 1]) s.box([0.07, DOOR_HEAD, s.deep + 0.05], [side * (gap / 2 - 0.035), 0, 0], FRAME);
    }
  }
}

/** Hangs from the ceiling every sign that is neither on a wall nor on a fixture, on a board of its own colour. */
function hangSigns(solid: Solid, layout: StoreLayout) {
  for (const sign of layout.signs) {
    const onWall = Math.abs(sign.x) > layout.width / 2 - 0.1 || Math.abs(sign.z) > layout.depth / 2 - 0.1;
    const onFixture = layout.fixtures.some(f => {
      const rect = fixtureRect(f), base = f.y ?? 0;
      return sign.x > rect.minX - 0.1 && sign.x < rect.maxX + 0.1 && sign.z > rect.minZ - 0.1 && sign.z < rect.maxZ + 0.1 &&
        sign.y > base && sign.y < base + f.h;
    });
    if (onWall || onFixture) continue;
    const sideways = sign.face === '+x' || sign.face === '-x', top = sign.y + sign.height / 2;
    const s = new Stand(solid, {
      x: sign.x, z: sign.z, w: sideways ? 0.03 : sign.width, d: sideways ? sign.width : 0.03,
      h: sign.height, y: sign.y - sign.height / 2, face: sign.face,
    });
    s.box([s.across, s.tall, 0.02], [0, 0, -0.012], sign.background);
    for (const side of [-1, 1]) s.box([0.012, layout.height - top, 0.012], [side * (s.across / 2 - 0.1), s.tall, -0.012], STEEL);
  }
}

/** The whole room as one geometry: the shell, every fixture with its goods as coloured boxes, doorways and hung sign boards. */
export function buildRoom(layout: StoreLayout): THREE.BufferGeometry {
  const solid = new Solid();
  shell(solid, layout);
  layout.fixtures.forEach((f, i) => fixtureDrawings[f.kind](new Stand(solid, f), layout.palette, i * 97));
  doorways(solid, layout);
  hangSigns(solid, layout);
  return solid.build();
}
