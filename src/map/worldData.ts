import type { LngLat } from '../config/locations';
import { toWorld, type Point } from '../engine/worldCoords';
import { StreetMap, insidePolygon, type Street } from '../engine/streetMap';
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
  const store=familyMartFootprint();
  return new StreetMap([...streetsFrom(data),{line:route,halfWidth:2},{line:untilStore(route,store),halfWidth:2,guide:true}],[...buildingsFrom(data),store]);
}

/** The route ends at the centre of the store, so its building override stops where the final leg reaches the store's walls. */
function untilStore(route:Point[],store:Point[]):Point[] {
  const a=route[route.length-2],b=route[route.length-1],length=Math.hypot(b.x-a.x,b.z-a.z);
  let d=length;
  while(d>0&&insidePolygon({x:a.x+(b.x-a.x)*d/length,z:a.z+(b.z-a.z)*d/length},store))d-=0.25;
  d=Math.max(0,d-4.5); // the corridor reaches 2 m + curb margin past its end
  return [...route.slice(0,-1),{x:a.x+(b.x-a.x)*d/length,z:a.z+(b.z-a.z)*d/length}];
}
