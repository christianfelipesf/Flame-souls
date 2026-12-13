import { Character } from './Character.js';
import { PLAYER_MOVES, PGUARD, PBLOCK } from './Moves.js';
import { DT, DEG, angleDiff } from './util.js';

const CFG = {
  rig: {
    style: 'knight', scale: 1, bulk: 1, shield: true,
    weapon: { type: 'sword', len: 0.92, width: 0.055, guard: 0.1, cross: 0.2 },
  },
  base: PGUARD, blockPose: PBLOCK, moves: PLAYER_MOVES,
  radius: 0.37, hurt: { r: 0.29, y0: 0.25, y1: 1.68 },
  hp: 420, stamina: 100, poise: 26, regen: 46, stability: 0.55, stride: 1,
};

export class Player extends Character {
  constructor(game) {
    super(game, CFG);
    this.lockOn = false;
    this.sprintBlocked = false;
    this.wish = { x: 0, z: 0, mag: 0 };
    this.twoHand = false;
  }

  reset(x, z, f) { super.reset(x, z, f); this.lockOn = false; this.setTwoHand(false); }

  // empunhar com as duas mãos: mais dano e poise, sem escudo
  setTwoHand(on) {
    this.twoHand = on;
    if (this.rig) { this.rig.twoHand = on; this.rig.shieldHand.visible = !on; this.rig.shieldBack.visible = on; }
    this.startBlend(10);
  }
  get shieldReady() { return !this.twoHand; }
  get dmgMul() { return this.twoHand ? 1.35 : 1; }
  get poiseMul() { return this.twoHand ? 1.4 : 1; }

  freePose(dst) {
    super.freePose(dst);
    if (this.twoHand && !this.sprinting) { dst.rAz = -14; dst.rEl = -30; dst.rRe = 0.6; dst.bY = 2; dst.bP = 44; dst.chY = 4; }
  }

  get target() { const e = this.game.enemy; return e && !e.dead ? e : null; }

  trackAngle() {
    const t = this.target;
    if (this.lockOn && t) return this.angleTo(t);
    if (this.wish.mag > 0.2) return Math.atan2(this.wish.x, this.wish.z);
    return null;
  }

  canRiposte() {
    const e = this.target;
    if (!e || e.moveName !== 'parried' || e.f < 4 || e.f > 98) return false;
    if (this.distTo(e) > 2.6) return false;
    return Math.abs(angleDiff(this.facing, this.angleTo(e))) < 60 * DEG;
  }

  // durante o hitstop os comandos entram no buffer (não se perdem)
  onFrozen() {
    const inp = this.game.input;
    for (const e of ['light', 'heavy', 'roll', 'parry']) if (inp.has(e) && this.state === 'action') this.queued = e;
  }

  canBackstab() {
    const e = this.target;
    if (!e || e.invuln || this.distTo(e) > 1.8) return false;
    const behind = Math.abs(angleDiff(e.facing, e.angleTo(this))) > 125 * DEG;
    return behind && Math.abs(angleDiff(this.facing, this.angleTo(e))) < 45 * DEG;
  }

  tryAction(e) {
    if (this.dead) return false;
    if (this.stamina <= 0) return false; // sem stamina: nada acontece (vulnerável)
    let prev = this.state === 'action' ? this.moveName : null;
    if (prev === 'rebound') prev = this.reboundFrom; // combo continua a partir do rebote
    if (e === 'light') {
      if (this.canRiposte()) {
        const en = this.target;
        this.facing = this.angleTo(en);
        this.startAction('riposte');
        en.pos.set(this.pos.x + Math.sin(this.facing) * 1.35, 0, this.pos.z + Math.cos(this.facing) * 1.35);
        en.facing = this.facing + Math.PI;
        en.startAction('riposted');
        return true;
      }
      if (this.canBackstab()) {
        const en = this.target;
        this.facing = this.angleTo(en);
        this.startAction('backstab');
        en.pos.set(this.pos.x + Math.sin(this.facing) * 1.0, 0, this.pos.z + Math.cos(this.facing) * 1.0);
        en.facing = this.facing;
        en.startAction('backstabbed');
        return true;
      }
      if (prev === 'roll') this.startAction('rollAttack');
      else if (this.state === 'free' && this.sprinting) this.startAction('runAttack');
      else this.startAction(prev === 'light1' || prev === 'rollAttack' ? 'light2' : 'light1');
    } else if (e === 'heavy') {
      this.startAction('heavy');
    } else if (e === 'roll') {
      if (this.wish.mag > 0.2) {
        const d = Math.atan2(this.wish.x, this.wish.z);
        this.facing = d;
        this.startAction('roll', { dir: d });
      } else this.startAction('backstep');
    } else if (e === 'parry') {
      if (this.twoHand) return false;
      this.startAction('parry');
    }
    return true;
  }

  control() {
    const g = this.game, inp = g.input;
    this.wish = g.cam.toWorld(inp.moveX, inp.moveY);
    if (inp.has('lock')) this.lockOn = !this.lockOn && !!this.target && this.distTo(this.target) < 18;
    if (this.lockOn && !this.target) this.lockOn = false;
    if (this.dead) { this.vel.multiplyScalar(0.8); return; }
    if (inp.has('twohand') && this.state === 'free') this.setTwoHand(!this.twoHand);

    this.blocking = inp.block && !this.sprinting && !this.twoHand;
    for (const e of ['light', 'heavy', 'roll', 'parry']) {
      if (!inp.has(e)) continue;
      if (this.state === 'free') this.tryAction(e);
      else if (this.f >= (this.move.bufferFrom ?? 999)) this.queued = e; // buffer de input
    }

    if (this.state === 'action') {
      const m = this.move;
      if (this.queued && this.f >= (m.chainFrom ?? m.frames)) {
        const q = this.queued; this.queued = null;
        if (!this.tryAction(q)) this.endAction();
      } else if (m.cancel !== undefined && this.f >= m.cancel && !this.queued && this.wish.mag > 0.2) {
        this.endAction(); // recuperação terminou: movimento devolve o controle
      }
      if (this.state === 'action') return;
    }

    // ---- livre: andar / correr / bloquear
    const w = this.wish;
    if (this.stamina <= 0) this.sprintBlocked = true;
    if (!inp.dashHeld) this.sprintBlocked = false;
    this.sprinting = inp.dashHeld && inp.dashFrames >= 18 && w.mag > 0.3 && !this.sprintBlocked && !this.blocking;
    if (this.sprinting) { this.stamina = Math.max(0, this.stamina - 15 * DT); this.regenDelay = 18; }
    const t = this.lockOn ? this.target : null;
    let speed = this.sprinting ? 5.9 : this.blocking ? 1.7 : t ? 2.7 : 3.5;
    speed *= Math.min(1, w.mag);
    const nx = w.mag > 0.05 ? w.x / w.mag : 0, nz = w.mag > 0.05 ? w.z / w.mag : 0;
    let face = null, rate = 11;
    if (t && !this.sprinting) { face = this.angleTo(t); rate = 9; }
    else if (w.mag > 0.1) face = Math.atan2(nx, nz);
    this.locomote(nx, nz, speed, face, rate);
  }
}
