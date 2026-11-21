import * as maplibregl from 'maplibre-gl';
import { type StyleSpecification, type GeoJSONSource } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { HOME, BOUNDS, CAMERA, type LngLat } from '../config/locations';
import { toWorld, type Point } from '../engine/worldCoords';
export type MapMode = 'morning' | 'night' | 'satellite';
export interface WorldData { type:'FeatureCollection'; features: GeoJSON.Feature[] }
export function createMap() {
  // Vite prebundling relocates the library: keep the ESM worker URL explicit.
  maplibregl.setWorkerUrl(workerUrl);
  const style: StyleSpecification = {
    version:8, sources:{}, layers:[{id:'ground',type:'background',paint:{'background-color':'#e5e9dc'}}],
    light:{anchor:'viewport',color:'#fff5d7',intensity:0.38,position:[1.5,205,45]}
  };
  return new maplibregl.Map({ container:'map', style, center:HOME, zoom:CAMERA.zoom,pitch:CAMERA.pitch,bearing:CAMERA.bearing,
    maxPitch:70,minZoom:15,maxZoom:20.5,maxBounds:BOUNDS,antialias:true,attributionControl:false,dragRotate:false,pitchWithRotate:false,
    touchPitch:false,keyboard:false,pixelRatio:Math.min(devicePixelRatio,1.5),canvasContextAttributes:{antialias:true} } as maplibregl.MapOptions);
}
export function installWorld(map:maplibregl.Map,data:WorldData,route:LngLat[]) {
  map.addSource('world',{type:'geojson',data:data as GeoJSON.FeatureCollection});
  map.addLayer({id:'parks',type:'fill',source:'world',filter:['==',['get','kind'],'park'],paint:{'fill-color':'#c3d5b0'}});
  map.addLayer({id:'water',type:'line',source:'world',filter:['==',['get','kind'],'water'],paint:{'line-color':'#b0d4d2','line-width':12}});
  map.addLayer({id:'street-edge',type:'line',source:'world',filter:['==',['get','kind'],'road'],layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#f9f5e9','line-width':['interpolate',['linear'],['zoom'],15,['*',['get','width'],0.9],19,['*',['get','width'],12]]}});
  map.addLayer({id:'street',type:'line',source:'world',filter:['==',['get','kind'],'road'],layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#ccd2cb','line-width':['interpolate',['linear'],['zoom'],15,['*',['get','width'],0.7],19,['*',['get','width'],9]]}});
  map.addLayer({id:'buildings',type:'fill-extrusion',source:'world',filter:['==',['get','kind'],'building'],paint:{'fill-extrusion-color':['get','color'],'fill-extrusion-height':['get','height'],'fill-extrusion-base':0,'fill-extrusion-opacity':0.96,'fill-extrusion-vertical-gradient':true}});
  map.addSource('route',{type:'geojson',data:{type:'Feature',properties:{},geometry:{type:'LineString',coordinates:route}}});
  map.addLayer({id:'route-shadow',type:'line',source:'route',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#fff9e5','line-width':10,'line-opacity':0.8}});
  map.addLayer({id:'route-line',type:'line',source:'route',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#e89058','line-width':4,'line-opacity':0.9,'line-dasharray':[1,1.6]}});
  return data.features.filter(f=>f.properties?.kind==='road' && f.geometry.type==='LineString').map(f=>(f.geometry as GeoJSON.LineString).coordinates.map(p=>toWorld(p as LngLat)));
}
export function setMapMode(map:maplibregl.Map,mode:MapMode) {
  const night=mode==='night';
  map.setPaintProperty('ground','background-color',night?'#283b40':'#e5e9dc');
  map.setPaintProperty('street','line-color',night?'#4e6468':'#ccd2cb');
  map.setPaintProperty('street-edge','line-color',night?'#607273':'#f9f5e9');
  map.setPaintProperty('buildings','fill-extrusion-color',night?'#7b9393':['get','color']);
  map.setPaintProperty('parks','fill-color',night?'#3a6159':'#c3d5b0');
  if(mode==='satellite' && !map.getSource('satellite')) {
    map.addSource('satellite',{type:'raster',tiles:['https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg'],tileSize:256,maxzoom:18,attribution:'航空写真 © 国土地理院 (GSI)'});
    map.addLayer({id:'satellite-photo',type:'raster',source:'satellite',paint:{'raster-opacity':0.78}},'parks');
  }
  if(map.getLayer('satellite-photo'))map.setLayoutProperty('satellite-photo','visibility',mode==='satellite'?'visible':'none');
  map.setLight({color:night?'#b7dded':'#fff4d6',intensity:night?0.24:0.38});
  document.documentElement.dataset.theme=night?'night':'morning';
}
export function routeProgress(map:maplibregl.Map,route:LngLat[]) {
  (map.getSource('route') as GeoJSONSource | undefined)?.setData({type:'Feature',properties:{},geometry:{type:'LineString',coordinates:route}});
}
export function roadsFrom(data:WorldData):Point[][] { return data.features.filter(f=>f.properties?.kind==='road'&&f.geometry.type==='LineString').map(f=>(f.geometry as GeoJSON.LineString).coordinates.map(p=>toWorld(p as LngLat))); }
