import * as THREE from 'three';
import { toWorld, nearestOnLine, pointAlong, distance, type Point } from '../engine/worldCoords';
import type { StreetMap } from '../engine/streetMap';
import { HOME } from '../config/locations';
import type { InputManager } from '../engine/inputManager';
export function box(parent: THREE.Object3D, size: number[], position: number[], color: string | number, radius = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size as [number,number,number]), new THREE.MeshStandardMaterial({ color, roughness: 0.8 }));
  mesh.position.set(...position as [number,number,number]); mesh.rotation.y = radius; parent.add(mesh); return mesh;
}
function rod(parent: THREE.Object3D, a: number[], b: number[], color: string | number, radius = 0.035) {
  const start = new THREE.Vector3(...a as [number,number,number]), end = new THREE.Vector3(...b as [number,number,number]);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,start.distanceTo(end),8), new THREE.MeshStandardMaterial({ color, metalness: 0.25, roughness: 0.5 }));
  mesh.position.copy(start).add(end).multiplyScalar(0.5); mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),end.sub(start).normalize()); parent.add(mesh); return mesh;
}
export class PlayerBike {
  group = new THREE.Group();
  position: Point = toWorld(HOME);
  heading = 2.3;
  speed = 0;
  wheels: THREE.Group[] = [];
  private pedal = new THREE.Group();
  constructor() {
    const frame = '#f17e38', metal = '#aab7b6';
    for (const z of [-0.73,0.73]) {
      const wheel = new THREE.Group(); wheel.position.set(0,0.4,z);
      const tire = new THREE.Mesh(new THREE.TorusGeometry(0.36,0.045,8,28),new THREE.MeshStandardMaterial({color:'#34413e'}));
      tire.rotation.y = Math.PI/2; wheel.add(tire);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.31,0.012,5,24),new THREE.MeshStandardMaterial({color:metal})); rim.rotation.y = Math.PI/2; wheel.add(rim);
      for (let i=0;i<8;i++) { const angle=i*Math.PI/4; rod(wheel,[0,0,0],[0,Math.sin(angle)*0.31,Math.cos(angle)*0.31],metal,0.008); }
      this.wheels.push(wheel); this.group.add(wheel);
    }
    rod(this.group,[0,0.4,0.73],[0,0.95,0.35],frame);
    rod(this.group,[0,0.95,0.35],[0,0.43,0],frame,0.045);
    rod(this.group,[0,0.43,0],[0,0.4,0.73],frame);
    rod(this.group,[0,0.43,0],[0,0.58,-0.3],frame,0.045);
    rod(this.group,[0,0.58,-0.3],[0,1.03,-0.51],frame,0.045);
    rod(this.group,[0,0.4,-0.73],[0,1.2,-0.48],metal);
    rod(this.group,[-0.3,1.22,-0.47],[0.3,1.22,-0.47],metal);
    rod(this.group,[0,0.85,0.36],[0,1.04,0.36],metal);
    box(this.group,[0.35,0.08,0.27],[0,1.06,0.35],'#473b36');
    // Front wire basket, rear carrier, and a little grocery bag.
    for (const x of [-0.24,0.24]) for (const y of [0.9,1.2]) rod(this.group,[x,y,-1.0],[x,y,-0.6],metal,0.014);
    for (const z of [-1.0,-0.6]) for (const y of [0.9,1.2]) rod(this.group,[-0.24,y,z],[0.24,y,z],metal,0.014);
    for (let i=0;i<5;i++) for(const x of [-0.24,0.24]) rod(this.group,[x,0.9,-1+i*0.1],[x,1.2,-1+i*0.1],metal,0.008);
    box(this.group,[0.25,0.22,0.22],[0,1.03,-0.82],'#e4ccb2');
    box(this.group,[0.32,0.04,0.45],[0,0.85,0.7],metal);
    // Female manager: uniform, skirt, hair, cap and articulated pedalling legs.
    box(this.group,[0.38,0.47,0.25],[0,1.46,0.2],'#f7f5e8');
    box(this.group,[0.4,0.12,0.27],[0,1.53,0.2],'#42a67b');
    box(this.group,[0.34,0.3,0.28],[0,1.17,0.27],'#345a55');
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.18,12,10),new THREE.MeshStandardMaterial({color:'#edc2a0'}));head.position.set(0,1.88,0.13);this.group.add(head);
    box(this.group,[0.34,0.13,0.3],[0,2.01,0.14],'#293733');
    box(this.group,[0.31,0.23,0.13],[0,1.87,0.29],'#293733');
    box(this.group,[0.35,0.07,0.4],[0,2.07,0.07],'#45986a');
    for (const x of [-0.21,0.21]) {rod(this.group,[x,1.65,0.15],[x*1.3,1.25,-0.45],'#f2eede',0.07);rod(this.group,[x*1.3,1.25,-0.45],[x*1.4,1.22,-0.47],'#edc2a0',0.05);}
    for (const x of [-0.13,0.13]) {rod(this.pedal,[x,1.14,0.2],[x,0.75,-0.1],'#365a51',0.07);rod(this.pedal,[x,0.75,-0.1],[x,0.48,0.05],'#edc2a0',0.055);box(this.pedal,[0.14,0.08,0.25],[x,0.45,0],'#f7f1df');}
    this.group.add(this.pedal); this.group.scale.setScalar(1.55);
    const halo = new THREE.Mesh(new THREE.RingGeometry(1.7,1.9,48),new THREE.MeshBasicMaterial({color:'#ef9557',transparent:true,opacity:0.55,side:THREE.DoubleSide})); halo.rotation.x=-Math.PI/2;halo.position.y=0.06;this.group.add(halo);
  }
  update(dt: number, input: InputManager, streets: StreetMap, route: Point[], guide: boolean) {
    const target = input.throttle * (input.sprint ? 8.5 : 5.5);
    this.speed += (target - this.speed) * Math.min(1, dt * (input.throttle ? 2.2 : 3));
    if (guide && Math.abs(this.speed)>0.05 && !input.steer) {
      // Chase a point a few meters along the route so the bike never orbits a waypoint it has reached.
      const toward = this.speed >= 0 ? pointAlong(this.position,route,4) : route[nearestOnLine(this.position,route).index];
      const desired = Math.atan2(toward.x-this.position.x,-(toward.z-this.position.z));
      let delta = Math.atan2(Math.sin(desired-this.heading),Math.cos(desired-this.heading));
      if (this.speed<0) delta = Math.atan2(Math.sin(delta+Math.PI),Math.cos(delta+Math.PI));
      this.heading += Math.max(-2.5*dt,Math.min(2.5*dt,delta));
    }
    this.heading += input.steer * dt * (this.speed >= 0 ? 1 : -1) * Math.min(1.8,Math.abs(this.speed)*0.65);
    this.move({ x:Math.sin(this.heading)*this.speed*dt, z:-Math.cos(this.heading)*this.speed*dt }, streets, dt, guide);
    this.group.position.set(this.position.x,0.2,this.position.z); this.group.rotation.y=-this.heading;
    this.group.rotation.z = -input.steer * Math.min(0.09,Math.abs(this.speed)*0.012);
    this.wheels.forEach(w=>w.rotation.x-=this.speed*dt/0.36);
    this.pedal.rotation.x = Math.sin(performance.now()*0.009)*Math.min(0.16,Math.abs(this.speed)*0.04);
  }
  /** Ride along the street, sliding along curbs and walls instead of passing through them. */
  private move(step: Point, streets: StreetMap, dt: number, guided: boolean) {
    const from = this.position, to = { x:from.x+step.x, z:from.z+step.z };
    if (streets.canMove(from,to,guided)) { this.position = to; return; }
    const nearest = streets.nearest(from);
    if (!streets.onStreet(from)) {
      // Recover toward the nearest street if the bike is somehow off the map's streets.
      this.speed *= Math.max(0,1-dt*7);
      this.position = { x:from.x+(nearest.point.x-from.x)*Math.min(1,dt*2), z:from.z+(nearest.point.z-from.z)*Math.min(1,dt*2) };
      return;
    }
    const along = step.x*nearest.tangent.x+step.z*nearest.tangent.z;
    const slide = { x:from.x+nearest.tangent.x*along, z:from.z+nearest.tangent.z*along };
    // Otherwise glance off the wall or corner: try headings fanning out from the blocked one.
    const length = Math.hypot(step.x,step.z), base = Math.atan2(step.x,-step.z);
    const fan = [0.3,0.6,0.9,1.2,1.5,1.8].flatMap(a=>[a,-a]).map(a=>{
      const reach = length*Math.max(0.35,Math.cos(a));
      return { x:from.x+Math.sin(base+a)*reach, z:from.z-Math.cos(base+a)*reach };
    });
    const next = length < 1e-5 ? undefined : [slide,...fan].find(p=>streets.canMove(from,p,guided));
    if (!next) { this.speed *= Math.max(0,1-dt*9); return; }
    this.position = next;
    this.speed *= Math.max(0,1-dt*1.5);
    // Turn the bike toward where it actually went instead of grinding against the wall.
    const moved = Math.atan2(next.x-from.x,-(next.z-from.z)) + (this.speed < 0 ? Math.PI : 0);
    const delta = Math.atan2(Math.sin(moved-this.heading),Math.cos(moved-this.heading));
    this.heading += delta*Math.min(1,dt*3);
  }
  reset() { this.position=toWorld(HOME);this.speed=0;this.heading=2.3; }
}
