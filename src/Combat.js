// Detecção de acertos (lâmina varrida vs cápsula) e resolução: i-frames, aparar, bloqueio,
// dano, poise/hyper armor, stagger e hitstop.
import * as THREE from 'three';
import { segSegDist2, angleDiff, DEG } from './util.js';

const a = new THREE.Vector3(), b = new THREE.Vector3(), c0 = new THREE.Vector3(), c1 = new THREE.Vector3();
const hitPt = new THREE.Vector3(), sprayDir = new THREE.Vector3();
const SUB = 5;

export class Combat {
  constructor(game) { this.game = game; }

  capsule(t) {
    c0.set(t.pos.x, t.hurt.y0 * (t.moveName === 'roll' ? 0.6 : 1), t.pos.z);
    c1.set(t.pos.x, t.hurt.y1 * (t.moveName === 'roll' ? 0.55 : 1), t.pos.z);
    return t.hurt.r;
  }

  // varre a lâmina entre o frame anterior e o atual (sem "atravessar" o alvo)
  sweep(att, t) {
    const r = this.capsule(t) + (att.move.radius || 0.08);
    const r2 = r * r;
    for (let i = 1; i <= SUB; i++) {
      const s = i / SUB;
      a.lerpVectors(att.prevA, att.bladeA, s);
      b.lerpVectors(att.prevB, att.bladeB, s);
      if (segSegDist2(a, b, c0, c1) < r2) {
        hitPt.lerpVectors(a, b, 0.7);
        hitPt.y = Math.min(Math.max(hitPt.y, c0.y), c1.y);
        return true;
      }
    }
    return false;
  }

  step() {
    const { player, enemy } = this.game;
    for (const [att, t] of [[player, enemy], [enemy, player]]) {
      if (!att.stepped || !att.hitboxActive || att.hitSet.has(t) || t.dead) continue;
      if (t.invuln || t.iframes) continue; // i-frames: a hitbox continua viva e pode acertar depois
      if (this.sweep(att, t)) this.resolve(att, t, att.move);
    }
  }

  frontal(t, att, deg) { return Math.abs(angleDiff(t.facing, t.angleTo(att))) < deg * DEG; }

  resolve(att, t, m) {
    const g = this.game;
    att.hitSet.add(t);

    // APARAR
    if (m.parryable && t.parryActive && this.frontal(t, att, 70)) {
      att.startAction('parried');
      t.f = Math.max(t.f, 24); // recuperação curta após aparar com sucesso
      att.freeze = t.freeze = 8;
      g.sfx.play('parry'); g.fx.burst(t.rig.shieldCenter(hitPt), 0xffe2a0, 14, 4);
      g.shake(0.12); g.ui.flash('APARADO');
      return;
    }

    // BLOQUEIO
    if (t.isBlocking && this.frontal(t, att, 80)) {
      const cost = m.stDmg * (1 - t.stability);
      t.stamina -= cost; t.regenDelay = 40;
      g.fx.burst(t.rig.shieldCenter(hitPt), 0xffc860, 10, 3);
      if (t.stamina < 0) {
        t.stamina = 0; t.regenDelay = 80;
        t.facing = t.angleTo(att);
        t.startAction('guardBreak');
        g.sfx.play('guardBreak'); g.shake(0.2);
        att.freeze = t.freeze = 7;
      } else {
        t.facing = t.angleTo(att);
        t.startAction(m.heavyBlock ? 'blockHitHeavy' : 'blockHit');
        g.sfx.play('block'); g.shake(m.heavyBlock ? 0.15 : 0.06);
        att.freeze = t.freeze = m.heavyBlock ? 6 : 4;
      }
      return;
    }

    // DANO
    const counter = t.state === 'action' && t.move.type === 'attack' && !t.hyperArmor ? 1.15 : 1; // contra-ataque
    const dmg = Math.round(m.dmg * counter * att.dmgMul);
    t.hp -= dmg; g.ui.damage(t, dmg);
    t.poise -= m.poise * att.poiseMul * (t.hyperArmor ? 0.5 : 1);
    t.poiseTimer = 0;
    att.freeze = t.freeze = m.hitstop || 5;
    sprayDir.set(t.pos.x - att.pos.x, 0.5, t.pos.z - att.pos.z).normalize();
    g.fx.burst(hitPt, 0x6e0a0a, 22, 4, sprayDir);
    g.sfx.play(m.poise >= 60 ? 'hitHeavy' : 'hit');
    g.shake(m.shake || 0.05);
    if (t.hp <= 0) { t.facing = t.angleTo(att); t.die(); g.sfx.play('death'); return; }
    if (t.poise <= 0) {
      t.poise = t.maxPoise;
      t.facing = t.angleTo(att);
      t.startAction(m.poise * att.poiseMul >= 60 ? 'staggerHeavy' : 'stagger');
    }
    // poise segurou: sem reação (armadura absorve) — o golpe continua
  }

  onEvent(ch, type) {
    const g = this.game;
    if (type === 'riposteHit' || type === 'backstabHit') {
      const e = g.enemy, dmg = Math.round((type === 'riposteHit' ? 380 : 330) * ch.dmgMul);
      e.hp -= dmg; g.ui.damage(e, dmg);
      ch.freeze = e.freeze = 10;
      g.fx.burst(hitPt.copy(ch.bladeB), 0x8a0e0e, 24, 4);
      g.sfx.play('hitHeavy'); g.shake(0.25);
      if (e.hp <= 0) { e.die(); g.sfx.play('death'); }
    } else if (type === 'slamImpact') {
      g.shake(0.22); g.sfx.play('slam');
      hitPt.copy(ch.bladeB); hitPt.y = 0.05;
      g.fx.burst(hitPt, 0x6b6156, 16, 3);
    }
  }
}
