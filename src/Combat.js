// Detecção de acertos (lâmina varrida vs cápsula) e resolução: i-frames, aparar, bloqueio,
// dano, poise/hyper armor, stagger e hitstop.
import * as THREE from 'three';
import { segSegDist2, segST, angleDiff, DEG, clamp } from './util.js';
import { ARENA } from './Character.js';

const a = new THREE.Vector3(), b = new THREE.Vector3(), c0 = new THREE.Vector3(), c1 = new THREE.Vector3();
const hitPt = new THREE.Vector3(), sprayDir = new THREE.Vector3();
const SUB = 5;
const O = new THREE.Vector3(), d = new THREE.Vector3(), d0 = new THREE.Vector3(), h = new THREE.Vector3(), tp = new THREE.Vector3();
const cA = new THREE.Vector3(), cB = new THREE.Vector3(), away = new THREE.Vector3();
const qr = new THREE.Quaternion(), qc = new THREE.Quaternion(), qci = new THREE.Quaternion();
const GROUND = 0.03, WALL = ARENA - 0.04;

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

  // Restrição física da lâmina: gira a arma em torno da mão para que ela pare na superfície
  // do corpo do outro personagem, no chão e nas paredes, em vez de atravessar.
  constrainBlade(c) {
    const g = this.game, hand = c.rig.handR, sc = c.rig.o.scale;
    O.setFromMatrixPosition(hand.matrixWorld);
    d.set(0, 0, 1).transformDirection(hand.matrixWorld);
    d0.copy(d);
    const L = c.rig.tipZ * sc, L0 = c.rig.hiltZ * sc;
    c.wallContact = false; c.groundContact = false;
    const L1 = c.lastDir || (c.lastDir = d0.clone());
    for (const t of [g.player, g.enemy]) {
      if (!t || t === c || t.dead) continue;
      // golpe ativo que ainda não acertou este alvo: deixa a lâmina entrar para o acerto ser registrado
      if (c.hitboxActive && !c.hitSet.has(t)) continue;
      const R = t.hurt.r * 0.92;
      cA.set(t.pos.x, t.hurt.y0, t.pos.z); cB.set(t.pos.x, t.hurt.y1, t.pos.z);
      const inside = (dir) => {
        h.copy(O).addScaledVector(dir, L0); tp.copy(O).addScaledVector(dir, L);
        return segSegDist2(h, tp, cA, cB) < R * R;
      };
      if (!inside(d)) continue;
      if (!inside(L1)) {
        // trava a lâmina no ponto de contato: busca binária entre a direção anterior e a atual
        let lo = 0, hi = 1;
        for (let i = 0; i < 7; i++) {
          const m = (lo + hi) / 2;
          away.copy(L1).lerp(d, m).normalize();
          if (inside(away)) hi = m; else lo = m;
        }
        d.copy(L1).lerp(d, lo).normalize();
      } else {
        // já começou dentro (corpos se aproximaram): empurra para fora em passos pequenos
        for (let i = 0; i < 30 && inside(d); i++) {
          const bs = L0 + (L - L0) * segST.s;
          away.copy(O).addScaledVector(d, bs);
          away.x -= t.pos.x; away.z -= t.pos.z; away.y = 0;
          if (away.lengthSq() < 1e-6) away.set(-Math.sin(c.facing), 0, -Math.cos(c.facing));
          d.addScaledVector(away.normalize(), 0.06).normalize();
        }
      }
    }
    // chão
    if (O.y + d.y * L < GROUND) {
      const dy = clamp((GROUND - O.y) / L, -1, 1), hz = Math.hypot(d.x, d.z) || 1, k = Math.sqrt(1 - dy * dy) / hz;
      d.set(d.x * k, dy, d.z * k); c.groundContact = true;
    }
    // paredes
    for (const ax of ['x', 'z']) {
      const tip = O[ax] + d[ax] * L;
      if (Math.abs(tip) > WALL) {
        d[ax] = clamp((Math.sign(tip) * WALL - O[ax]) / L, -1, 1);
        const o = ax === 'x' ? 'z' : 'x', rest = Math.sqrt(Math.max(0, 1 - d[ax] * d[ax]));
        const m = Math.hypot(d[o], d.y) || 1;
        d[o] *= rest / m; d.y *= rest / m;
        c.wallContact = true;
      }
    }
    c.lastDir.copy(d);
    if (d.distanceToSquared(d0) < 1e-8) return;
    // aplica a rotação no mundo e converte para o espaço local da mão (filha do peito)
    qr.setFromUnitVectors(d0, d);
    c.rig.chest.getWorldQuaternion(qc); qci.copy(qc).invert();
    hand.quaternion.premultiply(qc).premultiply(qr).premultiply(qci);
    hand.updateMatrixWorld(true);
    c.rig.blade(c.bladeA, c.bladeB);
  }

  // ricochete: arma rebate e o atacante fica exposto
  bounce(att, at) {
    const g = this.game;
    att.startAction('recoil');
    att.freeze = 5;
    g.sfx.play('block'); g.shake(0.08);
    g.fx.burst(at, 0xffd080, 12, 3);
  }

  step() {
    const { player, enemy } = this.game;
    for (const [att, t] of [[player, enemy], [enemy, player]]) {
      if (!att.stepped || !att.hitboxActive) continue;
      if (att.wallContact && att.move.bounce) { this.bounce(att, att.bladeB); continue; }
      if (att.hitSet.has(t) || t.dead) continue;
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
        if (m.bounce) { att.startAction('recoil'); att.freeze = 6; } // golpe leve rebate no escudo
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
