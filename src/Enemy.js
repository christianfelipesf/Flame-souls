// Inimigos do castelo:
//  Boss     — Cavaleiro Carcomido, na arena atrás da névoa.
//  Skeleton — esqueleto com espada e broquel: se defende, rodeia e golpeia.
//  Archer   — esqueleto arqueiro: mantém distância e atira flechas com gravidade.
//  Giant    — brutamontes enorme na arena grande: couro grosso (o golpe quica), ondas de choque.
//  Duelist  — Duelista do Balde, duas espadas: rápido, fintas e esquivas — o exame de aparar.
import * as THREE from 'three';
import { Foe } from './Foe.js';
import { ENEMY_MOVES, EGUARD, SKELETON_MOVES, ARCHER_MOVES, AGUARD, GIANT_MOVES, PGUARD, PBLOCK, DUEL_MOVES, DGUARD } from './Moves.js';
import { DEG, DT } from './util.js';

const BOSS = {
  name: 'Cavaleiro Carcomido',
  rig: { style: 'hollow', scale: 1.2, bulk: 1.14, shield: false, weapon: { type: 'cleaver', len: 1.25, width: 0.2, guard: 0.13, cross: 0.24 } },
  base: EGUARD, moves: ENEMY_MOVES, zone: [-10.2, 10.2, -29.2, -9],
  radius: 0.48, mass: 2.2, hurt: { r: 0.36, y0: 0.3, y1: 2.0 },
  hp: 1100, stamina: 120, poise: 62, regen: 30, stride: 0.75, stepSfx: 'stepHeavy', boss: true,
  wakeSfx: 'growl', slump: 1, heal: 220,
};

export class Enemy extends Foe {
  constructor(game, spawn) { super(game, BOSS, spawn); }
  combo() {
    const p = this.player;
    if (p.dead) return;
    const d = this.distTo(p), r = Math.random();
    // combos que leem a distância: ficou perto → volta com o revés; recuou → estocada que avança
    if ((this.moveName === 'sweep' && this.f === 60) || (this.moveName === 'rebound' && this.reboundFrom === 'sweep' && this.f === 16)) {
      if (d < 3.4 && r < 0.55) this.pick('backhand');
      else if (d >= 3.4 && d < 6 && r < 0.5) this.pick('thrust');
    } else if (this.moveName === 'backhand' && this.f === 40) {
      if (d >= 3 && d < 6 && r < 0.4) this.pick('thrust'); else if (d < 3 && r < 0.25) this.pick('slam');
    } else if (this.moveName === 'thrust' && this.f === 56 && d < 3 && r < 0.35) this.pick('sweep');
  }
  behave(d, ang, off) {
    if (this.cooldown <= 0 && this.facingOk(off)) {
      let ok = false;
      if (d < 2.9) {
        const r = Math.random();
        ok = r < 0.5 ? this.pick('sweep') : r < 0.8 ? this.pick('slam') : this.pick('thrust');
      } else if (d < 5.2 && Math.random() < 0.03) ok = this.pick('thrust');
      else if (d > 4.5 && d < 7.5 && Math.random() < 0.012) ok = this.pick('leap');
      if (!ok && this.stamina < 45) this.cooldown = 30;
      if (ok) return;
    }
    this.moveAround(d, ang, 1.9, 3.3, 1.6, this.stamina < 45);
  }
}

