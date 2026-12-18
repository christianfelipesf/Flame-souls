// Colisão física das armas e resolução de golpes.
// - A lâmina é varrida do frame anterior ao atual contra: as cápsulas de cada osso dos outros
//   personagens, o escudo erguido, as próprias pernas e o mundo (muros, colunas, caixotes, chão).
//   Ela para exatamente na superfície do primeiro que tocar; o toque é o acerto.
// - Esqueletos: com o golpe ativo a lâmina atravessa e corta os ossos (sem rebote); fora do golpe,
//   osso também é sólido. Entre os ossos há vãos: um golpe pode passar sem acertar.
// - Flechas são projéteis com gravidade que batem em escudo, ossos, mundo e ficam cravadas.
import * as THREE from 'three';
import { segSegDist2, segST, angleDiff, DEG, DT, clamp } from './util.js';
const _dir = new THREE.Vector3();
import { arrowMesh, stainRig } from './Models.js';

const hitPt = new THREE.Vector3(), sprayDir = new THREE.Vector3();
const O = new THREE.Vector3(), d = new THREE.Vector3(), d0 = new THREE.Vector3(), h = new THREE.Vector3(), tp = new THREE.Vector3();
const away = new THREE.Vector3(), bp = new THREE.Vector3(), cp = new THREE.Vector3(), bestDir = new THREE.Vector3(), start = new THREE.Vector3();
const qr = new THREE.Quaternion(), qc = new THREE.Quaternion(), qci = new THREE.Quaternion();
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _s0 = new THREE.Vector3(), _s1 = new THREE.Vector3();
const GROUND = 0.03;
const worldList = [];
const ARROW = { dmg: 46, poise: 14, stDmg: 22, hitstop: 3, radius: 0.012 };

export class Combat {
  constructor(game) {
    this.game = game;
    this.arrows = [];
    const M = { wood: new THREE.MeshStandardMaterial({ color: 0x4d3a26, roughness: 0.85 }), dark: new THREE.MeshStandardMaterial({ color: 0x2a2622, metalness: 0.7, roughness: 0.5 }), fletch: new THREE.MeshStandardMaterial({ color: 0x6a5f50, side: THREE.DoubleSide }) };
    for (let i = 0; i < 24; i++) {
      const m = arrowMesh(M); m.visible = false; game.scene.add(m);
      this.arrows.push({ m, pos: new THREE.Vector3(), prev: new THREE.Vector3(), vel: new THREE.Vector3(), live: false, life: 0, owner: null });
    }
    this.ai = 0;
  }

  hostile(a, b) { return !!a.isEnemy !== !!b.isEnemy; }

  // escudo erguido como cápsula no plano do escudo
  shieldCap(t, outA, outB) {
    const hl = t.rig.handL, ss = t.rig.o.scale, R = t.cfg.shieldR || 0.2;
    _v.set(0, 0, 0.09).applyMatrix4(hl.matrixWorld);
    _w.set(0, 1, 0).transformDirection(hl.matrixWorld).multiplyScalar((R - 0.03) * ss);
    outA.copy(_v).sub(_w); outB.copy(_v).add(_w);
    return R * ss;
  }

