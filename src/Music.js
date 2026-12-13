// Trilha sonora original sintetizada em tempo real (WebAudio): coral, cordas em ostinato, metais,
// tímpanos/taikos e reverberação de salão. Duas músicas de chefe, vento ambiente no castelo,
// vinheta de vitória e de morte. Composição própria — nada copiado de outros jogos.

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// ------------------------------------------------------------------ composições
// cada compasso: acorde do coral (midi), raiz do ostinato, e melodia opcional (metais)
const KNIGHT = { // "Cavaleiro Carcomido" — Ré menor, 92 bpm
  bpm: 92,
  chords: [
    [[50, 53, 57, 62], 38], [[50, 53, 57, 62], 38], [[46, 50, 53, 58], 34], [[46, 50, 53, 58], 34],
    [[43, 50, 55, 58], 43], [[43, 50, 55, 58], 43], [[45, 52, 57, 61], 45], [[45, 52, 57, 61], 45],
  ],
  melody: [[62, 65], [64, 62], [62, 58], [60, 62], [58, 57], [55, 58], [57, 57], [57, null]],
  ost: [0, 12, 7, 12, 0, 12, 8, 7],
};
const GIANT = { // "Gigante da Muralha" — Dó menor, 74 bpm, pesado
  bpm: 74,
  chords: [
    [[48, 51, 55, 60], 36], [[48, 51, 55, 60], 36], [[44, 48, 51, 56], 32], [[44, 48, 51, 56], 32],
    [[41, 48, 53, 56], 41], [[41, 48, 53, 56], 41], [[43, 50, 55, 59], 43], [[43, 50, 55, 59], 43],
  ],
  melody: [[48, 51], [50, 48], [48, 44], [46, 48], [44, 43], [41, 44], [43, 43], [43, null]],
  ost: [0, 0, 12, 0, 7, 0, 12, 10],
  heavy: true,
};

export class Music {
  constructor(sfx) { this.sfx = sfx; this.cur = null; this.want = null; this.intensity = 0; this.target = 0; }
  // 0 = calmo … 1 = desesperado: acelera o tempo e acrescenta camadas conforme o jogador perde vida
  setIntensity(k) { this.target = Math.max(0, Math.min(1, k)); }

  init() {
    const c = this.sfx.ctx;
    if (!c || this.ctx) return;
    this.ctx = c;
    this.master = c.createGain(); this.master.gain.value = 0.32; this.master.connect(c.destination);
    // reverberação de salão de pedra (resposta ao impulso gerada)
    const len = c.sampleRate * 3.2, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    this.verb = c.createConvolver(); this.verb.buffer = ir;
    const wet = c.createGain(); wet.gain.value = 0.55; this.verb.connect(wet); wet.connect(this.master);
    // barramento da música (com fade) e do ambiente
    this.bus = c.createGain(); this.bus.gain.value = 0; this.bus.connect(this.master); this.bus.connect(this.verb);
    this.amb = c.createGain(); this.amb.gain.value = 0; this.amb.connect(this.master);
    this._wind();
    this.timer = setInterval(() => this._schedule(), 60);
  }

