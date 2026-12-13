import { Character } from './Character.js';
import { PLAYER_MOVES, PGUARD, PBLOCK } from './Moves.js';
import { DT, DEG, angleDiff } from './util.js';

const CFG = {
  rig: {
    style: 'knight', scale: 1, bulk: 1, shield: true,
    weapon: { type: 'sword', len: 0.92, width: 0.055, guard: 0.1, cross: 0.2, grip: 0.22 },
  },
  base: PGUARD, blockPose: PBLOCK, moves: PLAYER_MOVES,
  radius: 0.37, mass: 1, hurt: { r: 0.29, y0: 0.25, y1: 1.68 },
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

  reset(x, z, f) { super.reset(x, z, f); this.lockOn = false; this.lockTarget = null; this.setTwoHand(false); }

  // empunhar com as duas mãos: mais dano e poise, sem escudo
  setTwoHand(on) {
    this.twoHand = on;
    if (this.rig) { this.rig.twoHand = on; this.rig.shieldHand.visible = !on; this.rig.shieldBack.visible = on; }
    this.startBlend(10);
  }
  get shieldReady() { return !this.twoHand; }
  // duas mãos: um pouco mais de dano e equilíbrio, mas cada golpe cansa mais e não há escudo nem aparar
  get dmgMul() { return this.twoHand ? 1.12 : 1; }
  get poiseMul() { return this.twoHand ? 1.2 : 1; }
  get staminaMul() { return this.twoHand ? 1.2 : 1; }

  freePose(dst) {
    super.freePose(dst);
    if (this.twoHand && !this.sprinting) { dst.rAz = -14; dst.rEl = -30; dst.rRe = 0.6; dst.bY = 2; dst.bP = 44; dst.chY = 4; }
  }

  get target() { const e = this.lockTarget; return e && !e.dead ? e : null; }
  get lookTarget() {
    if (this.target) return this.target;
    let best = null, bd = 6;
    for (const e of this.game.enemies || []) if (!e.dead && e.active && this.distTo(e) < bd) { bd = this.distTo(e); best = e; }
    return best;
  }
  // escolhe o alvo do lock: perto, à frente da câmera e com linha de visão
  pickTarget(exclude) {
    const g = this.game, cy = g.cam.yaw + Math.PI;
    let best = null, bs = Infinity;
    for (const e of g.enemies) {
      if (e.dead || e === exclude || !e.rig.root.visible) continue;
      const d = this.distTo(e);
      if (d > 16) continue;
      const off = Math.abs(angleDiff(cy, this.angleTo(e)));
      if (off > 1.5 && d > 4) continue;
      this._eye ??= this.pos.clone(); this._eye2 ??= this.pos.clone();
      this._eye.set(this.pos.x, 1.5, this.pos.z); this._eye2.set(e.pos.x, 1.2 * e.rig.o.scale, e.pos.z);
      if (!g.world.sees(this._eye, this._eye2)) continue;
      const sc = d + off * 6;
      if (sc < bs) { bs = sc; best = e; }
    }
    return best;
  }

  trackAngle() {
    const t = this.target;
    if (this.lockOn && t) return this.angleTo(t);
    if (this.wish.mag > 0.2) return Math.atan2(this.wish.x, this.wish.z);
    return null;
  }

  canRiposte() {
    for (const e of this.game.enemies) {
      if (e.dead || e.moveName !== 'parried' || e.f < 4 || e.f > 98 || e.cfg.noCrit) continue;
      if (this.distTo(e) > 2.6) continue;
      if (Math.abs(angleDiff(this.facing, this.angleTo(e))) < 60 * DEG) return e;
    }
    return null;
  }

  // durante o hitstop os comandos entram no buffer (não se perdem)
  onFrozen() {
    const inp = this.game.input;
    for (const e of ['light', 'heavy', 'roll', 'parry']) if (inp.has(e) && this.state === 'action') this.queued = e;
  }

  canBackstab() {
    for (const e of this.game.enemies) {
      if (e.dead || e.invuln || e.cfg.noCrit || this.distTo(e) > 1.8) continue;
      const behind = Math.abs(angleDiff(e.facing, e.angleTo(this))) > 125 * DEG;
      if (behind && Math.abs(angleDiff(this.facing, this.angleTo(e))) < 45 * DEG) return e;
    }
    return null;
  }

  tryAction(e) {
    if (this.dead) return false;
    if (this.stamina <= 0) return false; // sem stamina: nada acontece (vulnerável)
    let prev = this.state === 'action' ? this.moveName : null;
    if (prev === 'rebound') prev = this.reboundFrom; // combo continua a partir do rebote
    if (e === 'light') {
      let en;
      if ((en = this.canRiposte())) {
        this.victim = en;
        this.facing = this.angleTo(en);
        this.startAction('riposte');
        en.pos.set(this.pos.x + Math.sin(this.facing) * 1.35, 0, this.pos.z + Math.cos(this.facing) * 1.35);
        en.facing = this.facing + Math.PI;
        en.lastDir = null; en.startAction('riposted');
        return true;
      }
      if ((en = this.canBackstab())) {
        this.victim = en;
        this.facing = this.angleTo(en);
        this.startAction('backstab');
        en.pos.set(this.pos.x + Math.sin(this.facing) * 1.0, 0, this.pos.z + Math.cos(this.facing) * 1.0);
        en.facing = this.facing;
        en.lastDir = null; en.startAction('backstabbed');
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
    if (inp.has('lock')) {
      if (this.lockOn) this.lockOn = false;
      else { this.lockTarget = this.pickTarget(); this.lockOn = !!this.lockTarget; }
    }
    if (this.lockOn && (!this.target || this.distTo(this.target) > 22)) {
      // alvo morreu ou sumiu: passa para o próximo por perto
      const old = this.lockTarget;
      this.lockTarget = old && old.dead ? this.pickTarget(old) : null;
      this.lockOn = !!this.lockTarget;
    }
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