  // ------------------------------------------------------------------ restrição da lâmina
  constrainBlade(c) {
    const g = this.game, rig = c.rig;
    if (rig.noWeapon || !g.world || !g.chars) return;
    const hand = rig.handR, sc = rig.o.scale;
    O.setFromMatrixPosition(hand.matrixWorld);
    // a mão e o cabo também são sólidos: se o passo do golpe levou o braço para dentro de uma
    // parede/coluna, o corpo é que para (recua até o punho encostar na superfície)
    {
      d.set(0, 0, 1).transformDirection(hand.matrixWorld);
      tp.copy(O).addScaledVector(d, rig.hiltZ * sc);
      g.world.near(O, 0.6 + rig.hiltZ * sc, worldList);
      let moved = false;
      for (let i = 0; i < 40 && worldList.length && g.world.segInside(O, tp, 0.05, worldList); i++) {
        g.world.bladeAway(O, tp, 0.05, worldList, away); away.y = 0;
        if (away.lengthSq() < 1e-6) break;
        away.normalize().multiplyScalar(0.02);
        c.pos.add(away); O.add(away); tp.add(away); moved = true;
      }
      if (moved) { rig.root.position.copy(c.pos); rig.root.updateMatrixWorld(true); rig.updateCaps(); }
    }
    d.set(0, 0, 1).transformDirection(hand.matrixWorld);
    d0.copy(d);
    const L = rig.tipZ * sc, L0 = rig.hiltZ * sc;
    c.wallContact = false; c.groundContact = false; c.contact = null;
    const L1 = c.lastDir || (c.lastDir = d0.clone());
    const br = (c.move && c.move.radius ? c.move.radius : 0.06) * (c.cfg.weaponScale || 1);
    const active = c.hitboxActive;
    const cols = c._cols || (c._cols = []);
    cols.length = 0;
    for (const t of g.chars) {
      if (t === c || t.dead || !t.rig.root.visible) continue;
      if (Math.hypot(t.pos.x - O.x, t.pos.z - O.z) > L + 1.2 * t.rig.o.scale + 0.6) continue;
      const kind = (t.cfg.brittle && active) ? 'bone' : 'body'; // fogo amigo: inimigos também se ferem
      for (const cap of t.rig.caps) cols.push({ t, kind, a: cap.A, b: cap.B, r: cap.R + br });
      if (t.isBlocking) {
        const A = new THREE.Vector3(), B = new THREE.Vector3();
        const r = this.shieldCap(t, A, B);
        cols.push({ t, kind: 'shield', a: A, b: B, r: r + br });
      }
    }
    // as próprias pernas e o quadril: a arma não atravessa o próprio corpo
    for (const cap of rig.caps) if (cap.part === 'leg' || cap.part === 'hips') cols.push({ t: c, kind: 'self', a: cap.A, b: cap.B, r: cap.R + br * 0.5 });
    // mundo
    g.world.near(O, L + 0.3, worldList);
    if (worldList.length) cols.push({ t: null, kind: 'world', list: worldList.slice(), r: br });

    const inside = (dir, col) => {
      h.copy(O).addScaledVector(dir, L0); tp.copy(O).addScaledVector(dir, L);
      if (col.kind === 'world') return g.world.segInside(h, tp, col.r, col.list);
      return segSegDist2(h, tp, col.a, col.b) < col.r * col.r;
    };
    let best = 9, bestCol = null, boneHit = null;
    for (const col of cols) {
      // ponto de partida: direção do frame anterior; se ficou dentro (o alvo se aproximou),
      // solta para fora antes de varrer (nunca "pula" através)
      start.copy(L1);
      if (col.kind !== 'bone') {
        for (let i = 0; i < 40 && inside(start, col); i++) {
          if (col.kind === 'world') {
            if (g.world.bladeAway(h, tp, col.r, col.list, away) < 0) break;
          } else {
            bp.copy(h).lerp(tp, segST.s); cp.copy(col.a).lerp(col.b, segST.t);
            away.subVectors(bp, cp);
            if (away.lengthSq() < 1e-8) away.set(-Math.sin(c.facing), 0.3, -Math.cos(c.facing));
            away.normalize();
          }
          start.addScaledVector(away, 0.05).normalize();
        }
      }
      // varre o arco até a direção atual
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
      if (col.kind === 'bone') {
        // corta: registra o toque e segue o arco
        if (!boneHit && !c.hitSet.has(col.t)) {
          away.copy(start).lerp(d, hi).normalize(); inside(away, col);
          boneHit = col; c.contactPt.copy(h).lerp(tp, segST.s);
        }
        continue;
      }
      away.copy(start).lerp(d, lo).normalize();
      const ang = away.angleTo(L1);
      if (ang < best) { best = ang; bestCol = col; bestDir.copy(away); }
    }
    if (bestCol) d.copy(bestDir); // a lâmina para na superfície
    // chão
    const ground = () => {
      if (O.y + d.y * L >= GROUND) return false;
      const dy = clamp((GROUND - O.y) / L, -1, 1), hz = Math.hypot(d.x, d.z) || 1, k = Math.sqrt(1 - dy * dy) / hz;
      d.set(d.x * k, dy, d.z * k); c.groundContact = true;
      return true;
    };
    ground();
    // passagem final: se ainda sobrou interpenetração com algum sólido (dois colisores puxando
    // em direções diferentes, ou o corpo andou para dentro de uma parede), empurra a lâmina para fora
    for (let it = 0; it < 160; it++) {
      let moved = false;
      for (const col of cols) {
        if (col.kind === 'bone' || !inside(d, col)) continue;
        if (col.kind === 'world') {
          if (g.world.bladeAway(h, tp, col.r, col.list, away) < 0) continue;
        } else {
          bp.copy(h).lerp(tp, segST.s); cp.copy(col.a).lerp(col.b, segST.t);
          away.subVectors(bp, cp); if (away.lengthSq() < 1e-8) away.set(0, 1, 0); away.normalize();
        }
        d.addScaledVector(away, it < 40 ? 0.01 : 0.03).normalize(); moved = true;
        if (col.kind === 'world' && active) c.wallContact = true;
      }
      if (moved) ground();
      if (!moved) break;
    }
    if (bestCol && active && (bestCol.kind === 'world' || bestCol.kind === 'solid')) c.wallContact = true;
    // contato com corpo/escudo (encostado dentro da folga); o escudo tem prioridade
    if (active) {
      let cd = Infinity;
      for (const col of cols) {
        if (col.kind !== 'body' && col.kind !== 'shield') continue;
        if (c.hitSet.has(col.t)) continue;
        h.copy(O).addScaledVector(d, L0); tp.copy(O).addScaledVector(d, L);
        const dist = Math.sqrt(segSegDist2(h, tp, col.a, col.b)) - col.r - (col.kind === 'shield' ? 0.03 : 0);
        if (dist < 0.025 && dist < cd) {
          cd = dist; c.contact = col.t; c.contactKind = col.kind;
          c.contactPt.copy(h).lerp(tp, segST.s);
        }
      }
      if (!c.contact && boneHit) { c.contact = boneHit.t; c.contactKind = 'bone'; }
    }
    c.lastDir.copy(d);
    if (d.distanceToSquared(d0) < 1e-8) return;
    qr.setFromUnitVectors(d0, d);
    rig.chest.getWorldQuaternion(qc); qci.copy(qc).invert();
    hand.quaternion.premultiply(qc).premultiply(qr).premultiply(qci);
    hand.updateMatrixWorld(true);
    rig.blade(c.bladeA, c.bladeB);
  }