  // ------------------------------------------------------------------ instrumentos
  _env(g, t, a, peak, dur, rel) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.setValueAtTime(peak, t + Math.max(a, dur));
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a, dur) + rel);
  }
  choir(t, notes, dur, vol, out = this.bus) {
    const c = this.ctx;
    const g = c.createGain(); this._env(g, t, 0.7, vol, dur, 1.4);
    // formantes de "ah": dois picos de ressonância como uma voz humana
    const f1 = c.createBiquadFilter(); f1.type = 'peaking'; f1.frequency.value = 720; f1.Q.value = 2.5; f1.gain.value = 11;
    const f2 = c.createBiquadFilter(); f2.type = 'peaking'; f2.frequency.value = 1150; f2.Q.value = 3; f2.gain.value = 8;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200;
    f1.connect(f2); f2.connect(lp); lp.connect(g); g.connect(out);
    for (const m of notes) for (const det of [-9, 0, 8]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det + (Math.random() - 0.5) * 6;
      const vib = c.createOscillator(), vg = c.createGain(); vib.frequency.value = 4.6 + Math.random(); vg.gain.value = 5;
      vib.connect(vg); vg.connect(o.detune);
      o.connect(f1); o.start(t); o.stop(t + dur + 1.6); vib.start(t); vib.stop(t + dur + 1.6);
    }
  }
  strings(t, m, dur, vol) {
    const c = this.ctx, g = c.createGain(); this._env(g, t, 0.012, vol, dur * 0.6, 0.18);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600; lp.Q.value = 0.7;
    lp.connect(g); g.connect(this.bus);
    for (const det of [-6, 7]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det;
      o.connect(lp); o.start(t); o.stop(t + dur + 0.3);
    }
  }
  brass(t, m, dur, vol) {
    const c = this.ctx, g = c.createGain(); this._env(g, t, 0.09, vol, dur, 0.35);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2;
    lp.frequency.setValueAtTime(300, t); lp.frequency.exponentialRampToValueAtTime(1900, t + 0.12); lp.frequency.exponentialRampToValueAtTime(900, t + dur);
    lp.connect(g); g.connect(this.bus);
    for (const [k, det] of [[1, -5], [1, 5], [0.5, 0]]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m) * k; o.detune.value = det;
      o.connect(lp); o.start(t); o.stop(t + dur + 0.5);
    }
  }
  timp(t, m, vol) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(mtof(m) * 1.6, t); o.frequency.exponentialRampToValueAtTime(mtof(m), t + 0.06);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.3);
    o.connect(g); g.connect(this.bus); o.start(t); o.stop(t + 1.4);
    this._noise(t, 0.12, 400, vol * 0.5);
  }
  taiko(t, vol) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.25);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    o.connect(g); g.connect(this.bus); o.start(t); o.stop(t + 0.8);
    this._noise(t, 0.08, 900, vol * 0.6);
  }
  _noise(t, dur, cut, vol, out = this.bus, hp = false) {
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.sfx.noise;
    const f = c.createBiquadFilter(); f.type = hp ? 'highpass' : 'lowpass'; f.frequency.value = cut;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  swell(t, dur, vol) { // prato em crescendo para transições
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.sfx.noise; s.loop = true;
    const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 3000;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.4);
    s.connect(f); f.connect(g); g.connect(this.bus); s.start(t); s.stop(t + dur + 0.5);
  }
  _wind() {
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.sfx.noise; s.loop = true;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.6;
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 260;
    lfo.connect(lg); lg.connect(f.frequency);
    const g = c.createGain(); g.gain.value = 0.5;
    const lfo2 = c.createOscillator(), lg2 = c.createGain(); lfo2.frequency.value = 0.11; lg2.gain.value = 0.3;
    lfo2.connect(lg2); lg2.connect(g.gain);
    s.connect(f); f.connect(g); g.connect(this.amb);
    s.start(); lfo.start(); lfo2.start();
  }

  // ------------------------------------------------------------------ sequenciador
  play(name) {
    this.want = name;
    if (!this.ctx) return;
    if (this.cur && this.cur.name === name) return;
    const c = this.ctx, t = c.currentTime;
    const song = name === 'giant' ? GIANT : name === 'knight' ? KNIGHT : null;
    this.bus.gain.cancelScheduledValues(t);
    this.bus.gain.setValueAtTime(this.bus.gain.value, t);
    if (!song) { this.bus.gain.linearRampToValueAtTime(0, t + 2.5); this.cur = null; this._ambient(true); return; }
    this.bus.gain.linearRampToValueAtTime(1, t + 0.3);
    this._ambient(false);
    // entrada: golpe de tambor + coral em crescendo
    this.taiko(t + 0.05, 0.9); this.timp(t + 0.05, song.chords[0][1], 0.8);
    this.choir(t + 0.05, song.chords[0][0].map((m) => m + 12), 2.2, 0.05);
    this.cur = { name, song, step: 0, next: t + 60 / song.bpm * 2 };
  }
  stop() { this.play(null); }
  _ambient(on) {
    const t = this.ctx.currentTime;
    this.amb.gain.cancelScheduledValues(t); this.amb.gain.setValueAtTime(this.amb.gain.value, t);
    this.amb.gain.linearRampToValueAtTime(on ? 0.12 : 0.03, t + 3);
  }
  victory() {
    if (!this.ctx) return;
    this.stop();
    const t = this.ctx.currentTime + 0.4;
    // acorde maior que se abre (resolução), sem percussão
    this.choir(t, [50, 54, 57, 62, 66], 3.5, 0.045, this.master);
    this.choir(t, [50, 54, 57, 62, 66], 3.5, 0.03, this.verb);
  }
  death() {
    if (!this.ctx) return;
    this.stop();
    const c = this.ctx, t = c.currentTime + 0.3;
    this.choir(t, [41, 44, 48], 3, 0.05, this.verb);
    const o = c.createOscillator(), g = c.createGain(); o.type = 'sine';
    o.frequency.setValueAtTime(55, t); o.frequency.exponentialRampToValueAtTime(36, t + 3);
    g.gain.setValueAtTime(0.4, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.5);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 3.6);
  }

  _schedule(horizon) {
    const s = this.cur;
    if (!s || !this.ctx) return;
    const song = s.song;
    const h = horizon ?? this.ctx.currentTime + 0.25;
    while (s.next < h) {
      this.intensity += (this.target - this.intensity) * 0.04; // muda aos poucos, nota a nota
      const K = this.intensity;
      const e8 = 60 / (song.bpm * (1 + 0.28 * K)) / 2; // colcheia: até 28% mais rápido
      const t = s.next, i = s.step % 128, bar = (i / 8) | 0, beat = i % 8;
      const [chord, root] = song.chords[bar % 8], second = bar >= 8 || K > 0.7; // desesperado: metais sempre
      const vol = 1 + K * 0.45;
      // camadas extras: coral agudo, cordas em semicolcheias, percussão em todo tempo
      if (K > 0.3 && beat === 0) this.choir(t, chord.map((m) => m + 12), e8 * 8, 0.018 + K * 0.02);
      if (K > 0.55) this.strings(t + e8 / 2, root + 24 + song.ost[(beat + 3) % 8], e8 / 2, 0.028 * vol);
      if (K > 0.45 && beat % 2 === 1) song.heavy ? this.taiko(t, 0.3 + K * 0.3) : this.timp(t, root, 0.25 + K * 0.25);
      if (K > 0.75 && bar % 4 === 3 && beat === 4) this.swell(t, e8 * 4, 0.14);
      // coral: acorde por compasso (segunda metade dobra uma oitava acima)
      if (beat === 0) {
        this.choir(t, chord, e8 * 8, (second ? 0.034 : 0.04) * vol);
        if (second) this.choir(t, [chord[chord.length - 1] + 12], e8 * 8, 0.022);
      }
      // ostinato de cordas em colcheias
      const ost = song.ost[beat];
      this.strings(t, root + 12 + ost, e8, (song.heavy ? 0.05 : 0.045) * vol);
      if (song.heavy) this.strings(t, root + ost, e8, 0.04);
      // percussão
      if (song.heavy) {
        if (beat === 0 || beat === 3 || beat === 4) this.taiko(t, beat === 0 ? 0.85 : 0.55);
        if (beat === 0) this.brass(t, root, e8 * 1.5, 0.05);
        if (beat === 3) this.brass(t, root, e8, 0.04);
      } else {
        if (beat === 0) this.timp(t, root, 0.75);
        if (beat === 4) this.timp(t, root + 7, 0.45);
      }
      if (bar % 8 === 7 && beat >= 4) { this.timp(t, root, 0.35); this.timp(t + e8 / 2, root, 0.3); } // rufo
      if (bar % 8 === 7 && beat === 4) this.swell(t, e8 * 4, 0.12);
      // melodia dos metais na segunda metade
      if (second && (beat === 0 || beat === 4)) {
        const n = song.melody[bar % 8][beat === 0 ? 0 : 1];
        if (n !== null) this.brass(t, n, e8 * 4, (song.heavy ? 0.07 : 0.06) * vol);
      }
      s.step++; s.next += e8;
    }
  }
}
