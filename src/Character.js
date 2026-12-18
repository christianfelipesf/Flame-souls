// Base de personagem: máquina de estados de ação com frames, stamina, poise, hitstop,
// blending de poses e locomoção procedural.
import * as THREE from 'three';
import { Rig } from './Rig.js';
import { Ragdoll } from './Ragdoll.js';
import { makePose, copyPose, lerpPose, sampleKeys } from './Pose.js';
import { makeReactions } from './Moves.js';
import { DEG, DT, clamp, curve, approachAngle, angleDiff, EASE } from './util.js';

export const ARENA = 10; // meia-largura da sala

export class Character {
  constructor(game, cfg) {
    this.game = game;
    this.cfg = cfg;
    this.rig = new Rig(cfg.rig);
    game.scene.add(this.rig.root);
    this.base = cfg.base;
    this.moves = Object.assign({}, cfg.moves, makeReactions(cfg.base));
    for (const k in this.moves) this.moves[k].name = k;
    this.radius = cfg.radius;
    this.hurt = cfg.hurt; // {r, y0, y1}
    this.maxHp = cfg.hp; this.maxStamina = cfg.stamina; this.maxPoise = cfg.poise;
    this.stability = cfg.stability || 0;
    this.mass = cfg.mass || 1;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.tgt = makePose(); this.out = makePose(this.base); this.from = makePose(this.base);
    this.bladeA = new THREE.Vector3(); this.bladeB = new THREE.Vector3();
    this.prevA = new THREE.Vector3(); this.prevB = new THREE.Vector3();
    this.hitSet = new Set();
    this.contactPt = new THREE.Vector3();
    this.reset(0, 0, 0);
  }

  reset(x, z, facing) {
    this.pos.set(x, 0, z); this.vel.set(0, 0, 0); this.facing = facing;
    this.hp = this.maxHp; this.stamina = this.maxStamina; this.poise = this.maxPoise;
    this.state = 'free'; this.move = null; this.f = 0; this.freeze = 0;
    this.regenDelay = 0; this.poiseTimer = 0; this.walkPhase = 0; this.blockW = 0;
    this.queued = null; this.pendingDeath = false; this.sprinting = false; this.blocking = false;
    copyPose(this.out, this.base); copyPose(this.from, this.base); this.blendT = 1; this.blendDur = 1;
    this.stepped = false; this.lastDir = null; this.clothSway = 0; this.bleedT = 0; this.burnT = 0; this.headYaw = 0; this.victim = null; this.hitSet.clear();
    this.ragdoll = null; this.lastHit = null; this.flinchT = 0; this.hitDir = null;
    this.rig.pelvis.position.x = this.rig.pelvis.position.z = 0;
    this.animate();
    this.prevA.copy(this.bladeA); this.prevB.copy(this.bladeB);
  }

  get dead() { return this.hp <= 0; }
  get moveName() { return this.move ? this.move.name : null; }
  inWin(w) { return !!w && this.state === 'action' && this.f >= w[0] && this.f <= w[1]; }
  get iframes() { return this.move && this.inWin(this.move.iframes); }
  get hyperArmor() { return this.move && this.inWin(this.move.ha); }
  get invuln() { return !!(this.move && this.move.invuln); }
  get parryActive() { return this.move && this.inWin(this.move.parry); }
  get hitboxActive() { return this.move && this.inWin(this.move.active); }
  get shieldReady() { return !!this.cfg.rig.shield; }
  get dmgMul() { return 1; }
  get poiseMul() { return 1; }
  get isBlocking() {
    if (!this.shieldReady || this.blockW < 0.5) return false;
    return this.state === 'free' ? this.blocking : !!(this.move && this.move.keepBlock);
  }

  forward(out) { return out.set(Math.sin(this.facing), 0, Math.cos(this.facing)); }
  angleTo(o) { return Math.atan2(o.pos.x - this.pos.x, o.pos.z - this.pos.z); }
  distTo(o) { return Math.hypot(o.pos.x - this.pos.x, o.pos.z - this.pos.z); }

  startAction(name, opts = {}) {
    const mv = this.moves[name];
    this.move = mv; this.state = 'action'; this.f = 0;
    this.moveDir = opts.dir !== undefined ? opts.dir : this.facing;
    this.hitSet.clear(); this.queued = null;
    if (mv.stamina) {
      this.stamina = Math.max(0, this.stamina - mv.stamina * (this.staminaMul || 1));
      this.regenDelay = this.stamina <= 0 ? 80 : 32; // exausto: espera maior para regenerar
    }
    if (name === 'roll' || name === 'rollAttack') this.game.fx?.dust(this.pos, 8, 0.9);
    this.startBlend(mv.blend !== undefined ? mv.blend : 4);
  }
  // Rebote: a arma bateu no corpo e volta pelo mesmo arco antes da recuperação.
  startRebound() {
    const mv = this.move;
    const cur = copyPose(makePose(), this.out);
    const back = sampleKeys(mv.keys, Math.max(0, this.f - (mv.reboundBack || 9)), makePose());
    const r = this.moves.rebound;
    r.keys = [[0, cur], [8, back, 'out'], [r.frames, this.base, 'io']];
    this.reboundFrom = mv.name;
    this.startAction('rebound');
    this.startBlend(1);
  }
  endAction() {
    this.state = 'free'; this.move = null; this.f = 0;
    this.startBlend(8);
  }
  startBlend(n) {
    copyPose(this.from, this.out);
    this.from.roll = this.from.roll % 360;
    this.blendT = 0; this.blendDur = Math.max(1, n);
  }