  // ricochete: arma rebate e o atacante fica exposto
  bounce(att, at) {
    const g = this.game;
    att.startAction('recoil');
    att.freeze = 5;
    g.sfx.play('block'); g.shake(0.08);
    g.fx.burst(at, 0xffd080, 12, 3); g.fx.sparks(at, null, 22, 6); g.fx.flash(at, 0xffc870, 0.9); g.fx.dust(_v.set(at.x, 0, at.z), 5, 0.6);
  }

  step() {
    for (const att of this.game.chars) {
      if (!att.stepped || !att.hitboxActive) continue;
      if (att.wallContact && att.move.bounce) { this.bounce(att, att.bladeB); continue; }
      if (att.wallContact && att.move.rebound) { // golpe pesado na pedra: faíscas e a arma volta
        const g = this.game;
        g.fx.burst(att.bladeB, 0xffd080, 10, 3); g.fx.sparks(att.bladeB, null, 24, 6); g.fx.flash(att.bladeB, 0xffc870, 1); g.sfx.play('block'); g.shake(0.1);
        att.freeze = 6; att.startRebound(); continue;
      }
      const t = att.contact;
      if (!t || att.hitSet.has(t) || t.dead) continue;
      if (t.invuln || t.iframes) continue; // i-frames: a lâmina para no corpo, mas sem dano
      this.resolve(att, t, att.move, att.contactKind, att.contactPt, false);
    }
    for (const att of this.game.chars) if (att.stepped && att.move?.active2 && att.inWin(att.move.active2)) this.offhand(att);
    this.stepArrows();
  }

