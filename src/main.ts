import 'maplibre-gl/dist/maplibre-gl.css';
import './style.css';
import * as THREE from 'three';
import { LngLatBounds } from 'maplibre-gl';
import { createMap, installWorld, setMapMode, type MapMode, type WorldData } from './map/mapManager';
import { riderStreets, streetsFrom } from './map/worldData';
import type { StreetMap } from './engine/streetMap';
import { loadRoute } from './map/routeService';
import { ThreeLayer } from './engine/threeLayer';
import { InputManager, touchFirst } from './engine/inputManager';
import { toWorld, toLngLat, distance, nearestOnLine, remainingAlong, type Point } from './engine/worldCoords';
import { PlayerBike } from './entities/playerBike';
import { makeFamilyMart } from './entities/familyMart';
import { TrafficManager } from './entities/trafficManager';
import { MissionSystem } from './gameplay/missionSystem';
import { STORE_TASKS } from './gameplay/storeTasks';
import { TASK_STEPS, playStoreTask } from './gameplay/storeTaskGames';
import { openStressRelief } from './gameplay/stressRelief';
import { SoundManager } from './audio/soundManager';
import { HUD, soundIcon } from './ui/hud';
import { Modals } from './ui/modals';
import { HOME, FAMILY_MART, CAMERA } from './config/locations';

const hud=new HUD(), input=new InputManager(), sound=new SoundManager(), mission=new MissionSystem(), modals=new Modals();
input.bindTouch();
let map:ReturnType<typeof createMap>;
try { map=createMap(); }
catch {document.getElementById('start-label')!.textContent='Trình duyệt cần hỗ trợ WebGL';hud.toast('Hãy bật tăng tốc đồ họa hoặc mở bằng Chrome / Safari mới hơn.');throw new Error('WebGL unavailable');}
const bike=new PlayerBike(), layer=new ThreeLayer();
let ready=false,guide=true,overview=false,cameraBearing=CAMERA.bearing;
// A map drag or pinch leaves follow mode until the rider next presses pedal or steer.
const MOVE_KEYS=['KeyW','ArrowUp','KeyS','ArrowDown','KeyA','ArrowLeft','KeyD','ArrowRight'];
let gestureOverview=false,heldMoves=0;
let roads:Point[][]=[],route:Point[]=[],streets:StreetMap,traffic:TrafficManager;
let last=performance.now(),lastHUD=0,viewPaused=false;
modals.onOpen=()=>{input.enabled=false;input.keys.clear();bike.speed=0;};
modals.onClose=()=>{input.enabled=ready&&mission.phase!=='ready';};
const on=(id:string,fn:()=>void)=>document.getElementById(id)!.addEventListener('click',fn);

