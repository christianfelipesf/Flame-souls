// Modelos dos personagens: cavaleiros de armadura de placas com sombreamento suave e metal PBR.
// Tudo gerado em código (geometrias de revolução, extrusões e texturas em canvas): nada para baixar.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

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
  m.rotation.x = -Math.PI / 2; m.position.y = 0.015; m.userData.keep = true;
  return m;
}

// ---------------------------------------------------------------- materiais
function materials(style) {
  const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ side: THREE.DoubleSide }, o));
  const common = {
    wood: std({ color: 0x4d3a26, roughness: 0.85 }),
    stone: std({ color: 0x77736b, roughness: 0.95, flatShading: true }),
    string: new THREE.MeshBasicMaterial({ color: 0xc8c0a8 }),
    fletch: std({ color: 0x6a5f50, roughness: 1 }),
  };
  if (style === 'skeleton') {
    const g = grime(0.5, 51);
    return { ...common,
      bone: std({ color: 0xd3c9ae, roughness: 0.82, metalness: 0, map: g }),
      dark: std({ color: 0x4a3c30, metalness: 0.55, roughness: 0.8, map: g }),
      leather: std({ color: 0x2c2019, roughness: 0.9 }),
      cloth: std({ color: 0xffffff, roughness: 1, map: clothTex('#3a332a', '#000') }),
      trim: std({ color: 0x5a4630, metalness: 0.7, roughness: 0.7 }),
      blade: std({ color: 0x7a6a58, metalness: 0.6, roughness: 0.7, map: grime(0.6, 77) }),
      eye: new THREE.MeshBasicMaterial({ color: 0xff7a2a }),
      void: new THREE.MeshBasicMaterial({ color: 0x050403 }),
    };
  }
  if (style === 'giant') {
    const g = grime(0.35, 63);
    return { ...common,
      skin: std({ color: 0x8a7563, roughness: 0.78, metalness: 0, map: g }),
      hide: std({ color: 0xffffff, roughness: 1, map: clothTex('#4b3a2a', '#100a05') }),
      leather: std({ color: 0x2c2019, roughness: 0.9 }),
      dark: std({ color: 0x3a3632, metalness: 0.7, roughness: 0.6, map: g }),
      eye: new THREE.MeshBasicMaterial({ color: 0xffb060 }),
      void: new THREE.MeshBasicMaterial({ color: 0x050403 }),
    };
  }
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
      ...common,
    };
  }
  const g = grime(0.32, 17);
  return { ...common,
    plate: std({ color: 0x7b7d80, metalness: 0.75, roughness: 0.58, map: g }),
    dark: std({ color: 0x3e3f42, metalness: 0.7, roughness: 0.65, map: g }),
    mail: std({ color: 0x6f7072, metalness: 0.7, roughness: 0.62, map: mailTex() }),
    leather: std({ color: 0x3a2a1e, metalness: 0, roughness: 0.88 }),
    cloth: std({ color: 0xffffff, roughness: 1, map: clothTex('#4a4335', '#120e08') }),
    trim: std({ color: 0x7e6a44, metalness: 0.8, roughness: 0.55 }),
    blade: std({ color: 0xb9bcc0, metalness: 0.9, roughness: 0.32, map: grime(0.25, 3) }),
    void: new THREE.MeshBasicMaterial({ color: 0x050505 }),
    eye: new THREE.MeshBasicMaterial({ color: 0xff5a20 }),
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
function armored(rig, o, M, b, hollow) {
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
  if (!hollow && o.cape) {
    const capeG = new THREE.Group(); capeG.position.set(0, 0.33, -0.15 * b); C.add(capeG);
    add(capeG, raggedPanel(0.4 * b, 0.46 * b, 0.5, 1, 9), M.cloth, [0, 0, 0], [0, Math.PI, 0]);
    const lowG = new THREE.Group(); lowG.position.set(0, -0.48, 0); capeG.add(lowG);
    add(lowG, raggedPanel(0.46 * b, 0.56 * b, 0.62, 8, 3), M.cloth, [0, 0, 0], [0, Math.PI, 0]);
    rig.cloth.push({ mesh: capeG, sign: 1, len: 0.48, cape: true, child: { mesh: lowG, sign: 1, len: 0.62, cape: true } });
  }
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
  } else if (o.helm === 'bucket') {
    // balde de ferro amassado enfiado na cabeça: fendas tortas e olhos acesos lá dentro
    const bk = new THREE.Group(); bk.position.set(0, 0.15, 0); bk.rotation.set(0.06, 0, 0.09); N.add(bk);
    add(bk, cyl(0.128, 0.142, 0.27, 14, true), M.plate, [0, 0, 0], [0, 0, 0], [1, 1, 0.94]);
    add(bk, cyl(0.128, 0.128, 0.012, 14), M.dark, [0, 0.135, 0], [0, 0, 0], [1, 1, 0.94]); // fundo do balde (topo)
    for (const y of [-0.12, 0.1]) add(bk, new THREE.TorusGeometry(y > 0 ? 0.13 : 0.142, 0.008, 4, 18), M.dark, [0, y, 0], [Math.PI / 2, 0, 0], [1, 0.94, 1]);
    add(bk, sphere(0.05, 8, 6), M.plate, [0.07, 0.06, 0.1], [0, 0, 0], [1, 0.6, 0.35]); // amassado
    add(bk, new THREE.TorusGeometry(0.13, 0.005, 3, 12, Math.PI), M.dark, [0, 0.13, 0], [0, 0, 0]); // alça
    add(bk, new THREE.BoxGeometry(0.17, 0.016, 0.03), M.void, [0, 0.02, 0.13], [0, 0, -0.06]);
    add(bk, new THREE.BoxGeometry(0.022, 0.1, 0.03), M.void, [0, -0.04, 0.135]);
    for (const sx of [-1, 1]) add(bk, sphere(0.011, 6, 4), M.eye, [sx * 0.045, 0.02 - sx * 0.004, 0.118]);
    // cachecol esfarrapado
    add(N, cyl(0.1, 0.12, 0.08, 12, true), M.cloth, [0, -0.01, 0]);
    const sc = new THREE.Group(); sc.position.set(0.04, 0.0, -0.1); N.add(sc);
    add(sc, raggedPanel(0.09, 0.07, 0.35, 3, 41), M.cloth, [0, 0, 0], [0, Math.PI, 0]);
    rig.cloth.push({ mesh: sc, sign: 1, len: 0.35, cape: true });
  } else {
    add(N, lathe([[0.0, 0.33], [0.065, 0.32], [0.105, 0.29], [0.126, 0.23], [0.132, 0.15], [0.128, 0.06], [0.112, 0.0], [0.096, -0.03]], 18), M.plate);
    if (o.eyes) for (const sx of [-1, 1]) add(N, sphere(0.012, 6, 4), M.eye, [sx * 0.04, 0.163, 0.118]); // olhos acesos atrás da viseira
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
    for (let f = 0; f < 4; f++) { // dedos fechados em volta do cabo (falanges articuladas)
      add(H, new THREE.TorusGeometry(0.026 * b, 0.0125 * b, 5, 8, Math.PI * 1.25), M.dark, [0.004, 0.0, -0.036 + f * 0.024], [0, 0, -Math.PI * 0.95]);
    }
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
    add(L.foot, new THREE.BoxGeometry(0.085 * b, 0.022, 0.23), M.leather, [0, -0.082, 0.055]); // sola
    add(L.foot, new THREE.BoxGeometry(0.075 * b, 0.04, 0.06), M.leather, [0, -0.07, -0.035]); // salto
  }

}

