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
    for (let k = 0; k < 70; k++) { const m = new THREE.Mesh(dg, dm); m.visible = false; m.renderOrder = 1; scene.add(m); this.decals.push(m); }
    this.di = 0;
    // anel da onda de choque
    this.rings = [];
    const rm = () => new THREE.MeshBasicMaterial({ color: 0xcbbfa8, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    for (let k = 0; k < 3; k++) { const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 32), rm()); m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m); this.rings.push({ m, t: 0, r: 1 }); }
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
