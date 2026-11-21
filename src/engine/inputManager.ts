export const touchFirst=matchMedia('(pointer: coarse)').matches;

export class InputManager {
  keys = new Set<string>();
  enabled = false;
  onBell = () => {};
  onInteract = () => {};
  onCamera = () => {};
  constructor() {
    window.addEventListener('keydown', e => {
      // Paused gameplay must not consume native keyboard actions inside dialogs.
      if (!this.enabled) return;
      if ((e.target as HTMLElement).matches('input, textarea')) return;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      this.keys.add(e.code);
      if (!e.repeat && this.enabled) {
        if (e.code === 'Space') this.onBell();
        if (e.code === 'KeyE') this.onInteract();
        if (e.code === 'KeyC') this.onCamera();
      }
    });
    window.addEventListener('keyup', e => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    document.addEventListener('visibilitychange', () => this.keys.clear());
  }
  bindTouch() {
    document.querySelectorAll<HTMLButtonElement>('[data-key]').forEach(button => {
      button.addEventListener('contextmenu', e => e.preventDefault());
      const key = button.dataset.key!;
      button.addEventListener('pointerdown', e => {
        e.preventDefault(); button.setPointerCapture(e.pointerId);
        this.keys.add(key); button.classList.add('pressed');
      });
      const release = () => { this.keys.delete(key); button.classList.remove('pressed'); };
      button.addEventListener('pointerup', release);
      button.addEventListener('pointercancel', release);
      button.addEventListener('lostpointercapture', release);
    });
  }
  get throttle() { return this.enabled ? Number(this.keys.has('KeyW') || this.keys.has('ArrowUp')) - Number(this.keys.has('KeyS') || this.keys.has('ArrowDown')) : 0; }
  get steer() { return this.enabled ? Number(this.keys.has('KeyD') || this.keys.has('ArrowRight')) - Number(this.keys.has('KeyA') || this.keys.has('ArrowLeft')) : 0; }
  get sprint() { return this.enabled && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')); }
}