function showDashboard() {
  if(mission.phase==='free') {
    modals.open(`<div class="modal-kicker">CA LÀM HOÀN THÀNH · 3/3</div><h2 id="modal-title">Một ngày nhỏ.<br>Ba điều thật tốt.</h2><p>Famichiki đã giòn, kệ hàng đã đầy, khách đã mỉm cười. Giờ là lúc dành chút thời gian cho chính mình.</p><div class="task-art">✳</div><button class="primary full" id="free-ride">Đi dạo một vòng thôi <span>↗</span></button>`);
    on('free-ride',()=>{modals.close();hud.toast(touchFirst?'Tự do khám phá · dùng các nút mũi tên để lái':'Tự do khám phá · WASD / phím mũi tên để lái');});
    return;
  }
  modals.open(`<div class="modal-kicker">ファミリーマート · FURUKAWACHO</div><h2 id="modal-title">Ca làm của mình.</h2><p>Không cần vội. Làm từng việc nhỏ, rồi ngày sẽ đâu vào đấy.</p><div class="task-list">${STORE_TASKS.map((task,i)=>`<button class="task-card ${mission.completed.has(i)?'done':''}" data-task="${i}" ${mission.completed.has(i)?'disabled':''}><span>${task.icon}</span><div><strong>${task.title}</strong><small>${task.subtitle}</small></div><b>${mission.completed.has(i)?'✓':'↗'}</b></button>`).join('')}</div><p>${mission.completed.size}/3 việc đã xong · Tâm trạng +7 cho mỗi việc</p>`);
  document.querySelectorAll<HTMLButtonElement>('[data-task]').forEach(button=>button.addEventListener('click',()=>showTask(Number(button.dataset.task))));
}
function showTask(id:number) {
  const task=STORE_TASKS[id];
  modals.open(`<div class="modal-kicker">CÔNG VIỆC ${id+1} / 3</div><h2 id="modal-title">${task.title}</h2><div class="step-progress">${Array.from({length:TASK_STEPS},()=>'<span></span>').join('')}</div><div class="task-stage"></div>`);
  const dots=document.querySelectorAll('.step-progress span'),stage=document.querySelector<HTMLElement>('.task-stage')!;
  playStoreTask(id,stage,{click:()=>sound.click(),success:()=>sound.success(),progress:step=>dots.forEach((dot,i)=>dot.classList.toggle('done',i<step))},()=>{
    mission.completeTask(id);sound.success();hud.phase(mission.phase);if(mission.phase==='free')setGuide(false);
    stage.innerHTML=`<div class="task-art">${task.icon}</div><p>${task.done}</p><p class="task-reward">Tâm trạng +7 · ${mission.mood}%</p><button class="primary full" id="task-action">Về quầy quản lý <span>✓</span></button>`;
    on('task-action',showDashboard);document.getElementById('task-action')!.focus();
  });
}
function interact() {
  if(!ready)return;
  sound.unlock();
  if(mission.phase==='ready'){mission.start();input.enabled=true;hud.phase('commute');hud.toast(touchFirst?'Giữ nút ĐẠP ở góc phải để đi. Bám tuyến sẽ giúp bạn rẽ đúng đường.':'Giữ W / ↑ để đạp. Bám tuyến sẽ giúp bạn rẽ đúng đường.');return;}
  if(mission.phase==='commute'){
    if(mission.enter()){sound.chime();hud.phase('shift');showDashboard();}
    else hud.toast(touchFirst?'Giữ nút ĐẠP. Đi theo nét cam để đến FamilyMart nhé.':'Giữ W hoặc nút ↑. Đi theo nét cam để đến FamilyMart nhé.');
  } else showDashboard();
}
input.onInteract=interact;input.onBell=()=>{sound.bell();hud.toast('Kính coong! Nhường đường cho chiếc xe cam nhé.');};
input.onCamera=toggleCamera;
on('start',interact);on('bell',input.onBell);
on('sound',()=>{sound.unlock();sound.muted=!sound.muted;const button=document.getElementById('sound')!;button.innerHTML=soundIcon(sound.muted);button.classList.toggle('muted',sound.muted);button.title=sound.muted?'Bật âm thanh':'Tắt âm thanh';button.setAttribute('aria-pressed',String(!sound.muted));hud.toast(sound.muted?'Đã tắt âm thanh':'Đã bật âm thanh');});
on('relief',()=>openStressRelief(modals,sound,()=>{const before=mission.mood;mission.mood=Math.min(100,mission.mood+15);return mission.mood-before;}));
function setGuide(next:boolean){guide=next;const button=document.getElementById('guide')!;button.classList.toggle('active',next);button.setAttribute('aria-pressed',String(next));}
on('guide',()=>{setGuide(!guide);hud.toast(guide?(touchFirst?'Bám tuyến: giữ nút ĐẠP, xe sẽ giúp bạn rẽ.':'Bám tuyến: giữ W / ↑, xe sẽ giúp bạn rẽ.'):(touchFirst?'Tự lái: dùng nút ← / → để rẽ.':'Tự lái: A / D hoặc ← / → để rẽ.'));});
on('reset',()=>{bike.reset();overview=false;hud.toast('Chiếc xe cam đã về nhà. Bắt đầu lại thật nhẹ nhàng.');});
on('camera',toggleCamera);
on('compass',()=>{if(!ready)return;overview=true;gestureOverview=false;map.easeTo({bearing:0,pitch:35,zoom:17.8,duration:650});});
on('help',()=>modals.open(`<div class="modal-kicker">HƯỚNG DẪN CHƠI</div><h2 id="modal-title">Cứ thong thả thôi.</h2>${touchFirst?'<p>Giữ <b>ĐẠP ↑</b> để đạp xe · <b>↓</b> phanh và lùi<br><b>← / →</b> rẽ trái, phải<br>Nút <b>chuông</b> ở thanh dưới để rung chuông<br>Chạm nút cam ở bảng hành trình để vào cửa hàng khi ở gần · nút <b>góc nhìn</b> bên phải để đổi góc nhìn</p>':'<p><b>W / ↑</b> đạp xe · <b>S / ↓</b> phanh và lùi<br><b>A / D · ← / →</b> rẽ trái, phải<br><b>Shift</b> đạp nhanh · <b>Space</b> chuông xe<br><b>E</b> vào cửa hàng khi ở gần · <b>C</b> đổi góc nhìn</p>'}<p><b>Bám tuyến</b> đang bật: chỉ cần giữ nút đạp, xe sẽ tự rẽ theo đường cam. Tắt để tự lái trên các đường phố đã có trên bản đồ.${touchFirst?'':' Trên điện thoại, giữ các nút mũi tên bên dưới.'}</p><p>Đến FamilyMart, bấm “Vào cửa hàng” và hoàn thành ba việc nhỏ. Sau đó tự do khám phá hoặc bỏ lại muộn phiền.</p><p>Dữ liệu đường phố và tòa nhà thật từ OpenStreetMap, mô hình và nhân vật cách điệu. Ảnh vệ tinh miễn phí từ GSI Nhật Bản; có thể không tải khi dịch vụ bận. Bản đầu tiên giới hạn quanh tuyến nhà — cửa hàng.</p>`));
function toggleCamera(){if(!ready)return;overview=!overview;gestureOverview=false;if(overview){const bounds=new LngLatBounds();route.forEach(p=>bounds.extend(toLngLat(p)));const vertical=Math.min(180,innerHeight*.2);map.fitBounds(bounds,{padding:{top:vertical,bottom:vertical,left:Math.min(innerWidth*.35,380),right:60},pitch:35,bearing:0,duration:800});}hud.toast(overview?(touchFirst?'Góc nhìn toàn tuyến · Chạm lại nút góc nhìn để bám theo xe':'Góc nhìn toàn tuyến · Bấm C để bám theo xe'):'Góc nhìn theo xe');}
document.querySelectorAll<HTMLButtonElement>('[data-style]').forEach(button=>button.addEventListener('click',()=>{if(!ready)return;const mode=button.dataset.style as MapMode;setMapMode(map,mode);layer.setNight(mode==='night');document.querySelectorAll('[data-style]').forEach(el=>{el.classList.toggle('active',el===button);el.setAttribute('aria-pressed',String(el===button));});document.getElementById('gsi-credit')!.textContent=mode==='satellite'?'Ảnh hàng không © GSI Nhật Bản':'GSI';sound.click();if(mode==='satellite')hud.toast('Ảnh hàng không GSI Nhật Bản · cần kết nối mạng');}));
map.on('dragstart',()=>{overview=true;gestureOverview=true;});map.on('zoomstart',e=>{if(e.originalEvent){overview=true;gestureOverview=true;}});
document.addEventListener('visibilitychange',()=>{viewPaused=document.hidden;last=performance.now();});
let lastMapError=0;
map.on('error',()=>{if(performance.now()-lastMapError>8000){lastMapError=performance.now();hud.toast('Một lớp bản đồ chưa tải được. Bạn vẫn có thể đạp xe trên bản đồ có sẵn.');}});

