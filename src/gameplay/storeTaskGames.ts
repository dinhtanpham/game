import { CUSTOMERS, FRY_ZONE, ONIGIRI, ONIGIRI_PER_ROW, SHOP_ITEMS, judgeFry, orderMatches, orderTotal, shuffle, type OnigiriId, type ShopItemId } from './storeTasks';

export interface TaskFx { click():void; success():void; progress(step:number):void }
export const TASK_STEPS = 3;

export function playStoreTask(id:number,stage:HTMLElement,fx:TaskFx,onDone:()=>void) {
  [playFry,playOnigiri,playCustomer][id](stage,fx,onDone);
}

const hint=(stage:HTMLElement,text:string,tone:'info'|'warn'|'good'='info')=>{const node=stage.querySelector<HTMLElement>('.task-hint')!;node.textContent=text;node.dataset.tone=tone;};
const focusFirst=(stage:HTMLElement)=>stage.querySelector<HTMLElement>('button:not(:disabled)')?.focus();
const nope=(node:HTMLElement)=>{node.classList.remove('nope');void node.offsetWidth;node.classList.add('nope');};

function playFry(stage:HTMLElement,fx:TaskFx,onDone:()=>void) {
  const FRY_MS=4800;
  stage.innerHTML=`<div class="fry-pan" aria-hidden="true"><span class="fry-chicken"></span><span class="fry-bubbles"></span></div>
    <div class="fry-meter" role="meter" aria-label="Độ chín" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span class="fry-zone" style="left:${FRY_ZONE.start*100}%;width:${(FRY_ZONE.end-FRY_ZONE.start)*100}%"></span><span class="fry-needle"></span></div>
    <div class="fry-scale"><span>Còn trắng</span><span>Vàng giòn</span><span>Cháy</span></div>
    <p class="task-hint" aria-live="polite">Dầu đã nóng. Thả gà vào, rồi vớt ra khi kim nằm trong vạch vàng.</p>
    <button class="primary full" id="fry-btn"><span>Thả gà vào dầu</span><span>→</span></button>`;
  const button=stage.querySelector<HTMLButtonElement>('#fry-btn')!,label=button.firstElementChild!;
  const meter=stage.querySelector<HTMLElement>('.fry-meter')!,needle=stage.querySelector<HTMLElement>('.fry-needle')!,chicken=stage.querySelector<HTMLElement>('.fry-chicken')!,pan=stage.querySelector<HTMLElement>('.fry-pan')!;
  let state:'idle'|'frying'|'cooked'|'burnt'='idle',startedAt=0,progress=0;
  const paint=()=>{
    needle.style.left=`${progress*100}%`;meter.setAttribute('aria-valuenow',String(Math.round(progress*100)));
    const hue=42-progress*22,light=86-progress*52;chicken.style.background=`hsl(${hue} ${55+progress*20}% ${light}%)`;
  };
  const burn=()=>{state='burnt';pan.classList.remove('sizzling');hint(stage,'Ôi, hơi sẫm màu rồi. Không sao, thả mẻ mới nhé.','warn');label.textContent='Thả mẻ mới';nope(meter);};
  const tick=(now:number)=>{
    if(state!=='frying'||!stage.isConnected)return;
    progress=Math.min(1,(now-startedAt)/FRY_MS);paint();
    if(progress>=1){burn();return;}
    requestAnimationFrame(tick);
  };
  button.addEventListener('click',()=>{
    fx.click();
    if(state==='idle'||state==='burnt'){
      state='frying';progress=0;startedAt=performance.now();paint();fx.progress(1);pan.classList.add('sizzling');
      hint(stage,'Xèo xèo… đợi kim vào vạch vàng rồi vớt ra.');label.textContent='Vớt ra';requestAnimationFrame(tick);return;
    }
    if(state==='frying'){
      const result=judgeFry(progress);
      if(result==='raw'){hint(stage,'Còn hơi trắng, chiên thêm chút nữa nhé.','warn');nope(meter);return;}
      if(result==='burnt'){burn();return;}
      state='cooked';pan.classList.remove('sizzling');fx.progress(2);fx.success();
      hint(stage,'Vàng giòn hoàn hảo! Giờ cho vào tủ giữ nóng.','good');label.textContent='Cho vào tủ giữ nóng';return;
    }
    fx.progress(3);onDone();
  });
  paint();focusFirst(stage);
}