  // segunda arma (mão esquerda): varredura simples da lâmina contra escudo e ossos/cápsulas
  offhand(att) {
    const g = this.game;
    att.rig.blade2(_s0, _s1);
    for (const t of g.chars) {
      if (t === att || t.dead || att.hitSet.has(t) || !t.rig.root.visible || t.distTo(att) > 3.5 * t.rig.o.scale) continue;
      let kind = null;
      if (t.isBlocking) {
        const A = new THREE.Vector3(), B = new THREE.Vector3(), r = this.shieldCap(t, A, B) + 0.04;
        if (segSegDist2(_s0, _s1, A, B) < r * r) kind = 'shield';
      }
      if (!kind) for (const cap of t.rig.caps) { const r = cap.R + 0.05; if (segSegDist2(_s0, _s1, cap.A, cap.B) < r * r) { kind = 'body'; break; } }
      if (!kind || t.invuln || t.iframes) continue;
      _v.copy(_s0).lerp(_s1, segST.s);
      this.resolve(att, t, att.move, kind, _v, false);
    }
  }

  frontal(t, att, deg) { return Math.abs(angleDiff(t.facing, t.angleTo(att))) < deg * DEG; }

  // sangue: jorra, pinta o chão, mancha o ferido, a lâmina e quem bateu de perto
  bleed(att, t, pt, amount, ranged) {
    const g = this.game;
    sprayDir.set(t.pos.x - att.pos.x, 0.45, t.pos.z - att.pos.z).normalize();
    const pl = t === g.player;
    g.fx.burst(pt, 0x6e0a0a, Math.round((pl ? 24 : 16) + amount * 14), 4, sprayDir, true);
    g.fx.burst(pt, 0x8a0c0c, pl ? 10 : 4, 1.6, null, true); // escorre
    g.fx.decal(t.pos.x + sprayDir.x * 0.4, t.pos.z + sprayDir.z * 0.4, 0.35 + amount * 0.5);
    if (pl) g.fx.decal(t.pos.x, t.pos.z, 0.3 + amount * 0.3);
    stainRig(t.rig, (pl ? 0.07 : 0.04) + amount * 0.05, 0);
    if (pl) g.ui.bloodFlash?.(amount);
    t.bleedT = Math.min(560, (t.bleedT || 0) + 150 + amount * 320); // fica sangrando um tempo (rastro no chão)
    if (!ranged) stainRig(att.rig, att.distTo(t) < 2.2 ? 0.015 + amount * 0.02 : 0, 0.1 + amount * 0.1);
  }