export function buildModel(rig, o) {
  const M = materials(o.style);
  const b = o.bulk || 1;
  rig.M = M;
  if (o.style === 'skeleton') skeleton(rig, o, M, b);
  else if (o.style === 'giant') giant(rig, o, M, b);
  else armored(rig, o, M, b, o.style === 'hollow');
  // ---- arma (ao longo de +Z da mão direita)
  const w = o.weapon, H = rig.handR;
  if (o.tint) for (const k in o.tint) if (M[k]) M[k].color.setHex(o.tint[k]);
  if (!w) { rig.hiltZ = 0; rig.tipZ = 0.02; rig.noWeapon = true; }
  else if (w.type === 'hammer') {
    // marreta de cerco: cabo longo com tiras, cabeça de ferro maciça e um espigão atrás
    rig.hiltZ = 0.1; rig.tipZ = w.len + w.width * 0.6;
    add(H, cyl(0.03, 0.034, w.len + 0.35, 8), M.wood, [0, 0, w.len / 2 - 0.12], [Math.PI / 2, 0, 0]);
    for (const z of [-0.05, 0.12, 0.3]) add(H, cyl(0.037, 0.037, 0.06, 8), M.leather, [0, 0, z], [Math.PI / 2, 0, 0]);
    add(H, new THREE.BoxGeometry(w.width * 2.3, w.width * 1.25, w.width * 1.25), M.dark, [0, 0, w.len], [0, 0, 0]);
    for (const s of [-1, 1]) add(H, new THREE.BoxGeometry(0.02, w.width * 1.4, w.width * 1.4), M.trim || M.leather, [s * w.width * 1.05, 0, w.len]);
    add(H, new THREE.ConeGeometry(w.width * 0.35, w.width * 0.9, 6), M.dark, [0, w.width * 1.0, w.len], [0, 0, 0]);
  } else if (w.type === 'club') {
    // clava de tronco com cabeça de pedra presa por tiras
    rig.hiltZ = 0.1; rig.tipZ = w.len;
    add(H, cyl(0.035, 0.045, w.len * 0.8, 8), M.wood, [0, 0, w.len * 0.35], [Math.PI / 2, 0, 0]);
    add(H, new THREE.DodecahedronGeometry(w.width, 0), M.stone, [0, 0, w.len - w.width * 0.9], [0.3, 0.5, 0], [1, 0.85, 1.4]);
    add(H, new THREE.TorusGeometry(0.05, 0.012, 4, 10), M.leather, [0, 0, w.len - w.width * 1.9]);
  } else {
    rig.hiltZ = w.guard + 0.02; rig.tipZ = w.guard + w.len;
    // cabo: de -grip (atrás) até a guarda; espada de mão e meia tem cabo longo para a segunda mão
    const back = w.grip || w.guard + 0.02, front = w.guard + 0.02;
    add(H, cyl(0.02, 0.022, back + front, 8), M.leather, [0, 0, (front - back) / 2], [Math.PI / 2, 0, 0]);
    add(H, sphere(0.034, 10, 8), M.trim, [0, 0, -back - 0.02], [0, 0, 0], [1, 1, 1.3]);
    add(H, new THREE.CapsuleGeometry(0.018, w.cross, 3, 8), M.trim, [0, 0, w.guard], [0, 0, Math.PI / 2]);
    add(H, sphere(0.028, 8, 6), M.trim, [0, 0, w.guard], [0, 0, 0], [1, 0.8, 1.3]);
    add(H, bladeGeo(w.len, w.width, w.guard, w.type === 'cleaver'), M.blade);
    if (w.type !== 'cleaver') add(H, new THREE.BoxGeometry(0.008, 0.019, w.len * 0.72), M.dark, [0, 0, w.guard + w.len * 0.38]); // sulco
  }

  // ---- segunda arma (mão esquerda; ao longo de +Z dela)
  const w2 = o.weapon2;
  if (w2) {
    const H2 = rig.handL;
    rig.hiltZ2 = w2.guard + 0.02; rig.tipZ2 = w2.guard + w2.len;
    add(H2, cyl(0.02, 0.022, w2.guard * 2 + 0.04, 8), M.leather, [0, 0, 0], [Math.PI / 2, 0, 0]);
    add(H2, sphere(0.03, 8, 6), M.trim, [0, 0, -w2.guard - 0.03]);
    add(H2, new THREE.CapsuleGeometry(0.016, w2.cross, 3, 8), M.trim, [0, 0, w2.guard], [0, 0, Math.PI / 2]);
    add(H2, bladeGeo(w2.len, w2.width, w2.guard, false), M.blade);
  }

  // ---- escudo (face em +Z da mão esquerda)
  if (o.shield === 'round') {
    // broquel de madeira com aro de ferro enferrujado
    const S = new THREE.Group(); rig.handL.add(S); rig.shieldHand = S;
    add(S, cyl(0.27, 0.27, 0.03, 18), M.wood, [0, 0, 0.05], [Math.PI / 2, 0, 0]);
    add(S, new THREE.TorusGeometry(0.27, 0.014, 5, 22), M.dark, [0, 0, 0.065]);
    add(S, sphere(0.06, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.dark, [0, 0, 0.065], [Math.PI / 2, 0, 0]);
    rig.shieldBack = new THREE.Group();
  } else if (o.shield) {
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

  // ---- arco (mão esquerda; empunhadura na mão, pontas curvadas para trás)
  if (o.bow) {
    const R = 0.62, arc = 1.7;
    const g = new THREE.TorusGeometry(R, 0.014, 5, 18, arc);
    g.rotateZ(-arc / 2); g.translate(-R, 0, 0); g.rotateY(-Math.PI / 2);
    const bowG = new THREE.Group(); rig.handL.add(bowG);
    add(bowG, g, M.wood);
    const ey = R * Math.sin(arc / 2), ez = R * (Math.cos(arc / 2) - 1);
    const str = add(bowG, cyl(0.003, 0.003, ey * 2, 4), M.string, [0, 0, ez]);
    rig.bowString = str;
    const arrow = arrowMesh(M);
    arrow.position.set(0, 0, ez); arrow.visible = false; bowG.add(arrow);
    rig.nocked = arrow;
    // aljava nas costas
    const q = add(rig.chest, cyl(0.06, 0.05, 0.5, 8), M.leather, [0.06, 0.12, -0.17], [0.25, 0, -0.35]);
    for (let i = 0; i < 4; i++) add(q, cyl(0.004, 0.004, 0.18, 3), M.wood, [(i - 1.5) * 0.02, 0.3, 0]);
  }

  // ---- sangue: cada personagem tem materiais próprios, que escurecem/avermelham com as manchas
  rig.bloodMats = [M.plate, M.dark, M.mail, M.cloth, M.leather, M.skin, M.hide].filter(Boolean);
  for (const m of rig.bloodMats) m.userData.base = m.color.clone();
  if (M.blade) M.blade.userData.base = M.blade.color.clone();
  rig.dirt = 0; rig.bladeBlood = 0;

  rig.scaled.add(blobShadow(0.5 * b));
  mergeRig(rig.root);
}

// Junta as peças presas ao mesmo osso e com o mesmo material numa malha só (menos draw calls no celular).
function mergeRig(root) {
  const groups = [];
  root.traverse((o) => { if (!o.isMesh && o.children.some((c) => c.isMesh)) groups.push(o); });
  for (const g of groups) {
    const byMat = new Map();
    for (const c of g.children) {
      if (!c.isMesh || c.children.length || c.userData.keep) continue;
      if (!byMat.has(c.material)) byMat.set(c.material, []);
      byMat.get(c.material).push(c);
    }
    for (const [mat, list] of byMat) {
      if (list.length < 2) continue;
      const geos = list.map((m) => {
        m.updateMatrix();
        let ge = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
        for (const k of Object.keys(ge.attributes)) if (!['position', 'normal', 'uv'].includes(k)) ge.deleteAttribute(k);
        if (!ge.attributes.uv) ge.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(ge.attributes.position.count * 2), 2));
        ge.clearGroups();
        return ge.applyMatrix4(m.matrix);
      });
      const merged = mergeGeometries(geos, false);
      if (!merged) continue;
      for (const m of list) g.remove(m);
      g.add(new THREE.Mesh(merged, mat));
    }
  }
}

