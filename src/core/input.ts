/**
 * Klavye, fare (pointer lock / sürükleme), dokunmatik bakış ve ekran üstü
 * yön tuşları (çok parmaklı, pointerId ile izlenir).
 */
export class Input {
  private keys = new Set<string>();
  private padX = 0; private padZ = 0;
  runToggle = false;
  lookX = 0; lookY = 0;
  jumpQueued = false; interactQueued = false; camQueued = false; mapQueued = false; escQueued = false;
  digits: number[] = [];
  /** Oyun dışı (giriş ekranı gibi) metin girişi sırasında oyun tuşlarını yok say. */
  enabled = true;
  private lookPointer: number | null = null;
  private lx = 0; private ly = 0;
  private dragMoved = false;
  readonly coarse = matchMedia('(pointer:coarse)').matches;

  constructor(private canvas: HTMLElement) {
    addEventListener('keydown', e => {
      if (!this.enabled || (e.target instanceof HTMLElement && e.target.closest('dialog, input, select'))) return;
      if (e.code === 'Space' && e.target instanceof HTMLButtonElement) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'KeyE') this.interactQueued = true;
      if (e.code === 'KeyC') this.camQueued = true;
      if (e.code === 'KeyM') this.mapQueued = true;
      if (e.code === 'Escape') this.escQueued = true;
      if (/^(Digit|Numpad)[1-9]$/.test(e.code)) this.digits.push(Number(e.code.slice(-1)));
      if (e.code === 'Space') this.jumpQueued = true;
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    const reset = () => { this.keys.clear(); this.padX = this.padZ = 0; this.lookPointer = null; this.setPadUi(0, 0); };
    addEventListener('blur', reset);
    document.addEventListener('visibilitychange', () => { if (document.hidden) reset(); });
    addEventListener('contextmenu', e => e.preventDefault());

    // Fare: tıkla = pointer lock; kilitli değilken sağ/sol sürükle = kamerayı döndür
    canvas.addEventListener('click', () => {
      if (!this.coarse && !this.dragMoved) canvas.requestPointerLock?.();
    });
    document.addEventListener('mousemove', e => {
      if (document.pointerLockElement === canvas) { this.lookX += e.movementX; this.lookY += e.movementY; }
    });
    canvas.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse') {
        this.dragMoved = false;
        if (document.pointerLockElement !== canvas) { this.lookPointer = e.pointerId; this.lx = e.clientX; this.ly = e.clientY; canvas.setPointerCapture?.(e.pointerId); }
      } else if (this.lookPointer === null) {
        this.lookPointer = e.pointerId; this.lx = e.clientX; this.ly = e.clientY; canvas.setPointerCapture?.(e.pointerId);
      }
    });
    canvas.addEventListener('pointermove', e => {
      if (e.pointerId !== this.lookPointer) return;
      const dx = e.clientX - this.lx, dy = e.clientY - this.ly;
      if (Math.abs(dx) + Math.abs(dy) > 3) this.dragMoved = true;
      const s = e.pointerType === 'mouse' ? 1 : 1.9;
      this.lookX += dx * s; this.lookY += dy * s; this.lx = e.clientX; this.ly = e.clientY;
    });
    const endLook = (e: PointerEvent) => { if (e.pointerId === this.lookPointer) this.lookPointer = null; };
    canvas.addEventListener('pointerup', endLook); canvas.addEventListener('pointercancel', endLook);

    this.bindPad(); this.bindButtons();
  }

  private setPadUi(x: number, z: number): void {
    const t = 0.35;
    document.querySelector('#pad .up')?.classList.toggle('on', z > t);
    document.querySelector('#pad .down')?.classList.toggle('on', z < -t);
    document.querySelector('#pad .leftkey')?.classList.toggle('on', x < -t);
    document.querySelector('#pad .rightkey')?.classList.toggle('on', x > t);
    const knob = document.querySelector<HTMLElement>('#pad .knob');
    if (knob) knob.style.transform = `translate(${x * 34}px, ${-z * 34}px)`;
  }

  private bindPad(): void {
    const pad = document.getElementById('pad');
    if (!pad) return;
    let id: number | null = null;
    const apply = (e: PointerEvent) => {
      const r = pad.getBoundingClientRect();
      let dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
      let dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
      const m = Math.hypot(dx, dy);
      if (m > 1) { dx /= m; dy /= m; }
      const dz = Math.hypot(dx, dy) < 0.16 ? 0 : 1;      // ölü bölge
      this.padX = dx * dz; this.padZ = -dy * dz;
      this.setPadUi(this.padX, this.padZ);
    };
    pad.addEventListener('pointerdown', e => { e.preventDefault(); id = e.pointerId; pad.setPointerCapture(e.pointerId); apply(e); });
    pad.addEventListener('pointermove', e => { if (e.pointerId === id) apply(e); });
    const end = (e: PointerEvent) => { if (e.pointerId !== id) return; id = null; this.padX = this.padZ = 0; this.setPadUi(0, 0); };
    pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end); pad.addEventListener('lostpointercapture', end);
  }

  private bindButtons(): void {
    const on = (sel: string, fn: () => void) => {
      const el = document.querySelector<HTMLElement>(sel);
      el?.addEventListener('pointerdown', e => { e.preventDefault(); fn(); });
    };
    on('[data-action=jump]', () => { this.jumpQueued = true; });
    on('[data-action=use]', () => { this.interactQueued = true; });
    on('[data-action=cam]', () => { this.camQueued = true; });
    on('[data-action=map]', () => { this.mapQueued = true; });
    on('[data-action=run]', () => {
      this.runToggle = !this.runToggle;
      document.querySelector('[data-action=run]')?.classList.toggle('active', this.runToggle);
    });
    on('#interact', () => { this.interactQueued = true; });
  }

  get running(): boolean { return this.runToggle || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'); }

  /** x = sağ, z = ileri; uzunluk <= 1 */
  getMove(): { x: number; z: number } {
    let x = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    let z = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const m = Math.hypot(x, z);
    if (m > 1) { x /= m; z /= m; }
    x += this.padX; z += this.padZ;
    const n = Math.hypot(x, z);
    if (n > 1) { x /= n; z /= n; }
    return { x, z };
  }

  consumeLook(): { x: number; y: number } {
    const r = { x: this.lookX, y: this.lookY }; this.lookX = this.lookY = 0; return r;
  }
}