function playOnigiri(stage:HTMLElement,fx:TaskFx,onDone:()=>void) {
  const tray=shuffle(ONIGIRI.flatMap(kind=>Array.from({length:ONIGIRI_PER_ROW},()=>kind.id)));
  const filled=new Map<OnigiriId,number>(ONIGIRI.map(kind=>[kind.id,0]));
  let picked=-1;
  const kind=(id:OnigiriId)=>ONIGIRI.find(item=>item.id===id)!;
  const ball=(id:OnigiriId)=>`<span class="onigiri" style="--rice:${kind(id).color}"><i>${kind(id).label}</i></span>`;
  stage.innerHTML=`<div class="shelf">${ONIGIRI.map(item=>`<button class="shelf-row" data-row="${item.id}" style="--rice:${item.color}" aria-label="Kệ ${item.name}"><span class="shelf-label">${item.label}<small>${item.name}</small></span><span class="shelf-slots">${'<span class="slot"></span>'.repeat(ONIGIRI_PER_ROW)}</span></button>`).join('')}</div>
    <p class="task-hint" aria-live="polite">Chọn một onigiri trong khay, rồi bấm vào kệ có nhãn đúng vị.</p>
    <div class="tray" aria-label="Khay onigiri">${tray.map((id,i)=>`<button class="tray-item" data-pick="${i}" aria-pressed="false" title="${kind(id).name}" aria-label="Onigiri ${kind(id).name}">${ball(id)}</button>`).join('')}</div>`;
  const items=Array.from(stage.querySelectorAll<HTMLButtonElement>('[data-pick]'));
  items.forEach((button,i)=>button.addEventListener('click',()=>{
    fx.click();picked=i;items.forEach((other,j)=>other.setAttribute('aria-pressed',String(j===i)));
    hint(stage,`Đang cầm onigiri ${kind(tray[i]).name}. Đặt vào kệ nào?`);
  }));
  focusFirst(stage);
  stage.querySelectorAll<HTMLButtonElement>('[data-row]').forEach(row=>row.addEventListener('click',()=>{
    const rowId=row.dataset.row as OnigiriId;
    if(picked<0){hint(stage,'Chọn một onigiri trong khay trước nhé.','warn');nope(row);return;}
    const id=tray[picked];
    if(id!==rowId){hint(stage,`Nhãn ghi ${kind(rowId).label} · ${kind(rowId).name}. Viên này là ${kind(id).name}.`,'warn');nope(row);return;}
    const count=filled.get(rowId)!;
    if(count>=ONIGIRI_PER_ROW){hint(stage,'Kệ này đầy rồi.','warn');nope(row);return;}
    fx.click();filled.set(rowId,count+1);
    row.querySelectorAll('.slot')[count].innerHTML=ball(id);
    items[picked].hidden=true;picked=-1;
    if(count+1===ONIGIRI_PER_ROW)row.classList.add('full');
    const fullRows=[...filled.values()].filter(n=>n===ONIGIRI_PER_ROW).length;
    fx.progress(fullRows);
    if(fullRows===ONIGIRI.length){onDone();return;}
    hint(stage,'Chuẩn rồi! Viên tiếp theo nào.','good');
  }));
}

