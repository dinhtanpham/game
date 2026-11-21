import type { Modals } from '../ui/modals';
import type { SoundManager } from '../audio/soundManager';
export function openStressRelief(modals:Modals,sound:SoundManager,onRelief:()=>number) {
  modals.open(`<div class="modal-kicker">MỘT KHOẢNG NGHỈ NHỎ</div><h2 id="modal-title">Để muộn phiền<br>ở lại đây.</h2><p>Không cần giữ mọi thứ trong lòng. Viết xuống rồi thả nó đi nhé.</p><label class="sr-only" for="worry">Điều làm bạn lo lắng</label><textarea id="worry" maxlength="280" placeholder="Hôm nay, điều làm mình lo là…"></textarea><p class="privacy-note" id="worry-note">Chỉ ở trên máy bạn · Không lưu, không gửi đi</p><button id="shred" class="primary full">Thả muộn phiền đi <span>↗</span></button><div id="shred-particles"></div>`);
  const note=document.getElementById('worry-note')!,privacy=note.textContent;
  document.getElementById('worry')!.addEventListener('input',()=>{note.textContent=privacy;note.classList.remove('hint');});
  const shredButton=document.getElementById('shred') as HTMLButtonElement;
  shredButton.addEventListener('click',()=>{
    const textarea=document.getElementById('worry') as HTMLTextAreaElement;
    if(!textarea.value.trim()){
      note.textContent='Viết vài chữ trước đã, rồi mình cùng thả đi nhé.';note.classList.add('hint');
      textarea.focus();return;
    }
    // Let the words visibly shred, then drop them from memory.
    sound.shred();textarea.readOnly=true;textarea.classList.add('shredding');
    window.setTimeout(()=>{textarea.value='';},800);
    shredButton.disabled=true;
    const particles=document.getElementById('shred-particles')!;
    for(let i=0;i<32;i++){const piece=document.createElement('i');piece.style.setProperty('--x',`${(Math.random()-.5)*350}px`);piece.style.setProperty('--r',`${Math.random()*720}deg`);piece.style.left=`${20+Math.random()*60}%`;particles.append(piece);}
    const gained=onRelief();
    window.setTimeout(()=>{
      // Skip if this shredder was closed, even if a new one has since been opened.
      if(modals.root.hidden||document.getElementById('shred')!==shredButton)return;
      modals.open(`<div class="sweet-flower">✳</div><div class="modal-kicker">GỬI BẠN MỘT CHÚT DỊU DÀNG</div><h2 id="modal-title">Bạn đã làm tốt<br>rồi mà.</h2><p>Không phải ngày nào cũng cần thật rực rỡ.<br>Chỉ cần bạn vẫn ở đây, chậm một chút cũng không sao.</p><p class="mood-gain">${gained>0?`Tâm trạng +${gained}% · Nhẹ lòng hơn rồi`:'Tâm trạng đã đầy · Cứ thả thêm nếu cần nhé'}</p><button class="primary full" id="back-to-day">Tiếp tục một ngày nhẹ tênh <span>♡</span></button>`);
      document.getElementById('back-to-day')!.addEventListener('click',()=>modals.close());sound.success();
    },1000);
  });
}
