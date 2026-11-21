import * as THREE from 'three';
import { box } from './playerBike';
import { FAMILY_MART } from '../config/locations';
import { toWorld, type Point } from '../engine/worldCoords';
export function makeFamilyMart() {
  const group = new THREE.Group(), p = toWorld(FAMILY_MART);
  group.position.set(p.x,0,p.z);
  box(group,[16,5.5,11],[0,2.75,0],'#f9f5e9');
  box(group,[17,0.35,12],[0,5.6,0],'#d9e2d3');
  box(group,[16.1,0.6,11.1],[0,4.95,0],'#45aa6b');
  box(group,[16.15,0.38,11.15],[0,4.42,0],'#439ec5');
  box(group,[16.2,0.18,11.2],[0,4.72,0],'#ffffff');
  for(const x of [-5.8,-2.9,2.9,5.8]) {box(group,[2.6,3,0.12],[x,1.8,5.56],'#a6d6d2');box(group,[0.09,3,0.18],[x+1.3,1.8,5.65],'#f0f3df');}
  box(group,[2.3,3.5,0.18],[0,1.75,5.65],'#7ebfc1');
  box(group,[0.12,3.4,0.22],[0,1.75,5.8],'#eef1e5');
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=96;
  const ctx=canvas.getContext('2d')!;ctx.fillStyle='#ffffff';ctx.fillRect(0,0,512,96);ctx.font='bold 62px Arial';ctx.textAlign='center';ctx.fillStyle='#1688bf';ctx.fillText('FamilyMart',256,72);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(9.5,1.8),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(canvas),side:THREE.DoubleSide}));sign.position.set(0,4.8,5.7);group.add(sign);
  box(group,[24,0.1,10],[0,0.05,11],'#e5e4d9');
  for(const x of [-9,-4,4,9]) box(group,[0.12,0.03,4],[x,0.12,12],'#fffdf2');
  box(group,[1.2,2.3,0.8],[7,1.15,6.4],'#e87964');
  const ring=new THREE.Mesh(new THREE.RingGeometry(9,9.35,64),new THREE.MeshBasicMaterial({color:'#71b895',side:THREE.DoubleSide,transparent:true,opacity:0.75}));ring.rotation.x=-Math.PI/2;ring.position.set(0,0.18,10);group.add(ring);
  return group;
}
/** Footprint of the hero store body, so riders stop at its walls instead of riding through them. */
export function familyMartFootprint(): Point[] {
  const p = toWorld(FAMILY_MART);
  return [[-8,-5.5],[8,-5.5],[8,5.5],[-8,5.5]].map(([x,z])=>({x:p.x+x,z:p.z+z}));
}