  resolve(att, t, m, kind, pt, ranged) {
    const g = this.game;
    att.hitSet.add(t);
    hitPt.copy(pt);

    // APARAR
    if (!ranged && m.parryable && t.parryActive && this.frontal(t, att, 70)) {
      att.startAction('parried');
      t.f = Math.max(t.f, 24);
      att.freeze = t.freeze = 8;
      g.sfx.play('parry'); if (t === g.player) g.music?.hit('parry'); g.fx.burst(t.rig.shieldCenter(hitPt), 0xffe2a0, 14, 4);
      { const sc = t.rig.shieldCenter(hitPt), d = _dir.set(t.pos.x - att.pos.x, 0.2, t.pos.z - att.pos.z).normalize(); g.fx.sparks(sc, d, 46, 8); g.fx.flash(sc, 0xfff4d0, 2.2); g.fx.ring(t.pos, 2.2); g.cam.kick?.(2.5); }
      g.shake(0.12); g.ui.flash('APARADO');
      return 'parry';
    }

    // BLOQUEIO
    if (t.isBlocking && !m.unblockable && (kind === 'shield' || this.frontal(t, att, 80))) {
      const cost = m.stDmg * (1 - t.stability);
      t.stamina -= cost; t.regenDelay = 40;
      g.fx.burst(t.rig.shieldCenter(hitPt), 0xffc860, 10, 3);
      { const sc = t.rig.shieldCenter(hitPt), d = _dir.set(t.pos.x - att.pos.x, 0.1, t.pos.z - att.pos.z).normalize(); g.fx.sparks(sc, d, m.heavyBlock ? 30 : 18, 6); g.fx.flash(sc, 0xffc870, m.heavyBlock ? 1.5 : 1); }
      if (t.stamina < 0) {
        t.stamina = 0; t.regenDelay = 80;
        t.facing = t.angleTo(att);
        t.startAction('guardBreak');
        g.sfx.play('guardBreak'); g.shake(0.2);
        if (!ranged) att.freeze = 7;
        t.freeze = 7;
      } else {
        t.facing = t.angleTo(att);
        t.startAction(m.heavyBlock ? 'blockHitHeavy' : 'blockHit');
        g.sfx.play('block'); g.shake(m.heavyBlock ? 0.15 : 0.06);
        t.freeze = m.heavyBlock ? 6 : 4;
        if (!ranged) {
          att.freeze = t.freeze;
          if (m.bounce) { att.startAction('recoil'); att.freeze = 6; }
          else if (m.rebound) att.startRebound();
        }
      }
      return 'block';
    }

    // DANO
    const counter = t.state === 'action' && t.move.type === 'attack' && !t.hyperArmor ? 1.15 : 1;
    const dmg = Math.max(1, Math.round(m.dmg * counter * (ranged ? 1 : att.dmgMul) * (t.cfg.armor || 1)));
    t.hp -= dmg; g.ui.damage(t, dmg);
    if (t === g.player) g.music?.hit('hurt'); else if (att === g.player) g.music?.hit('deal');
    const pd = m.poise * (ranged ? 1 : att.poiseMul);
    t.poise -= pd * (t.hyperArmor ? 0.5 : 1) * (t.cfg.poiseArmor || 1);
    t.poiseTimer = 0;
    t.aggro?.(att);
    const brittle = t.cfg.brittle;
    if (brittle) {
      // osso: estilhaça e a lâmina segue o corte (sem rebote, hitstop curto)
      t.freeze = 4; if (!ranged) att.freeze = 2;
      g.fx.burst(hitPt, 0xd8cfb4, 18, 3.5);
      g.fx.burst(hitPt, 0x8a8170, 8, 1.5);
      g.fx.sparks(hitPt, null, 10, 3, false); g.fx.dust(_v.set(hitPt.x, 0, hitPt.z), 6, 0.5, 0xb8b09a); g.fx.flash(hitPt, 0xe8e0c8, 0.8);
      g.sfx.play('bone');
    } else {
      t.freeze = m.hitstop || 5; if (!ranged) att.freeze = t.freeze;
      this.bleed(att, t, hitPt, Math.min(1, dmg / 120), ranged);
      g.sfx.play(pd >= 60 ? 'hitHeavy' : 'hit');
      { const d = _dir.set(t.pos.x - att.pos.x, 0.15, t.pos.z - att.pos.z).normalize(), big = pd >= 60; g.fx.flash(hitPt, big ? 0xff7a50 : 0xffb090, big ? 1.5 : 0.9); if (t.cfg.armor !== undefined && t.cfg.armor < 1 || t.cfg.tough) g.fx.sparks(hitPt, d, big ? 22 : 12, 5); if (big) g.cam.kick?.(1.6); }
    }
    g.shake(m.shake || 0.05);
    if (!ranged && !brittle) {
      if (t.cfg.tough) { // couro grosso: a arma quica (faz cócegas)
        if (m.bounce) { att.startAction('recoil'); att.freeze = 5; } else if (m.rebound) att.startRebound();
        g.fx.burst(hitPt, 0xffd9a0, 5, 2);
      } else if (m.rebound) att.startRebound();
    }
    // empurrão do golpe: direção atacante→alvo (ragdoll na morte, tranco leve em vida)
    const kx = t.pos.x - att.pos.x, kz = t.pos.z - att.pos.z, kl = Math.hypot(kx, kz) || 1;
    t.hitDir = [kx / kl, kz / kl];
    t.flinchT = 1; t.flinchK = Math.min(1, 0.35 + pd / 90);
    const kick = 1.6 + 3 * Math.min(1, pd / 110);
    t.lastHit = new THREE.Vector3(kx / kl * kick, 0.8 + kick * 0.25, kz / kl * kick);
    if (t.hp <= 0) { t.facing = t.angleTo(att); t.die(); g.sfx.play('death'); g.fx.souls(t.pos, 30, t.rig.o.scale); g.onKill?.(t, att); return 'kill'; }
    if (t.poise <= 0) {
      t.poise = t.maxPoise;
      t.facing = t.angleTo(att);
      t.startAction(pd >= 60 ? 'staggerHeavy' : 'stagger');
    }
    return 'hit';
  }

