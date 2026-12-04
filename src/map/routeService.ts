import { HOME, FAMILY_MART, FALLBACK_ROUTE, type LngLat } from '../config/locations';
import { toWorld, distance } from '../engine/worldCoords';
export interface BikeRoute { coordinates: LngLat[]; distance: number; source: 'live' | 'saved' | 'fallback' }
function parseRoute(data: unknown, source: BikeRoute['source']): BikeRoute {
  const route = (data as { routes?: { distance: number; geometry: { coordinates: LngLat[] } }[] }).routes?.[0];
  if (!route || !Array.isArray(route.geometry?.coordinates) || route.geometry.coordinates.length < 2) throw new Error('Route unavailable');
  return { coordinates: [HOME, ...route.geometry.coordinates, FAMILY_MART], distance: route.distance, source };
}
export async function loadRoute(): Promise<BikeRoute> {
  // The default OSRM demo is car-only. This endpoint runs an actual bicycle profile.
  try {
    const response = await fetch(`https://routing.openstreetmap.de/routed-bike/route/v1/driving/${HOME.join(',')};${FAMILY_MART.join(',')}?overview=full&geometries=geojson`, { signal: AbortSignal.timeout(3500) });
    if (!response.ok) throw new Error('Routing service unavailable');
    return parseRoute(await response.json(), 'live');
  } catch {
    try { return parseRoute(await (await fetch(`${import.meta.env.BASE_URL}data/route-raw.json`)).json(), 'saved'); }
    catch {
      return { coordinates: FALLBACK_ROUTE, distance: FALLBACK_ROUTE.slice(1).reduce((sum, p, i) => sum + distance(toWorld(p), toWorld(FALLBACK_ROUTE[i])), 0), source: 'fallback' };
    }
  }
}