function playCustomer(stage:HTMLElement,fx:TaskFx,onDone:()=>void) {
  const customer=CUSTOMERS[Math.floor(Math.random()*CUSTOMERS.length)];
  const picked=new Set<ShopItemId>();
  const speech=(text:string)=>`<div class="customer"><span class="customer-face" aria-hidden="true">☺</span><div><strong>${customer.name}</strong><p>${text}</p></div></div>`;
  const greet=()=>{
    const options=[
      {jp:'ありがとうございました',vi:'Cảm ơn quý khách',ok:false,why:'Khách vừa mới bước vào mà, chào đón trước đã.'},
      {jp:'いらっしゃいませ!',vi:'Xin mời quý khách',ok:true},
      {jp:'すみません',vi:'Xin lỗi',ok:false,why:'Mình đâu có lỗi gì. Một lời chào là đủ.'},
    ];
    stage.innerHTML=`${speech('(bước vào, chuông cửa kêu ♪)')}<p class="task-hint" aria-live="polite">Có khách vào! Chào thế nào nhỉ?</p>${choicesMarkup(options)}`;
    bindChoices(options,()=>{fx.progress(1);ring();});focusFirst(stage);
  };
  const choicesMarkup=(options:{jp:string,vi:string}[])=>`<div class="choices">${options.map((option,i)=>`<button class="choice" data-choice="${i}"><strong>${option.jp}</strong><small>${option.vi}</small></button>`).join('')}</div>`;
  const bindChoices=(options:{ok:boolean,why?:string}[],onRight:()=>void)=>{
    stage.querySelectorAll<HTMLButtonElement>('[data-choice]').forEach(button=>button.addEventListener('click',()=>{
      const option=options[Number(button.dataset.choice)];
      if(!option.ok){hint(stage,option.why!,'warn');nope(button);return;}
      fx.click();onRight();
    }));
  };
  const ring=()=>{
    stage.innerHTML=`${speech(customer.line)}<div class="register">${SHOP_ITEMS.map(item=>`<button class="register-item" data-item="${item.id}" aria-pressed="false"><span>${item.icon}</span>${item.name}<small>¥${item.price}</small></button>`).join('')}</div>
      <p class="task-hint" aria-live="polite">Bấm các món khách gọi, rồi tính tiền.</p><button class="primary full" id="checkout"><span>Tính tiền · ¥0</span><span>→</span></button>`;
    const checkout=stage.querySelector<HTMLButtonElement>('#checkout')!;
    stage.querySelectorAll<HTMLButtonElement>('[data-item]').forEach(button=>button.addEventListener('click',()=>{
      const id=button.dataset.item as ShopItemId;fx.click();
      if(picked.has(id))picked.delete(id);else picked.add(id);
      button.setAttribute('aria-pressed',String(picked.has(id)));
      checkout.firstElementChild!.textContent=`Tính tiền · ¥${orderTotal(picked)}`;
    }));
    checkout.addEventListener('click',()=>{
      if(!picked.size){hint(stage,'Chưa có món nào trên quầy.','warn');nope(checkout);return;}
      if(!orderMatches(picked,customer.order)){hint(stage,`Khách nhắc lại: “${customer.line}”`,'warn');nope(checkout);return;}
      fx.click();fx.progress(2);farewell();
    });
    focusFirst(stage);
  };
  const farewell=()=>{
    const options=[
      {jp:'いらっしゃいませ!',vi:'Xin mời quý khách',ok:false,why:'Câu đó để chào khách vào. Giờ khách sắp về rồi.'},
      {jp:'またね〜',vi:'Gặp lại nha',ok:false,why:'Thân quá rồi! Với khách thì lịch sự hơn chút.'},
      {jp:'ありがとうございました!',vi:'Cảm ơn quý khách',ok:true},
    ];
    stage.innerHTML=`${speech(`(đưa ¥${orderTotal(customer.order)}, nhận túi đồ)`)}<p class="task-hint" aria-live="polite">Đã đóng túi. Tiễn khách thế nào?</p>${choicesMarkup(options)}`;
    bindChoices(options,()=>{fx.progress(3);onDone();});focusFirst(stage);
  };
  greet();
}
