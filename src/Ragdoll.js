// Ragdoll leve (Verlet, sem biblioteca): na morte, o corpo vira 15 partículas ligadas por hastes
// (tronco travado em "caixa", membros com articulações), cai pela gravidade com o impulso do golpe
// e colide com o chão e com as paredes. Depois de parado, dorme (custo zero).
import * as THREE from 'three';

const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _qp = new THREE.Quaternion();
const DOWN = new THREE.Vector3(0, -1, 0);
const G = 9.8 / 3600; // gravidade por passo² (60 Hz)

// índices das partículas
const PEL = 0, CHE = 1, HEAD = 2, HR = 3, KR = 4, FR = 5, HL = 6, KL = 7, FL = 8, SR = 9, ER = 10, WR = 11, SL = 12, EL = 13, WL = 14;
const LINKS = [
  // tronco: caixa travada (quadril–ombros com diagonais)
  [PEL, CHE], [CHE, HEAD], [PEL, HR], [PEL, HL], [HR, HL], [CHE, SR], [CHE, SL], [SR, SL],
  [SR, HR], [SL, HL], [SR, HL], [SL, HR], [HEAD, SR], [HEAD, SL], [PEL, HEAD],
  // membros
  [HR, KR], [KR, FR], [HL, KL], [KL, FL], [SR, ER], [ER, WR], [SL, EL], [EL, WL],
];

export class Ragdoll {
  constructor(ch, impulse) {
    this.ch = ch; const rig = ch.rig, s = rig.o.scale;
    this.r = 0.07 * s;
    rig.root.updateMatrixWorld(true);
    const wp = (o, x = 0, y = 0, z = 0) => o.localToWorld(new THREE.Vector3(x, y, z));
    this.p = [
      wp(rig.pelvis), wp(rig.chest), wp(rig.neck, 0, 0.18, 0),
      wp(rig.legR.hip), wp(rig.legR.knee), wp(rig.legR.foot),
      wp(rig.legL.hip), wp(rig.legL.knee), wp(rig.legL.foot),
      wp(rig.uR), wp(rig.fR), wp(rig.handR), wp(rig.uL), wp(rig.fL), wp(rig.handL),
    ];
    // velocidade inicial: a do corpo + o impulso do golpe (mais forte no tronco)
    const v0 = ch.vel.clone().multiplyScalar(1 / 60);
    this.o = this.p.map((p, i) => {
      const k = i === CHE || i === HEAD || i === SR || i === SL ? 1 : i === PEL ? 0.6 : 0.35;
      return p.clone().sub(v0).addScaledVector(impulse, -k / 60);
    });
    this.len = LINKS.map(([a, b]) => this.p[a].distanceTo(this.p[b]));
    // joelho/cotovelo não dobram até fechar
    this.min = [[HR, FR, 0.55 * (this.p[HR].distanceTo(this.p[KR]) + this.p[KR].distanceTo(this.p[FR]))],
      [HL, FL, 0.55 * (this.p[HL].distanceTo(this.p[KL]) + this.p[KL].distanceTo(this.p[FL]))],
      [SR, WR, 0.45 * (this.p[SR].distanceTo(this.p[ER]) + this.p[ER].distanceTo(this.p[WR]))],
      [SL, WL, 0.45 * (this.p[SL].distanceTo(this.p[EL]) + this.p[EL].distanceTo(this.p[WL]))]];
    // orientação das mãos/pés em relação ao segmento anterior (mantida durante a queda)
    rig.chest.getWorldQuaternion(_q);
    this.handR = rig.fR.quaternion.clone().invert().multiply(rig.handR.quaternion);
    this.handL = rig.fL.quaternion.clone().invert().multiply(rig.handL.quaternion);
    this.still = 0; this.asleep = false; this.t = 0;
  }

