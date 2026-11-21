import type { LngLat } from '../config/locations';
import { toWorld, type Point } from '../engine/worldCoords';
import type { Street } from '../engine/streetMap';
import type { WorldData } from './mapManager';
export function streetsFrom(data:WorldData):Street[] {
  return data.features.filter(f=>f.properties?.kind==='road'&&f.geometry.type==='LineString').map(f=>({line:(f.geometry as GeoJSON.LineString).coordinates.map(p=>toWorld(p as LngLat)),halfWidth:Number(f.properties?.width??5)/2}));
}
export function buildingsFrom(data:WorldData):Point[][] {
  return data.features.filter(f=>f.properties?.kind==='building'&&f.geometry.type==='Polygon').map(f=>(f.geometry as GeoJSON.Polygon).coordinates[0].map(p=>toWorld(p as LngLat)));
}
