// Base dos inimigos: percepção (distância + linha de visão ou zona), perseguição, volta para casa.
import * as THREE from 'three';
import { Character } from './Character.js';
import { cleanRig } from './Models.js';
import { DEG, angleDiff } from './util.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3();

export class Foe extends Character {
  constructor(game, cfg, spawn) {
    super(game, cfg);
    this.isEnemy = true;
    this.name = cfg.name;
    this.spawn = spawn; // [x, z, facing]
    this.reset(...spawn);
  }
  reset(x, z, f) {
    if (this.spawn) [x, z, f] = this.spawn;
    super.reset(x, z, f);
    this.active = false; this.announced = false; this.cooldown = 60 + Math.random() * 40;
    this.strafeDir = Math.random() < 0.5 ? -1 : 1; this.strafeT = 0; this.wait = 0;
    if (this.rig.M) cleanRig(this.rig);
  }
  get player() { return this.game.player; }
  get lookTarget() { return this.active ? this.player : null; }
  trackAngle() { const p = this.player; return p.dead ? null : this.angleTo(p); }
  aggro(att) { if (att === this.player && this.inLeash(att)) this.active = true; }

  inZone(p) { const z = this.cfg.zone; return !z || (p.pos.x > z[0] && p.pos.x < z[1] && p.pos.z > z[2] && p.pos.z < z[3]); }
  inLeash(p) {
    if (this.cfg.zone) return this.inZone(p);
    return Math.hypot(p.pos.x - this.spawn[0], p.pos.z - this.spawn[1]) < (this.cfg.leash || 18);
  }
  sees(p) {
    _a.set(this.pos.x, 1.5 * this.rig.o.scale, this.pos.z); _b.set(p.pos.x, 1.4, p.pos.z);
    return this.game.world.sees(_a, _b);
  }

  pick(name) {
    const mv = this.moves[name];
    if (!mv || this.stamina < (mv.stamina || 0)) return false;
    this.startAction(name);
    this.cooldown = (this.cfg.cool || [40, 70])[0] + Math.random() * (this.cfg.cool || [40, 70])[1];
    return true;
  }

  control() {
    const p = this.player;
    this.blocking = false;
    if (this.dead) { this.vel.multiplyScalar(0.8); return; }
    if (this.state === 'action') { this.combo?.(); return; }
    if (!this.game.started || p.dead) { this.locomote(0, 0, 0, null, 0); return; }
    // percepção
    const d = this.distTo(p);
    if (!this.active) {
      if (this.cfg.zone ? this.inZone(p) : d < (this.cfg.sense || 10) && this.sees(p)) { this.active = true; this.onWake?.(); }
    } else if (!this.inLeash(p)) this.active = false;
    if (!this.active) { this.goHome(); return; }
    if (this.cooldown > 0) this.cooldown--;
    if (--this.strafeT <= 0) { this.strafeDir = Math.random() < 0.5 ? -1 : 1; this.strafeT = 90 + Math.random() * 140; }
    const ang = this.angleTo(p), off = Math.abs(angleDiff(this.facing, ang));
    this.behave(d, ang, off);
  }
  goHome() {
    const [x, z, f] = this.spawn;
    const dx = x - this.pos.x, dz = z - this.pos.z, dd = Math.hypot(dx, dz);
    if (dd > 0.4) this.locomote(dx / dd, dz / dd, 1.6, Math.atan2(dx, dz), 3);
    else this.locomote(0, 0, 0, f, 2);
  }
  // movimento padrão: aproxima, rodeia, recua
  moveAround(d, ang, near, far, speed = 1.6, tired = false) {
    const fx = Math.sin(ang), fz = Math.cos(ang);
    let mx = 0, mz = 0, sp = 0;
    if (d > far && !tired) { mx = fx; mz = fz; sp = d > far + 3 ? speed * 1.35 : speed; }
    else if (d < near || tired) { mx = -fx * 0.6 + fz * this.strafeDir * 0.6; mz = -fz * 0.6 - fx * this.strafeDir * 0.6; sp = speed * 0.62; }
    else { mx = fz * this.strafeDir; mz = -fx * this.strafeDir; sp = speed * 0.55; }
    this.locomote(mx, mz, sp, ang, this.cfg.turn || 3.2);
  }
  facingOk(off, deg = 35) { return off < deg * DEG; }
}
