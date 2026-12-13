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
    c.contact = null;
    const br = c.move && c.move.radius ? c.move.radius : 0.06;
    // colisores: corpo (cápsula vertical) e, com a guarda erguida, o escudo (cápsula no plano do escudo)
    const cols = [];
    for (const t of [g.player, g.enemy]) {
      if (!t || t === c || t.dead) continue;
      const r = this.capsule(t);
      cols.push({ t, kind: 'body', a: c0.clone(), b: c1.clone(), r: r + br });
      if (t.isBlocking) {
        const hl = t.rig.handL, ss = t.rig.o.scale;
        const ctr = new THREE.Vector3(0, 0.0, 0.09).applyMatrix4(hl.matrixWorld);
        const up = new THREE.Vector3(0, 1, 0).transformDirection(hl.matrixWorld).multiplyScalar(0.17 * ss);
        cols.push({ t, kind: 'shield', a: ctr.clone().sub(up), b: ctr.clone().add(up), r: 0.2 * ss + br });
      }
    }
    // as próprias pernas: a arma não atravessa o próprio corpo (só empurra, não conta acerto)
    cols.push({ t: c, kind: 'self', a: new THREE.Vector3(c.pos.x, 0.05, c.pos.z), b: new THREE.Vector3(c.pos.x, 0.8 * sc, c.pos.z), r: 0.17 * sc });
    const inside = (dir, col) => {
      h.copy(O).addScaledVector(dir, L0); tp.copy(O).addScaledVector(dir, L);
      return segSegDist2(h, tp, col.a, col.b) < col.r * col.r;
    };
    let best = 2, bestCol = null;
    const bestDir = new THREE.Vector3();
    for (const col of cols) {
      // ponto de partida = direção do frame anterior; se o alvo se aproximou e ela ficou dentro,
      // empurra para fora antes de varrer (a lâmina nunca "pula" através do corpo)
      const start = L1.clone();
      for (let i = 0; i < 40 && inside(start, col); i++) {
        const bs = L0 + (L - L0) * segST.s;
        away.copy(O).addScaledVector(start, bs).sub(col.kind === 'shield' ? col.a.clone().lerp(col.b, 0.5) : col.a);
        away.y = col.kind === 'shield' ? away.y : 0;
        if (away.lengthSq() < 1e-6) away.set(-Math.sin(c.facing), 0, -Math.cos(c.facing));
        start.addScaledVector(away.normalize(), 0.05).normalize();
      }
      // varre o arco do frame anterior até o atual (golpes rápidos não atravessam)
      let hit = -1;
      for (let k = 1; k <= 12; k++) {
        away.copy(start).lerp(d, k / 12).normalize();
        if (inside(away, col)) { hit = k; break; }
      }
      if (hit < 0) continue;
      let lo = (hit - 1) / 12, hi = hit / 12;
      for (let i = 0; i < 9; i++) {
        const m = (lo + hi) / 2;
        away.copy(start).lerp(d, m).normalize();
        if (inside(away, col)) hi = m; else lo = m;
      }
      away.copy(start).lerp(d, lo).normalize();
      // o primeiro colisor tocado ao longo do arco vence
      const ang = away.angleTo(L1);
      if (ang < best) { best = ang; bestCol = col; bestDir.copy(away); }
    }
    if (bestCol) d.copy(bestDir); // a lâmina para exatamente na superfície
    // contato = lâmina encostada (dentro da folga) num colisor; o escudo tem prioridade
    if (c.hitboxActive) {
      let cd = Infinity;
      for (const col of cols) {
        if (col.kind === 'self' || c.hitSet.has(col.t)) continue;
        h.copy(O).addScaledVector(d, L0); tp.copy(O).addScaledVector(d, L);
        const dist = Math.sqrt(segSegDist2(h, tp, col.a, col.b)) - col.r - (col.kind === 'shield' ? 0.03 : 0);
        if (dist < 0.025 && dist < cd) {
          cd = dist; c.contact = col.t; c.contactKind = col.kind;
          c.contactPt.copy(h).lerp(tp, segST.s);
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
      if (att.contact !== t || att.hitSet.has(t) || t.dead) continue;
      if (t.invuln || t.iframes) continue; // i-frames: a lâmina para no corpo, mas sem dano
      hitPt.copy(att.contactPt);
      this.resolve(att, t, att.move);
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
    if (t.isBlocking && (att.contactKind === 'shield' || this.frontal(t, att, 80))) {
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
        else if (m.rebound) att.startRebound();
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
    if (m.rebound) att.startRebound(); // a arma bate no corpo e volta
    if (t.hp <= 0) { t.facing = t.angleTo(att); t.die(); g.sfx.play('death'); return; }
    if (t.poise <= 0) {
      t.poise = t.maxPoise;
      t.facing = t.angleTo(att);
      t.startAction(m.poise * att.poiseMul >= 60 ? 'staggerHeavy' : 'stagger');
    }
    // poise segurou: sem reação (armadura absorve)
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