  die() {
    this.hp = 0;
    if (this.moveName === 'riposted' || this.moveName === 'backstabbed') this.pendingDeath = this.moveName === 'riposted' ? 'deathDown' : 'deathFront';
    else { this.startAction('death'); this.goLimp(); }
  }
  // o corpo vira ragdoll, empurrado pelo último golpe
  goLimp() {
    this.ragdoll = new Ragdoll(this, this.lastHit || new THREE.Vector3(0, 0.3, 0));
    this.vel.set(0, 0, 0);
  }

  // ---------------------------------------------------------------- passo de simulação
  step() {
    this.stepped = false;
    if (this.freeze > 0) { this.freeze--; this.onFrozen(); return; } // hitstop: tudo congela
    this.stepped = true;
    this.control();
    if (this.state === 'action') this.stepAction();
    this.stepResources();
    this.pos.addScaledVector(this.vel, DT);
    this.game.world?.collideCircle(this.pos, this.radius, !!this.isEnemy);
    this.animate();
  }

  stepAction() {
    const mv = this.move;
    this.f++;
    if (mv.events) for (const ev of mv.events) if (ev.f === this.f) this.game.onEvent(this, ev.type, ev);
    if (mv.sfx && mv.sfx[1] === this.f) this.game.sfx.play(mv.sfx[0]);
    if (mv.track && this.f >= mv.track[0] && this.f <= mv.track[1]) {
      const t = this.trackAngle();
      if (t !== null) this.facing = approachAngle(this.facing, t, mv.trackRate * DEG);
    }
    const sp = curve(mv.motion, this.f);
    const dir = mv.useDir ? this.moveDir : this.facing;
    this.vel.set(Math.sin(dir) * sp, 0, Math.cos(dir) * sp);
    if (this.f >= mv.frames) {
      if (this.pendingDeath) { const d = this.pendingDeath; this.pendingDeath = false; this.startAction(d); this.lastHit = null; this.goLimp(); }
      else if (mv.hold) { this.f = mv.frames; this.vel.set(0, 0, 0); }
      else this.endAction();
    }
  }

  stepResources() {
    if (this.dead) return;
    if (this.regenDelay > 0) this.regenDelay--;
    else if (this.state === 'free' && !this.sprinting) {
      const k = this.blocking ? 0.35 : 1; // escudo levantado regenera mais devagar
      this.stamina = Math.min(this.maxStamina, this.stamina + this.cfg.regen * DT * k);
    }
    if (++this.poiseTimer > 200) this.poise = this.maxPoise;
    const wantBlock = this.shieldReady && ((this.state === 'free' && this.blocking) || (this.move && this.move.keepBlock));
    this.blockW = clamp(this.blockW + (wantBlock ? 1 / 5 : -1 / 7), 0, 1);
  }

  // locomoção livre: vel desejada e virar
  locomote(wx, wz, speed, faceAngle, turnRate) {
    const k = (wx * wx + wz * wz) > 0.0001 ? 0.16 : 0.22; // inércia: acelera/freia com peso
    this.vel.x += (wx * speed - this.vel.x) * k;
    this.vel.z += (wz * speed - this.vel.z) * k;
    if (faceAngle !== null) this.facing = approachAngle(this.facing, faceAngle, turnRate * DEG);
  }