const BLOOD = new THREE.Color(0x4a0606);
// mancha o corpo (amount 0..1 acumulado) e a lâmina
export function stainRig(rig, body, blade) {
  if (body) {
    rig.dirt = Math.min(0.55, rig.dirt + body);
    for (const m of rig.bloodMats) m.color.copy(m.userData.base).lerp(BLOOD, rig.dirt * (m === rig.M.cloth ? 1 : 0.7));
  }
  if (blade && rig.M.blade) {
    rig.bladeBlood = Math.min(0.85, rig.bladeBlood + blade);
    rig.M.blade.color.copy(rig.M.blade.userData.base).lerp(BLOOD, rig.bladeBlood);
    rig.M.blade.roughness = 0.32 + rig.bladeBlood * 0.3;
  }
}
export function cleanRig(rig) {
  rig.dirt = 0; rig.bladeBlood = 0;
  for (const m of rig.bloodMats) m.color.copy(m.userData.base);
  if (rig.M.blade) { rig.M.blade.color.copy(rig.M.blade.userData.base); }
}

export function arrowMesh(M) {
  const a = new THREE.Group();
  const shaft = new THREE.Mesh(cyl(0.006, 0.006, 0.72, 4), M.wood || M.leather); shaft.rotation.x = Math.PI / 2; shaft.position.z = 0.36; a.add(shaft);
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.06, 4), M.dark); head.rotation.x = Math.PI / 2; head.position.z = 0.74; a.add(head);
  for (let i = 0; i < 3; i++) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.09), M.fletch || M.cloth); f.position.z = 0.05; f.rotation.set(0, Math.PI / 2, (i * Math.PI * 2) / 3); a.add(f);
  }
  return a;
}

