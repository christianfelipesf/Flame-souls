// Esqueleto do personagem: pernas em FK, braços em IK de dois ossos. Olha para +Z local.
// A parte visual (armadura, arma, escudo) é montada por src/Models.js.
import * as THREE from 'three';
import { DEG, clamp } from './util.js';
import { buildModel } from './Models.js';

const _v = new THREE.Vector3(), _t = new THREE.Vector3(), _p = new THREE.Vector3();
const _e = new THREE.Vector3(), _h = new THREE.Vector3(), _d = new THREE.Vector3();
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _w = new THREE.Vector3();
const DOWN = new THREE.Vector3(0, -1, 0);
const POLE_R = new THREE.Vector3(-0.6, -0.5, -0.6);
const POLE_L = new THREE.Vector3(0.6, -0.5, -0.6);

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
    const bulk = o.bulk || 1;
    this.cloth = []; // painéis de pano {mesh: pivô, sign: +1 atrás / -1 frente, len, child?}
    this.clothPts = []; // [objeto, folga] volumes do corpo que o pano não pode atravessar
    this.root = new THREE.Group();
    const sg = new THREE.Group(); sg.scale.setScalar(o.scale); this.root.add(sg);
    this.scaled = sg;
    this.tumble = new THREE.Group(); this.tumble.position.y = 0.55; sg.add(this.tumble);
    this.pelvis = new THREE.Group(); this.pelvis.rotation.order = 'YXZ'; this.tumble.add(this.pelvis);
    this.spine = new THREE.Group(); this.spine.position.y = 0.08; this.spine.rotation.order = 'YXZ'; this.pelvis.add(this.spine);
    this.chest = new THREE.Group(); this.chest.position.y = 0.22; this.chest.rotation.order = 'YXZ'; this.spine.add(this.chest);
    this.neck = new THREE.Group(); this.neck.position.y = 0.36; this.neck.rotation.order = 'YXZ'; this.chest.add(this.neck);
    this.shR = new THREE.Vector3(-0.215 * bulk, 0.25, 0);
    this.shL = new THREE.Vector3(0.215 * bulk, 0.25, 0);
    this.ua = 0.3; this.fa = 0.28;
    // segmentos dos braços: grupos cujo -Y aponta para a próxima articulação
    this.uR = new THREE.Group(); this.fR = new THREE.Group();
    this.uL = new THREE.Group(); this.fL = new THREE.Group();
    this.handR = new THREE.Group(); this.handL = new THREE.Group();
    this.chest.add(this.uR, this.fR, this.uL, this.fL, this.handR, this.handL);
    const mkLeg = (side) => {
      const hip = new THREE.Group(); hip.rotation.order = 'YXZ';
      hip.position.set(side * 0.1 * bulk, -0.05, 0); this.pelvis.add(hip);
      const knee = new THREE.Group(); knee.position.y = -0.45; hip.add(knee);
      const foot = new THREE.Group(); foot.position.y = -0.45; knee.add(foot);
      return { hip, knee, foot };
    };
    this.legR = mkLeg(-1); this.legL = mkLeg(1);
    for (const L of [this.legR, this.legL]) this.clothPts.push([L.hip, 0.11], [L.knee, 0.085], [L.foot, 0.075]);
    this.twoHand = false;
    buildModel(this, o);
    this._capSpec();
  }

  // Hitboxes por segmento do corpo (cápsulas presas aos ossos): cabeça, ombros, peito, quadril,
  // braço, antebraço, mão, coxa, canela e pé. Um esqueleto tem só ossos finos (há vãos entre eles).
  _capSpec() {
    const b = this.o.bulk || 1, sk = this.o.style === 'skeleton';
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const C = this.chest, N = this.neck, Pv = this.pelvis;
    const spec = [
      { a: N, pa: V(0, 0.07, 0.01), b: N, pb: V(0, 0.22, 0.01), r: sk ? 0.1 : 0.12, part: 'head' },
      { a: C, pa: V(-0.12 * b, 0.21, 0), b: C, pb: V(0.12 * b, 0.21, 0), r: sk ? 0.07 : 0.135 * b, part: 'torso' },
      { a: C, pa: V(0, sk ? -0.02 : -0.13, 0), b: C, pb: V(0, 0.15, 0), r: sk ? 0.135 : 0.165 * b, part: 'torso' },
      { a: Pv, pa: V(-0.085 * b, -0.07, 0), b: Pv, pb: V(0.085 * b, -0.07, 0), r: sk ? 0.085 : 0.145 * b, part: 'hips' },
    ];
    if (sk) spec.push({ a: Pv, pa: V(0, 0.02, -0.03), b: C, pb: V(0, -0.1, -0.04), r: 0.035, part: 'spine' });
    const arm = sk ? 0.034 : 0.062 * b, fore = sk ? 0.03 : 0.052 * b, hand = sk ? 0.03 : 0.045 * b;
    for (const [U, F, H, side] of [[this.uR, this.fR, this.handR, 'R'], [this.uL, this.fL, this.handL, 'L']]) {
      spec.push({ a: U, pa: V(0, 0, 0), b: F, pb: V(0, 0, 0), r: arm, part: 'arm' + side });
      spec.push({ a: F, pa: V(0, 0, 0), b: H, pb: V(0, 0, 0), r: fore, part: 'arm' + side });
      spec.push({ a: H, pa: V(0, 0, -0.02), b: H, pb: V(0, 0, 0.03), r: hand, part: 'hand' + side });
    }
    const th = sk ? 0.04 : 0.085 * b, sh = sk ? 0.035 : 0.064 * b;
    for (const L of [this.legR, this.legL]) {
      spec.push({ a: L.hip, pa: V(0, 0, 0), b: L.knee, pb: V(0, 0, 0), r: th, part: 'leg' });
      spec.push({ a: L.knee, pa: V(0, 0, 0), b: L.foot, pb: V(0, 0, 0), r: sh, part: 'leg' });
      spec.push({ a: L.foot, pa: V(0, -0.05, -0.03), b: L.foot, pb: V(0, -0.055, 0.15), r: sk ? 0.035 : 0.05, part: 'leg' });
    }
    this.caps = spec.map((c) => ({ ...c, A: new THREE.Vector3(), B: new THREE.Vector3(), R: 0 }));
  }
  updateCaps() {
    const s = this.o.scale;
    for (const c of this.caps) {
      c.A.copy(c.pa).applyMatrix4(c.a.matrixWorld);
      c.B.copy(c.pb).applyMatrix4(c.b.matrixWorld);
      c.R = c.r * s;
    }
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
    upper.position.copy(S);
    upper.quaternion.setFromUnitVectors(DOWN, _v.subVectors(_e, S).normalize());
    fore.position.copy(_e);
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
    // agachamento: compensa joelhos quando a pélvis desce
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
    if (this.twoHand) {
      // mão esquerda segura o cabo logo abaixo da direita
      // mão esquerda logo atrás da direita, no cabo (entre a manopla direita e o pomo)
      _v.set(0, 0, -(this.o.weapon?.grip ? 0.125 : 0.1)).applyQuaternion(this.handR.quaternion).add(this.handR.position).sub(this.shL);
      const len = _v.length();
      this._arm(this.shL, Math.atan2(_v.x, _v.z) / D, Math.asin(clamp(_v.y / len, -1, 1)) / D, len / (this.ua + this.fa), POLE_L, this.uL, this.fL, this.handL, 0, 0, 0);
      this.handL.quaternion.copy(this.handR.quaternion);
    } else {
      this._arm(this.shL, p.lAz, p.lEl, p.lRe, POLE_L, this.uL, this.fL, this.handL, p.sY, p.sP, p.sR);
    }
  }

  // Pano com mola + gravidade + colisão: cada painel gira em torno do seu pivô, tende à vertical do
  // mundo, balança com o movimento e é empurrado para fora das pernas/quadril (nunca atravessa).
  updateCloth(sway) {
    for (const c of this.cloth) this._panel(c, sway);
  }
  _panel(c, sway) {
    const g = c.mesh, par = g.parent;
    c.a ??= 0; c.v ??= 0;
    par.getWorldQuaternion(_q).invert();
    _v.set(0, -1, 0).applyQuaternion(_q);
    let target = Math.atan2(-_v.z, -_v.y);
    if (c.sign > 0) target += c.cape ? sway : sway * 0.4;
    c.v += (target - c.a) * 0.14; c.v *= 0.78; c.a += c.v;
    let req = -Infinity;
    for (const [obj, m] of this.clothPts) {
      obj.getWorldPosition(_w); par.worldToLocal(_w);
      const dy = _w.y - g.position.y, dz = _w.z - g.position.z;
      if (-dy > 0.02 && -dy < c.len + 0.12) req = Math.max(req, Math.atan2(m - c.sign * dz, -dy));
    }
    if (c.sign * c.a < req) { c.a = c.sign * req; if (c.sign * c.v < 0) c.v = 0; }
    g.rotation.x = c.a;
    if (c.child) { g.updateMatrixWorld(true); this._panel(c.child, sway); }
  }

  blade(outA, outB) {
    outA.set(0, 0, this.hiltZ).applyMatrix4(this.handR.matrixWorld);
    outB.set(0, 0, this.tipZ).applyMatrix4(this.handR.matrixWorld);
  }
  blade2(outA, outB) {
    outA.set(0, 0, this.hiltZ2).applyMatrix4(this.handL.matrixWorld);
    outB.set(0, 0, this.tipZ2).applyMatrix4(this.handL.matrixWorld);
  }
  shieldCenter(out) { return out.set(0, 0, 0.08).applyMatrix4(this.handL.matrixWorld); }
}