// ------------------------------------------------------------------ esqueleto espadachim
const SKEL = {
  name: 'Esqueleto',
  rig: { style: 'skeleton', scale: 1, bulk: 0.9, shield: 'round', weapon: { type: 'sword', len: 0.82, width: 0.05, guard: 0.09, cross: 0.16 } },
  base: PGUARD, blockPose: PBLOCK, moves: SKELETON_MOVES, shieldR: 0.27,
  radius: 0.32, mass: 0.7, hurt: { r: 0.25, y0: 0.25, y1: 1.65 },
  hp: 190, stamina: 80, poise: 14, regen: 34, stability: 0.45, stride: 1, brittle: true,
  sense: 11, leash: 20, cool: [30, 60], turn: 4, wakeSfx: 'rattle', slump: 0.8,
};
export class Skeleton extends Foe {
  constructor(game, spawn) { super(game, SKEL, spawn); }
  reset(x, z, f) { super.reset(x, z, f); this.guardT = 0; }
  combo() {
    const p = this.player;
    if ((this.moveName === 'slash1' && this.f === 36) || (this.moveName === 'rebound' && this.reboundFrom === 'slash1' && this.f === 14)) {
      if (!p.dead && this.distTo(p) < 2.6 && Math.random() < 0.55) this.pick('slash2');
    }
  }
  behave(d, ang, off) {
    const p = this.player;
    const threat = p.state === 'action' && p.move.type === 'attack' && d < 3.2;
    // escudo: ergue quando o jogador ataca ou se aproxima com a guarda baixa
    if (threat && this.stamina > 15 && Math.random() < 0.85) this.guardT = 40;
    if (d < 4.5 && d > 2.2 && Math.random() < 0.01) this.guardT = 70;
    if (this.guardT > 0) this.guardT--;
    this.blocking = this.guardT > 0 && this.stamina > 6;
    if (threat && this.stamina > 25 && d < 2 && Math.random() < 0.04 && this.pick('backstep')) return;
    // em grupo eles se revezam: com dois já golpeando, os outros rondam um pouco mais longe
    const crowd = this.attackers() >= 2;
    if (this.cooldown <= 0 && this.facingOk(off, 30) && !threat && !crowd) {
      if (d < 2.1 && (Math.random() < 0.7 ? this.pick('slash1') : this.pick('chop'))) return;
    }
    if (crowd) this.moveAround(d, ang, 2.6, 3.4, 1.6, false);
    else this.moveAround(d, ang, 1.4, 2.0, this.blocking ? 1.4 : 2.2, this.stamina < 20);
  }
}

// ------------------------------------------------------------------ esqueleto arqueiro
const ARCH = {
  name: 'Esqueleto Arqueiro',
  rig: { style: 'skeleton', scale: 1, bulk: 0.88, shield: false, bow: true, weapon: null },
  base: AGUARD, moves: ARCHER_MOVES,
  radius: 0.3, mass: 0.6, hurt: { r: 0.24, y0: 0.25, y1: 1.65 },
  hp: 140, stamina: 70, poise: 8, regen: 30, stride: 1, brittle: true,
  sense: 18, leash: 26, cool: [50, 60], turn: 4, wakeSfx: 'rattle', slump: 0.6,
};
const _o = new THREE.Vector3(), _t = new THREE.Vector3(), _vel = new THREE.Vector3();
export class Archer extends Foe {
  constructor(game, spawn) { super(game, ARCH, spawn); }
  behave(d, ang, off) {
    const p = this.player;
    if (d < 3.2 && this.stamina > 20 && Math.random() < 0.05 && this.pick('backstep')) return;
    // jogador ocupado com outro inimigo (ou parado): atira mais depressa
    const busy = (p.state === 'action' && p.move.type === 'attack') || this.game.enemies.some((e) => e !== this && !e.dead && e.active && !e.cfg.bow && e.distTo(p) < 3);
    if (busy && this.cooldown > 20) this.cooldown -= 1;
    if (this.cooldown <= 0 && d < 20 && d > 2.5 && this.facingOk(off, 40) && this.sees(p)) { if (this.pick('shoot')) return; }
    // mantém distância: recua se o jogador chega perto, se aproxima se não tem visão
    const fx = Math.sin(ang), fz = Math.cos(ang);
    if (d < 6) this.locomote(-fx, -fz, 1.8, ang, 4);
    else if (d > 15 || !this.sees(p)) this.locomote(fx, fz, 1.8, ang, 4);
    else this.locomote(fz * this.strafeDir * 0.5, -fx * this.strafeDir * 0.5, 0.8, ang, 4);
  }
  animate() {
    super.animate();
    const n = this.rig.nocked;
    if (n) n.visible = this.moveName === 'shoot' && this.f >= 8 && this.f < 44;
  }
  // solta a flecha: mira no peito do jogador, compensando a queda e o movimento
  shoot() {
    const p = this.player, g = this.game;
    this.rig.handL.getWorldPosition(_o);
    _t.set(p.pos.x, 1.25, p.pos.z);
    const speed = 26, grav = 9.8 * 0.55;
    let tt = _o.distanceTo(_t) / speed;
    _t.x += p.vel.x * tt * 0.85; _t.z += p.vel.z * tt * 0.85; // antecipa quem anda em linha reta
    tt = _o.distanceTo(_t) / speed;
    _vel.subVectors(_t, _o).divideScalar(tt);
    _vel.y += 0.5 * grav * tt;
    // espalhamento: arqueiros não são perfeitos
    // parado = alvo fácil (quase sem erro); em movimento, mais espalhado
    const sp = Math.hypot(p.vel.x, p.vel.z) < 0.6 ? 0.25 : 0.9;
    _vel.x += (Math.random() - 0.5) * sp; _vel.y += (Math.random() - 0.5) * 0.4; _vel.z += (Math.random() - 0.5) * sp;
    _o.addScaledVector(_vel, 0.04 / speed);
    g.combat.fire(this, _o, _vel);
  }
}