  step() {
    if (this.asleep) return;
    const P = this.p, O = this.o, r = this.r, W = this.ch.game.world;
    let motion = 0;
    for (let i = 0; i < P.length; i++) {
      const p = P[i], o = O[i];
      _v.subVectors(p, o).multiplyScalar(0.992);
      o.copy(p); p.add(_v); p.y -= G;
      motion += _v.lengthSq();
    }
    for (let it = 0; it < 8; it++) {
      for (let k = 0; k < LINKS.length; k++) {
        const [a, b] = LINKS[k], pa = P[a], pb = P[b];
        _v.subVectors(pb, pa); const d = _v.length() || 1e-6, diff = (d - this.len[k]) / d * 0.5;
        pa.addScaledVector(_v, diff); pb.addScaledVector(_v, -diff);
      }
      for (const [a, b, mn] of this.min) {
        const pa = P[a], pb = P[b]; _v.subVectors(pb, pa); const d = _v.length() || 1e-6;
        if (d < mn) { const diff = (d - mn) / d * 0.5; pa.addScaledVector(_v, diff); pb.addScaledVector(_v, -diff); }
      }
      for (let i = 0; i < P.length; i++) {
        const p = P[i];
        if (p.y < r) { // chão com atrito
          p.y = r; const o = O[i]; o.x += (p.x - o.x) * 0.25; o.z += (p.z - o.z) * 0.25;
        }
        if (p.y < 3) W.collideCircle(p, r, false);
      }
    }
    // quando para, dorme
    this.t++;
    // um corpo mole não fica de joelhos: se parou com a cabeça alta (equilíbrio instável das partículas,
    // atrito do chão), dá um empurrão para tombar até a cabeça chegar perto do chão
    const sc = this.ch.rig.o.scale, high = P[HEAD].y > 0.3 * sc || P[CHE].y > 0.25 * sc;
    if (high && this.t > 20 && this.t % 6 === 0 && motion < 4e-5) {
      const a = this.t * 2.399 + P[PEL].x * 7.1, k = 0.004 * sc;
      for (const i of [HEAD, CHE, SR, SL]) { O[i].x -= Math.cos(a) * k; O[i].z -= Math.sin(a) * k; }
    }
    if (!high && motion < 1e-7 && this.t > 30) { if (++this.still > 40) this.asleep = true; } else this.still = 0;
    if (this.t > 420) this.asleep = true; // segurança: nunca simula para sempre
  }

  // aplica as partículas nos ossos do modelo
  pose() {
    const rig = this.ch.rig, P = this.p;
    rig.root.position.set(P[PEL].x, 0, P[PEL].z); rig.root.rotation.set(0, 0, 0);
    rig.tumble.rotation.set(0, 0, 0); rig.tumble.position.y = 0.55;
    rig.root.updateMatrixWorld(true);
    // base a partir de "para cima" (y) e "para a esquerda" (x)
    const basis = (up, left, out) => {
      _y.copy(up).normalize();
      _x.copy(left).addScaledVector(_y, -left.dot(_y)).normalize();
      _z.crossVectors(_x, _y);
      _m.makeBasis(_x, _y, _z); return out.setFromRotationMatrix(_m);
    };
    const setWorld = (bone, wq) => { bone.parent.getWorldQuaternion(_qp); bone.quaternion.copy(_qp.invert().multiply(wq)); bone.updateMatrixWorld(true); };
    // pélvis
    const qPel = new THREE.Quaternion();
    basis(_a.subVectors(P[CHE], P[PEL]), _b.subVectors(P[HL], P[HR]), qPel);
    rig.pelvis.position.copy(rig.tumble.worldToLocal(P[PEL].clone()));
    setWorld(rig.pelvis, qPel);
    rig.spine.quaternion.identity(); rig.spine.updateMatrixWorld(true);
    // peito e pescoço
    const qChe = new THREE.Quaternion();
    basis(_a.subVectors(P[HEAD], P[CHE]), _b.subVectors(P[SL], P[SR]), qChe);
    setWorld(rig.chest, qChe);
    rig.neck.quaternion.identity(); rig.neck.updateMatrixWorld(true);
    // pernas: -Y do osso aponta para a próxima articulação
    for (const [L, h, k, f] of [[rig.legR, HR, KR, FR], [rig.legL, HL, KL, FL]]) {
      const qa = new THREE.Quaternion(); basis(_a.subVectors(P[h], P[k]), _b.subVectors(P[HL], P[HR]), qa); setWorld(L.hip, qa);
      const qb = new THREE.Quaternion(); basis(_a.subVectors(P[k], P[f]), _b.subVectors(P[HL], P[HR]), qb); setWorld(L.knee, qb);
      L.foot.quaternion.identity(); L.foot.updateMatrixWorld(true);
    }
    // braços (filhos do peito, posicionados no espaço dele)
    for (const [U, F, H, s, e, w, hq] of [[rig.uR, rig.fR, rig.handR, SR, ER, WR, this.handR], [rig.uL, rig.fL, rig.handL, SL, EL, WL, this.handL]]) {
      const ls = rig.chest.worldToLocal(P[s].clone()), le = rig.chest.worldToLocal(P[e].clone()), lw = rig.chest.worldToLocal(P[w].clone());
      U.position.copy(ls); U.quaternion.setFromUnitVectors(DOWN, _c.subVectors(le, ls).normalize());
      F.position.copy(le); F.quaternion.setFromUnitVectors(DOWN, _c.subVectors(lw, le).normalize());
      H.position.copy(lw); H.quaternion.copy(F.quaternion).multiply(hq);
    }
    rig.root.updateMatrixWorld(true);
  }
}
