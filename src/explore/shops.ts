import { distance, toWorld, type Point } from '../engine/worldCoords';
import { OWADA_STATION } from './owadaDistrict';
import { storeFacing, storeSpawn } from './store';
import entries from './shops.json';

// Survey pins identify the business. Fronts describe the matching OSM wall in world metres:
// center x/z, angle of the outward normal in degrees, frontage width, and sign height.
export const shops = entries.map(entry => {
  const pin = toWorld([entry.location[0], entry.location[1]]);
  let point = OWADA_STATION, heading: number | undefined;
  if (entry.front) {
    const [x, z, degrees] = entry.front;
    const yaw = degrees * Math.PI / 180;
    point = { x: x + 1.6 * Math.sin(yaw), z: z + 1.6 * Math.cos(yaw) };
    heading = -yaw;
  } else if (entry.entrance === 'work') {
    point = storeSpawn;
    heading = storeFacing;
  } else if (entry.entrance === 'sugi' || entry.entrance === 'stationFamilyMart') {
    point = entry.entrance === 'sugi' ? { x: 360.6, z: 93 } : { x: 374.2, z: 92.6 };
    heading = -0.0585;
  }
  return { ...entry, pin, point, heading };
});

export function overlapsShopFront(point: Point, margin: number) {
  return shops.some(({ front }) => {
    if (!front) return false;
    const [x, z, degrees, width] = front;
    const yaw = degrees * Math.PI / 180;
    const dx = point.x - x, dz = point.z - z;
    return Math.abs(dx * Math.sin(yaw) + dz * Math.cos(yaw)) < 1 + margin
      && Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)) < width / 2 + margin;
  });
}

const normalize = (name: string) => name.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
export function hasSurveySign(name: string, point: Point) {
  const key = normalize(name);
  return shops.some(shop => distance(shop.pin, point) < 28 && [shop.name, shop.label].some(name => {
    const match = normalize(name);
    return match.includes(key) || key.includes(match);
  }));
}
