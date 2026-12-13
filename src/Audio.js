// Sons sintetizados com WebAudio (nada para baixar). Peso do impacto vem muito do som.
export class Sfx {
  constructor() { this.ctx = null; }
  init() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    // celular: buffer de áudio maior (menos estalos/travadas quando o processador está ocupado)
    const mobile = matchMedia('(pointer: coarse)').matches;
    try { this.ctx = new AC({ latencyHint: mobile ? 'playback' : 'interactive' }); } catch { this.ctx = new AC(); }
    this.mobile = mobile;
    // aba escondida: pausa o áudio; ao voltar, retoma
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.ctx.suspend(); else this.ctx.resume(); });
    const len = this.ctx.sampleRate;
    this.noise = this.ctx.createBuffer(1, len, len);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.out = this.ctx.createGain(); this.out.gain.value = 0.7; this.out.connect(this.ctx.destination);
  }
  _noise(t, dur, type, f0, f1, gain, q = 1) {
    const c = this.ctx, src = c.createBufferSource(); src.buffer = this.noise;
    const fl = c.createBiquadFilter(); fl.type = type; fl.Q.value = q;
    fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(fl); fl.connect(g); g.connect(this.out);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
  }
  _tone(t, dur, type, f0, f1, gain) {
    const c = this.ctx, o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.out); o.start(t); o.stop(t + dur + 0.02);
  }
  play(name) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    switch (name) {
      case 'swing': this._noise(t, 0.16, 'bandpass', 500, 1600, 0.25, 2); break;
      case 'heavySwing': this._noise(t, 0.3, 'bandpass', 250, 900, 0.35, 1.5); break;
      case 'roll': this._noise(t, 0.28, 'lowpass', 600, 150, 0.3); this._tone(t + 0.12, 0.12, 'sine', 90, 50, 0.25); break;
      case 'hit': this._tone(t, 0.14, 'sine', 140, 45, 0.7); this._noise(t, 0.12, 'lowpass', 2000, 300, 0.5); break;
      case 'hitHeavy': this._tone(t, 0.25, 'sine', 110, 35, 0.9); this._noise(t, 0.22, 'lowpass', 1800, 200, 0.7); break;
      case 'block':
        this._tone(t, 0.35, 'triangle', 640, 600, 0.22); this._tone(t, 0.25, 'square', 1010, 980, 0.06);
        this._noise(t, 0.08, 'highpass', 3000, 2000, 0.3); this._tone(t, 0.1, 'sine', 120, 60, 0.4); break;
      case 'guardBreak':
        this._tone(t, 0.5, 'sawtooth', 300, 80, 0.2); this._noise(t, 0.3, 'lowpass', 1500, 200, 0.5); break;
      case 'parry':
        this._tone(t, 0.6, 'triangle', 1240, 1200, 0.25); this._tone(t, 0.5, 'sine', 1860, 1840, 0.15);
        this._noise(t, 0.06, 'highpass', 4000, 3000, 0.4); break;
      case 'slam': this._tone(t, 0.5, 'sine', 80, 28, 1.0); this._noise(t, 0.45, 'lowpass', 900, 80, 0.8); break;
      case 'step': this._noise(t, 0.09, 'lowpass', 500, 120, 0.22); this._noise(t + 0.01, 0.07, 'bandpass', 3200, 2600, 0.05, 6); break;
      case 'stepHeavy': this._noise(t, 0.14, 'lowpass', 300, 70, 0.4); this._tone(t, 0.12, 'sine', 70, 40, 0.25); this._noise(t + 0.02, 0.1, 'bandpass', 2200, 1800, 0.06, 5); break;
      case 'bone': this._noise(t, 0.12, 'bandpass', 2600, 1200, 0.5, 3); this._tone(t, 0.06, 'square', 900, 400, 0.08); this._noise(t + 0.04, 0.1, 'highpass', 3500, 2500, 0.2); break;
      case 'bow': this._tone(t, 0.12, 'triangle', 220, 120, 0.18); this._noise(t, 0.1, 'bandpass', 1800, 900, 0.15, 4); break;
      case 'thunk': this._noise(t, 0.08, 'lowpass', 1200, 300, 0.25); this._tone(t, 0.06, 'sine', 300, 150, 0.15); break;
      case 'roar': this._tone(t, 1.1, 'sawtooth', 90, 55, 0.25); this._noise(t, 1.0, 'lowpass', 700, 200, 0.4); break;
      case 'fog': this._tone(t, 1.2, 'sine', 440, 660, 0.08); this._tone(t, 1.2, 'sine', 330, 495, 0.06); break;
      case 'death': this._tone(t, 1.2, 'sine', 70, 30, 0.6); break;
      case 'burn': this._noise(t, 0.25, 'bandpass', 1400, 700, 0.18, 1.2); this._noise(t, 0.2, 'lowpass', 500, 200, 0.2); break;
      case 'ignite': this._noise(t, 0.6, 'lowpass', 300, 2400, 0.35); this._tone(t, 0.4, 'sine', 60, 40, 0.3); break;
      case 'heal': this._tone(t, 0.7, 'sine', 523, 784, 0.08); this._tone(t + 0.08, 0.8, 'sine', 659, 988, 0.06); this._tone(t + 0.16, 0.9, 'triangle', 784, 1175, 0.04); break;
      case 'rattle': for (let i = 0; i < 7; i++) this._noise(t + i * 0.045 + Math.random() * 0.02, 0.05, 'bandpass', 2400 + Math.random() * 1500, 1500, 0.22, 4); break;
      case 'growl': this._tone(t, 1.4, 'sawtooth', 62, 48, 0.2); this._tone(t, 1.4, 'sawtooth', 65, 50, 0.15); this._noise(t, 1.3, 'bandpass', 380, 220, 0.3, 2); break;
      case 'scrape': this._noise(t, 0.5, 'bandpass', 3200, 5200, 0.12, 6); this._tone(t, 0.5, 'triangle', 1900, 2300, 0.03); break;
      case 'clang': this._tone(t, 0.9, 'triangle', 1480, 1450, 0.14); this._tone(t, 0.7, 'sine', 2210, 2190, 0.08); this._noise(t, 0.05, 'highpass', 5000, 4000, 0.3); break;
      case 'heart': this._tone(t, 0.12, 'sine', 62, 40, 0.5); this._tone(t + 0.2, 0.14, 'sine', 58, 38, 0.38); break;
      case 'drag': this._noise(t, 0.18, 'bandpass', 2600, 1800, 0.08, 3); break;
      case 'jet': this._noise(t, 1.1, 'bandpass', 600, 1600, 0.4, 0.8); this._noise(t, 1.1, 'lowpass', 300, 200, 0.4); break;
    }
  }
}