  // ---------------------------------------------------------------- animação
  freePose(dst) {
    copyPose(dst, this.base);
    const s = Math.hypot(this.vel.x, this.vel.z);
    const sf = Math.sin(this.facing), cf = Math.cos(this.facing);
    const fwd = (this.vel.x * sf + this.vel.z * cf) / Math.max(s, 0.01);
    const side = (this.vel.x * cf - this.vel.z * sf) / Math.max(s, 0.01);
    const w = clamp(s / 1.2, 0, 1);
    const before = Math.floor(this.walkPhase / Math.PI);
    this.walkPhase += DT * (3.2 + s * 1.55) * w;
    if (w > 0.5 && Math.floor(this.walkPhase / Math.PI) !== before) {
      this.game.sfx.play(this.cfg.stepSfx || 'step');
      if (this.sprinting || this.cfg.stepShake) this.game.fx?.dust(this.pos, this.cfg.stepShake ? 5 : 2, this.cfg.stepShake ? 1 : 0.5);
      // passos pesados fazem o chão tremer perto do jogador
      if (this.cfg.stepShake && this.game.player && this.distTo(this.game.player) < 9) this.game.shake(this.cfg.stepShake * (1 - this.distTo(this.game.player) / 9));
    }
    const ph = this.walkPhase;
    const A = clamp(s / 3.6, 0, 1.25) * 34 * this.cfg.stride;
    const sn = Math.sin(ph), cs = Math.cos(ph);
    // pernas: alterna passada à frente/lado
    dst.hRx = dst.hRx * (1 - w) - sn * A * fwd;
    dst.hLx = dst.hLx * (1 - w) + sn * A * fwd;
    dst.hRz = dst.hRz * (1 - w * 0.5) - sn * A * 0.45 * side;
    dst.hLz = dst.hLz * (1 - w * 0.5) + sn * A * 0.45 * side;
    // joelho dobra (perna sai do chão) quando a perna balança PARA FRENTE; antes estava invertido e parecia andar de ré
    dst.kR = dst.kR * (1 - w) + Math.min(50, Math.max(0, cs) * A * 1.25) + 6 * w;
    dst.kL = dst.kL * (1 - w) + Math.min(50, Math.max(0, -cs) * A * 1.25) + 6 * w;
    dst.pY += -Math.abs(sn) * 0.035 * w - 0.02 * w;
    dst.pYaw *= (1 - w * 0.6);
    dst.chY = dst.chY * (1 - w * 0.5) + sn * 6 * w;
    dst.chP += 1.2 * Math.sin(this.game.time * 2.1); // respiração
    if (this.sprinting) {
      const r = 1;
      dst.sp += 16 * r; dst.nk -= 8;
      dst.rAz = -40; dst.rEl = -50 + sn * 20; dst.rRe = 0.9; dst.bP = -10; dst.bY = -20;
      dst.lAz = 35; dst.lEl = -45 - sn * 20; dst.sY = 60;
    }
  }

  animate() {
    if (this.ragdoll) { this.animateRagdoll(); return; }
    if (this.state === 'action') sampleKeys(this.move.keys, this.f, this.tgt);
    else this.freePose(this.tgt);
    if (this.blockW > 0 && this.cfg.blockPose) {
      const b = this.cfg.blockPose, w = EASE.io(this.blockW);
      for (const k in b) this.tgt[k] += (b[k] - this.tgt[k]) * w;
    }
    if (this.blendT < this.blendDur) {
      this.blendT++;
      lerpPose(this.out, this.from, this.tgt, EASE.io(this.blendT / this.blendDur));
    } else copyPose(this.out, this.tgt);
    const spd = Math.hypot(this.vel.x, this.vel.z);
    this.rig.apply(this.out);
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.y = this.facing;
    this.lookAt();
    this.flinch();
    this.rig.root.updateMatrixWorld(true);
    this.rig.updateCaps();
    this.clothSway += (Math.min(0.6, spd * 0.1) - this.clothSway) * 0.08;
    this.rig.updateCloth(this.clothSway);
    this.prevA.copy(this.bladeA); this.prevB.copy(this.bladeB);
    this.rig.blade(this.bladeA, this.bladeB);
    this.game.combat?.constrainBlade(this);
  }

  animateRagdoll() {
    const r = this.ragdoll;
    if (this.stepped !== false) r.step();
    r.pose();
    this.pos.x = r.p[0].x; this.pos.z = r.p[0].z; this.vel.set(0, 0, 0);
    this.rig.updateCaps();
    this.rig.updateCloth(0);
    this.prevA.copy(this.bladeA); this.prevB.copy(this.bladeB);
    this.rig.blade(this.bladeA, this.bladeB);
  }

  // tranco procedural do golpe: o tronco cede na direção do impacto e volta com mola
  flinch() {
    if (!(this.flinchT > 0.01) || !this.hitDir) return;
    if (this.stepped) this.flinchT *= 0.86;
    const t = this.flinchT, e = Math.sin((1 - t) * Math.PI) * 0.6 + t * 0.4, k = (this.flinchK || 0.5) * e * 0.35;
    // direção do golpe no espaço local do personagem
    const c = Math.cos(this.facing), s = Math.sin(this.facing);
    const fwd = this.hitDir[0] * s + this.hitDir[1] * c, side = this.hitDir[0] * c - this.hitDir[1] * s;
    this.rig.chest.rotation.x += fwd * k; this.rig.chest.rotation.z -= side * k;
    this.rig.neck.rotation.x += fwd * k * 0.8; this.rig.spine.rotation.x += fwd * k * 0.4;
  }

  // cabeça acompanha o alvo (como uma pessoa olhando o oponente)
  lookAt() {
    const t = this.lookTarget, n = this.rig.neck;
    let want = 0;
    if (t && !t.dead && !this.dead && this.state !== 'action') want = clamp(angleDiff(this.facing, this.angleTo(t)), -1.0, 1.0) * 0.8;
    else if (t && !t.dead && this.move && this.move.type === 'attack') want = clamp(angleDiff(this.facing, this.angleTo(t)), -0.6, 0.6) * 0.5;
    this.headYaw = (this.headYaw || 0) + (want - (this.headYaw || 0)) * 0.12;
    n.rotation.y += this.headYaw;
  }
  get lookTarget() { return null; }

  // subclasses
  control() {}
  onFrozen() {}
  trackAngle() { return null; }
}
