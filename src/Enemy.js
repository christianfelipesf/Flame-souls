// Inimigo: cavaleiro carcomido, grande e lento. IA simples: persegue, rodeia e ataca em intervalos.
import { Character } from './Character.js';
import { ENEMY_MOVES, EGUARD } from './Moves.js';
import { DEG, angleDiff } from './util.js';

const CFG = {
  rig: {
    style: 'hollow', scale: 1.2, bulk: 1.14, shield: false,
    weapon: { type: 'cleaver', len: 1.25, width: 0.2, guard: 0.13, cross: 0.24 },
  },
  base: EGUARD, moves: ENEMY_MOVES,
  radius: 0.48, hurt: { r: 0.36, y0: 0.3, y1: 2.0 },
  hp: 1100, stamina: 120, poise: 62, regen: 30, stride: 0.75, stepSfx: 'stepHeavy',
};

export class Enemy extends Character {
  constructor(game) {
    super(game, CFG);
    this.name = 'Cavaleiro Carcomido';
  }
  reset(x, z, f) {
    super.reset(x, z, f);
    this.cooldown = 90; this.strafeDir = 1; this.strafeT = 0; this.wait = 0;
  }

  trackAngle() { const p = this.game.player; return p.dead ? null : this.angleTo(p); }

  pick(name) {
    const mv = this.moves[name];
    if (this.stamina < mv.stamina) return false;
    this.startAction(name);
    this.cooldown = 40 + Math.random() * 70;
    return true;
  }

  control() {
    const p = this.game.player;
    if (this.dead) { this.vel.multiplyScalar(0.8); return; }
    if (this.state === 'action') {
      // combo: varredura pode emendar num golpe de volta
      if ((this.moveName === 'sweep' && this.f === 60) || (this.moveName === 'rebound' && this.reboundFrom === 'sweep' && this.f === 16)) {
        if (!p.dead && this.distTo(p) < 4 && Math.random() < 0.45) this.pick('backhand');
      }
      return;
    }
    if (!this.game.started) { this.locomote(0, 0, 0, null, 0); return; }
    const d = this.distTo(p), ang = this.angleTo(p);
    const off = Math.abs(angleDiff(this.facing, ang));
    if (p.dead) { this.locomote(0, 0, 0, null, 0); return; }
    if (this.cooldown > 0) this.cooldown--;
    if (--this.strafeT <= 0) { this.strafeDir = Math.random() < 0.5 ? -1 : 1; this.strafeT = 100 + Math.random() * 140; }

    // decisão de ataque
    if (this.cooldown <= 0 && off < 35 * DEG) {
      let ok = false;
      if (d < 2.9) {
        const r = Math.random();
        ok = r < 0.5 ? this.pick('sweep') : r < 0.8 ? this.pick('slam') : this.pick('thrust');
      } else if (d < 5.2 && Math.random() < 0.03) ok = this.pick('thrust');
      else if (d > 4.5 && d < 7.5 && Math.random() < 0.012) ok = this.pick('leap'); // salta para fechar a distância
      if (!ok && this.stamina < 45) this.cooldown = 30; // sem fôlego: recua e espera
      if (ok) return;
    }

    // movimento
    const fx = Math.sin(ang), fz = Math.cos(ang);
    let mx = 0, mz = 0, sp = 0;
    const tired = this.stamina < 45;
    if (d > 3.3 && !tired) { mx = fx; mz = fz; sp = d > 6 ? 2.2 : 1.6; }
    else if (d < 1.9 || tired) { mx = -fx * 0.6 + fz * this.strafeDir * 0.6; mz = -fz * 0.6 - fx * this.strafeDir * 0.6; sp = 1.0; }
    else { mx = fz * this.strafeDir; mz = -fx * this.strafeDir; sp = 0.9; }
    this.locomote(mx, mz, sp, ang, 3.2);
  }
}