// ---------------------------------------------------------------- esqueleto
// Ossos de verdade: crânio, coluna de vértebras, costelas abertas, pelve, úmero/rádio/ulna, fêmur/tíbia.
function skeleton(rig, o, M, b) {
  const bone = M.bone;
  const P = rig.pelvis, C = rig.chest, N = rig.neck, SP = rig.spine;
  // pelve (bacia) e sacro
  add(P, lathe([[0.05, 0.06], [0.1, 0.03], [0.115, -0.03], [0.09, -0.09], [0.05, -0.11]], 12), bone, [0, -0.02, 0], [0, 0, 0], [1.15, 1, 0.7]);
  for (const s of [-1, 1]) add(P, sphere(0.035, 8, 6), bone, [s * 0.09, -0.07, 0.01]); // cabeça do fêmur
  // coluna: vértebras do quadril ao pescoço
  for (let i = 0; i < 5; i++) add(SP, cyl(0.022, 0.024, 0.03, 8), bone, [0, -0.04 + i * 0.05, -0.035]);
  for (let i = 0; i < 4; i++) add(C, cyl(0.02, 0.022, 0.028, 8), bone, [0, -0.15 + i * 0.12, -0.075]);
  for (let i = 0; i < 3; i++) add(N, cyl(0.016, 0.018, 0.026, 8), bone, [0, -0.02 + i * 0.035, -0.01]);
  // costelas: arcos abertos na frente, presos ao esterno
  const ribs = [[0.02, 0.1], [0.07, 0.125], [0.12, 0.138], [0.17, 0.14], [0.22, 0.13], [0.26, 0.11]];
  for (const [y, r] of ribs) {
    const t = new THREE.TorusGeometry(r, 0.011, 4, 16, Math.PI * 1.62);
    t.rotateX(Math.PI / 2); t.rotateY(-Math.PI / 2 - Math.PI * 0.19);
    add(C, t, bone, [0, y, -0.02], [0.1, 0, 0], [1.05, 1, 0.8]);
  }
  add(C, new THREE.BoxGeometry(0.035, 0.22, 0.015), bone, [0, 0.15, 0.085], [-0.15, 0, 0]); // esterno
  for (const s of [-1, 1]) {
    const cl = add(C, cyl(0.011, 0.011, 0.19, 6), bone, [s * 0.1, 0.29, 0.03], [0, 0, Math.PI / 2 - s * 0.15]); // clavícula
    add(C, new THREE.BoxGeometry(0.1, 0.13, 0.012), bone, [s * 0.11, 0.2, -0.1], [0.1, s * 0.3, 0]); // escápula
    add(C, sphere(0.034, 8, 6), bone, [s * 0.2, 0.25, 0]);
    void cl;
  }
  // crânio
  add(N, sphere(0.1, 16, 12), bone, [0, 0.17, 0.0], [0, 0, 0], [0.88, 1, 1.05]);
  add(N, new THREE.BoxGeometry(0.11, 0.05, 0.09), bone, [0, 0.075, 0.05], [0.2, 0, 0]); // mandíbula
  add(N, new THREE.BoxGeometry(0.075, 0.012, 0.01), M.void, [0, 0.1, 0.1]); // dentes / boca
  for (const s of [-1, 1]) {
    add(N, sphere(0.026, 8, 6), M.void, [s * 0.035, 0.17, 0.082]); // órbitas
    add(N, sphere(0.007, 6, 4), M.eye, [s * 0.035, 0.17, 0.095]);
  }
  add(N, new THREE.ConeGeometry(0.012, 0.025, 3), M.void, [0, 0.13, 0.1], [Math.PI, 0, 0]); // nariz
  // elmo amassado de ferro
  add(N, sphere(0.112, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), M.dark, [0, 0.19, -0.005]);
  // braços: úmero; rádio e ulna; mão de ossinhos
  const long = (parent, len, r, x = 0) => {
    add(parent, cyl(r, r * 0.85, len - 0.03, 7), bone, [x, -len / 2, 0]);
    add(parent, sphere(r * 1.5, 7, 5), bone, [x, -len + 0.01, 0]);
  };
  for (const [U, F, H] of [[rig.uR, rig.fR, rig.handR], [rig.uL, rig.fL, rig.handL]]) {
    add(U, sphere(0.03, 8, 6), bone);
    long(U, rig.ua, 0.018);
    long(F, rig.fa, 0.011, 0.012); long(F, rig.fa, 0.009, -0.012);
    add(H, new THREE.BoxGeometry(0.05, 0.02, 0.06), bone, [0, 0, -0.01]);
    for (let f = 0; f < 4; f++) add(H, new THREE.TorusGeometry(0.02, 0.006, 4, 6, Math.PI * 1.2), bone, [0.004, 0, -0.03 + f * 0.018], [0, 0, -Math.PI * 0.95]);
  }
  for (const L of [rig.legR, rig.legL]) {
    long(L.hip, 0.45, 0.022);
    add(L.knee, sphere(0.03, 8, 6), bone, [0, 0, 0.02]); // patela
    long(L.knee, 0.45, 0.018, 0.008); long(L.knee, 0.43, 0.008, -0.025);
    add(L.foot, new THREE.BoxGeometry(0.06, 0.02, 0.18), bone, [0, -0.06, 0.05]);
  }
  // tanga rasgada (pano com colisão) e cinto
  add(P, new THREE.TorusGeometry(0.12, 0.014, 4, 18), M.leather, [0, 0.03, 0], [Math.PI / 2, 0, 0], [1, 0.75, 1]);
  const front = new THREE.Group(); front.position.set(0, 0.02, 0.1); P.add(front);
  add(front, raggedPanel(0.16, 0.14, 0.4, 5, 3), M.cloth);
  const back = new THREE.Group(); back.position.set(0, 0.02, -0.1); P.add(back);
  add(back, raggedPanel(0.2, 0.18, 0.45, 6, 9), M.cloth);
  rig.cloth.push({ mesh: front, sign: -1, len: 0.4 }, { mesh: back, sign: 1, len: 0.45 });
}