function addTrees(lines:Point[][]) {
  const positions:Point[]=[];
  lines.forEach((line,i)=>{if(i%3!==0)return;for(let j=0;j<line.length-1;j++){const a=line[j],b=line[j+1],len=distance(a,b);if(len<28)continue;for(let k=14;k<len;k+=30){const x=a.x+(b.x-a.x)*k/len+(b.z-a.z)/len*6,z=a.z+(b.z-a.z)*k/len-(b.x-a.x)/len*6;positions.push({x,z});}}});
  const canopy=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.2,0),new THREE.MeshStandardMaterial({color:'#9ab98a',roughness:1}),positions.length);
  const trunks=new THREE.InstancedMesh(new THREE.CylinderGeometry(.18,.24,2.3,5),new THREE.MeshStandardMaterial({color:'#a89e80'}),positions.length);
  const dummy=new THREE.Object3D();positions.forEach((p,i)=>{dummy.position.set(p.x,3.5,p.z);dummy.scale.set(1,1.25,1);dummy.rotation.y=i;dummy.updateMatrix();canopy.setMatrixAt(i,dummy.matrix);dummy.position.y=1.15;dummy.scale.setScalar(1);dummy.updateMatrix();trunks.setMatrixAt(i,dummy.matrix);});layer.scene.add(canopy,trunks);
}
async function boot() {
  const [data,bikeRoute]=await Promise.all([fetch(`${import.meta.env.BASE_URL}data/kadoma.geojson`).then(r=>{if(!r.ok)throw new Error('Map data unavailable');return r.json() as Promise<WorldData>;}),loadRoute()]);
  if(!map.loaded())await new Promise<void>(resolve=>map.once('load',()=>resolve()));
  route=bikeRoute.coordinates.map(toWorld);roads=installWorld(map,data,bikeRoute.coordinates);
  // The saved route's home and store entrance connectors are rideable even where they leave the mapped streets.
  streets=riderStreets(data,route);
  layer.scene.add(bike.group,makeFamilyMart());traffic=new TrafficManager(streetsFrom(data),streets);layer.scene.add(traffic.group);addTrees(roads);
  map.addLayer(layer);hud.setupMinimap(roads,route);hud.ready(bikeRoute.source);ready=true;
  // Face the first meaningful route segment, not the nearest waypoint jitter.
  const toward=route.find(p=>distance(p,bike.position)>8)||route[1];bike.heading=Math.atan2(toward.x-bike.position.x,-(toward.z-bike.position.z));cameraBearing=bike.heading*180/Math.PI;
  map.jumpTo({center:HOME,bearing:cameraBearing,zoom:19.6,pitch:58});
  requestAnimationFrame(frame);
}
function placeLabel(id:string,position:[number,number],height:number) {
  const p=map.project(position),el=document.getElementById(id)!;
  el.style.left=`${p.x}px`;el.style.top=`${p.y-height}px`;
  el.style.display=p.x<10||p.x>innerWidth-10||p.y<100||p.y>innerHeight-70?'none':'';
}
// On the route, count the meters still to ride; off it, fall back to the straight line.
function distanceLeft(straight:number){
  if(route.length<2||nearestOnLine(bike.position,route).distance>20)return straight;
  return remainingAlong(bike.position,route)+distance(route[route.length-1],toWorld(FAMILY_MART));
}
function frame(now:number) {
  // Catch up slow frames using small simulation steps, without jumping through corners.
  // Long stalls are capped; hidden-tab time is discarded by visibilitychange.
  const dt=Math.min(.5,(now-last)/1000);last=now;
  if(!viewPaused){
    let remaining=dt;
    while(remaining>0){
      const step=Math.min(.04,remaining);
      if(guide&&mission.arrived&&mission.phase==='commute'&&distance(bike.position,toWorld(FAMILY_MART))<9){bike.speed=0;input.keys.clear();}
      bike.update(step,input,streets,route,guide);traffic.update(step,bike.position);mission.update(bike.position);
      remaining-=step;
    }
    const held=input.enabled?MOVE_KEYS.filter(k=>input.keys.has(k)).length:0;
    if(gestureOverview&&held>heldMoves){overview=false;gestureOverview=false;}
    heldMoves=held;
    if(!overview){
      const heading=bike.heading*180/Math.PI;
      const delta=((heading-cameraBearing+540)%360)-180;cameraBearing+=delta*Math.min(1,dt*2.4);
      const lookAhead={x:bike.position.x+Math.sin(bike.heading)*10,z:bike.position.z-Math.cos(bike.heading)*10};
      map.jumpTo({center:toLngLat(lookAhead),bearing:cameraBearing,zoom:19.6,pitch:58});
    }
    if(now-lastHUD>120){hud.update(bike.speed,distanceLeft(mission.update(bike.position)),mission);hud.minimap(bike.position);placeLabel('home-label',HOME,27);placeLabel('store-label',FAMILY_MART,50);document.getElementById('north-arrow')!.style.transform=`rotate(${-map.getBearing()}deg)`;lastHUD=now;}
  }
  requestAnimationFrame(frame);
}
void boot().catch(error=>{console.error(error);hud.toast('Không mở được phố nhỏ. Hãy tải lại trang nhé.');document.getElementById('start-label')!.textContent='Tải lại trang để thử lại';const start=document.getElementById('start') as HTMLButtonElement;start.disabled=false;start.addEventListener('click',()=>location.reload(),{once:true});});
