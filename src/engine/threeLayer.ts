import * as THREE from 'three';
import { MercatorCoordinate, type CustomLayerInterface, type CustomRenderMethodInput, type Map as MapLibreMap } from 'maplibre-gl';
import { HOME } from '../config/locations';
export class ThreeLayer implements CustomLayerInterface {
  id = 'kadoma-world';
  type = 'custom' as const;
  renderingMode = '3d' as const;
  scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private renderer?: THREE.WebGLRenderer;
  private map?: MapLibreMap;
  private transform = new THREE.Matrix4();
  private ambient = new THREE.HemisphereLight('#fff7df','#9aa88b',2.4);
  constructor() {
    const origin=MercatorCoordinate.fromLngLat(HOME,0), s=origin.meterInMercatorCoordinateUnits();
    this.transform.makeTranslation(origin.x,origin.y,origin.z).scale(new THREE.Vector3(s,-s,s)).multiply(new THREE.Matrix4().makeRotationX(Math.PI/2));
    this.scene.add(this.ambient);
    const sun=new THREE.DirectionalLight('#fff0ce',2.8);sun.position.set(-80,150,70);this.scene.add(sun);
  }
  onAdd(map:MapLibreMap,gl:WebGLRenderingContext | WebGL2RenderingContext) {
    this.map=map;this.renderer=new THREE.WebGLRenderer({canvas:map.getCanvas(),context:gl,antialias:true});
    this.renderer.autoClear=false;
  }
  render(_gl:WebGL2RenderingContext,options:CustomRenderMethodInput) {
    this.camera.projectionMatrix.fromArray(options.defaultProjectionData.mainMatrix).multiply(this.transform);
    this.renderer?.resetState();this.renderer?.render(this.scene,this.camera);
    this.map?.triggerRepaint();
  }
  setNight(night:boolean) {this.ambient.intensity=night?1.6:2.4;}
  onRemove(){this.renderer?.dispose();}
}