// ---------------------------------------------------------------- gigante
// Brutamontes enorme: pele grossa, barriga, ombros largos, máscara de ferro, tanga de couro.
function giant(rig, o, M, b) {
  const sk = M.skin;
  const limb = (pts, k = b) => lathe([[0, pts[0][1]], ...pts.map(([r, y]) => [r * k, y]), [0, pts[pts.length - 1][1]]], 14);
  const P = rig.pelvis, C = rig.chest, N = rig.neck;
  add(P, lathe([[0.17 * b, 0.08], [0.2 * b, -0.02], [0.2 * b, -0.12], [0.14 * b, -0.18]], 16), sk, [0, 0, 0], [0, 0, 0], [1, 1, 0.85]);
  add(P, new THREE.TorusGeometry(0.2 * b, 0.03, 5, 22), M.leather, [0, 0.03, 0], [Math.PI / 2, 0, 0], [1, 0.85, 1]);
  const front = new THREE.Group(); front.position.set(0, 0.02, 0.17 * b); P.add(front);
  add(front, raggedPanel(0.26 * b, 0.22 * b, 0.42, 5, 13), M.hide);
  const back = new THREE.Group(); back.position.set(0, 0.02, -0.16 * b); P.add(back);
  add(back, raggedPanel(0.3 * b, 0.26 * b, 0.44, 6, 17), M.hide);
  rig.cloth.push({ mesh: front, sign: -1, len: 0.42 }, { mesh: back, sign: 1, len: 0.44 });
  const butt = new THREE.Object3D(); butt.position.set(0, -0.12, -0.18 * b); P.add(butt); rig.clothPts.push([butt, 0.03]);
  // barriga e tronco musculoso
  add(rig.spine, sphere(0.2 * b, 16, 12), sk, [0, 0.03, 0.04], [0, 0, 0], [1, 0.9, 0.95]);
  add(C, lathe([[0.17, -0.18], [0.2, -0.08], [0.23, 0.05], [0.25, 0.17], [0.24, 0.27], [0.17, 0.34], [0.09, 0.37]].map(([r, y]) => [r * b, y]), 18), sk, [0, 0, 0], [0, 0, 0], [1, 1, 0.8]);
  for (const s of [-1, 1]) {
    add(C, sphere(0.1 * b, 12, 8), sk, [s * 0.1 * b, 0.17, 0.1 * b], [0, 0, 0], [1.1, 0.75, 0.55]); // peitoral
    add(C, sphere(0.12 * b, 12, 8), sk, [s * 0.215 * b, 0.27, 0], [0, 0, 0], [1, 0.95, 1]); // deltoide
    add(C, sphere(0.09 * b, 10, 8), sk, [s * 0.1 * b, 0.33, -0.04], [0, 0, 0], [1.2, 0.7, 1]); // trapézio
  }
  // manto de couro num ombro
  add(C, sphere(0.15 * b, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), M.hide, [0.22 * b, 0.29, 0], [0, 0, -0.4], [1, 0.8, 1.1]);
  add(C, new THREE.TorusGeometry(0.24 * b, 0.02, 4, 24), M.leather, [0, 0.12, 0], [0, 0, -0.8], [0.95, 1, 0.78]);
  // cabeça: pescoço grosso, crânio, máscara de ferro com fendas
  add(N, cyl(0.1 * b, 0.13 * b, 0.12, 12), sk, [0, 0.02, 0]);
  add(N, sphere(0.12, 14, 10), sk, [0, 0.15, 0.01], [0, 0, 0], [1, 1.05, 1.05]);
  add(N, cyl(0.125, 0.12, 0.16, 12, true, -1.2, 2.4), M.dark, [0, 0.15, 0.01]);
  for (const s of [-1, 1]) add(N, new THREE.BoxGeometry(0.035, 0.01, 0.02), M.eye, [s * 0.04, 0.17, 0.12]);
  add(N, new THREE.BoxGeometry(0.06, 0.02, 0.03), M.void, [0, 0.09, 0.12]);
  // braços e mãos grossos
  const armU = limb([[0.07, 0.03], [0.078, -0.05], [0.074, -0.15], [0.06, -0.27], [0.055, -0.31]]);
  const armF = limb([[0.062, 0.02], [0.07, -0.06], [0.063, -0.14], [0.05, -0.27], [0.047, -0.29]]);
  for (const [U, F, H] of [[rig.uR, rig.fR, rig.handR], [rig.uL, rig.fL, rig.handL]]) {
    add(U, armU, sk);
    add(F, sphere(0.06 * b, 10, 8), sk);
    add(F, armF, sk);
    add(F, cyl(0.06 * b, 0.064 * b, 0.07, 10, true), M.leather, [0, -0.25, 0]);
    add(H, new THREE.BoxGeometry(0.085 * b, 0.09 * b, 0.11), sk, [0, 0.008, -0.005]);
    for (let f = 0; f < 4; f++) add(H, new THREE.TorusGeometry(0.03 * b, 0.016 * b, 5, 8, Math.PI * 1.25), sk, [0.004, 0, -0.04 + f * 0.027], [0, 0, -Math.PI * 0.95]);
  }
  const thigh = limb([[0.1, 0.03], [0.11, -0.05], [0.105, -0.16], [0.09, -0.3], [0.075, -0.44]]);
  const shin = limb([[0.075, 0.02], [0.085, -0.08], [0.08, -0.16], [0.062, -0.3], [0.058, -0.44]]);
  for (const L of [rig.legR, rig.legL]) {
    add(L.hip, thigh, sk);
    add(L.knee, sphere(0.072 * b, 10, 8), sk);
    add(L.knee, shin, sk);
    add(L.knee, cyl(0.07 * b, 0.065 * b, 0.12, 10, true), M.hide, [0, -0.38, 0]);
    add(L.foot, new THREE.BoxGeometry(0.14 * b, 0.07, 0.3), sk, [0, -0.06, 0.06]);
  }
}
