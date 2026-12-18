// Partículas baratas (pool fixo) + visualização de hitboxes para debug.
import * as THREE from 'three';
import { DT } from './util.js';

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.pool = [];
    const geo = new THREE.BoxGeometry(0.05, 0.05, 0.05);
    for (let i = 0; i < 90; i++) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
      m.visible = false; scene.add(m);
      this.pool.push({ m, v: new THREE.Vector3(), life: 0 });
    }
    this.i = 0;
    // manchas de sangue no chão (decalques reaproveitados)
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const blob = (x, y, r, a) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(70,4,4,${a})`); gr.addColorStop(0.7, `rgba(55,3,3,${a * 0.9})`); gr.addColorStop(1, 'rgba(40,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    blob(64, 64, 34, 0.95);
    for (let k = 0; k < 14; k++) { const a = Math.random() * 7, d = 20 + Math.random() * 30; blob(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 4 + Math.random() * 10, 0.9); }
    const bt = new THREE.CanvasTexture(c); bt.colorSpace = THREE.SRGBColorSpace;
    const dm = new THREE.MeshStandardMaterial({ map: bt, transparent: true, depthWrite: false, roughness: 0.25, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2 });
    const dg = new THREE.PlaneGeometry(1, 1); dg.rotateX(-Math.PI / 2);
    this.decals = [];
    for (let k = 0; k < 150; k++) { const m = new THREE.Mesh(dg, dm); m.visible = false; m.renderOrder = 1; scene.add(m); this.decals.push(m); }
    this.di = 0;
    // anel da onda de choque
    this.rings = [];
    const rm = () => new THREE.MeshBasicMaterial({ color: 0xcbbfa8, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    for (let k = 0; k < 3; k++) { const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 32), rm()); m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m); this.rings.push({ m, t: 0, r: 1 }); }
    // brasas/faíscas/fagulhas de cura: um único Points com mistura aditiva (uma chamada de desenho)
    const N = 640;
    this.eN = N; this.eI = 0;
    this.eVel = new Float32Array(N * 3); this.eLife = new Float32Array(N); this.eMax = new Float32Array(N);
    this.eBase = new Float32Array(N * 3); this.eGrav = new Float32Array(N);
    const eg = new THREE.BufferGeometry();
    const ep = new Float32Array(N * 3).fill(-999);
    eg.setAttribute('position', new THREE.BufferAttribute(ep, 3));
    eg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    const sc = document.createElement('canvas'); sc.width = sc.height = 32;
    const sg = sc.getContext('2d'), gr = sg.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    sg.fillStyle = gr; sg.fillRect(0, 0, 32, 32);
    this.embers = new THREE.Points(eg, new THREE.PointsMaterial({ size: 0.11, map: new THREE.CanvasTexture(sc), vertexColors: true,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
    this.embers.frustumCulled = false;
    scene.add(this.embers);
    this._c = new THREE.Color();
    // clarões de impacto
    const fc = document.createElement('canvas'); fc.width = fc.height = 64;
    const fg = fc.getContext('2d'), fr = fg.createRadialGradient(32, 32, 0, 32, 32, 32);
    fr.addColorStop(0, 'rgba(255,255,255,1)'); fr.addColorStop(0.25, 'rgba(255,255,255,0.7)'); fr.addColorStop(1, 'rgba(255,255,255,0)');
    fg.fillStyle = fr; fg.fillRect(0, 0, 64, 64);
    const ft = new THREE.CanvasTexture(fc);
    this.flashes = []; this.fi = 0;
    for (let k = 0; k < 8; k++) {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: ft, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      m.visible = false; scene.add(m); this.flashes.push({ m, t: 0, max: 7, size: 1 });
    }
    // rastros de lâmina (uma única malha com quadros reaproveitados)
    const TN = 96, tg = new THREE.BufferGeometry(), idx = [];
    for (let q = 0; q < TN; q++) idx.push(q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3);
    tg.setIndex(idx);
    tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TN * 12), 3));
    tg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(TN * 12), 3));
    this.trails = { n: TN, i: 0, geo: tg, pos: tg.attributes.position.array, col: tg.attributes.color.array, life: new Float32Array(TN), base: new Float32Array(TN * 3), max: 9, any: false };
    const tm = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    tm.frustumCulled = false; tm.renderOrder = 5; scene.add(tm);
    // debug
    const lm = new THREE.LineBasicMaterial({ color: 0x00ff88, depthTest: false });
    this.dbg = new THREE.LineSegments(new THREE.BufferGeometry(), lm);
    this.dbg.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6 * 600), 3));
    this.dbg.frustumCulled = false; this.dbg.visible = false; this.dbg.renderOrder = 10;
    scene.add(this.dbg);
  }
  decal(x, z, size) {
    const m = this.decals[this.di++ % this.decals.length];
    m.position.set(x, 0.006 + (this.di % 20) * 0.0004, z);
    m.rotation.y = Math.random() * 6.28; m.scale.set(size, 1, size * (0.7 + Math.random() * 0.5));
    m.visible = true;
  }
  // fagulha que sobe (fogo, brasas, cura): vel em m/s, vida em frames
  ember(x, y, z, vx, vy, vz, color, life, grav = 0) {
    const i = this.eI++ % this.eN, P = this.embers.geometry.attributes.position.array, C = this.embers.geometry.attributes.color.array;
    P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z;
    this.eVel[i * 3] = vx; this.eVel[i * 3 + 1] = vy; this.eVel[i * 3 + 2] = vz;
    this._c.setHex(color);
    this.eBase[i * 3] = this._c.r; this.eBase[i * 3 + 1] = this._c.g; this.eBase[i * 3 + 2] = this._c.b;
    C[i * 3] = this._c.r; C[i * 3 + 1] = this._c.g; C[i * 3 + 2] = this._c.b;
    this.eLife[i] = this.eMax[i] = life; this.eGrav[i] = grav;
  }
  // brilho de cura subindo em volta de alguém
  heal(pos, n = 26) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.28, r = 0.25 + Math.random() * 0.35;
      this.ember(pos.x + Math.cos(a) * r, 0.1 + Math.random() * 1.4, pos.z + Math.sin(a) * r, 0, 0.8 + Math.random() * 1.2, 0, Math.random() < 0.5 ? 0xffd37a : 0xc8ff9a, 50 + Math.random() * 40);
    }
  }
  stepEmbers() {
    const P = this.embers.geometry.attributes.position.array, C = this.embers.geometry.attributes.color.array, V = this.eVel;
    let any = false;
    for (let i = 0; i < this.eN; i++) {
      if (this.eLife[i] <= 0) continue;
      any = true;
      const l = --this.eLife[i];
      if (l <= 0) { P[i * 3 + 1] = -999; continue; }
      if (this.eGrav[i]) { V[i * 3 + 1] -= this.eGrav[i] * DT; if (P[i * 3 + 1] < 0.02 && V[i * 3 + 1] < 0) { P[i * 3 + 1] = 0.02; V[i * 3 + 1] *= -0.35; V[i * 3] *= 0.6; V[i * 3 + 2] *= 0.6; } }
      else { V[i * 3] += (Math.random() - 0.5) * 0.25; V[i * 3 + 2] += (Math.random() - 0.5) * 0.25; } // tremula no ar quente
      P[i * 3] += V[i * 3] * DT; P[i * 3 + 1] += V[i * 3 + 1] * DT; P[i * 3 + 2] += V[i * 3 + 2] * DT;
      const k = Math.min(1, l / (this.eMax[i] * 0.6));
      C[i * 3] = this.eBase[i * 3] * k; C[i * 3 + 1] = this.eBase[i * 3 + 1] * k * k; C[i * 3 + 2] = this.eBase[i * 3 + 2] * k * k;
    }
    if (any || this._eAny) { this.embers.geometry.attributes.position.needsUpdate = true; this.embers.geometry.attributes.color.needsUpdate = true; }
    this._eAny = any;
  }
  // faíscas de metal: voam na direção do golpe, caem com gravidade e quicam no chão
  sparks(pos, dir, n, speed = 5, hot = true) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.28, u = Math.random() * 2 - 1, r = Math.sqrt(1 - u * u), sp = speed * (0.3 + Math.random() * 0.9);
      let vx = Math.cos(a) * r, vy = u * 0.8 + 0.3, vz = Math.sin(a) * r;
      if (dir) { vx = vx * 0.5 + dir.x * 1.3; vy = vy * 0.6 + 0.3 + dir.y; vz = vz * 0.5 + dir.z * 1.3; }
      this.ember(pos.x, pos.y, pos.z, vx * sp, vy * sp, vz * sp, hot ? (Math.random() < 0.35 ? 0xfff2c8 : Math.random() < 0.6 ? 0xffc050 : 0xff8a2a) : 0xd8cfb4, 12 + Math.random() * 20, 9);
    }
  }
  // clarão curto no ponto do impacto (sprite aditivo que cresce e some)
  flash(pos, color, size) {
    const F = this.flashes[this.fi++ % this.flashes.length];
    F.m.position.copy(pos); F.m.material.color.setHex(color); F.size = size; F.t = F.max = 7; F.m.visible = true;
  }
  // poeira levantada (impacto no chão, rolamento, pisão)
  dust(pos, n, size = 1, color = 0x8a8072) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.28, r = Math.random() * 0.5 * size, sp = (0.6 + Math.random() * 1.6) * size;
      this.ember(pos.x + Math.cos(a) * r, 0.05 + Math.random() * 0.15, pos.z + Math.sin(a) * r, Math.cos(a) * sp, 0.3 + Math.random() * 0.8, Math.sin(a) * sp, color, 26 + Math.random() * 26);
    }
  }
  // essência subindo de quem morreu
  souls(pos, n = 34, h = 1) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.28, r = Math.random() * 0.4;
      this.ember(pos.x + Math.cos(a) * r, 0.2 + Math.random() * 0.9 * h, pos.z + Math.sin(a) * r, (Math.random() - 0.5) * 0.4, 0.7 + Math.random() * 1.6, (Math.random() - 0.5) * 0.4, Math.random() < 0.6 ? 0xffb35a : 0xfff0b0, 60 + Math.random() * 60);
    }
  }
  // rastro da lâmina: faixa entre a posição anterior e a atual da arma, esmaece em poucos quadros
  trail(c, color) {
    const T = this.trails, i = T.i++ % T.n, P = T.pos, o = i * 12;
    const a0 = c.prevA, b0 = c.prevB, a1 = c.bladeA, b1 = c.bladeB;
    if (a0.distanceToSquared(a1) > 4 || b0.distanceToSquared(b1) > 4) return; // teleporte/reset
    P[o] = a0.x; P[o + 1] = a0.y; P[o + 2] = a0.z; P[o + 3] = b0.x; P[o + 4] = b0.y; P[o + 5] = b0.z;
    P[o + 6] = b1.x; P[o + 7] = b1.y; P[o + 8] = b1.z; P[o + 9] = a1.x; P[o + 10] = a1.y; P[o + 11] = a1.z;
    T.life[i] = T.max; this._c.setHex(color); T.base[i * 3] = this._c.r; T.base[i * 3 + 1] = this._c.g; T.base[i * 3 + 2] = this._c.b;
  }
  stepTrails() {
    const T = this.trails, C = T.col; let any = false;
    for (let i = 0; i < T.n; i++) {
      if (T.life[i] <= 0) continue;
      any = true; const l = --T.life[i], k = l / T.max, kk = k * k * 0.6, o = i * 12;
      for (let v = 0; v < 4; v++) {
        // a borda da lâmina (ponta) brilha mais que a base
        const f = v === 1 || v === 2 ? kk : kk * 0.35;
        C[o + v * 3] = T.base[i * 3] * f; C[o + v * 3 + 1] = T.base[i * 3 + 1] * f; C[o + v * 3 + 2] = T.base[i * 3 + 2] * f;
      }
      if (l <= 0) T.pos.fill(0, o, o + 12);
    }
    if (any || T.any) { T.geo.attributes.position.needsUpdate = true; T.geo.attributes.color.needsUpdate = true; }
    T.any = any;
  }
  stepFlashes() {
    for (const F of this.flashes) {
      if (F.t <= 0) continue;
      F.t--; const k = 1 - F.t / F.max;
      F.m.scale.setScalar(F.size * (0.4 + k * 1.1)); F.m.material.opacity = 1 - k;
      if (F.t <= 0) F.m.visible = false;
    }
  }
  clearDecals() { for (const m of this.decals) m.visible = false; }
  ring(pos, r) {
    const R = this.rings.find((q) => q.t <= 0) || this.rings[0];
    R.t = 24; R.r = r; R.m.position.set(pos.x, 0.05, pos.z); R.m.visible = true;
  }
  burst(pos, color, n, speed, dir, blood) {
    for (let k = 0; k < n; k++) {
      const p = this.pool[this.i++ % this.pool.length];
      p.blood = !!blood && k % 4 === 0;
      p.m.position.copy(pos); p.m.material.color.setHex(color); p.m.visible = true;
      p.v.set(Math.random() - 0.5, Math.random() * 0.8 + 0.2, Math.random() - 0.5).normalize();
      if (dir) p.v.multiplyScalar(0.55).add(dir).normalize();
      p.v.multiplyScalar(speed * (0.4 + Math.random() * 0.8));
      p.life = 18 + Math.random() * 14;
      p.m.scale.setScalar(0.6 + Math.random());
    }
  }
  step() {
    this.stepRings();
    this.stepEmbers();
    this.stepTrails();
    this.stepFlashes();
    for (const p of this.pool) {
      if (p.life <= 0) continue;
      p.life--; p.v.y -= 9.8 * DT; p.m.position.addScaledVector(p.v, DT);
      if (p.m.position.y < 0.02) {
        if (p.blood) { p.blood = false; this.decal(p.m.position.x, p.m.position.z, 0.12 + Math.random() * 0.2); } // gotas pingam no chão
        p.m.position.y = 0.02; p.v.multiplyScalar(0.3);
      }
      if (p.life <= 0) p.m.visible = false;
    }
  }
  stepRings() {
    for (const R of this.rings) {
      if (R.t <= 0) continue;
      R.t--; const k = 1 - R.t / 24;
      R.m.scale.setScalar(0.3 + k * R.r); R.m.material.opacity = 0.55 * (1 - k);
      if (R.t <= 0) R.m.visible = false;
    }
  }
  debug(chars, on) {
    this.dbg.visible = on;
    if (!on) return;
    const arr = this.dbg.geometry.attributes.position.array;
    let o = 0;
    const seg = (ax, ay, az, bx, by, bz) => { arr.set([ax, ay, az, bx, by, bz], o); o += 6; };
    for (const c of chars) {
      if (o > arr.length - 6 * 24) break;
      const A = c.bladeA, B = c.bladeB;
      seg(A.x, A.y, A.z, B.x, B.y, B.z);
      for (const k of c.rig.caps) seg(k.A.x, k.A.y, k.A.z, k.B.x, k.B.y, k.B.z);
    }
    for (; o < arr.length; o++) arr[o] = 0;
    this.dbg.geometry.attributes.position.needsUpdate = true;
    this.dbg.material.color.setHex(chars.some((c) => c.hitboxActive) ? 0xff3030 : 0x00ff88);
  }
}
