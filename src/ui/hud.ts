import { moodLabel, type MissionSystem } from '../gameplay/missionSystem';
import type { Point } from '../engine/worldCoords';
import { touchFirst } from '../engine/inputManager';
const holdHint=touchFirst?'Giữ nút ĐẠP':'Giữ W / ↑', actHint=touchFirst?'Chạm vào đây':'E';
const bikeIcon=`<svg viewBox="0 0 48 32" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="22" r="8"/><circle cx="38" cy="22" r="8"/><path d="m10 22 9-16 10 16H10m9-16h15l4 16M16 3h7m7-2h6l-2 5"/></svg>`;
export function soundIcon(muted:boolean) {
  const waves=muted?'<path d="M16 9l5 6M21 9l-5 6"/>':'<path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>';
  return `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/>${waves}</svg>`;
}
export class HUD {
  constructor() {
    document.getElementById('app')!.innerHTML=`
      <header class="topbar">
        <a class="brand" href="/" aria-label="Kadoma Stories"><span class="brand-symbol">✳</span><span><strong>KADOMA STORIES<span class="brand-dot">.</span></strong><small>ORANGE MAMACHARI</small></span></a>
        <div class="location-chip"><span class="live-dot"></span><span>門真市 <b>Furukawacho, Osaka</b></span><span class="chip-divider"></span><span id="clock">06:42</span><span class="sun-icon">☀</span></div>
        <div class="top-actions"><button class="icon-btn" id="sound" title="Tắt âm thanh" aria-label="Âm thanh" aria-pressed="true">${soundIcon(false)}</button><button class="icon-btn" id="help" title="Cách chơi" aria-label="Cách chơi">?</button></div>
      </header>
      <aside class="journey-panel glass">
        <div class="eyebrow"><span class="orange-dot"></span> MỘT NGÀY BÌNH THƯỜNG, THẬT ĐẸP</div>
        <h1 id="greeting">Chào buổi sáng,<br>quản lý <span class="serif">nhé.</span></h1>
        <p class="intro" id="intro">Chiếc xe cam đang đợi. Một ca làm mới<br>và vài niềm vui nhỏ ở phía trước.</p>
        <div class="chapter"><span id="chapter-number">01</span><span id="chapter-title">ĐƯỜNG ĐẾN CỬA HÀNG</span><span class="chapter-line"></span></div>
        <div class="destination"><div class="store-mark">F<span>M</span></div><div><h2>FamilyMart <span>ファミリーマート</span></h2><p>1-2 Furukawacho · Cửa hàng của bạn</p></div></div>
        <div class="journey-metrics"><span><strong id="distance">608</strong><small>mét phía trước</small></span><span class="metric-divider"></span><span><strong id="eta">~ 3</strong><small>phút thong thả</small></span><span class="route-flower">✳</span></div>
        <div class="route-status"><span class="tiny-route"></span><span id="route-label">Đang chuẩn bị tuyến xe đạp…</span></div>
        <button class="primary" id="start" disabled><span id="start-label">Đang mở phố nhỏ…</span><span>↗</span></button>
        <div class="mission-progress"><span class="active"></span><span></span><span></span><small id="phase-label">Đạp xe · Làm việc · Thảnh thơi</small></div>
      </aside>
      <div class="map-tools glass" aria-label="Phong cách bản đồ"><button class="map-style active" data-style="morning" aria-pressed="true"><span>☀</span> Ban mai</button><button class="map-style" data-style="night" aria-pressed="false"><span>☾</span> Đêm</button><button class="map-style" data-style="satellite" aria-pressed="false"><span>▧</span> Vệ tinh 3D</button></div>
      <div id="toast" role="status" aria-live="polite"></div>
      <div class="place-label" id="home-label"><span>⌂</span> Nhà của bạn</div>
      <div class="place-label store-label" id="store-label"><span>▣</span> FamilyMart <small id="store-label-distance">608 m</small></div>
      <div class="camera-tools"><button class="icon-btn glass" id="camera" title="Đổi góc nhìn (C)" aria-label="Đổi góc nhìn"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2" fill="currentColor" stroke="none"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg></button><button class="icon-btn glass" id="reset" title="Về nhà" aria-label="Đưa xe về nhà">⌂</button><button class="icon-btn glass compass" id="compass" title="Hướng Bắc" aria-label="Xem hướng Bắc"><span id="north-arrow">↑</span><small>N</small></button></div>
      <section class="mood-card glass"><div class="mood-header"><span class="mood-face">◡</span><span><strong id="mood-title">Lòng nhẹ, ngày vui</strong><small>TÂM TRẠNG CỦA BẠN</small></span><span id="mood-value">72%</span></div><div class="mood-track"><span id="mood-bar"></span></div><button id="relief">Bỏ lại chút muộn phiền <span>↗</span></button></section>
      <div class="ride-dock glass"><span class="bike-dock-icon">${bikeIcon}</span><div class="speed"><strong id="speed">0</strong><span>km/h</span></div><span class="dock-divider"></span><button id="guide" class="guide-button active" aria-pressed="true"><span class="guide-light"></span><span>Bám tuyến<small>${touchFirst?'Giữ ĐẠP để đi':'Giữ W để đạp'}</small></span></button><button class="bell-btn" id="bell" title="Chuông xe (Space)" aria-label="Rung chuông xe"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/></svg>${touchFirst?'':'<small>SPACE</small>'}</button></div>
      <aside class="mini-map glass"><div class="mini-head"><span>PHỐ NHỎ CỦA MÌNH</span><span>↗</span></div><svg id="mini-svg" viewBox="0 0 200 140" aria-label="Sơ đồ đường đến cửa hàng"><g id="mini-roads"></g><path id="mini-route" fill="none" stroke="#e78b53" stroke-width="3" stroke-linecap="round"/><circle id="mini-dest" r="5" fill="#509d78" stroke="#fff" stroke-width="2"/><circle id="mini-player" r="5" fill="#ee8147" stroke="#fff" stroke-width="2"/></svg><div class="mini-footer"><span class="live-dot"></span> KADOMA, JAPAN <span>1:3.000</span></div></aside>
      <div class="touch-controls" aria-label="Điều khiển cảm ứng"><div class="touch-steer"><button data-key="KeyA" aria-label="Rẽ trái">←</button><button data-key="KeyD" aria-label="Rẽ phải">→</button></div><div class="touch-pedals"><button data-key="KeyS" aria-label="Phanh hoặc lùi" class="brake">↓</button><button data-key="KeyW" aria-label="Đạp xe" class="pedal">↑<small>ĐẠP</small></button></div></div>
      <footer class="bottom-bar"><span><span class="orange-dot"></span> CHẬM MỘT CHÚT, THẤY NHIỀU HƠN.</span><div class="keyboard-help"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd><span>di chuyển</span><kbd>SHIFT</kbd><span>đạp nhanh</span><kbd>E</kbd><span>tương tác</span></div><span class="attribution">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> · <a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noreferrer" id="gsi-credit">GSI</a> · <a href="https://app.devin.ai/sessions/c856efcb8894420f91e4b7c717dabfd0" target="_blank" rel="noreferrer">Góp ý</a></span></footer>`;
  }
  ready(source:string) { const button=document.getElementById('start') as HTMLButtonElement;button.disabled=false;document.getElementById('start-label')!.textContent='Bắt đầu một ngày mới';document.getElementById('route-label')!.textContent=source==='live'?'Tuyến xe đạp · đường phố thực':source==='saved'?'Tuyến xe đạp đã lưu · đường phố thực':'Tuyến dự phòng · dịch vụ đang bận'; }
  update(speed:number,d:number,mission:MissionSystem) {
    document.getElementById('speed')!.textContent=String(Math.round(Math.abs(speed)*3.6));
    if(mission.phase!=='free'){
      document.getElementById('distance')!.textContent=String(Math.round(d));document.getElementById('store-label-distance')!.textContent=`${Math.round(d)} m`;
      document.getElementById('eta')!.textContent=`~ ${Math.max(1,Math.ceil(d/220))}`;
    }
    document.getElementById('mood-value')!.textContent=`${mission.mood}%`;
    document.getElementById('mood-bar')!.style.width=`${mission.mood}%`;
    document.getElementById('mood-title')!.textContent=moodLabel(mission.mood);
    if(mission.phase==='commute')document.getElementById('start-label')!.textContent=mission.arrived?`Vào cửa hàng · ${actHint}`:`Đang đạp xe · ${holdHint}`;
  }
  phase(phase:string) {
    document.documentElement.dataset.phase=phase;
    const label=document.getElementById('start-label')!;
    if(phase==='commute'){label.textContent=`Đang đạp xe · ${holdHint}`;document.getElementById('greeting')!.innerHTML='Một vòng phố nhỏ,<br>một ngày <span class="serif">mới.</span>';}
    if(phase==='shift'){label.textContent=`Tiếp tục ca làm · ${actHint}`;document.getElementById('chapter-number')!.textContent='02';document.getElementById('chapter-title')!.textContent='CA LÀM NHỎ CỦA BẠN';document.getElementById('greeting')!.innerHTML='Chào mừng về,<br><span class="serif">FamilyMart.</span>';}
    if(phase==='free'){label.textContent='Ca làm đã xong · Xem thành quả';document.getElementById('chapter-number')!.textContent='03';document.getElementById('chapter-title')!.textContent='THẢNH THƠI KHÁM PHÁ';document.getElementById('greeting')!.innerHTML='Xong việc rồi,<br>mình <span class="serif">đi thôi.</span>';document.getElementById('intro')!.textContent='Cả phố nhỏ là của bạn. A / D hoặc ← / → để rẽ, đi đâu tùy thích.';}
    const count=phase==='free'?3:phase==='shift'?2:1;
    document.querySelectorAll('.mission-progress>span').forEach((el,i)=>el.classList.toggle('active',i<count));
  }
  toast(text:string) {const node=document.getElementById('toast')!;node.textContent=text;node.classList.add('visible');clearTimeout(this.toastTimer);this.toastTimer=window.setTimeout(()=>node.classList.remove('visible'),3500);}
  private toastTimer=0;
  setupMinimap(roads:Point[][],route:Point[]) {
    const points=route;
    const minX=Math.min(...points.map(p=>p.x))-60,maxX=Math.max(...points.map(p=>p.x))+60,minZ=Math.min(...points.map(p=>p.z))-40,maxZ=Math.max(...points.map(p=>p.z))+40;
    this.miniProject=(p:Point)=>[14+(p.x-minX)/(maxX-minX)*172,12+(p.z-minZ)/(maxZ-minZ)*116];
    const path=(line:Point[])=>line.map((p,i)=>`${i?'L':'M'}${this.miniProject(p).join(',')}`).join(' ');
    document.getElementById('mini-roads')!.innerHTML=roads.map(line=>`<path d="${path(line)}" fill="none" stroke="#d6dbce" stroke-width="2"/>`).join('');
    document.getElementById('mini-route')!.setAttribute('d',path(route));
    const dest=this.miniProject(route[route.length-1]);document.getElementById('mini-dest')!.setAttribute('cx',String(dest[0]));document.getElementById('mini-dest')!.setAttribute('cy',String(dest[1]));
  }
  miniProject:(p:Point)=>number[]=()=>[0,0];
  minimap(position:Point) {const p=this.miniProject(position);document.getElementById('mini-player')!.setAttribute('cx',String(p[0]));document.getElementById('mini-player')!.setAttribute('cy',String(p[1]));}
}