// ------------------------------------------------------------------ gigante
const GIANT = {
  name: 'Gigante da Muralha',
  rig: { style: 'giant', scale: 2.35, bulk: 1.35, shield: false, weapon: { type: 'hammer', len: 1.1, width: 0.13 } },
  base: EGUARD, moves: GIANT_MOVES, zone: [16.4, 44.2, -8.2, 24.2],
  radius: 1.4, mass: 12, hurt: { r: 0.8, y0: 0.6, y1: 4.5 },
  hp: 1300, stamina: 200, poise: 160, regen: 40, stride: 0.7, stepSfx: 'stepHeavy', boss: true,
  tough: true, armor: 0.22, poiseArmor: 0.35, noCrit: true, weaponScale: 1.4,
  shock: { r: 3.3, dmg: 95, poise: 70 }, cool: [50, 70], turn: 2.2, stepShake: 0.07, heal: 220,
};
const _gp = new THREE.Vector3();
export class Giant extends Foe {
  constructor(game, spawn) { super(game, GIANT, spawn); }
  onWake() { this.game.sfx.play('roar'); this.game.shake(0.3); this.cooldown = 70; }
  step() {
    super.step();
    if (!this.stepped || this.dead) return;
    const fx = this.game.fx, B = this.bladeB, m = this.move;
    // carregando: brasas sobem da cabeça da marreta (aviso claro do golpe que vem)
    if (m && m.charge && this.f > m.charge[0] && this.f < m.charge[1]) {
      if (this.f === m.charge[0] + 1) this.game.sfx.play('ignite');
      for (let k = 0; k < 3; k++) fx.ember(B.x + (Math.random() - 0.5) * 0.6, B.y - 0.2, B.z + (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.8, 1.2 + Math.random() * 2, (Math.random() - 0.5) * 0.8, Math.random() < 0.5 ? 0xff6a1a : 0xffb040, 45);
    }
    // arrasta a marreta no chão enquanto anda: faíscas e raspar de ferro
    if (this.state === 'free' && this.active && B.y < 0.5 && Math.hypot(this.vel.x, this.vel.z) > 0.6 && Math.random() < 0.25) {
      fx.ember(B.x, 0.05, B.z, (Math.random() - 0.5) * 2, 0.8 + Math.random(), (Math.random() - 0.5) * 2, 0xffc070, 16);
      if (Math.random() < 0.12) this.game.sfx.play('drag');
    }
    void _gp;
  }
  combo() {
    const p = this.player;
    if (this.moveName === 'sweep' && this.f === 66 && !p.dead && this.distTo(p) < 7 && Math.random() < 0.6) this.pick('backhand');
  }
  behave(d, ang, off) {
    if (this.cooldown <= 0 && this.facingOk(off, 40)) {
      let ok = false;
      const r = Math.random();
      // perto demais (embaixo dele): chute ou pisão; no alcance: varrida, pancada ou o golpe carregado
      if (d < 3.0) ok = r < 0.35 ? this.pick('kick') : r < 0.7 ? this.pick('stomp') : this.pick('sweep');
      else if (d < 5.6) ok = r < 0.42 ? this.pick('sweep') : r < 0.72 ? this.pick('slam') : r < 0.88 ? this.pick('charge') : this.pick('stomp');
      else if (d < 11 && Math.random() < 0.02) ok = Math.random() < 0.6 ? this.pick('leap') : this.pick('charge');
      if (ok) return;
    }
    this.moveAround(d, ang, 2.6, 4.6, 1.9, false);
  }
}


// ------------------------------------------------------------------ zonas das novas arenas (ala oeste)
export const DUEL = [-40.4, -16.3, -31, -14.6];

// ------------------------------------------------------------------ duelista do balde
const DUELIST = {
  name: 'Duelista do Balde',
  rig: { style: 'knight', scale: 0.98, bulk: 0.88, shield: false, helm: 'bucket',
    tint: { plate: 0x7a6957, dark: 0x3a332c, cloth: 0xb0a080 },
    weapon: { type: 'sword', len: 0.74, width: 0.05, guard: 0.08, cross: 0.15 },
    weapon2: { type: 'sword', len: 0.7, width: 0.05, guard: 0.08, cross: 0.15 } },
  base: DGUARD, moves: DUEL_MOVES, zone: DUEL,
  radius: 0.34, mass: 0.9, hurt: { r: 0.27, y0: 0.25, y1: 1.66 },
  hp: 600, stamina: 130, poise: 10, regen: 55, stride: 1.15,
  cool: [6, 20], turn: 7, slump: 0.7, mini: true, heal: 160,
};
export class Duelist extends Foe {
  constructor(game, spawn) { super(game, DUELIST, spawn); }
  onWake() { this.pick('taunt'); this.cooldown = 20; }
  dodge() {
    if (Math.random() < 0.7) return this.pick('side', { dir: this.facing + (Math.random() < 0.5 ? 1 : -1) * Math.PI / 2 });
    return this.pick('hop');
  }
  combo() {
    const p = this.player; if (p.dead) return;
    const d = this.distTo(p), n = this.moveName, r = Math.random(), mv = this.move;
    const end = (mv.active || mv.active2 || [0, 18])[1] + 2; // logo depois do golpe passar
    if (this.f !== end) return;
    if (n === 'slashR') { if (d < 2.6) { if (r < 0.6) this.pick('slashL'); else if (r < 0.75) this.pick('cross'); } }
    else if (n === 'slashL') { if (d < 2.6) { if (r < 0.4) this.pick('slashR'); else if (r < 0.62) this.pick('cross'); else if (r < 0.8) this.pick('hop'); } }
    else if (n === 'feint') { if (d < 6.5 && r < 0.6) this.pick('lunge'); else if (d < 2.6 && r < 0.9) this.pick('slashR'); }
    else if (n === 'cross' && r < 0.5) this.dodge();
    else if (n === 'lunge' && d < 2.5 && r < 0.5) this.pick('slashL');
    else if (n === 'side' || n === 'hop') { // contra-ataque logo depois da esquiva
      if (r < 0.55) { if (d < 2.5) this.pick(r < 0.3 ? 'slashL' : 'slashR'); else if (d < 6.5) this.pick('lunge'); }
    }
  }
  behave(d, ang, off) {
    const p = this.player;
    // esquiva muito: lê o início do golpe do jogador
    const threat = p.state === 'action' && p.move.type === 'attack' && d < 3.4 && (!p.move.active || p.f < p.move.active[0]);
    if (threat && this.stamina > 14 && Math.random() < 0.3 && this.dodge()) return;
    if (this.cooldown <= 0 && this.facingOk(off, 40)) {
      const r = Math.random();
      if (d < 2.4 && (r < 0.18 ? this.pick('feint') : r < 0.58 ? this.pick('slashR') : r < 0.82 ? this.pick('slashL') : this.pick('cross'))) return;
      if (d >= 2.4 && d < 6.5 && Math.random() < 0.05 && this.pick('lunge')) return;
    }
    if (Math.random() < 0.006) this.strafeDir *= -1; // troca o lado de repente para flanquear
    this.moveAround(d, ang, 1.8, 2.5, 3.1, this.stamina < 18);
  }
}
void DEG; void DT;
