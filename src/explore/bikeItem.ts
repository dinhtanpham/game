import { distance, type Point } from '../engine/worldCoords';
import { homeRack } from './home';
import { storeRack } from './store';

/** Her bicycle is an item: ridden, standing outside her house or the shop while she is there, or put away. */
export type BikeSpot = 'ride' | 'home' | 'store' | 'stowed';
export const bikeStands = { home: homeRack, store: storeRack };
/** How close she has to be for the put-away bicycle to be standing outside. */
const REACH = 38;

export function bikeSpot(point: Point, riding: boolean): BikeSpot {
  if (riding) return 'ride';
  if (distance(point, homeRack.point) < REACH) return 'home';
  return distance(point, storeRack.point) < REACH ? 'store' : 'stowed';
}

export const bikeLabels: Record<BikeSpot, string> = {
  ride: 'Đang đạp xe',
  home: 'Xe dựng trước nhà',
  store: 'Xe dựng trước FamilyMart',
  stowed: 'Xe đã cất',
};
