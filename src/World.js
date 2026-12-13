// Mundo: castelo abandonado no alto da montanha. Toda peça sólida é criada junto com o seu
// colisor (caixa alinhada aos eixos ou cilindro vertical), então nada visível fica sem colisão.
// Personagens (círculos), lâminas (segmentos), flechas (raios) e a câmera colidem com o mesmo conjunto.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { segSegDist2, clamp } from './util.js';

function tex(size, draw, rx, ry) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function stones(g, n, rows, cols, base, offset) {
  g.fillStyle = '#1b1815'; g.fillRect(0, 0, n, n);
  const h = n / rows, w = n / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = -1; c < cols; c++) {
      const x = c * w + (offset && r % 2 ? w / 2 : 0), y = r * h;
      const v = base + Math.floor((Math.random() - 0.5) * 22);
      g.fillStyle = `rgb(${v},${v - 3},${v - 8})`;
      g.fillRect(x + 2, y + 2, w - 4, h - 4);
      for (let i = 0; i < 26; i++) {
        const d = Math.floor((Math.random() - 0.5) * 30);
        g.fillStyle = `rgba(${v + d},${v + d - 3},${v + d - 8},0.5)`;
        g.fillRect(x + 2 + Math.random() * (w - 8), y + 2 + Math.random() * (h - 8), 2 + Math.random() * 7, 2 + Math.random() * 7);
      }
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + 2, y + h - 5, w - 4, 3);
    }
  }
}

const _p = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();

export class World {
  constructor(scene, renderer) {
    this.scene = scene;
    this.boxes = []; // {x0,x1,y0,y1,z0,z1,on}
    this.cyls = [];  // {x,z,r,y0,y1,on}
    this.build(renderer);
  }

  // ------------------------------------------------------------------ colisores
  box(x0, x1, z0, z1, y1, y0 = 0) { const b = { x0, x1, z0, z1, y0, y1, on: true }; this.boxes.push(b); return b; }
  cyl(x, z, r, y1, y0 = 0) { const c = { x, z, r, y0, y1, on: true }; this.cyls.push(c); return c; }

  // empurra um círculo (corpo) para fora de tudo que for mais alto que um degrau
  collideCircle(p, r, isEnemy = false) {
    for (let it = 0; it < 3; it++) {
      let moved = false;
      for (const b of this.boxes) {
        if (!b.on || b.y1 < 0.25 || b.y0 > 1.6) continue;
        if (b.ghost && !(b.all || (b.foe && isEnemy))) continue; // névoa: só barra inimigos (e o jogador durante a luta)
        const cx = clamp(p.x, b.x0, b.x1), cz = clamp(p.z, b.z0, b.z1);
        let dx = p.x - cx, dz = p.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (d2 < 1e-10) { // centro dentro da caixa: sai pelo lado mais próximo
          const o = [p.x - b.x0 + r, b.x1 - p.x + r, p.z - b.z0 + r, b.z1 - p.z + r];
          const m = Math.min(...o), i = o.indexOf(m);
          if (i === 0) p.x -= m; else if (i === 1) p.x += m; else if (i === 2) p.z -= m; else p.z += m;
        } else {
          const d = Math.sqrt(d2), k = (r - d) / d;
          p.x += dx * k; p.z += dz * k;
        }
        moved = true;
      }
      for (const c of this.cyls) {
        if (!c.on || c.y1 < 0.25 || c.y0 > 1.6) continue;
        const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = c.r + r;
        if (d >= m) continue;
        if (d < 1e-5) p.x += m; else { p.x += dx / d * (m - d); p.z += dz / d * (m - d); }
        moved = true;
      }
      if (!moved) break;
    }
  }

  // colisores perto de um ponto (fase larga para a lâmina)
  near(o, reach, out) {
    out.length = 0;
    for (const b of this.boxes) {
      if (b.on && !b.ghost && o.x > b.x0 - reach && o.x < b.x1 + reach && o.z > b.z0 - reach && o.z < b.z1 + reach && o.y < b.y1 + reach) out.push(b);
    }
    for (const c of this.cyls) if (c.on && Math.hypot(o.x - c.x, o.z - c.z) < c.r + reach && o.y < c.y1 + reach) out.push(c);
    return out;
  }

