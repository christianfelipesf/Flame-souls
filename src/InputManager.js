// Teclado + mouse (pointer lock) + controles de toque. Eventos são consumidos por passo de simulação.
// Rolagem/corrida no mesmo botão (como no DS1): toque curto = rolar ao SOLTAR, segurar = correr.
const TAP_FRAMES = 18; // < 0.3s

export class InputManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pending = [];
    this.events = new Set();
    this.moveX = 0; this.moveY = 0;
    this.lookX = 0; this.lookY = 0;
    this.block = false; this.dashHeld = false; this.dashFrames = 0;
    this.touch = { x: 0, y: 0, block: false, dash: false };
    this.debugToggle = false;
    this._bindKeyboard(); this._bindMouse(); this._bindTouch();
  }

  has(e) { return this.events.has(e); }
  push(e) { this.pending.push(e); }

  _dashDown() { if (!this.dashHeld) { this.dashHeld = true; this.dashFrames = 0; } }
  _dashUp() { if (this.dashHeld) { this.dashHeld = false; if (this.dashFrames < TAP_FRAMES) this.push('roll'); } }

  _bindKeyboard() {
    const map = { KeyJ: 'light', KeyK: 'heavy', KeyF: 'parry', KeyQ: 'lock', Tab: 'lock', KeyY: 'twohand', Digit2: 'twohand' };
    addEventListener('keydown', (e) => {
      if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      if (map[e.code]) this.push(map[e.code]);
      if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyL') this._dashDown();
      if (e.code === 'KeyH') this.debugToggle = !this.debugToggle;
      if (e.code === 'KeyR') this.push('restart');
    });
    addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyL') {
        if (!['Space', 'ShiftLeft', 'ShiftRight', 'KeyL'].some((k) => this.keys.has(k))) this._dashUp();
      }
    });
    addEventListener('blur', () => this.releaseAll());
  }

  _bindMouse() {
    const c = this.canvas;
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    // escuta no documento: a camada de toque (#touchzone) fica por cima do canvas
    addEventListener('mousedown', (e) => {
      if (document.pointerLockElement !== c) {
        if (this.allowLock && (e.target === c || e.target.id === 'touchzone')) this.lock();
        return;
      }
      if (e.button === 0) this.push('light');
      else if (e.button === 2) this.push('heavy');
      else if (e.button === 1) this.push('lock');
    });
    addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === c) { this.lookX += e.movementX; this.lookY += e.movementY; }
    });
  }

  _bindTouch() {
    const stick = document.getElementById('stick'), knob = document.getElementById('knob');
    let stickId = null, sx = 0, sy = 0, lookId = null, lx = 0, ly = 0;
    const R = 55;
    const zone = document.getElementById('touchzone');
    zone.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      document.body.classList.add('touch');
      if (e.clientX < innerWidth * 0.45 && stickId === null) {
        stickId = e.pointerId; sx = e.clientX; sy = e.clientY;
        stick.style.left = sx + 'px'; stick.style.top = sy + 'px'; stick.classList.add('on');
        knob.style.transform = 'translate(-50%,-50%)';
      } else if (lookId === null) { lookId = e.pointerId; lx = e.clientX; ly = e.clientY; }
      zone.setPointerCapture(e.pointerId);
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId === stickId) {
        let dx = e.clientX - sx, dy = e.clientY - sy;
        const l = Math.hypot(dx, dy);
        if (l > R) { dx *= R / l; dy *= R / l; }
        this.touch.x = dx / R; this.touch.y = -dy / R;
        knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      } else if (e.pointerId === lookId) {
        this.lookX += (e.clientX - lx) * 2.2; this.lookY += (e.clientY - ly) * 2.2;
        lx = e.clientX; ly = e.clientY;
      }
    });
    const end = (e) => {
      if (e.pointerId === stickId) { stickId = null; this.touch.x = this.touch.y = 0; stick.classList.remove('on'); }
      if (e.pointerId === lookId) lookId = null;
    };
    zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);

    const btn = (id, down, up) => {
      const el = document.getElementById(id);
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); document.body.classList.add('touch'); el.classList.add('down'); el.setPointerCapture(e.pointerId); down(); });
      const u = (e) => { el.classList.remove('down'); up && up(); };
      el.addEventListener('pointerup', u); el.addEventListener('pointercancel', u);
    };
    btn('bLight', () => this.push('light'));
    btn('bHeavy', () => this.push('heavy'));
    btn('bParry', () => this.push('parry'));
    btn('bLock', () => this.push('lock'));
    btn('bTwo', () => this.push('twohand'));
    btn('bRoll', () => this._dashDown(), () => this._dashUp());
    btn('bBlock', () => { this.touch.block = true; }, () => { this.touch.block = false; });
  }

  // chamado uma vez por passo de simulação (60 Hz)
  update() {
    this.events.clear();
    for (const e of this.pending) this.events.add(e);
    this.pending.length = 0;
    if (this.dashHeld) this.dashFrames++;
    const k = this.keys;
    let x = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0);
    let y = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0);
    if (x || y) { const l = Math.hypot(x, y); x /= l; y /= l; }
    else { x = this.touch.x; y = this.touch.y; }
    this.moveX = x; this.moveY = y;
    this.block = k.has('KeyE') || k.has('KeyI') || this.touch.block;
    // setas giram a câmera
    this.lookX += ((k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0)) * 9;
    this.lookY += ((k.has('ArrowDown') ? 1 : 0) - (k.has('ArrowUp') ? 1 : 0)) * 6;
  }
  // pede o pointer lock; o Chrome recusa logo depois de sair com Esc (devolve promessa rejeitada)
  lock() {
    try { const r = this.canvas.requestPointerLock?.(); r?.catch?.(() => this.onLockFail?.()); } catch { this.onLockFail?.(); }
  }
  // solta tudo (aba trocada, janela perdeu o foco): nada fica "preso" apertado
  releaseAll() {
    this.keys.clear(); this.dashHeld = false; this.dashFrames = 0; this.events.clear();
    this.touch.x = this.touch.y = 0; this.touch.block = this.touch.dash = false; this.lookX = this.lookY = 0;
    document.getElementById('stick')?.classList.remove('on');
    for (const el of document.querySelectorAll('.down')) el.classList.remove('down');
  }
  consumeLook() { const r = [this.lookX, this.lookY]; this.lookX = this.lookY = 0; return r; }
}
