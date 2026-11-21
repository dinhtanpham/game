import type { Modals } from '../ui/modals';
import type { SoundManager } from '../audio/soundManager';
export function openStressRelief(modals:Modals,sound:SoundManager,onRelief:()=>void) {
  modals.open(`<div class="modal-kicker">MỘT KHOẢNG NGHỈ NHỎ</div><h2 id="modal-title">Để muộn phiền<br>ở lại đây.</h2><p>Không cần giữ mọi thứ trong lòng. Viết xuống rồi thả nó đi nhé.</p><label class="sr-only" for="worry">Điều làm bạn lo lắng</label><textarea id="worry" maxlength="280" placeholder="Hôm nay, điều làm mình lo là…"></textarea><p class="privacy-note">Chỉ ở trên máy bạn · Không lưu, không gửi đi</p><button id="shred" class="primary full">Thả muộn phiền đi <span>↗</span></button><div id="shred-particles"></div>`);
  document.getElementById('shred')!.addEventListener('click',()=>{
    const textarea=document.getElementById('worry') as HTMLTextAreaElement;
    if(!textarea.value.trim()){textarea.focus();return;}
    sound.shred();textarea.value='';textarea.classList.add('shredding');
    (document.getElementById('shred') as HTMLButtonElement).disabled=true;
    const particles=document.getElementById('shred-particles')!;
    for(let i=0;i<32;i++){const piece=document.createElement('i');piece.style.setProperty('--x',`${(Math.random()-.5)*350}px`);piece.style.setProperty('--r',`${Math.random()*720}deg`);piece.style.left=`${20+Math.random()*60}%`;particles.append(piece);}
    onRelief();
    window.setTimeout(()=>{
      if(modals.root.hidden||!document.getElementById('shred'))return;
      modals.open(`<div class="sweet-flower">✳</div><div class="modal-kicker">GỬI BẠN MỘT CHÚT DỊU DÀNG</div><h2 id="modal-title">Bạn đã làm tốt<br>rồi mà.</h2><p>Không phải ngày nào cũng cần thật rực rỡ.<br>Chỉ cần bạn vẫn ở đây, chậm một chút cũng không sao.</p><button class="primary full" id="back-to-day">Tiếp tục một ngày nhẹ tênh <span>♡</span></button>`);
      document.getElementById('back-to-day')!.addEventListener('click',()=>modals.close());sound.success();
    },1000);
  });
}
