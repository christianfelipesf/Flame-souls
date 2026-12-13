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

const DUEL = { // "Duelista do Balde" — Mi menor, 118 bpm: rápido, nervoso, cordas em semicolcheias
  bpm: 118,
  chords: [
    [[52, 55, 59, 64], 40], [[52, 55, 59, 64], 40], [[48, 52, 55, 60], 36], [[50, 54, 57, 62], 38],
    [[52, 55, 59, 64], 40], [[47, 51, 54, 59], 35], [[48, 52, 55, 60], 36], [[47, 51, 54, 59], 35],
  ],
  ost: [0, 7, 12, 7, 0, 7, 13, 12],
};

const SKEL = { // "Ossos do Pátio" — Lá frígio, 104 bpm: cravo seco, estalos de osso, coral grave
  bpm: 104,
  chords: [
    [[45, 48, 52, 57], 33], [[45, 48, 52, 57], 33], [[46, 50, 53, 58], 34], [[45, 48, 52, 57], 33],
    [[43, 47, 50, 55], 31], [[41, 45, 48, 53], 29], [[40, 44, 47, 52], 28], [[40, 44, 47, 52], 28],
  ],
  ost: [0, 12, 1, 12, 7, 12, 1, 3],
  skel: true,
};

export class Music {
  constructor(sfx) { this.sfx = sfx; this.cur = null; this.want = null; this.intensity = 0; this.target = 0; this.base = 0; this.heat = 0; }
  // 0 = calmo … 1 = desesperado: acelera o tempo e acrescenta camadas conforme o jogador perde vida
  // A intensidade final mistura a vida (base) com o "calor" do combate: levar golpe esquenta muito,
  // acertar esquenta um pouco, e o calor esfria sozinho em alguns segundos. Tudo segue aos poucos.
  setIntensity(k) { this.base = Math.max(0, Math.min(1, k)); }
  hit(kind) {
    if (!this.cur) return;
    this.heat = Math.min(1, this.heat + (kind === 'hurt' ? 0.45 : kind === 'parry' ? 0.3 : 0.15));
    if (kind === 'hurt' && this.ctx) { // acento: tímpano grave no tom atual
      const s = this.cur, root = s.song.chords[(((s.step % 128) / 8) | 0) % 8][1] + s.tr;
      this.timp(this.ctx.currentTime + 0.02, root, 0.5);
    }
  }

