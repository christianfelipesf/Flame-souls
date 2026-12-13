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
    // debug
    const lm = new THREE.LineBasicMaterial({ color: 0x00ff88, depthTest: false });
    this.dbg = new THREE.LineSegments(new THREE.BufferGeometry(), lm);
    this.dbg.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6 * 40), 3));
    this.dbg.frustumCulled = false; this.dbg.visible = false; this.dbg.renderOrder = 10;
    scene.add(this.dbg);
  }
  burst(pos, color, n, speed, dir) {
    for (let k = 0; k < n; k++) {
      const p = this.pool[this.i++ % this.pool.length];
      p.m.position.copy(pos); p.m.material.color.setHex(color); p.m.visible = true;
      p.v.set(Math.random() - 0.5, Math.random() * 0.8 + 0.2, Math.random() - 0.5).normalize();
      if (dir) p.v.multiplyScalar(0.55).add(dir).normalize();
      p.v.multiplyScalar(speed * (0.4 + Math.random() * 0.8));
      p.life = 18 + Math.random() * 14;
      p.m.scale.setScalar(0.6 + Math.random());
    }
  }
  step() {
    for (const p of this.pool) {
      if (p.life <= 0) continue;
      p.life--; p.v.y -= 9.8 * DT; p.m.position.addScaledVector(p.v, DT);
      if (p.m.position.y < 0.02) { p.m.position.y = 0.02; p.v.multiplyScalar(0.3); }
      if (p.life <= 0) p.m.visible = false;
    }
  }
  debug(chars, on) {
    this.dbg.visible = on;
    if (!on) return;
    const arr = this.dbg.geometry.attributes.position.array;
    let o = 0;
    const seg = (ax, ay, az, bx, by, bz) => { arr.set([ax, ay, az, bx, by, bz], o); o += 6; };
    for (const c of chars) {
      const A = c.bladeA, B = c.bladeB;
      seg(A.x, A.y, A.z, B.x, B.y, B.z);
      const r = c.hurt.r, x = c.pos.x, z = c.pos.z;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
        seg(px, c.hurt.y0, pz, px, c.hurt.y1, pz);
      }
    }
    for (; o < arr.length; o++) arr[o] = 0;
    this.dbg.geometry.attributes.position.needsUpdate = true;
    this.dbg.material.color.setHex(chars.some((c) => c.hitboxActive) ? 0xff3030 : 0x00ff88);
  }
}