  // ------------------------------------------------------------------ flechas
  fire(owner, from, vel) {
    const a = this.arrows[this.ai++ % this.arrows.length];
    this.game.scene.attach(a.m);
    a.pos.copy(from); a.prev.copy(from); a.vel.copy(vel); a.live = true; a.life = 400; a.owner = owner;
    a.m.visible = true; a.m.position.copy(from); a.m.scale.setScalar(1);
    this._orient(a);
    this.game.sfx.play('bow');
  }
  _orient(a) { _v.copy(a.pos).add(a.vel); a.m.lookAt(_v); }
  _stick(a, obj) {
    a.live = false; a.life = 600;
    if (obj) obj.attach(a.m);
  }
  stepArrows() {
    const g = this.game;
    for (const a of this.arrows) {
      if (!a.m.visible) continue;
      if (!a.live) { if (--a.life <= 0) { a.m.visible = false; g.scene.attach(a.m); } continue; }
      const SUB = 4;
      let done = false;
      for (let s = 0; s < SUB && !done; s++) {
        a.prev.copy(a.pos);
        a.vel.y -= 9.8 * 0.55 * DT / SUB;
        a.pos.addScaledVector(a.vel, DT / SUB);
        _s0.copy(a.prev); _s1.copy(a.pos);
        // personagens: escudo erguido primeiro, depois cada osso
        for (const t of g.chars) {
          if (t === a.owner || t.dead || t.pos.distanceTo(a.pos) > 3 * t.rig.o.scale) continue;
          if (t.isBlocking) {
            const A = new THREE.Vector3(), B = new THREE.Vector3(), r = this.shieldCap(t, A, B);
            if (segSegDist2(_s0, _s1, A, B) < r * r) {
              this.resolve(a.owner, t, ARROW, 'shield', a.pos, true); a.owner.hitSet.delete(t);
              g.fx.burst(a.pos, 0xffc860, 6, 2);
              this._stick(a, t.rig.handL); done = true; break;
            }
          }
          if (t.iframes) continue; // rolando: a flecha passa
          let hit = null;
          for (const cap of t.rig.caps) {
            const rr = cap.R + ARROW.radius;
            if (segSegDist2(_s0, _s1, cap.A, cap.B) < rr * rr) { hit = cap; break; }
          }
          if (!hit) continue;
          if (!t.invuln) {
            this.resolve(a.owner, t, ARROW, 'body', a.pos, true);
            a.owner.hitSet.delete(t);
          }
          if (t.cfg.brittle) { a.live = false; a.life = 1; done = true; break; } // ricocheteia nos ossos
          this._stick(a, hit.a); done = true; break;
        }
        if (done) break;
        const w = g.world.segHit(_s0, _s1, 0.005);
        if (w >= 0) { a.pos.copy(_s0).lerp(_s1, w); a.m.position.copy(a.pos); g.fx.burst(a.pos, 0x9a9184, 5, 1.5); g.sfx.play('thunk'); this._stick(a, null); done = true; break; }
        if (a.pos.y < 0.03) { a.pos.y = 0.03; a.m.position.copy(a.pos); this._stick(a, null); done = true; break; }
      }
      if (a.live) { a.m.position.copy(a.pos); this._orient(a); }
      if (a.live && (--a.life <= 0 || a.pos.lengthSq() > 1e5)) { a.live = false; a.m.visible = false; }
    }
  }
  clearArrows() { for (const a of this.arrows) { a.live = false; a.m.visible = false; this.game.scene.attach(a.m); } }

