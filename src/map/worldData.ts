import type { LngLat } from '../config/locations';
import { toWorld, type Point } from '../engine/worldCoords';
import { StreetMap, type Street } from '../engine/streetMap';
import { familyMartFootprint } from '../entities/familyMart';
import type { WorldData } from './mapManager';
export function streetsFrom(data:WorldData):Street[] {
  return data.features.filter(f=>f.properties?.kind==='road'&&f.geometry.type==='LineString').map(f=>({line:(f.geometry as GeoJSON.LineString).coordinates.map(p=>toWorld(p as LngLat)),halfWidth:Number(f.properties?.width??5)/2}));
}
export function buildingsFrom(data:WorldData):Point[][] {
  return data.features.filter(f=>f.properties?.kind==='building'&&f.geometry.type==='Polygon').map(f=>(f.geometry as GeoJSON.Polygon).coordinates[0].map(p=>toWorld(p as LngLat)));
}

/** Streets the rider may use: the map's paved streets plus the assisted route, which also covers the home and store entrance connectors. */
export function riderStreets(data:WorldData,route:Point[]):StreetMap {
  // The route's final point is the centre of the store, so the override stops at its entrance.
  return new StreetMap([...streetsFrom(data),{line:route,halfWidth:2},{line:route.slice(0,-1),halfWidth:2,guide:true}],[...buildingsFrom(data),familyMartFootprint()]);
}
