export type LngLat = [number, number];
export const HOME: LngLat = [135.5985098, 34.7441829];
export const FAMILY_MART: LngLat = [135.5947702, 34.7409415];
export const BOUNDS: [LngLat, LngLat] = [[135.588, 34.7355], [135.605, 34.749]];
export const CAMERA = { zoom: 19.1, pitch: 60, bearing: 190 };
// Replaced by a checked-in, bicycle-profile route during the data import.
export const FALLBACK_ROUTE: LngLat[] = [HOME, [135.59854,34.74409], [135.59802,34.74406], [135.59796,34.74363], [135.59713,34.74358], [135.59704,34.74274], [135.59612,34.74268], [135.59599,34.74103], FAMILY_MART];
export const EARTH_METERS = 111_320;