  // primeira interseção do segmento a→b com os colisores inflados por r; retorna fração [0,1] ou -1
  // (se 'list' for dado, testa só esses colisores)
  segHit(a, b, r, list, opaque = false) {
    let best = 2;
    const L = list || null;
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const boxes = L ? L.filter((c) => c.x0 !== undefined) : this.boxes;
    for (const bx of boxes) {
      if (!bx.on || (bx.ghost && !opaque)) continue; // armas, flechas e câmera atravessam a névoa
      let t0 = 0, t1 = 1, ok = true;
      for (const [o, d, lo, hi] of [[a.x, dx, bx.x0 - r, bx.x1 + r], [a.y, dy, bx.y0 - r, bx.y1 + r], [a.z, dz, bx.z0 - r, bx.z1 + r]]) {
        if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) { ok = false; break; } continue; }
        let ta = (lo - o) / d, tb = (hi - o) / d;
        if (ta > tb) { const s = ta; ta = tb; tb = s; }
        t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
        if (t0 > t1) { ok = false; break; }
      }
      if (ok && t0 < best) best = t0;
    }
    const cyls = L ? L.filter((c) => c.r !== undefined) : this.cyls;
    for (const c of cyls) {
      if (!c.on) continue;
      _a.set(c.x, c.y0, c.z); _b.set(c.x, c.y1, c.z);
      const rr = c.r + r;
      if (segSegDist2(a, b, _a, _b) > rr * rr) continue;
      // busca do primeiro ponto dentro (cilindro como cápsula vertical)
      let lo = 0, hi = 1;
      _p.copy(a);
      if (segSegDist2(a, a, _a, _b) < rr * rr) hi = 0;
      else for (let i = 0; i < 10; i++) {
        const m = (lo + hi) / 2; _p.copy(a).lerp(b, m);
        if (segSegDist2(a, _p, _a, _b) < rr * rr) hi = m; else lo = m;
      }
      if (hi < best) best = hi;
    }
    return best <= 1 ? best : -1;
  }
  // segmento inteiro encostando em algo?
  segInside(a, b, r, list) { return this.segHit(a, b, r, list) >= 0; }

  // normal de afastamento do colisor mais próximo de p (para soltar uma lâmina presa)
  pushDir(p, list, out) {
    let best = Infinity;
    out.set(0, 1, 0);
    for (const c of list) {
      if (c.x0 !== undefined) {
        _p.set(clamp(p.x, c.x0, c.x1), clamp(p.y, c.y0, c.y1), clamp(p.z, c.z0, c.z1));
        let d = p.distanceTo(_p);
        if (d < 1e-6) { // dentro: sai pela face mais próxima
          const o = [[p.x - c.x0, -1, 0, 0], [c.x1 - p.x, 1, 0, 0], [c.y1 - p.y, 0, 1, 0], [p.z - c.z0, 0, 0, -1], [c.z1 - p.z, 0, 0, 1]];
          o.sort((u, v) => u[0] - v[0]);
          if (-o[0][0] < best) { best = -o[0][0]; out.set(o[0][1], o[0][2], o[0][3]); }
          continue;
        }
        if (d < best) { best = d; out.subVectors(p, _p).normalize(); }
      } else {
        const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz) - c.r;
        if (d < best) { best = d; out.set(dx, 0, dz).normalize(); }
      }
    }
    return out;
  }

  // ponto da lâmina mais enterrado num colisor (para empurrar a lâmina para fora)
  bladeAway(a, b, r, list, out) {
    for (let k = 0; k <= 10; k++) { // ponto de entrada (do lado da mão): sai pela face certa
      _p.copy(a).lerp(b, k / 10);
      if (this.segInside(_p, _p, r, list)) { this.pushDir(_p.clone(), list, out); return k / 10; }
    }
    return -1;
  }

  // linha de visão (olhos → olhos)
  sees(a, b) { return this.segHit(a, b, 0.02, null, true) < 0; } // a névoa bloqueia a visão dos inimigos

  // ------------------------------------------------------------------ construção
  build(renderer) {
    const S = this.scene;
    const wallT = tex(256, (g, n) => stones(g, n, 8, 4, 66, true), 1, 1);
    const floorT = tex(256, (g, n) => stones(g, n, 4, 4, 74, true), 1, 1);
    const wallM = new Map();
    const matFor = (w, h) => {
      const key = Math.round(w) + 'x' + Math.round(h);
      if (!wallM.has(key)) {
        const t = wallT.clone(); t.needsUpdate = true; t.repeat.set(Math.max(1, w / 4.5), Math.max(0.4, h / 4.5));
        wallM.set(key, new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, color: 0xe0d8cc }));
      }
      return wallM.get(key);
    };
    // bloco sólido: malha + colisor idênticos
    const block = (x0, x1, z0, z1, h, y0 = 0, mat) => {
      const w = x1 - x0, d = z1 - z0;
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h - y0, d), mat || matFor(Math.max(w, d), h - y0));
      m.position.set((x0 + x1) / 2, (h + y0) / 2, (z0 + z1) / 2); S.add(m);
      const b = this.box(x0, x1, z0, z1, h, y0); b.mesh = m;
      return b;
    };
    this.block = block;
    // muro com ameias e trechos arruinados; vãos = [[ini, fim], ...] ao longo do muro
    const T = 1.2;
    const wallX = (z, xa, xb, h, gaps = [], ruin = 0) => { // muro ao longo de X
      let x = xa;
      for (const [g0, g1] of [...gaps, [xb, xb]]) {
        for (let s = x; s < g0 - 0.01;) {
          const e = Math.min(g0, s + 4);
          const hh = ruin ? h - (Math.sin(s * 1.7) * 0.5 + 0.5) * ruin : h;
          block(s, e, z - T / 2, z + T / 2, hh);
          s = e;
        }
        x = g1;
      }
    };
    const wallZ = (x, za, zb, h, gaps = [], ruin = 0) => {
      let z = za;
      for (const [g0, g1] of [...gaps, [zb, zb]]) {
        for (let s = z; s < g0 - 0.01;) {
          const e = Math.min(g0, s + 4);
          const hh = ruin ? h - (Math.sin(s * 1.3 + 2) * 0.5 + 0.5) * ruin : h;
          block(x - T / 2, x + T / 2, s, e, hh);
          s = e;
        }
        z = g1;
      }
    };

    // ---- chão (lajes) sobre o topo da montanha
    const fl = (x0, x1, z0, z1) => {
      const t = floorT.clone(); t.needsUpdate = true; t.repeat.set((x1 - x0) / 2, (z1 - z0) / 2);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), new THREE.MeshStandardMaterial({ map: t, roughness: 0.93, color: 0xe2dacd }));
      m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2); S.add(m);
    };
    fl(-17, 46, -31, 26);

    // ---- PÁTIO (área dos esqueletos): x[-15,15] z[-8,24]
    wallX(24.6, -15.6, 16.2, 3.6, [], 1.8);                 // muro sul, arruinado (vista da montanha)
    wallZ(-15.6, -8.6, 24.6, 3.4, [], 2.0);                  // muro oeste, arruinado
    wallX(-8.6, -15.6, 16.2, 5.2, [[-1.6, 1.6]]);            // muro norte com o portão do chefe
    wallZ(15.6, -8.6, 24.6, 5.2, [[1, 3.6], [13, 15.6]]);    // muro leste com as 2 passagens da arena grande
    // torres de canto (cilindros sólidos)
    const towerM = new THREE.MeshStandardMaterial({ map: wallT, roughness: 0.95, color: 0xa8a094 });
    const tower = (x, z, r, h) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.05, h, 16), towerM); m.position.set(x, h / 2, z); S.add(m);
      this.cyl(x, z, r * 1.05, h);
    };
    tower(-15.6, 24.6, 1.6, 6.5); tower(-15.6, -8.6, 1.6, 7.5); tower(15.6, -8.6, 1.6, 7.5); tower(15.6, 24.6, 1.6, 6.5);
    // portais: pilares + lintel acima (lintel alto: sem colisão a pé, mas a lâmina e flechas batem)
    const portal = (x, z, alongX, half) => {
      for (const s of [-1, 1]) {
        if (alongX) block(x + s * half - 0.35, x + s * half + 0.35, z - 0.8, z + 0.8, 6);
        else block(x - 0.8, x + 0.8, z + s * half - 0.35, z + s * half + 0.35, 6);
      }
      if (alongX) block(x - half - 0.35, x + half + 0.35, z - 0.7, z + 0.7, 6.2, 3.6);
      else block(x - 0.7, x + 0.7, z - half - 0.35, z + half + 0.35, 6.2, 3.6);
    };
    portal(0, -8.6, true, 1.6 + 0.35);
    portal(15.6, 2.3, false, 1.3 + 0.35);
    portal(15.6, 14.3, false, 1.3 + 0.35);

    // ruínas do pátio: muretas, colunas quebradas, poço, caixotes, barris (tudo sólido)
    const ruinM = new THREE.MeshStandardMaterial({ map: wallT, roughness: 0.95, color: 0x9c9488 });
    block(-9, -4, 8, 8.7, 1.0, 0, ruinM);
    block(3, 9, 3, 3.7, 0.9, 0, ruinM);
    block(-13.5, -9, -3.6, -2.9, 1.05, 0, ruinM);
    block(9, 13.5, -3.6, -2.9, 1.05, 0, ruinM);
    block(-2.5, 2.5, 13.5, 14.2, 0.8, 0, ruinM);
    const colM = new THREE.MeshStandardMaterial({ map: wallT, roughness: 0.9, color: 0x8f877b });
    const column = (x, z, h) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, h, 12), colM); m.position.set(x, h / 2, z); S.add(m);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.6, 0.3, 12), colM); base.position.set(x, 0.15, z); S.add(base);
      this.cyl(x, z, 0.6, h);
    };
    column(-10, 1, 3.2); column(10, 14, 2.1); column(-10, 17, 4.2); column(10, -0.5, 1.4); column(-4, 20, 1.0);
    // poço
    { const m = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.15, 0.9, 18, 1, true), ruinM); m.position.set(0, 0.45, 6); S.add(m);
      const top = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.14, 6, 18), ruinM); top.rotation.x = Math.PI / 2; top.position.set(0, 0.9, 6); S.add(top);
      const hole = new THREE.Mesh(new THREE.CircleGeometry(1.0, 18), new THREE.MeshBasicMaterial({ color: 0x050403 })); hole.rotation.x = -Math.PI / 2; hole.position.set(0, 0.55, 6); S.add(hole);
      this.cyl(0, 6, 1.25, 0.95); }
    const woodM = new THREE.MeshStandardMaterial({ color: 0x4a3828, roughness: 0.95 });
    const crate = (x, z, s, y0 = 0) => block(x - s / 2, x + s / 2, z - s / 2, z + s / 2, y0 + s, y0, woodM);
    crate(-13.8, 22.5, 1.0); crate(-12.7, 22.7, 0.8); crate(-13.6, 22.6, 0.7, 1.0); crate(13.8, 8, 0.9); crate(-13.8, 9, 0.9);
    const barrel = (x, z) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.9, 12), woodM); m.position.set(x, 0.45, z); S.add(m);
      this.cyl(x, z, 0.36, 0.9);
    };
    barrel(12.5, 22.6); barrel(13.4, 21.8); barrel(-13.5, 12.5); barrel(13.6, 10.6);

    // ---- ARENA DO CHEFE: x[-10,10] z[-29,-9.2], porta com névoa
    wallZ(-10.6, -30.2, -8.6, 7);
    wallZ(10.6, -30.2, -8.6, 7);
    wallX(-29.6, -11.2, 11.2, 7);
    for (const [x, z] of [[-7.5, -27], [7.5, -27], [-7.5, -12], [7.5, -12]]) column(x, z, 7);
    // névoas (portas de arena): só o jogador atravessa; inimigos nunca entram nem saem
    this.fogMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { t: { value: 0 }, a: { value: 0.78 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec2 vUv; uniform float t; uniform float a;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        void main(){ vec2 p = vUv * vec2(3.0, 4.0);
          float v = n(p + vec2(t*0.3, -t*0.5)) * 0.6 + n(p*2.3 + vec2(-t*0.6, t*0.2)) * 0.4;
          float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x) * smoothstep(1.0, 0.75, vUv.y);
          gl_FragColor = vec4(vec3(0.85, 0.87, 0.95) * (0.7 + v * 0.5), a * edge * (0.45 + v * 0.55)); }`,
    });
    this.fogs = [];
    const fogGate = (x0, x1, z0, z1, h) => {
      const b = this.box(x0, x1, z0, z1, h); b.ghost = true; b.foe = true; b.all = false;
      const w = Math.max(x1 - x0, z1 - z0);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.fogMat);
      m.position.set((x0 + x1) / 2, h / 2, (z0 + z1) / 2);
      if (x1 - x0 < z1 - z0) m.rotation.y = Math.PI / 2;
      S.add(m); b.mesh = m; this.fogs.push(b);
      return b;
    };
    this.fog = fogGate(-1.6, 1.6, -8.75, -8.45, 3.6);
    this.giantFogs = [fogGate(15.45, 15.75, 1, 3.6, 3.6), fogGate(15.45, 15.75, 13, 15.6, 3.6)];
    // tochas
    const iron = new THREE.MeshStandardMaterial({ color: 0x2a2622, metalness: 0.7, roughness: 0.6 });
    const flameM = new THREE.MeshBasicMaterial({ color: 0xffa24a });
    this.flames = [];
    for (const [x, z, ry] of [[-10, -20, Math.PI / 2], [10, -20, -Math.PI / 2], [-5, -29, 0], [5, -29, 0]]) {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; S.add(g);
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.04, 0.3, 8), iron); s.position.set(0, 2.6, 0.7); s.rotation.x = 0.4; g.add(s);
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 8), flameM); f.position.set(0, 2.85, 0.78); g.add(f);
      this.flames.push(f);
    }
    this.lights = [];
    for (const [x, z] of [[-9, -20], [9, -20]]) {
      const l = new THREE.PointLight(0xff9a50, 30, 18, 1.6); l.position.set(x, 2.9, z); S.add(l); this.lights.push(l);
    }

    // ---- ARENA DO GIGANTE: x[16.2,44] z[-8,24], entra/sai pelas duas passagens do muro leste do pátio
    wallX(-8.6, 16.2, 45, 5.2);
    wallX(24.6, 16.2, 45, 5.2);
    wallZ(44.6, -8.6, 24.6, 1.15);                           // parapeito baixo: vista do abismo
    for (const [x, z, h] of [[24, 0, 5], [36, 2, 2.6], [26, 16, 3.4], [37, 15, 5], [31, 8, 1.2]]) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.8, h, 14), colM); m.position.set(x, h / 2, z); S.add(m);
      this.cyl(x, z, 0.8, h);
    }

    // ---- montanha, picos e céu (só visual, abaixo/fora do alcance)
    const rockM = new THREE.MeshStandardMaterial({ color: 0x5d5a55, roughness: 1, flatShading: true });
    const snowM = new THREE.MeshStandardMaterial({ color: 0xe4e8ee, roughness: 0.9, flatShading: true });
    const cliff = new THREE.Mesh(new THREE.CylinderGeometry(42, 90, 140, 14, 3), rockM);
    cliff.position.set(14, -70.2, -3); S.add(cliff);
    let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + rnd() * 0.3, d = 170 + rnd() * 140, h = 70 + rnd() * 110, r = 50 + rnd() * 50;
      const x = 14 + Math.sin(a) * d, z = -3 + Math.cos(a) * d, y = -140;
      const m = new THREE.Mesh(new THREE.ConeGeometry(r, h + 140, 7), rockM); m.position.set(x, y + (h + 140) / 2, z); m.rotation.y = rnd() * 3; S.add(m);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.32, (h + 140) * 0.32, 7), snowM); cap.position.set(x, y + (h + 140) * 0.84 + 0.5, z); cap.rotation.y = m.rotation.y; S.add(cap);
    }
    // céu em gradiente
    const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 24, 12), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {},
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'varying vec3 vP; void main(){ float h = normalize(vP).y; vec3 top = vec3(0.23,0.27,0.34); vec3 hor = vec3(0.66,0.62,0.58); vec3 low = vec3(0.34,0.35,0.38); vec3 c = h > 0.0 ? mix(hor, top, pow(h, 0.55)) : mix(hor, low, min(1.0, -h * 4.0)); gl_FragColor = vec4(c, 1.0); }',
    }));
    sky.renderOrder = -1; S.add(sky); this.sky = sky;

    // ---- luz: céu nublado ao entardecer, sem sombras
    S.add(new THREE.HemisphereLight(0xb8c2d2, 0x4a4036, 1.7));
    const sun = new THREE.DirectionalLight(0xffd6a8, 2.4); sun.position.set(-40, 30, 60); S.add(sun);
    const rim = new THREE.DirectionalLight(0x9fb4d0, 0.6); rim.position.set(30, 20, -50); S.add(rim);
    // reflexos para o metal (ambiente gerado uma vez)
    const pmrem = new THREE.PMREMGenerator(renderer);
    S.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    S.environmentIntensity = 0.26;
    S.background = new THREE.Color(0x8e8c8a);
    S.fog = new THREE.Fog(0x9a958e, 40, 320);
  }

  tick(t, camPos) {
    this.lights.forEach((l, i) => { l.intensity = 28 + Math.sin(t * 13 + i * 3) * 2.5 + Math.sin(t * 29 + i) * 1.8; });
    this.flames.forEach((f, i) => { f.scale.y = 1 + Math.sin(t * 17 + i * 1.7) * 0.15; });
    if (camPos) this.sky.position.copy(camPos);
    this.fogMat.uniforms.t.value = t;
    for (const f of this.fogs) f.mesh.visible = f.on;
  }
}
