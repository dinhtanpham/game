export class Modals {
  root:HTMLDivElement;
  onOpen=()=>{};
  onClose=()=>{};
  private previousFocus:HTMLElement|null=null;
  constructor() {
    this.root=document.createElement('div');this.root.className='modal-backdrop';this.root.hidden=true;document.body.append(this.root);
    this.root.addEventListener('pointerdown',e=>{if(e.target===this.root)this.close();});
    window.addEventListener('keydown',e=>{
      if(this.root.hidden)return;
      if(e.code==='Escape')this.close();
      if(e.code==='Tab'){
        const items=Array.from(this.root.querySelectorAll<HTMLElement>('button:not(:disabled),textarea,input,a[href]'));
        if(!items.length)return;
        const first=items[0],last=items[items.length-1];
        if(!this.root.contains(document.activeElement)){e.preventDefault();(e.shiftKey?last:first).focus();}
        else if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
        else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
      }
    });
  }
  open(content:string) {
    if(this.root.hidden)this.previousFocus=document.activeElement as HTMLElement;
    this.root.innerHTML=`<section class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><button class="close-modal icon-btn" aria-label="Đóng">×</button>${content}</section>`;
    this.root.hidden=false;this.onOpen();this.root.querySelector('.close-modal')!.addEventListener('click',()=>this.close());
    (this.root.querySelector<HTMLElement>('textarea, button:not(.close-modal):not(:disabled)') || this.root.querySelector<HTMLElement>('.close-modal'))?.focus();
  }
  close() {this.root.hidden=true;this.onClose();this.previousFocus?.focus();}
}
