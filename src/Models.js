// Modelos dos personagens: cavaleiros de armadura de placas com sombreamento suave e metal PBR.
// Tudo gerado em código (geometrias de revolução, extrusões e texturas em canvas): nada para baixar.
import * as THREE from 'three';

const V2 = (r, y) => new THREE.Vector2(r, y);
const lathe = (pts, seg = 16) => new THREE.LatheGeometry(pts.map(([r, y]) => V2(r, y)), seg);
const cyl = (rt, rb, h, seg = 12, open = false, ts = 0, tl = Math.PI * 2) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open, ts, tl);
const sphere = (r, ws = 14, hs = 10, ps = 0, pl = Math.PI * 2, ts = 0, tl = Math.PI) => new THREE.SphereGeometry(r, ws, hs, ps, pl, ts, tl);

function add(parent, geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1]) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...pos); m.rotation.set(...rot); m.scale.set(...scl);
  parent.add(m);
  return m;
}

// ---------------------------------------------------------------- texturas procedurais
function canvasTex(size, draw, repeat = 1) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function grime(strength, seed) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  return canvasTex(128, (g, n) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, n, n);
    for (let i = 0; i < 500; i++) {
      const v = Math.floor(255 * (1 - rnd() * strength));
      g.fillStyle = `rgba(${v},${Math.floor(v * 0.94)},${Math.floor(v * 0.88)},${0.12 + rnd() * 0.25})`;
      g.beginPath(); g.arc(rnd() * n, rnd() * n, 1 + rnd() * 4, 0, 7); g.fill();
    }
    for (let i = 0; i < 60; i++) { // riscos
      g.strokeStyle = `rgba(255,255,255,${rnd() * 0.25})`; g.lineWidth = 0.6;
      const x = rnd() * n, y = rnd() * n; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 30, y + (rnd() - 0.5) * 30); g.stroke();
    }
  }, 3);
}
const mailTex = () => canvasTex(64, (g, n) => {
  g.fillStyle = '#3a3a3a'; g.fillRect(0, 0, n, n);
  g.strokeStyle = '#d0d0d0'; g.lineWidth = 2;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    g.beginPath(); g.arc(x * 8 + (y % 2) * 4 + 4, y * 8 + 4, 3.4, 0, 7); g.stroke();
  }
}, 5);
const clothTex = (base, dark) => canvasTex(64, (g, n) => {
  g.fillStyle = base; g.fillRect(0, 0, n, n);
  g.globalAlpha = 0.18; g.fillStyle = dark;
  for (let y = 0; y < n; y += 2) g.fillRect(0, y, n, 1);
  for (let i = 0; i < 40; i++) { g.globalAlpha = Math.random() * 0.2; g.fillRect(Math.random() * n, Math.random() * n, 6, 6); }
}, 2);
function emblemTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 160;
  const g = c.getContext('2d');
  g.fillStyle = '#5b1714'; g.fillRect(0, 0, 128, 160);
  g.fillStyle = '#2d1a10'; g.fillRect(0, 0, 128, 10);
  // chama estilizada (emblema original)
  g.fillStyle = '#b08a42';
  g.beginPath(); g.moveTo(64, 30); g.bezierCurveTo(92, 62, 96, 92, 64, 124); g.bezierCurveTo(32, 92, 40, 70, 54, 56);
  g.bezierCurveTo(56, 74, 62, 78, 66, 82); g.bezierCurveTo(70, 66, 66, 48, 64, 30); g.fill();
  g.globalAlpha = 0.35; g.fillStyle = '#000';
  for (let i = 0; i < 90; i++) { g.beginPath(); g.arc(Math.random() * 128, Math.random() * 160, Math.random() * 5, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
let shadowTex;
export function blobShadow(radius) {
  shadowTex ||= canvasTex(64, (g, n) => {
    const gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    gr.addColorStop(0, 'rgba(0,0,0,0.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, n, n);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.015;
  return m;
}

// ---------------------------------------------------------------- materiais
function materials(style) {
  const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ side: THREE.DoubleSide }, o));
  if (style === 'hollow') {
    const g = grime(0.4, 91);
    return {
      plate: std({ color: 0x6b5a4c, metalness: 0.65, roughness: 0.72, map: g }),
      dark: std({ color: 0x3a332e, metalness: 0.6, roughness: 0.75, map: g }),
      mail: std({ color: 0x5c5248, metalness: 0.6, roughness: 0.8, map: mailTex() }),
      leather: std({ color: 0x2c2019, metalness: 0, roughness: 0.9 }),
      cloth: std({ color: 0xffffff, roughness: 1, map: clothTex('#2b2622', '#000') }),
      trim: std({ color: 0x5e4a30, metalness: 0.8, roughness: 0.6 }),
      blade: std({ color: 0x77726a, metalness: 0.75, roughness: 0.55, map: grime(0.35, 7) }),
      eye: new THREE.MeshBasicMaterial({ color: 0xff8a3a }),
      void: new THREE.MeshBasicMaterial({ color: 0x050403 }),
    };
  }
  const g = grime(0.55, 17);
  return {
    plate: std({ color: 0x7b7d80, metalness: 0.75, roughness: 0.58, map: g }),
    dark: std({ color: 0x3e3f42, metalness: 0.7, roughness: 0.65, map: g }),
    mail: std({ color: 0x6f7072, metalness: 0.7, roughness: 0.62, map: mailTex() }),
    leather: std({ color: 0x3a2a1e, metalness: 0, roughness: 0.88 }),
    cloth: std({ color: 0xffffff, roughness: 1, map: clothTex('#4a4335', '#120e08') }),
    trim: std({ color: 0x7e6a44, metalness: 0.8, roughness: 0.55 }),
    blade: std({ color: 0xb9bcc0, metalness: 0.9, roughness: 0.32, map: grime(0.25, 3) }),
    void: new THREE.MeshBasicMaterial({ color: 0x050505 }),
  };
}

// pano com barra rasgada; topo em y=0, pende para -Y
function raggedPanel(wTop, wBot, len, tears, seed) {
  let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const sh = new THREE.Shape();
  sh.moveTo(-wTop / 2, 0); sh.lineTo(wTop / 2, 0); sh.lineTo(wBot / 2, -len);
  for (let i = 1; i < tears; i++) {
    const x = wBot / 2 - (wBot * i) / tears;
    sh.lineTo(x, -len + (rnd() * 0.5 + 0.1) * len * 0.25 * (i % 2 ? 1 : 0.3));
  }
  sh.lineTo(-wBot / 2, -len); sh.closePath();
  return new THREE.ShapeGeometry(sh, 3);
}

function bladeGeo(len, w, guard, jagged) {
  const sh = new THREE.Shape();
  if (jagged) {
    sh.moveTo(-w * 0.35, 0); sh.lineTo(w * 0.55, 0); sh.lineTo(w * 0.62, len * 0.25); sh.lineTo(w * 0.5, len * 0.3);
    sh.lineTo(w * 0.66, len * 0.45); sh.lineTo(w * 0.7, len * 0.7); sh.lineTo(w * 0.56, len * 0.74); sh.lineTo(w * 0.68, len * 0.86);
    sh.lineTo(w * 0.1, len); sh.lineTo(-w * 0.38, len * 0.9); sh.lineTo(-w * 0.35, len * 0.4);
  } else {
    sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(w * 0.42, len * 0.8); sh.lineTo(0, len); sh.lineTo(-w * 0.42, len * 0.8);
  }
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.004, bevelEnabled: true, bevelThickness: 0.008, bevelSize: w * 0.18, bevelSegments: 1, curveSegments: 1 });
  geo.translate(0, guard, -0.002);
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

// ---------------------------------------------------------------- montagem
export function buildModel(rig, o) {
  const hollow = o.style === 'hollow';
  const M = materials(o.style);
  const b = o.bulk || 1;

  // ---- pélvis: cinto, saia de malha, escarcelas, tabardo
  const P = rig.pelvis;
  add(P, lathe([[0.165 * b, 0.07], [0.185 * b, -0.06], [0.215 * b, -0.24], [0.24 * b, hollow ? -0.46 : -0.34]]), M.mail, [0, 0, 0], [0, 0, 0], [1, 1, 0.78]);
  add(P, new THREE.TorusGeometry(0.175 * b, 0.02, 6, 22), M.leather, [0, 0.05, 0], [Math.PI / 2, 0, 0], [1, 0.8, 1]);
  add(P, new THREE.BoxGeometry(0.06, 0.05, 0.02), M.trim, [0, 0.05, 0.135 * b]);
  for (const s of [-1, 1]) {
    add(P, cyl(0.195 * b, 0.235 * b, 0.2, 8, true, s > 0 ? 0.2 : -1.1, 0.9), M.plate, [0, -0.08, 0], [0, 0, 0], [1, 1, 0.82]);
  }
  if (!hollow) {
    // bolsa de couro no quadril direito
    add(P, new THREE.BoxGeometry(0.1, 0.11, 0.06), M.leather, [-0.17, -0.04, 0.07], [0, 0.5, 0]);
  }
  const front = add(P, raggedPanel(0.2 * b, 0.18 * b, hollow ? 0.7 : 0.58, 6, 11), M.cloth, [0, 0.02, 0.145 * b]);
  const back = add(P, raggedPanel(0.24 * b, 0.22 * b, hollow ? 0.75 : 0.6, 7, 29), M.cloth, [0, 0.02, -0.14 * b]);
  const pf = new THREE.Group(); pf.position.copy(front.position); P.add(pf); front.position.set(0, 0, 0); pf.add(front);
  const pb = new THREE.Group(); pb.position.copy(back.position); P.add(pb); back.position.set(0, 0, 0); pb.add(back);
  rig.cloth.push({ mesh: pf, sign: -1, len: hollow ? 0.7 : 0.58 }, { mesh: pb, sign: 1, len: hollow ? 0.75 : 0.6 });
  // âncora do volume do quadril/saia (o pano de trás não entra nele)
  const butt = new THREE.Object3D(); butt.position.set(0, -0.3, -0.2 * b); P.add(butt);
  rig.clothPts.push([butt, 0.025]);

  // ---- tronco
  add(rig.spine, lathe([[0.155 * b, -0.02], [0.158 * b, 0.1], [0.172 * b, 0.2]]), M.leather, [0, 0, 0], [0, 0, 0], [1, 1, 0.75]);
  const C = rig.chest;
  const torso = hollow
    ? [[0.16, -0.18], [0.18, -0.08], [0.215, 0.05], [0.235, 0.17], [0.23, 0.27], [0.18, 0.34], [0.1, 0.37]]
    : [[0.16, -0.17], [0.178, -0.08], [0.212, 0.05], [0.232, 0.16], [0.228, 0.26], [0.18, 0.33], [0.1, 0.365]];
  add(C, lathe(torso.map(([r, y]) => [r * b, y]), 18), M.plate, [0, 0, 0], [0, 0, 0], [1, 1, 0.74]);
  add(C, new THREE.BoxGeometry(0.018, 0.42, 0.02), M.plate, [0, 0.08, 0.168 * b], [-0.08, 0, 0]); // quilha
  for (const [y, r] of [[-0.19, 0.165], [-0.245, 0.172]]) add(C, cyl(r * b, (r + 0.012) * b, 0.06, 16, true), M.plate, [0, y, 0], [0, 0, 0], [1, 1, 0.78]);
  add(C, lathe([[0.13 * b, 0.3], [0.115 * b, 0.36], [0.088, 0.42], [0.08, 0.46]]), M.dark); // gorjal
  if (!hollow) {
    // boldrié de couro atravessado no peito
    add(C, new THREE.TorusGeometry(0.23, 0.014, 4, 28), M.leather, [0, 0.07, 0], [0, 0, 0.75], [0.95, 1, 0.8]);
    add(C, new THREE.BoxGeometry(0.05, 0.06, 0.02), M.trim, [0.09, 0.19, 0.165], [0, 0, 0.75]);
  } else {
    // capa rasgada nas costas
    const capeG = new THREE.Group(); capeG.position.set(0, 0.33, -0.15 * b); C.add(capeG);
    // capa em duas partes articuladas (ombros→quadril, quadril→canela)
    add(capeG, raggedPanel(0.42 * b, 0.5 * b, 0.52, 1, 5), M.cloth, [0, 0, 0], [0, Math.PI, 0]);
    const lowG = new THREE.Group(); lowG.position.set(0, -0.5, 0); capeG.add(lowG);
    add(lowG, raggedPanel(0.5 * b, 0.62 * b, 0.82, 9, 5), M.cloth, [0, 0, 0], [0, Math.PI, 0]);
    rig.cloth.push({ mesh: capeG, sign: 1, len: 0.5, cape: true, child: { mesh: lowG, sign: 1, len: 0.82, cape: true } });
  }
  // ombreiras em camadas
  for (const s of [-1, 1]) {
    const g = new THREE.Group(); g.position.set(s * 0.235 * b, 0.29, 0); g.rotation.z = -s * 0.5; C.add(g);
    const r = (hollow ? 0.13 : 0.12) * b;
    add(g, sphere(r, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), M.plate, [0, 0, 0], [0, 0, 0], [1, 0.75, 1.1]);
    for (let i = 1; i <= (hollow ? 3 : 2); i++) {
      add(g, cyl(r * (1.02 + i * 0.03), r * (1.08 + i * 0.03), 0.05, 16, true), i % 2 ? M.dark : M.plate, [0, -0.015 - i * 0.04, 0], [0, 0, 0], [1, 1, 1.1]);
    }
    if (!hollow) add(g, new THREE.TorusGeometry(r * 1.03, 0.008, 4, 24), M.trim, [0, -0.005, 0], [Math.PI / 2, 0, 0], [1, 1.1, 1]);
  }

  // ---- cabeça
  const N = rig.neck;
  if (hollow) {
    add(N, lathe([[0.0, 0.33], [0.1, 0.31], [0.128, 0.24], [0.132, 0.12], [0.126, 0.0], [0.11, -0.04]], 16), M.dark);
    add(N, lathe([[0.0, 0.44], [0.09, 0.4], [0.15, 0.29], [0.165, 0.12], [0.17, -0.04], [0.2, -0.1]], 14), M.cloth, [0, 0, -0.025], [0, 0, 0], [1, 1, 1.12]); // capuz
    add(N, sphere(0.112, 12, 8, -1.1, 2.2, 0.5, 1.6), M.void, [0, 0.13, 0.045]); // rosto em sombra
    for (const s of [-1, 1]) add(N, sphere(0.012, 6, 4), M.eye, [s * 0.038, 0.16, 0.145]);
    add(N, cyl(0.136, 0.12, 0.12, 12, true, -0.9, 1.8), M.plate, [0, 0.05, 0]); // mentonière
  } else {
    add(N, lathe([[0.0, 0.33], [0.065, 0.32], [0.105, 0.29], [0.126, 0.23], [0.132, 0.15], [0.128, 0.06], [0.112, 0.0], [0.096, -0.03]], 18), M.plate);
    add(N, cyl(0.138, 0.127, 0.15, 14, true, -1.05, 2.1), M.plate, [0, 0.12, 0.004]); // viseira
    add(N, new THREE.BoxGeometry(0.15, 0.015, 0.02), M.void, [0, 0.175, 0.131]); // fenda
    add(N, new THREE.BoxGeometry(0.13, 0.011, 0.02), M.void, [0, 0.145, 0.134]);
    add(N, new THREE.TorusGeometry(0.136, 0.01, 4, 18, Math.PI), M.plate, [0, 0.16, 0], [0, Math.PI / 2, 0]); // crista
    for (let i = 0; i < 4; i++) add(N, new THREE.BoxGeometry(0.008, 0.035, 0.01), M.void, [-0.055 + 0.008 * i, 0.07, 0.125 + 0.001 * i], [0, -0.35, 0]);
  }

  // ---- braços: perfil anatômico (deltoide, bíceps, antebraço) com placas por cima
  // limb(): sólido de revolução ao longo de -Y a partir de [raio, y]; fecha nas pontas
  const limb = (pts, k = b) => lathe([[0, pts[0][1]], ...pts.map(([r, y]) => [r * k, y]), [0, pts[pts.length - 1][1]]], 14);
  const armU = limb([[0.056, 0.03], [0.063, -0.03], [0.064, -0.1], [0.058, -0.19], [0.05, -0.27], [0.047, -0.31]]);
  const armUp = limb([[0.068, -0.05], [0.07, -0.1], [0.064, -0.18], [0.057, -0.24]]);
  const armF = limb([[0.05, 0.02], [0.057, -0.04], [0.056, -0.1], [0.047, -0.19], [0.038, -0.27], [0.036, -0.29]]);
  const armFp = limb([[0.061, -0.05], [0.06, -0.11], [0.05, -0.19], [0.043, -0.24]]);
  for (const [U, F, H] of [[rig.uR, rig.fR, rig.handR], [rig.uL, rig.fL, rig.handL]]) {
    add(U, armU, M.mail);
    add(U, armUp, M.plate);
    add(U, cyl(0.066 * b, 0.066 * b, 0.025, 14, true), M.dark, [0, -0.055, 0]); // borda da braçadeira
    add(F, sphere(0.056 * b, 14, 10), M.plate, [0, 0, 0], [0, 0, 0], [1, 1, 1.2]); // cotoveleira
    add(F, sphere(0.036 * b, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.dark, [0, 0, -0.06], [-Math.PI / 2, 0, 0], [1.3, 0.6, 1]); // aba
    add(F, armF, M.mail);
    add(F, armFp, M.plate);
    add(F, lathe([[0.04 * b, -0.23], [0.056 * b, -0.27], [0.06 * b, -0.3]], 14), M.dark); // punho alargado da manopla
    // manopla: palma + dedos fechados no cabo + polegar
    add(H, new THREE.BoxGeometry(0.075 * b, 0.085 * b, 0.1), M.dark, [0, 0.008, -0.005]);
    add(H, new THREE.CapsuleGeometry(0.028 * b, 0.06, 4, 8), M.dark, [0, -0.03, 0], [0, 0, Math.PI / 2], [1, 1, 1.5]);
    add(H, new THREE.CapsuleGeometry(0.016 * b, 0.03, 3, 6), M.dark, [0.04, 0.0, 0.03], [0.6, 0, 0]);
  }

  // ---- pernas: coxa, joelho, panturrilha, com coxote, joelheira e greva
  const thigh = limb([[0.088, 0.03], [0.097, -0.04], [0.095, -0.14], [0.084, -0.28], [0.068, -0.42], [0.062, -0.46]]);
  const cuisse = limb([[0.1, -0.02], [0.1, -0.12], [0.088, -0.26], [0.072, -0.38]]);
  const shin = limb([[0.058, 0.02], [0.066, -0.06], [0.068, -0.13], [0.056, -0.26], [0.044, -0.39], [0.046, -0.44]]);
  const greave = limb([[0.064, -0.04], [0.072, -0.12], [0.06, -0.26], [0.049, -0.38]]);
  for (const L of [rig.legR, rig.legL]) {
    add(L.hip, thigh, M.mail);
    add(L.hip, cuisse, M.plate, [0, 0, 0.006]);
    add(L.knee, sphere(0.062 * b, 14, 10), M.plate, [0, 0, 0.022], [0, 0, 0], [1, 1, 1.1]);
    add(L.knee, sphere(0.045 * b, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.dark, [0, 0.0, 0.065], [Math.PI / 2, 0, 0], [1.3, 0.5, 1]);
    add(L.knee, shin, M.mail);
    add(L.knee, greave, M.plate);
    add(L.knee, cyl(0.052 * b, 0.05 * b, 0.05, 14, true), M.dark, [0, -0.43, 0]);
    add(L.foot, new THREE.CapsuleGeometry(0.048 * b, 0.15, 4, 10), M.dark, [0, -0.045, 0.06], [Math.PI / 2, 0, 0], [1.1, 1, 0.75]);
    add(L.foot, new THREE.BoxGeometry(0.1 * b, 0.02, 0.26), M.leather, [0, -0.082, 0.06]);
  }

  // ---- arma (lâmina ao longo de +Z da mão direita)
  const w = o.weapon, H = rig.handR;
  rig.hiltZ = w.guard + 0.02; rig.tipZ = w.guard + w.len;
  add(H, cyl(0.02, 0.022, w.guard * 2 + 0.04, 8), M.leather, [0, 0, 0], [Math.PI / 2, 0, 0]);
  add(H, sphere(0.034, 10, 8), M.trim, [0, 0, -w.guard - 0.03], [0, 0, 0], [1, 1, 1.3]);
  add(H, new THREE.CapsuleGeometry(0.018, w.cross, 3, 8), M.trim, [0, 0, w.guard], [0, 0, Math.PI / 2]);
  add(H, sphere(0.028, 8, 6), M.trim, [0, 0, w.guard], [0, 0, 0], [1, 0.8, 1.3]);
  add(H, bladeGeo(w.len, w.width, w.guard, w.type === 'cleaver'), M.blade);
  if (w.type !== 'cleaver') add(H, new THREE.BoxGeometry(0.008, 0.019, w.len * 0.72), M.dark, [0, 0, w.guard + w.len * 0.38]); // sulco

  // ---- escudo (face em +Z da mão esquerda)
  if (o.shield) {
    const S = new THREE.Group(); rig.handL.add(S); rig.shieldHand = S;
    const sh = new THREE.Shape();
    sh.moveTo(-0.26, 0.31); sh.quadraticCurveTo(0, 0.34, 0.26, 0.31); sh.lineTo(0.26, 0.0);
    sh.quadraticCurveTo(0.22, -0.24, 0, -0.38); sh.quadraticCurveTo(-0.22, -0.24, -0.26, 0.0); sh.closePath();
    const rim = new THREE.ExtrudeGeometry(sh, { depth: 0.025, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.012, bevelSegments: 2, curveSegments: 8 });
    add(S, rim, M.dark, [0, 0.02, 0.04]);
    const face = new THREE.ShapeGeometry(sh, 8);
    const tex = emblemTex();
    tex.repeat.set(1 / 0.52, 1 / 0.72); tex.offset.set(0.5, 0.38 / 0.72);
    const fm = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, metalness: 0.1 });
    add(S, face, fm, [0, 0.02, 0.078], [0, 0, 0], [0.93, 0.93, 1]);
    add(S, new THREE.BoxGeometry(0.07, 0.05, 0.05), M.leather, [0, 0.02, 0.02]);
    const back = S.clone(); back.position.set(0, 0.06, -0.185); back.rotation.set(0.12, Math.PI, 0.2); back.visible = false;
    rig.chest.add(back); rig.shieldBack = back;
  }

  rig.scaled.add(blobShadow(0.5 * b));
}
