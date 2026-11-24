const forward = ['KeyW', 'ArrowUp'];
const back = ['KeyS', 'ArrowDown'];
const left = ['KeyA', 'ArrowLeft'];
const right = ['KeyD', 'ArrowRight'];
const sprint = ['ShiftLeft', 'ShiftRight'];
const movementKeys = [...forward, ...back, ...left, ...right, ...sprint, 'Space'];

export class WalkInput {
  private keys = new Set<string>();
  private drag: number | null = null;
  private stick: number | null = null;
  private sprintPointer: number | null = null;
  private jumpPointer: number | null = null;
  private stickX = 0;
  private stickY = 0;
  yaw = 0;
  pitch = 0.19;
  /** When the camera was last turned by hand, in milliseconds. */
  private looked = -Infinity;

  constructor(
    view: HTMLElement,
    joystick: HTMLElement,
    sprintButton: HTMLButtonElement,
    jumpButton: HTMLButtonElement,
    dialogs: HTMLDialogElement[],
    reset: () => void,
    onJump?: () => void,
    onInteract?: () => void,
  ) {
    const paused = () => dialogs.some(dialog => dialog.open);
    const touch = matchMedia('(pointer: coarse)');
    const syncTouch = () => {
      joystick.hidden = sprintButton.hidden = jumpButton.hidden = !touch.matches;
    };
    syncTouch();
    touch.addEventListener('change', syncTouch);

    window.addEventListener('keydown', event => {
      if (paused() || event.altKey || event.ctrlKey || event.metaKey) return;
      if (movementKeys.includes(event.code)) {
        event.preventDefault();
        this.keys.add(event.code);
      }
      if (event.code === 'Space' && !event.repeat) onJump?.();
      if (event.code === 'KeyF' && !event.repeat) onInteract?.();
      if (event.code === 'KeyR' && !event.repeat) reset();
    });
    window.addEventListener('keyup', event => this.keys.delete(event.code));
    const clear = () => {
      this.keys.clear();
      this.drag = this.stick = this.sprintPointer = this.jumpPointer = null;
      updateStick(0, 0);
    };
    window.addEventListener('blur', clear);
    document.addEventListener('visibilitychange', clear);
    for (const dialog of dialogs) new MutationObserver(() => { if (dialog.open) clear(); }).observe(dialog, { attributeFilter: ['open'] });

    let previousX = 0, previousY = 0;
    view.addEventListener('pointerdown', event => {
      if (event.button !== 0 || this.drag !== null) return;
      this.drag = event.pointerId;
      previousX = event.clientX;
      previousY = event.clientY;
      view.setPointerCapture(event.pointerId);
      view.classList.add('walk-dragging');
    });
    view.addEventListener('pointermove', event => {
      if (event.pointerId !== this.drag) return;
      this.yaw -= (event.clientX - previousX) * 0.006;
      this.pitch = Math.max(-0.12, Math.min(0.66, this.pitch + (event.clientY - previousY) * 0.005));
      previousX = event.clientX;
      previousY = event.clientY;
      this.looked = performance.now();
    });
    view.addEventListener('lostpointercapture', () => { this.drag = null; view.classList.remove('walk-dragging'); });

    const updateStick = (x: number, y: number) => {
      const length = Math.max(1, Math.hypot(x, y));
      this.stickX = x / length;
      this.stickY = y / length;
      joystick.style.setProperty('--dx', `${this.stickX * 24}px`);
      joystick.style.setProperty('--dy', `${this.stickY * 24}px`);
    };
    const dragStick = (event: PointerEvent) => {
      if (this.stick !== event.pointerId) return;
      const bounds = joystick.getBoundingClientRect();
      updateStick((event.clientX - bounds.left - bounds.width / 2) / 33, (event.clientY - bounds.top - bounds.height / 2) / 33);
    };
    joystick.addEventListener('pointerdown', event => {
      if (this.stick !== null) return;
      this.stick = event.pointerId;
      joystick.setPointerCapture(event.pointerId);
      dragStick(event);
    });
    joystick.addEventListener('pointermove', dragStick);
    joystick.addEventListener('lostpointercapture', () => { this.stick = null; updateStick(0, 0); });
    sprintButton.addEventListener('pointerdown', event => {
      if (this.sprintPointer !== null) return;
      this.sprintPointer = event.pointerId;
      sprintButton.setPointerCapture(event.pointerId);
    });
    sprintButton.addEventListener('lostpointercapture', () => { this.sprintPointer = null; });
    jumpButton.addEventListener('pointerdown', event => {
      if (this.jumpPointer !== null) return;
      this.jumpPointer = event.pointerId;
      jumpButton.setPointerCapture(event.pointerId);
      if (!paused()) onJump?.();
    });
    jumpButton.addEventListener('lostpointercapture', () => { this.jumpPointer = null; });
    jumpButton.addEventListener('click', event => {
      if (event.detail === 0 && !paused()) onJump?.();
    });
  }

  /** True while she is looking around by hand, and for a moment after, so the camera does not pull away from the view she chose. */
  get looking() {
    return this.drag !== null || performance.now() - this.looked < 1400;
  }

  movement() {
    const any = (codes: string[]) => codes.some(key => this.keys.has(key));
    const x = this.stickX + Number(any(right)) - Number(any(left));
    const z = -this.stickY + Number(any(forward)) - Number(any(back));
    const length = Math.max(1, Math.hypot(x, z));
    return {
      x: x / length,
      z: z / length,
      sprint: this.sprintPointer !== null || any(sprint),
      handbrake: this.jumpPointer !== null || this.keys.has('Space'),
    };
  }
}