  // ------------------------------------------------------------------ eventos de golpes
  onEvent(ch, type, ev) {
    const g = this.game;
    if (type === 'riposteHit' || type === 'backstabHit') {
      const e = ch.victim;
      if (!e) return;
      const dmg = Math.round((type === 'riposteHit' ? 380 : 330) * ch.dmgMul * (e.cfg.armor || 1));
      e.hp -= dmg; g.ui.damage(e, dmg);
      ch.freeze = e.freeze = 10;
      hitPt.copy(ch.bladeB);
      if (e.cfg.brittle) { g.fx.burst(hitPt, 0xd8cfb4, 26, 4); g.sfx.play('bone'); }
      else { this.bleed(ch, e, hitPt, 1, false); stainRig(ch.rig, 0.06, 0.3); g.fx.decal(e.pos.x, e.pos.z, 1.1); g.sfx.play('hitHeavy'); }
      g.shake(0.25);
      if (e.hp <= 0) { const fx = Math.sin(ch.facing), fz = Math.cos(ch.facing); e.lastHit = new THREE.Vector3(fx * 1.5, 0.6, fz * 1.5); e.die(); g.sfx.play('death'); g.fx.souls(e.pos, 30, e.rig.o.scale); g.onKill?.(e, ch); }
    } else if (type === 'slamImpact' || type === 'stomp') {
      const sh = ev?.shock || ch.cfg.shock, big = !!sh;
      g.shake(big ? 0.4 : 0.22); g.sfx.play('slam');
      if (type === 'stomp') ch.rig.legR.foot.getWorldPosition(hitPt); else hitPt.copy(ch.bladeB);
      hitPt.y = 0.05;
      g.fx.burst(hitPt, 0x6b6156, big ? 30 : 16, big ? 5 : 3);
      g.fx.dust(_v.set(hitPt.x, 0, hitPt.z), big ? 22 : 12, big ? 2 : 1.2); g.fx.sparks(hitPt, null, big ? 26 : 14, 5); g.fx.flash(hitPt, 0xffd9a0, big ? 2.4 : 1.5); if (big) g.cam.kick?.(3);
      if (ev?.fire) { g.world.addFire(hitPt.x, hitPt.z, ev.fire, 330); g.sfx.play('ignite'); } // o chão fica em chamas
      if (big) {
        g.fx.ring(hitPt, sh.r);
        const m = { dmg: sh.dmg, poise: sh.poise, stDmg: sh.dmg, unblockable: true, shake: 0.2 };
        const cx = hitPt.x, cz = hitPt.z;
        for (const t of g.chars) {
          if (t === ch || t.dead || t.iframes || t.invuln) continue;
          const dd = Math.hypot(t.pos.x - cx, t.pos.z - cz);
          if (dd > sh.r + t.radius) continue;
          _v.set(t.pos.x, 1.1 * t.rig.o.scale, t.pos.z);
          this.resolve(ch, t, m, 'body', _v, true);
          ch.hitSet.delete(t);
          const k = 5 / Math.max(dd, 0.6); // empurrão da onda de choque
          t.vel.x += (t.pos.x - cx) * k; t.vel.z += (t.pos.z - cz) * k;
        }
      }
    } else if (type === 'kick') {
      // chute: acerta quem está colado à frente e empurra para longe
      const reach = 1.3 * ch.rig.o.scale;
      const m = { dmg: 55, poise: 70, stDmg: 70, hitstop: 6, shake: 0.12 };
      for (const t of g.chars) {
        if (t === ch || t.dead || t.iframes || t.invuln || !this.hostile(ch, t)) continue;
        if (ch.distTo(t) > reach + t.radius || !this.frontal(ch, t, 55)) continue;
        _v.set(t.pos.x, 0.9, t.pos.z);
        this.resolve(ch, t, m, 'body', _v, true); ch.hitSet.delete(t);
        const a = ch.angleTo(t); t.vel.x += Math.sin(a) * 7; t.vel.z += Math.cos(a) * 7;
      }
      g.sfx.play('hitHeavy');
    } else if (type === 'clang') { g.sfx.play('clang'); ch.rig.blade2?.(_s0, _s1); g.fx.burst(ch.bladeB, 0xffd080, 10, 2.5); g.fx.sparks(ch.bladeB, null, 20, 6); g.fx.flash(ch.bladeB, 0xffe0a0, 1.1); }
    else if (type === 'arrow') ch.shoot?.();
  }
}
