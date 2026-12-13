// Humanoide low-poly procedural (estilo PS3/360): ombros largos, alto, armadura pesada.
// Pernas em FK, braços em IK de dois ossos. Personagem olha para +Z local.
import * as THREE from 'three';
import { DEG, clamp } from './util.js';

const _v = new THREE.Vector3(), _t = new THREE.Vector3(), _p = new THREE.Vector3();
const _e = new THREE.Vector3(), _h = new THREE.Vector3(), _d = new THREE.Vector3();
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
const _m = new THREE.Matrix4();
const DOWN = new THREE.Vector3(0, -1, 0);

const matCache = new Map();
function mat(color, basic = false) {
  const key = color + (basic ? 'b' : 'l');
  if (!matCache.has(key)) {
    matCache.set(key, basic
      ? new THREE.MeshBasicMaterial({ color })
      : new THREE.MeshLambertMaterial({ color, flatShading: true }));
  }
  return matCache.get(key);
}
function mesh(geo, m, parent, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

function sph(az, el, out) {
  const ce = Math.cos(el * DEG);
  return out.set(Math.sin(az * DEG) * ce, Math.sin(el * DEG), Math.cos(az * DEG) * ce);
}
// base ortonormal: z = direção, x = horizontal perpendicular, girada por roll
function basisQuat(yaw, pitch, roll, q) {
  sph(yaw, pitch, _z);
  _x.set(Math.cos(yaw * DEG), 0, -Math.sin(yaw * DEG));
  _y.crossVectors(_z, _x);
  const cr = Math.cos(roll * DEG), sr = Math.sin(roll * DEG);
  _v.copy(_x).multiplyScalar(cr).addScaledVector(_y, sr);
  _y.crossVectors(_z, _v);
  _m.makeBasis(_v, _y, _z);
  return q.setFromRotationMatrix(_m);
}

export class Rig {
  constructor(o) {
    this.o = o;
    const c = o.colors;
    const A = mat(c.armor), C = mat(c.cloth), K = mat(c.dark), M = mat(c.metal), X = mat(c.accent);
    const bulk = o.bulk || 1;

    this.root = new THREE.Group();
    const sg = new THREE.Group(); sg.scale.setScalar(o.scale); this.root.add(sg);
    // pivô de cambalhota (rolagem) perto do centro de massa
    this.tumble = new THREE.Group(); this.tumble.position.y = 0.55; sg.add(this.tumble);
    this.pelvis = new THREE.Group(); this.pelvis.rotation.order = 'YXZ'; this.tumble.add(this.pelvis);
    mesh(box(0.36 * bulk, 0.18, 0.24), K, this.pelvis);
    // saia/tabardo
    const skirt = mesh(new THREE.CylinderGeometry(0.22 * bulk, 0.31 * bulk, 0.42, 6, 1, true), C, this.pelvis, 0, -0.2, 0);
    skirt.scale.z = 0.72; skirt.material = mat(c.cloth); skirt.material.side = THREE.DoubleSide;
    mesh(box(0.2, 0.5, 0.02), mat(c.accent), this.pelvis, 0, -0.27, 0.17);

    this.spine = new THREE.Group(); this.spine.position.y = 0.08; this.spine.rotation.order = 'YXZ'; this.pelvis.add(this.spine);
    mesh(new THREE.CylinderGeometry(0.2 * bulk, 0.19 * bulk, 0.26, 6), K, this.spine, 0, 0.1, 0).scale.z = 0.75;
    this.chest = new THREE.Group(); this.chest.position.y = 0.22; this.chest.rotation.order = 'YXZ'; this.spine.add(this.chest);
    const torso = mesh(new THREE.CylinderGeometry(0.31 * bulk, 0.21 * bulk, 0.48, 6), A, this.chest, 0, 0.09, 0);
    torso.scale.z = 0.64; torso.rotation.y = Math.PI / 6;
    mesh(box(0.34 * bulk, 0.12, 0.05), X, this.chest, 0, 0.18, 0.15 * bulk); // placa peitoral

    // cabeça
    this.neck = new THREE.Group(); this.neck.position.y = 0.36; this.neck.rotation.order = 'YXZ'; this.chest.add(this.neck);
    if (o.head === 'hood') {
      mesh(new THREE.ConeGeometry(0.19, 0.42, 6), C, this.neck, 0, 0.16, -0.02);
      mesh(new THREE.SphereGeometry(0.12, 6, 4), K, this.neck, 0, 0.1, 0.04);
      const eye = mat(0xff7a2a, true);
      mesh(box(0.04, 0.025, 0.02), eye, this.neck, -0.045, 0.12, 0.15);
      mesh(box(0.04, 0.025, 0.02), eye, this.neck, 0.045, 0.12, 0.15);
    } else {
      mesh(new THREE.CylinderGeometry(0.125, 0.14, 0.29, 8), A, this.neck, 0, 0.13, 0);
      mesh(box(0.2, 0.03, 0.03), mat(0x08080a, true), this.neck, 0, 0.15, 0.125);
      mesh(box(0.03, 0.12, 0.27), M, this.neck, 0, 0.3, 0); // crista
    }

    // ombreiras
    const pg = new THREE.IcosahedronGeometry(0.14 * bulk, 0);
    this.shR = new THREE.Vector3(-0.27 * bulk, 0.26, 0);
    this.shL = new THREE.Vector3(0.27 * bulk, 0.26, 0);
    mesh(pg, A, this.chest, this.shR.x - 0.02, this.shR.y + 0.04, 0).scale.set(1.15, 0.85, 1.05);
    mesh(pg, A, this.chest, this.shL.x + 0.02, this.shL.y + 0.04, 0).scale.set(1.15, 0.85, 1.05);

    // braços (IK, filhos do peito)
    this.ua = 0.3; this.fa = 0.28;
    const ug = box(0.12 * bulk, this.ua, 0.12 * bulk), fg = box(0.11 * bulk, this.fa, 0.11 * bulk);
    this.uR = mesh(ug, K, this.chest); this.fR = mesh(fg, A, this.chest);
    this.uL = mesh(ug, K, this.chest); this.fL = mesh(fg, A, this.chest);
    this.handR = new THREE.Group(); this.chest.add(this.handR);
    this.handL = new THREE.Group(); this.chest.add(this.handL);
    mesh(box(0.1, 0.1, 0.12), M, this.handR);
    mesh(box(0.1, 0.1, 0.12), M, this.handL);

    // arma (ao longo de +Z da mão)
    const w = o.weapon;
    this.hiltZ = w.guard + 0.02; this.tipZ = w.guard + w.len;
    mesh(box(0.035, 0.035, w.guard * 2), K, this.handR, 0, 0, 0);
    mesh(box(0.06, 0.06, 0.06), M, this.handR, 0, 0, -w.guard - 0.02);
    mesh(box(w.cross, 0.04, 0.045), M, this.handR, 0, 0, w.guard);
    if (w.type === 'cleaver') {
      const b = mesh(box(w.width, 0.03, w.len), mat(c.blade), this.handR, w.width * 0.25, 0, w.guard + w.len / 2);
      mesh(box(w.width * 0.55, 0.035, w.len * 0.35), mat(c.blade), this.handR, w.width * 0.55, 0, w.guard + w.len * 0.78);
      b.rotation.y = 0.02;
    } else {
      mesh(box(w.width, 0.018, w.len), mat(c.blade), this.handR, 0, 0, w.guard + w.len / 2);
    }

    // escudo (face em +Z da mão esquerda)
    if (o.shield) {
      const s = new THREE.Shape();
      s.moveTo(-0.25, 0.3); s.lineTo(0.25, 0.3); s.lineTo(0.25, -0.04); s.lineTo(0, -0.36); s.lineTo(-0.25, -0.04); s.closePath();
      const sgeo = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false });
      mesh(sgeo, mat(c.shield), this.handL, 0, 0.02, 0.05);
      mesh(box(0.08, 0.42, 0.012), X, this.handL, 0, 0.0, 0.105);
      mesh(box(0.36, 0.08, 0.012), X, this.handL, 0, 0.12, 0.105);
    }

    // pernas
    const mkLeg = (side) => {
      const hip = new THREE.Group(); hip.rotation.order = 'YXZ';
      hip.position.set(side * 0.11 * bulk, -0.05, 0); this.pelvis.add(hip);
      mesh(box(0.16 * bulk, 0.45, 0.17 * bulk), K, hip, 0, -0.225, 0);
      const knee = new THREE.Group(); knee.position.y = -0.45; hip.add(knee);
      mesh(box(0.14 * bulk, 0.45, 0.15 * bulk), A, knee, 0, -0.225, 0);
      mesh(box(0.15, 0.1, 0.08), M, knee, 0, -0.02, 0.07);
      const foot = new THREE.Group(); foot.position.y = -0.45; knee.add(foot);
      mesh(box(0.14 * bulk, 0.09, 0.27), K, foot, 0, -0.03, 0.05);
      return { hip, knee, foot };
    };
    this.legR = mkLeg(-1); this.legL = mkLeg(1);

    // sombra-disco barata
    const sh = new THREE.Mesh(new THREE.CircleGeometry(0.5 * bulk, 10),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = 0.01;
    this.shadow = sh; sg.add(sh);
  }

  _arm(S, az, el, reach, pole, upper, fore, hand, fy, fp, fr) {
    const a = this.ua, b = this.fa;
    sph(az, el, _d);
    _h.copy(S).addScaledVector(_d, (a + b) * clamp(reach, 0.2, 1));
    _t.subVectors(_h, S);
    let d = _t.length();
    d = clamp(d, Math.abs(a - b) + 1e-3, a + b - 1e-3);
    _t.normalize();
    const cosA = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1);
    const sinA = Math.sqrt(1 - cosA * cosA);
    _p.copy(pole).addScaledVector(_t, -pole.dot(_t));
    if (_p.lengthSq() < 1e-6) _p.set(0, 0, -1);
    _p.normalize();
    _e.copy(S).addScaledVector(_t, cosA * a).addScaledVector(_p, sinA * a);
    _h.copy(S).addScaledVector(_t, d);
    upper.position.addVectors(S, _e).multiplyScalar(0.5);
    upper.quaternion.setFromUnitVectors(DOWN, _v.subVectors(_e, S).normalize());
    fore.position.addVectors(_e, _h).multiplyScalar(0.5);
    fore.quaternion.setFromUnitVectors(DOWN, _v.subVectors(_h, _e).normalize());
    hand.position.copy(_h);
    basisQuat(fy, fp, fr, hand.quaternion);
  }

  apply(p) {
    const D = DEG;
    this.tumble.rotation.x = p.roll * D;
    this.tumble.position.y = 0.55 + p.lift;
    this.pelvis.position.y = 0.45 + p.pY;
    this.pelvis.rotation.set(p.pP * D, p.pYaw * D, 0);
    this.spine.rotation.set(p.sp * D, 0, 0);
    this.chest.rotation.set(p.chP * D, p.chY * D, p.chR * D);
    this.neck.rotation.set(p.nk * D, -p.chY * 0.35 * D, 0);
    // agachamento: compensa joelhos quando a pélvis desce (IK simplificado)
    const crouch = Math.max(0, -p.pY);
    const al = Math.acos(clamp((0.9 - crouch) / 0.9, -1, 1));
    const R = this.legR, L = this.legL;
    R.hip.rotation.set(p.hRx * D - al, 0, p.hRz * D);
    R.knee.rotation.x = p.kR * D + 2 * al;
    R.foot.rotation.x = -(p.hRx + p.kR) * D * 0.5 - al;
    L.hip.rotation.set(p.hLx * D - al, 0, p.hLz * D);
    L.knee.rotation.x = p.kL * D + 2 * al;
    L.foot.rotation.x = -(p.hLx + p.kL) * D * 0.5 - al;
    this._arm(this.shR, p.rAz, p.rEl, p.rRe, POLE_R, this.uR, this.fR, this.handR, p.bY, p.bP, p.bR);
    this._arm(this.shL, p.lAz, p.lEl, p.lRe, POLE_L, this.uL, this.fL, this.handL, p.sY, p.sP, p.sR);
  }

  // pontas da lâmina em coordenadas de mundo (requer matrixWorld atualizada)
  blade(outA, outB) {
    outA.set(0, 0, this.hiltZ).applyMatrix4(this.handR.matrixWorld);
    outB.set(0, 0, this.tipZ).applyMatrix4(this.handR.matrixWorld);
  }
  shieldCenter(out) { return out.set(0, 0, 0.08).applyMatrix4(this.handL.matrixWorld); }
}
const POLE_R = new THREE.Vector3(-0.6, -0.5, -0.6);
const POLE_L = new THREE.Vector3(0.6, -0.5, -0.6);
