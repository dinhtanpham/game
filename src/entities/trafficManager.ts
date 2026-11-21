import * as THREE from 'three';
import { box } from './playerBike';
import { distance, type Point } from '../engine/worldCoords';
interface Car { mesh: THREE.Group; line: Point[]; segment: number; progress: number; speed: number }
export class TrafficManager {
  group = new THREE.Group();
  private cars: Car[] = [];
  constructor(roads: Point[][]) {
    const lanes=roads.filter(line=>line.length>2 && line.reduce((n,p,i)=>n+(i?distance(p,line[i-1]):0),0)>80);
    lanes.slice(0,16).forEach((line,i)=>{
      const mesh=new THREE.Group();
      box(mesh,[1.5,0.9,2.8],[0,0.7,0],['#e9d6a1','#d3e1de','#f4eee1','#a1bcc2','#ddaa9a'][i%5]);
      box(mesh,[1.4,0.65,1.6],[0,1.45,0.15],'#e5ebe3');
      box(mesh,[1.42,0.4,0.05],[0,1.48,-0.68],'#70969e');
      for(const x of [-0.78,0.78])for(const z of [-0.85,0.85])box(mesh,[0.13,0.45,0.45],[x,0.35,z],'#4d5550');
      box(mesh,[0.5,0.18,0.03],[0,0.55,-1.42],'#f1d46a');
      this.group.add(mesh);this.cars.push({mesh,line:i%2?line.slice().reverse():line,segment:0,progress:0,speed:2.5+i%3});
    });
  }
  update(dt:number,player:Point) {
    for(const car of this.cars){
      const a=car.line[car.segment],b=car.line[car.segment+1];
      const len=distance(a,b)||1;
      // Cars yield to the rider. Positive right-of-forward offset is the left lane.
      if(distance({x:car.mesh.position.x,z:car.mesh.position.z},player)>8)car.progress+=dt*car.speed;
      if(car.progress>len){car.progress-=len;car.segment=(car.segment+1)%(car.line.length-1);}
      const t=Math.min(car.progress/len,1),dx=(b.x-a.x)/len,dz=(b.z-a.z)/len;
      car.mesh.position.set(a.x+(b.x-a.x)*t+dz*1.7,0,a.z+(b.z-a.z)*t-dx*1.7);
      car.mesh.rotation.y=-Math.atan2(dx,-dz);
    }
  }
}
