import type { StoreLayout } from './storeLayout';

/** A 6 × 6 m room with one shelf in the middle, small enough to reason about in tests. */
export function tinyLayout(): StoreLayout {
  const east = Math.PI / 2, west = -Math.PI / 2, south = Math.PI;
  return {
    id: 'tiny', brand: 'familymart',
    width: 6, depth: 6, height: 3,
    palette: { floor: '#e8e4da', wall: '#f4f1ea', ceiling: '#ffffff', accent: '#00a040', secondary: '#0068b7', counter: '#d8d2c4' },
    fixtures: [{ kind: 'gondola', x: 0, z: 0, w: 1, d: 2, h: 1.4 }],
    signs: [],
    door: { x: 0, z: 2.4, heading: 0 },
    browse: [
      { x: -1.2, z: -0.5, heading: east }, { x: -1.2, z: 0.5, heading: east },
      { x: 1.2, z: -0.5, heading: west }, { x: 1.2, z: 0.5, heading: west },
    ],
    queue: [{ x: -0.6, z: -2 }, { x: 0.2, z: -2 }, { x: 1, z: -2 }],
    registers: [{ customer: { x: -1.5, z: -1.7, heading: 0 }, staff: { x: -1.5, z: -2.4, heading: south } }],
    staffDoor: { x: 2.4, z: -2.4, heading: west },
    timeClock: { x: 2.4, z: -1.6, heading: east },
    office: { x: 2.4, z: 2.4, heading: east },
    patrol: [{ x: -2, z: 1.8, heading: east }, { x: 2, z: 1.8, heading: west }],
    restock: [{ x: -1.2, z: 0, heading: east }, { x: 1.2, z: 0, heading: west }],
    maxCustomers: 2,
  };
}
