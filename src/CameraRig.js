// Câmera em terceira pessoa com órbita livre e lock-on.
import * as THREE from 'three';
import { clamp, angleDiff } from './util.js';

export class CameraRig {
  constructor(camera) {
    this.cam = camera;
    this.yaw = 0; this.pitch = 0.24; this.dist = 4.8;
    this.focus = new THREE.Vector3(); this.look = new THREE.Vector3();
    this.shakeAmt = 0;
    this._t = new THREE.Vector3(); this._l = new THREE.Vector3();
  }
  snap(player) {
    this.focus.copy(player.pos).y += 1.5; this.look.copy(this.focus);
    this.yaw = player.facing + Math.PI;
  }
  // input relativo à câmera -> vetor no mundo
  toWorld(mx, my) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const x = c * mx - s * my, z = -s * mx - c * my;
    return { x, z, mag: Math.min(1, Math.hypot(x, z)) };
  }
  shake(a) { this.shakeAmt = Math.min(0.4, this.shakeAmt + a); }

  update(dt, player, enemy, look, locked) {
    const k = 1 - Math.exp(-dt * 10);
    this._t.copy(player.pos).y += 1.5;
    this.focus.lerp(this._t, k);
    if (locked) {
      const want = Math.atan2(player.pos.x - enemy.pos.x, player.pos.z - enemy.pos.z);
      this.yaw += angleDiff(this.yaw, want) * (1 - Math.exp(-dt * 7));
      this.pitch += ((enemy.rig.o.scale > 1.8 ? 0.05 : 0.2) - this.pitch) * (1 - Math.exp(-dt * 5));
      this._l.copy(enemy.pos).y += 1.5 * Math.min(enemy.rig.o.scale, 1.6);
      this._l.lerp(this.focus, 0.62);
    } else {
      this.yaw -= look[0] * 0.0032;
      this.pitch = clamp(this.pitch + look[1] * 0.0026, -0.15, 1.1);
      this._l.copy(this.focus);
    }
    this.look.lerp(this._l, 1 - Math.exp(-dt * 12));
    const wantDist = locked && enemy.rig.o.scale > 1.8 ? 7.2 : 4.8; // gigante: câmera mais afastada
    this.dist += (wantDist - this.dist) * (1 - Math.exp(-dt * 3));
    const cp = Math.cos(this.pitch);
    const p = this.cam.position;
    p.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp).multiplyScalar(this.dist).add(this.focus);
    p.y = Math.max(p.y, 0.4);
    // colisão da câmera: aproxima do jogador quando um muro/coluna fica no caminho
    if (this.world) {
      const t = this.world.segHit(this.focus, p, 0.3);
      const want = t >= 0 ? Math.max(0.12, t - 0.03) : 1;
      this.pull = want < (this.pull ?? 1) ? want : Math.min(want, (this.pull ?? 1) + dt * 2.5);
      p.sub(this.focus).multiplyScalar(this.pull).add(this.focus);
    }
    if (this.shakeAmt > 0.001) {
      const s = this.shakeAmt;
      p.x += (Math.random() - 0.5) * s; p.y += (Math.random() - 0.5) * s;
      this.shakeAmt *= Math.exp(-dt * 14);
    }
    this.cam.lookAt(this.look);
  }
}