  init() {
    const c = this.sfx.ctx;
    if (!c || this.ctx) return;
    this.ctx = c;
    // celular: menos vozes por nota, reverberação mais curta e agendamento com folga maior
    // (a música não "engasga" quando um quadro do jogo demora)
    this.lite = !!this.sfx.mobile;
    this.master = c.createGain(); this.master.gain.value = 0.32; this.master.connect(c.destination);
    // reverberação de salão de pedra (resposta ao impulso gerada)
    const len = Math.round(c.sampleRate * (this.lite ? 1.9 : 3.2)), ir = c.createBuffer(2, len, c.sampleRate);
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
    this.timer = setInterval(() => this._schedule(), 50);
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
    const g = c.createGain(); this._env(g, t, 0.7, vol * (this.lite ? 1.22 : 1), dur, 1.4);
    // formantes de "ah": dois picos de ressonância como uma voz humana
    const f1 = c.createBiquadFilter(); f1.type = 'peaking'; f1.frequency.value = 720; f1.Q.value = 2.5; f1.gain.value = 11;
    const f2 = c.createBiquadFilter(); f2.type = 'peaking'; f2.frequency.value = 1150; f2.Q.value = 3; f2.gain.value = 8;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200;
    f1.connect(f2); f2.connect(lp); lp.connect(g); g.connect(out);
    // um só vibrato por acorde (antes era um oscilador extra por voz)
    const vib = c.createOscillator(), vg = c.createGain(); vib.frequency.value = 4.6 + Math.random(); vg.gain.value = 5;
    vib.connect(vg); vib.start(t); vib.stop(t + dur + 1.6);
    const dets = this.lite ? [-8, 7] : [-9, 0, 8];
    for (const m of notes) for (const det of dets) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det + (Math.random() - 0.5) * 6;
      vg.connect(o.detune);
      o.connect(f1); o.start(t); o.stop(t + dur + 1.6);
    }
  }
  strings(t, m, dur, vol) {
    const c = this.ctx, g = c.createGain(); this._env(g, t, 0.012, vol, dur * 0.6, 0.18);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1700 + this.intensity * 2600; lp.Q.value = 0.7; // mais brilho com a tensão
    lp.connect(g); g.connect(this.bus);
    for (const det of this.lite ? [0] : [-6, 7]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det;
      o.connect(lp); o.start(t); o.stop(t + dur + 0.3);
    }
  }
  brass(t, m, dur, vol) {
    const c = this.ctx, g = c.createGain(); this._env(g, t, 0.09, vol, dur, 0.35);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2;
    lp.frequency.setValueAtTime(300, t); lp.frequency.exponentialRampToValueAtTime(1900, t + 0.12); lp.frequency.exponentialRampToValueAtTime(900, t + dur);
    lp.connect(g); g.connect(this.bus);
    for (const [k, det] of this.lite ? [[1, 0], [0.5, 0]] : [[1, -5], [1, 5], [0.5, 0]]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m) * k; o.detune.value = det;
      o.connect(lp); o.start(t); o.stop(t + dur + 0.5);
    }
  }
  // cravo/alaúde seco (pinçado)
  pluck(t, m, vol) {
    const c = this.ctx, g = c.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 180;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(4200, t); lp.frequency.exponentialRampToValueAtTime(700, t + 0.3);
    hp.connect(lp); lp.connect(g); g.connect(this.bus);
    for (const [k, ty] of [[1, 'square'], [2, 'sawtooth']]) {
      const o = c.createOscillator(); o.type = ty; o.frequency.value = mtof(m) * k; o.detune.value = (Math.random() - 0.5) * 8;
      o.connect(hp); o.start(t); o.stop(t + 0.6);
    }
  }
  // estalo de osso (bloco de madeira seco)
  click(t, vol, hi = 1) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(1500 * hi, t); o.frequency.exponentialRampToValueAtTime(800 * hi, t + 0.03);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    o.connect(g); g.connect(this.bus); o.start(t); o.stop(t + 0.08);
    this._noise(t, 0.03, 5000, vol * 0.4, this.bus, true);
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
    const song = { giant: GIANT, knight: KNIGHT, skel: SKEL, duel: DUEL }[name] || null;
    // crossfade: a música atual some aos poucos no próprio barramento (as notas já agendadas terminam nele)
    // e a nova entra crescendo num barramento novo — nunca há corte seco
    const old = this.bus;
    old.gain.cancelScheduledValues(t); old.gain.setValueAtTime(old.gain.value, t);
    old.gain.linearRampToValueAtTime(0, t + (song ? 3 : 2.5));
    setTimeout(() => old.disconnect(), 4500);
    this.bus = c.createGain(); this.bus.gain.value = 0; this.bus.connect(this.master); this.bus.connect(this.verb);
    if (!song) { this.cur = null; this._ambient(true); return; }
    this.bus.gain.setValueAtTime(0, t); this.bus.gain.linearRampToValueAtTime(1, t + (this.cur ? 3 : 1.2));
    this._ambient(false);
    // entrada: golpe de tambor + coral em crescendo
    if (!song.skel) { this.taiko(t + 0.05, 0.9); this.timp(t + 0.05, song.chords[0][1], 0.8); this.choir(t + 0.05, song.chords[0][0].map((m) => m + 12), 2.2, 0.05); }
    else { this.click(t + 0.05, 0.4); this.click(t + 0.2, 0.3, 1.3); }
    // tr = transposição atual (sobe meio tom por compasso até o alvo); mel = melodia gerada
    this.cur = { name, song, step: 0, next: t + 60 / song.bpm * (song.skel ? 0.5 : 2), tr: Math.round(this.intensity * 5), mel: null, last: song.chords[0][0][3] + 12 };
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

  // Melodia procedural: a cada frase de 8 compassos, um passeio pelas notas do acorde (sem repetir igual)
  _melody(song) {
    const out = [];
    let n = this.cur.last;
    for (let b = 0; b < 8; b++) {
      const chord = song.chords[b][0].map((m) => m + 12), bar = [];
      for (let k = 0; k < 2; k++) {
        // nota do acorde (em várias oitavas) mais próxima de um passo aleatório
        const want = n + Math.round((Math.random() - 0.5) * 7);
        let best = chord[0], bd = 99;
        for (const c of chord) for (const o of [-12, 0, 12]) { const v = c + o; if (Math.abs(v - want) < bd && v >= 55 && v <= 77) { bd = Math.abs(v - want); best = v; } }
        bar.push(best); n = best;
      }
      out.push(bar);
    }
    out[7][1] = null; // respiração no fim da frase
    this.cur.last = n;
    return out;
  }

  _schedule(horizon) {
    const s = this.cur;
    if (!s || !this.ctx) return;
    const song = s.song;
    const now = this.ctx.currentTime;
    if (this.ctx.state !== 'running') return;
    // o jogo travou por um instante (comum no celular): pula as notas perdidas em vez de tocá-las
    // todas juntas de uma vez, e segue no tempo
    if (horizon === undefined && s.next < now - 0.05) s.next = now + 0.05;
    const h = horizon ?? now + (this.lite ? 0.8 : 0.35);
    const ramp = (a, b) => Math.max(0, Math.min(1, (this.intensity - a) / (b - a))); // entrada suave de camada
    while (s.next < h) {
      this.heat *= 0.985; // o calor do combate esfria (~6 s)
      this.target = Math.min(1, this.base + this.heat * 0.35);
      this.intensity += (this.target - this.intensity) * 0.03; // segue vida + combate aos poucos, nota a nota
      const K = this.intensity;
      const e8 = 60 / (song.bpm * (1 + 0.28 * K)) / 2; // colcheia: acelera até 28%
      const t = s.next, i = s.step % 128, bar = (i / 8) | 0, beat = i % 8;
      if (beat === 0) {
        // modulação: a cada compasso o tom sobe (ou desce) meio tom em direção ao alvo — até +5
        const want = Math.round(K * 5);
        if (s.tr < want) s.tr++; else if (s.tr > want) s.tr--;
        if (bar % 8 === 0) s.mel = this._melody(song);
      }
      const T = s.tr;
      const [chord0, root0] = song.chords[bar % 8];
      const chord = chord0.map((m) => m + T), root = root0 + T;
      const vol = 1 + K * 0.45;
      const ost = song.ost[beat];

      if (song.skel) {
        // ---- esqueletos: cravo em ostinato, estalos de osso, coral grave em pedal
        this.pluck(t, root + 12 + ost, 0.09 * vol);
        if (beat % 2 === 0) this.pluck(t, root + 24 + song.ost[(beat + 2) % 8], 0.055 * vol);
        if (beat === 0) this.choir(t, [root + 12, root + 19], e8 * 8, 0.03 * vol);
        this.click(t, beat % 4 === 0 ? 0.32 : beat % 2 ? 0.12 : 0.2, beat % 3 ? 1 : 1.35);
        if (beat === 3 || beat === 6) this.click(t + e8 / 2, 0.16, 1.6);
        // tensão crescente: cordas, tambor, coral agudo e melodia
        const a = ramp(0.15, 0.55), b = ramp(0.4, 0.85);
        if (a > 0.02) this.strings(t, root + ost, e8, 0.04 * a);
        if (a > 0.02 && (beat === 0 || beat === 3 || beat === 6)) this.taiko(t, 0.5 * a);
        if (b > 0.02 && beat === 0) this.choir(t, chord.map((m) => m + 12), e8 * 8, 0.03 * b);
        if (b > 0.02 && beat % 2 === 0 && s.mel) { const n = s.mel[bar % 8][beat < 4 ? 0 : 1]; if (n !== null && beat % 4 === 0) this.brass(t, n + T - 12, e8 * 3.5, 0.05 * b); }
      } else {
        // ---- chefes: coral por compasso, ostinato, percussão, metais
        const second = bar >= 8;
        if (beat === 0) {
          this.choir(t, chord, e8 * 8, (second ? 0.034 : 0.04) * vol);
          if (second) this.choir(t, [chord[chord.length - 1] + 12], e8 * 8, 0.022);
        }
        this.strings(t, root + 12 + ost, e8, (song.heavy ? 0.05 : 0.045) * vol);
        if (song.heavy) this.strings(t, root + ost, e8, 0.04);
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
        // camadas que crescem continuamente com a tensão
        const a = ramp(0.2, 0.6), b = ramp(0.45, 0.9), m = Math.max(second ? 1 : 0, ramp(0.5, 0.85));
        if (a > 0.02 && beat === 0) this.choir(t, chord.map((x) => x + 12), e8 * 8, 0.038 * a);
        if (b > 0.02) this.strings(t + e8 / 2, root + 24 + song.ost[(beat + 3) % 8], e8 / 2, 0.03 * b);
        if (a > 0.02 && beat % 2 === 1) song.heavy ? this.taiko(t, 0.55 * a) : this.timp(t, root, 0.45 * a);
        if (b > 0.5 && bar % 4 === 3 && beat === 4) this.swell(t, e8 * 4, 0.14 * b);
        // melodia (procedural) dos metais: segunda metade, ou sempre quando a vida está baixa
        if (m > 0.02 && (beat === 0 || beat === 4) && s.mel) {
          const n = s.mel[bar % 8][beat === 0 ? 0 : 1];
          if (n !== null) this.brass(t, n + T - (song.heavy ? 12 : 0), e8 * 4, (song.heavy ? 0.07 : 0.06) * vol * m);
        }
      }
      s.step++; s.next += e8;
    }
  }
}
