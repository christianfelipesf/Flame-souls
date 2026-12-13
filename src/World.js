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
    this.fires = []; // fogo: fossos, respiros, jatos e chão em chamas (ver addFire / stepFires)
    this.slots = []; // chamas (instâncias)
    this.lightSpots = []; // pontos que podem receber uma das luzes do pool
    this.frame = 0;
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
    fl(-15.6, 46, -31, 26);
    fl(-41.8, -15.6, -31.8, 26);   // ala oeste (galeria em chamas + arena do duelista)
    fl(-7.2, 7.2, 26, 58.2);       // estrada de subida (spawn)

    // ---- PÁTIO (área dos esqueletos): x[-15,15] z[-8,24]
    wallX(24.6, -15.6, 16.2, 3.6, [[-2.2, 2.2]], 1.8);       // muro sul, arruinado, com o portão da estrada
    wallZ(-15.6, -8.6, 24.6, 3.4, [[15, 18.4]], 2.0);        // muro oeste, arruinado, com a passagem da galeria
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
    portal(0, 24.6, true, 2.2 + 0.35);
    portal(-15.6, 16.7, false, 1.7 + 0.35);

    // ---- ESTRADA DE SUBIDA (sul, onde você começa): x[-6,6] z[25,57]
    wallZ(-6.6, 25.2, 57.6, 1.15, [], 0.4);  // parapeitos baixos: o abismo dos dois lados
    wallZ(6.6, 25.2, 57.6, 1.15, [], 0.4);
    wallX(57.6, -6.6, 6.6, 3.0, [], 1.2);
    tower(-6.6, 57.6, 1.0, 3.5); tower(6.6, 57.6, 1.0, 3.5);

    // ---- ALA OESTE: galeria em chamas x[-40.6,-16.8] z[-13.4,24] → arena do duelista z[-30.6,-14.6]
    wallX(24.6, -41.2, -16.2, 4.4, [], 1.2);
    wallZ(-41.2, -14, 24.6, 1.15);                           // parapeito: vista do abismo
    wallX(-14, -41.2, -16.2, 5.5, [[-30.2, -26.6]]);         // divisa com a arena do duelista
    portal(-28.4, -14, true, 1.8 + 0.35);
    wallZ(-41.2, -31.2, -14, 6.5);
    wallX(-31.2, -41.2, -16.2, 6.5);
    wallZ(-15.6, -31.2, -8.6, 6.5);                          // fecha o lado leste (a arena do chefe fica além)
    tower(-41.2, 24.6, 1.4, 6); tower(-41.2, -31.2, 1.6, 8); tower(-15.6, -31.2, 1.6, 8);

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
    column(-28, 20, 4.5); column(-36, 1, 3.0); column(-21, 1.5, 2.0); column(-31, -9, 4.2); column(-35, 12, 1.2);
    for (const [x, z] of [[-36, -18], [-21, -18], [-36, -27], [-21, -27]]) column(x, z, 6.5); // arena do duelista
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
    this.duelFog = fogGate(-30.2, -26.6, -14.15, -13.85, 3.6);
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
    this.lightSpots.push({ x: -9, y: 2.9, z: -20, k: 1 }, { x: 9, y: 2.9, z: -20, k: 1 });
    // poucas luzes, sempre as mesmas (sem recompilar shaders): cada quadro vão para o fogo mais perto da câmera
    this.lights = [];
    for (let i = 0; i < 3; i++) {
      const l = new THREE.PointLight(0xff9a50, 30, 18, 1.6); l.position.set(i * 6 - 6, 2.9, -20); S.add(l); this.lights.push(l);
    }
    this.buildFire(S, iron, ruinM);

    // ---- ARENA DO GIGANTE: x[16.2,44] z[-8,24], entra/sai pelas duas passagens do muro leste do pátio
    wallX(-8.6, 16.2, 45, 5.2);
    wallX(24.6, 16.2, 45, 5.2);
    wallZ(44.6, -8.6, 24.6, 1.15);                           // parapeito baixo: vista do abismo
    for (const [x, z, h] of [[24, 0, 5], [36, 2, 2.6], [26, 16, 3.4], [37, 15, 5], [31, 8, 1.2]]) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.8, h, 14), colM); m.position.set(x, h / 2, z); S.add(m);
      this.cyl(x, z, 0.8, h);
    }

    // ---- paisagem (só visual): rochedo do castelo, cordilheira com neve, mar de nuvens e céu
    this.buildScenery(S, wallT);

    // ---- luz: céu nublado ao entardecer, sem sombras
    S.add(new THREE.HemisphereLight(0xb8c2d2, 0x4a4036, 1.7));
    const sun = new THREE.DirectionalLight(0xffd6a8, 2.4); sun.position.set(-40, 30, 60); S.add(sun);
    const rim = new THREE.DirectionalLight(0x9fb4d0, 0.6); rim.position.set(30, 20, -50); S.add(rim);
    // reflexos para o metal (ambiente gerado uma vez)
    const pmrem = new THREE.PMREMGenerator(renderer);
    S.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    S.environmentIntensity = 0.26;
    S.background = new THREE.Color(0xa49a90);
    // névoa longa da cor do horizonte: a cordilheira desbota com a distância (perspectiva aérea)
    S.fog = new THREE.Fog(0xa89e94, 70, 950);
  }

  // ------------------------------------------------------------------ paisagem
  buildScenery(S, wallT) {
    // ruído de valor 2D determinístico + fbm (para relevo)
    const hash = (x, y) => { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); };
    const vnoise = (x, y) => {
      const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
      const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
      const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
      return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
    };
    const ridged = (x, y, o = 5) => { let v = 0, a = 0.5, f = 1, w = 1; for (let i = 0; i < o; i++) { let n = 1 - Math.abs(vnoise(x * f, y * f) * 2 - 1); n *= n * w; w = Math.min(1, n * 1.6); v += a * n; f *= 2.1; a *= 0.5; } return v; };
    const fbm = (x, y, o = 5) => { let v = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { v += a * vnoise(x * f, y * f); f *= 2.03; a *= 0.5; } return v; };
    const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    const rockA = new THREE.Color(0x3f3c39), rockB = new THREE.Color(0x67615a), snow = new THREE.Color(0xf2f5fa), tmp = new THREE.Color();
    const CX = 2, CZ = 13;

    // fundação de alvenaria: logo abaixo da borda do piso, paredões de pedra descem ~10 m
    // (com contrafortes) antes de a rocha começar — nada de encosta lisa colada ao chão
    const FOUND = 10;
    {
      // [x0,z0,x1,z1, normal x,z, altura]; a ponte (estrada) tem só o tabuleiro de 2,5 m
      const edges = [[-41.8, -31.8, 46, -31.8, 0, -1], [46, -31.8, 46, 26, 1, 0], [-41.8, 26, 46, 26, 0, 1], [-41.8, -31.8, -41.8, 26, -1, 0],
        [7.2, 26, 7.2, 58.2, 1, 0, 2.5], [-7.2, 58.2, 7.2, 58.2, 0, 1, 2.5], [-7.2, 26, -7.2, 58.2, -1, 0, 2.5]];
      const bM = new THREE.MeshStandardMaterial({ map: wallT, roughness: 0.95, color: 0x8a8278 });
      const buttG = new THREE.BoxGeometry(1.4, FOUND + 1, 1.2);
      for (const [x0, z0, x1, z1, nx, nz, hh] of edges) {
        const len = Math.hypot(x1 - x0, z1 - z0), Hh = hh || FOUND, t = wallT.clone(); t.needsUpdate = true; t.repeat.set(len / 4.5, Hh / 4.5);
        const m = new THREE.Mesh(new THREE.PlaneGeometry(len + 0.1, Hh), new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, color: 0x9a9288 }));
        m.position.set((x0 + x1) / 2 + nx * 0.03, -Hh / 2, (z0 + z1) / 2 + nz * 0.03); m.rotation.y = Math.atan2(nx, nz); S.add(m);
        if (hh) continue;
        // contrafortes: pilares que alargam para baixo
        const n = Math.floor(len / 7);
        for (let i = 1; i < n; i++) {
          const f = i / n, b = new THREE.Mesh(buttG, bM);
          b.position.set(x0 + (x1 - x0) * f + nx * 0.6, -FOUND / 2 - 0.4, z0 + (z1 - z0) * f + nz * 0.6);
          b.rotation.y = Math.atan2(nx, nz); b.scale.set(1, 1, 1); S.add(b);
        }
      }
    }
    // ponte da entrada: arcos de pedra sob o tabuleiro e pilares que somem nas nuvens
    {
      const tA = wallT.clone(); tA.needsUpdate = true; tA.repeat.set(1 / 4.5, 1 / 4.5);
      const archM = new THREE.MeshStandardMaterial({ map: tA, roughness: 0.95, color: 0x8f877d });
      const deck = -2.5, spring = -9.5, W = 14.4;
      const cuts = [26, 34, 42, 50, 58.2];
      for (let i = 0; i < cuts.length - 1; i++) {
        const za = cuts[i], zb = cuts[i + 1], r = (zb - za) / 2 - 0.9, cz = (za + zb) / 2;
        const sh = new THREE.Shape();
        sh.moveTo(za, deck); sh.lineTo(zb, deck); sh.lineTo(zb, spring); sh.lineTo(cz + r, spring);
        sh.absarc(cz, spring, r, 0, Math.PI, false); sh.lineTo(za, spring); sh.closePath();
        const g = new THREE.ExtrudeGeometry(sh, { depth: W, bevelEnabled: false, curveSegments: 14 });
        g.rotateY(-Math.PI / 2);
        const m = new THREE.Mesh(g, archM); m.position.x = W / 2 - 0.02; S.add(m);
      }
      for (const z of cuts.slice(1)) {
        const last = z === 58.2, zc = last ? z - 0.9 : z, Hp = 80;
        const t = wallT.clone(); t.needsUpdate = true; t.repeat.set(W / 4.5, Hp / 4.5);
        const pm = new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, color: 0x8a8278 });
        const p = new THREE.Mesh(new THREE.BoxGeometry(W + 0.6, Hp, 1.8), pm); p.position.set(0, spring - Hp / 2 + 0.5, zc); S.add(p);
        // quebra-mar: pilar alarga em degraus para baixo
        const p2 = new THREE.Mesh(new THREE.BoxGeometry(W + 1.6, Hp, 3), pm); p2.position.set(0, spring - 14 - Hp / 2, zc); S.add(p2);
      }
      // cornija ao longo das laterais do tabuleiro
      for (const sx of [-1, 1]) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, 32.2), archM); c.position.set(sx * 7.35, -0.4, 42.1); S.add(c); }
    }
    // rochedo: começa sob a fundação, segue o contorno do piso e se abre para baixo, irregular e em
    // estratos (textura de rocha), até sumir no mar de nuvens
    {
      const inside = (x, z) => x > -41.8 && x < 46 && z > -31.8 && z < 26; // a ponte não tem rocha embaixo
      const rockT = (() => {
        const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
        g.fillStyle = '#8a8580'; g.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 2600; i++) { const v = 90 + Math.random() * 90 | 0; g.fillStyle = `rgba(${v},${v - 4},${v - 8},0.35)`; g.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 14, 1 + Math.random() * 4); }
        g.strokeStyle = 'rgba(20,16,12,0.55)'; g.lineWidth = 1.5;
        for (let i = 0; i < 40; i++) { g.beginPath(); let x = Math.random() * 256, y = Math.random() * 256; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (Math.random() - 0.5) * 30; y += Math.random() * 16; g.lineTo(x, y); } g.stroke(); }
        for (let y = 0; y < 256; y += 18 + Math.random() * 14) { g.fillStyle = 'rgba(30,25,20,0.35)'; g.fillRect(0, y, 256, 2); } // estratos
        const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(48, 10); t.colorSpace = THREE.SRGBColorSpace; return t;
      })();
      const NS = 320, H = 150, g = new THREE.CylinderGeometry(1, 1, H, NS, 36, true);
      const P = g.attributes.position, col = new Float32Array(P.count * 3), edge = new Map();
      for (let i = 0; i < P.count; i++) {
        const x = P.getX(i), z = P.getZ(i), y = P.getY(i) - H / 2 - FOUND + 1, ang = Math.atan2(z, x);
        const key = Math.round(ang * 1000);
        if (!edge.has(key)) { let t = 0; while (inside(CX + Math.cos(ang) * (t + 0.25), CZ + Math.sin(ang) * (t + 0.25))) t += 0.25; edge.set(key, t + 0.9); }
        const R = edge.get(key), dep = -y - FOUND + 1, k = sstep(0, 14, dep);
        const n = fbm(Math.cos(ang) * 7 + 9, Math.sin(ang) * 7 + y * 0.06, 5);
        const r = R + dep * 0.22 + (n - 0.4) * 12 * k + Math.sin(y * 0.8 + n * 9) * 0.8 * k + (hash(i, 5) - 0.5) * 1.2 * k;
        P.setXYZ(i, Math.cos(ang) * r, y, Math.sin(ang) * r);
        tmp.copy(rockA).lerp(rockB, clamp(n * 1.3 - 0.25 + Math.sin(y * 0.7) * 0.12, 0, 1)).multiplyScalar(0.9);
        col.set([tmp.r, tmp.g, tmp.b], i * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, map: rockT, roughness: 1 }));
      m.position.set(CX, 0, CZ); S.add(m);
    }

    // cordilheira: anel de relevo (cristas com neve acima de certa altura e onde a encosta é suave)
    const ring = (r0, r1, nt, nr, base, amp, seed, snowLine) => {
      const pos = [], idx = [];
      for (let j = 0; j <= nr; j++) {
        const r = r0 + (r1 - r0) * (j / nr) ** 1.2;
        for (let i = 0; i <= nt; i++) {
          const th = (i / nt) * Math.PI * 2, cx = Math.cos(th), cz = Math.sin(th);
          const env = sstep(r0, r0 + (r1 - r0) * 0.3, r) * (1 - 0.55 * sstep(r0 + (r1 - r0) * 0.75, r1, r));
          const big = fbm(cx * 2.2 + seed, cz * 2.2 + r * 0.004, 3);
          const h = env * (ridged(cx * r * 0.0042 + seed, cz * r * 0.0042, 6) * 0.8 + big * 0.55) * amp;
          pos.push(CX + cx * r, base + h, CZ + cz * r);
        }
      }
      for (let j = 0; j < nr; j++) for (let i = 0; i < nt; i++) {
        const a = j * (nt + 1) + i, b = a + 1, c = a + nt + 1, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      const N = g.attributes.normal, col = new Float32Array(pos.length);
      for (let k = 0; k < pos.length / 3; k++) {
        const y = pos[k * 3 + 1], ny = N.getY(k);
        const sn = sstep(snowLine - 15, snowLine + 15, y + (hash(k, seed) - 0.5) * 18) * sstep(0.25, 0.55, ny);
        tmp.copy(rockA).lerp(rockB, hash(k * 0.37, 3) * 0.6).lerp(snow, sn);
        col.set([tmp.r, tmp.g, tmp.b], k * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      S.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })));
    };
    ring(250, 640, 240, 44, -110, 250, 3.1, 25);  // cordilheira próxima
    ring(680, 900, 160, 14, -90, 380, 8.7, 70);   // picos distantes (quase só silhueta na névoa)

    // mar de nuvens lá embaixo (o castelo fica acima delas)
    this.cloudMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      uniforms: { t: { value: 0 }, hor: { value: new THREE.Color(0xa89e94) }, sun: { value: new THREE.Vector3(-40, 30, 60).normalize() } },
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec3 vW; uniform float t; uniform vec3 hor; uniform vec3 sun;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        void main(){
          vec2 p = vW.xz * 0.012 + vec2(t * 0.004, t * 0.002);
          float v = n(p) * 0.5 + n(p * 2.1 + 3.0) * 0.28 + n(p * 4.3 - t * 0.01) * 0.14;
          float d = length(vW.xz - cameraPosition.xz);
          vec3 lit = mix(vec3(0.62,0.62,0.66), vec3(0.98,0.9,0.82), smoothstep(0.35, 0.8, v));
          vec3 c = mix(lit, hor, smoothstep(150.0, 850.0, d));
          float a = smoothstep(0.22, 0.6, v) * (1.0 - smoothstep(700.0, 900.0, d));
          gl_FragColor = vec4(c, a * 0.92); }`,
    });
    for (const [y, s] of [[-62, 1], [-48, 0.6]]) {
      const c = new THREE.Mesh(new THREE.CircleGeometry(950, 48), this.cloudMat);
      c.rotation.x = -Math.PI / 2; c.position.set(CX, y, CZ); c.scale.setScalar(s === 1 ? 1 : 1.02); c.renderOrder = 2; S.add(c);
    }

    // céu: gradiente de entardecer, brilho em volta do sol e faixas de nuvem altas
    const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { sun: { value: new THREE.Vector3(-40, 30, 60).normalize() } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec3 vP; uniform vec3 sun;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        void main(){ vec3 d = normalize(vP); float y = d.y;
          vec3 top = vec3(0.19,0.23,0.32), hor = vec3(0.66,0.62,0.58), low = vec3(0.5,0.48,0.47);
          vec3 c = y > 0.0 ? mix(hor, top, pow(y, 0.5)) : mix(hor, low, min(1.0, -y * 3.0));
          float s = max(dot(d, sun), 0.0);
          c += vec3(1.0,0.62,0.3) * (pow(s, 8.0) * 0.35 + pow(s, 60.0) * 0.5) + vec3(1.0,0.9,0.7) * smoothstep(0.9985, 0.9995, s);
          // nuvens altas esticadas
          vec2 q = d.xz / max(y + 0.12, 0.05) * vec2(1.2, 3.0);
          float cl = n(q * 0.9) * 0.6 + n(q * 2.3 + 7.0) * 0.4;
          cl = smoothstep(0.55, 0.85, cl) * smoothstep(0.02, 0.2, y) * (1.0 - smoothstep(0.5, 0.9, y));
          c = mix(c, mix(vec3(0.78,0.7,0.66), vec3(1.0,0.78,0.6), pow(s, 4.0)), cl * 0.55);
          gl_FragColor = vec4(c, 1.0); }`,
    }));
    sky.renderOrder = -1; S.add(sky); this.sky = sky;
  }

  // ------------------------------------------------------------------ fogo
  // Chamas = um único InstancedMesh de cones aditivos (2 tons): centenas de línguas de fogo numa
  // chamada de desenho. Cada fogo: { kind: pit | vent | jet | temp | brazier, k: intensidade 0..1 }.
  buildFire(S, iron, stoneM) {
    const geo = new THREE.ConeGeometry(0.17, 0.62, 6, 1, true); geo.translate(0, 0.31, 0);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.flameMesh = new THREE.InstancedMesh(geo, mat, 700);
    this.flameMesh.frustumCulled = false; this.flameMesh.count = 0;
    S.add(this.flameMesh);
    this._m4 = new THREE.Matrix4(); this._q4 = new THREE.Quaternion(); this._s4 = new THREE.Vector3(); this._p4 = new THREE.Vector3();
    this._col = new THREE.Color();
    const scorchM = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
    const scorch = (x, z, r) => { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 16), scorchM); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.004, z); S.add(m); };
    const coalM = new THREE.MeshBasicMaterial({ color: 0x5a1a06 });
    const coals = (x, z, r) => { for (let i = 0; i < r * 6; i++) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * r * 0.85; const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.08 + Math.random() * 0.08, 0), coalM); m.position.set(x + Math.cos(a) * d, 0.03, z + Math.sin(a) * d); S.add(m); } };
    // braseiro: pedestal sólido com bacia de ferro (só ilumina; o fogo fica no alto)
    const brazier = (x, z) => {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.42, 0.75, 10), stoneM); p.position.set(x, 0.375, z); S.add(p);
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.24, 0.3, 12, 1, true), iron); b.position.set(x, 0.9, z); S.add(b);
      this.cyl(x, z, 0.45, 1.05);
      this.addFire(x, z, 0.32, 0, { kind: 'brazier', y: 0.85, hurt: false });
    };
    // fosso de fogo (sempre aceso): perto demais, queima
    const pit = (x, z, r) => { scorch(x, z, r * 1.3); coals(x, z, r); this.addFire(x, z, r, 0, { kind: 'pit' }); };
    // respiro: brasas avisam, depois uma coluna de fogo sobe por um tempo
    const vent = (x, z, r, off) => { scorch(x, z, r * 1.2); const m = new THREE.Mesh(new THREE.CircleGeometry(r * 0.45, 10), new THREE.MeshBasicMaterial({ color: 0x1a0602 })); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.006, z); S.add(m); this.addFire(x, z, r, 0, { kind: 'vent', period: 300, dur: 110, warn: 60, off }); };
    // cabeça de pedra no muro que cospe fogo em linha, em ciclos
    const jet = (x, z, dx, dz, len, off) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = Math.atan2(dx, dz); S.add(g);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.7), stoneM); head.position.set(0, 1.0, -0.1); g.add(head);
      const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.18, 0.5), iron); jaw.position.set(0, 0.62, 0.2); g.add(jaw);
      const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 0.05), new THREE.MeshBasicMaterial({ color: 0x220800 })); mouth.position.set(0, 0.8, 0.26); g.add(mouth);
      for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.05), new THREE.MeshBasicMaterial({ color: 0xff6a20 })); e.position.set(sx * 0.2, 1.15, 0.26); g.add(e); }
      this.addFire(x + dx * 0.4, z + dz * 0.4, 0.75, 0, { kind: 'jet', dir: [dx, dz], len, period: 270, dur: 100, warn: 55, off, y: 0.8 });
    };
    // estrada: braseiros e uma carroça em chamas
    for (const z of [50, 40, 30]) { brazier(-5.3, z); brazier(5.3, z); }
    pit(3.4, 44.5, 1.2);
    for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.22), new THREE.MeshStandardMaterial({ color: 0x1c140e, roughness: 1 })); m.position.set(3.4 + (Math.random() - 0.5) * 0.8, 0.1 + i * 0.05, 44.5 + (Math.random() - 0.5) * 0.8); m.rotation.set(Math.random() * 0.4, Math.random() * 3, Math.random() * 0.4); S.add(m); }
    // pátio: braseiros nos portões
    brazier(-3.2, 22.6); brazier(3.2, 22.6); brazier(-13.4, 18.6);
    // galeria em chamas
    pit(-22, 9.5, 1.3); pit(-33.5, 16.5, 1.4); pit(-24.5, -6.5, 1.2);
    vent(-34, -7.5, 1.5, 0); vent(-28.4, 8, 1.3, 150);
    jet(-40.5, 4.2, 1, 0, 7.5, 0); jet(-16.5, -2.5, -1, 0, 7.5, 135);
    brazier(-18, 22.6); brazier(-39, 22.6); brazier(-26.6, -12.4); brazier(-30.2, -12.4);
    // arena do duelista: braseiros nos cantos (só luz)
    for (const [x, z] of [[-39.4, -16], [-17.6, -16], [-39.4, -29.6], [-17.6, -29.6]]) brazier(x, z);
    // pool de chão em chamas temporário (golpe carregado do gigante)
    this.temps = [0, 1, 2].map(() => this.addFire(0, -999, 2.6, 0, { kind: 'temp', on: false }));
  }
  addFire(x, z, r, life, o = {}) {
    if (life && this.temps) { // reaproveita um fogo temporário
      const f = this.temps.find((q) => !q.on) || this.temps.reduce((a, b) => (a.life < b.life ? a : b));
      Object.assign(f, { x, z, r, life, max: life, on: true, k: 0 });
      f.spot.x = x; f.spot.z = z;
      return f;
    }
    const f = { x, z, r, life, max: life, kind: o.kind || 'pit', y: o.y || 0, hurt: o.hurt !== false, on: o.on !== false, k: o.kind === 'pit' || o.kind === 'brazier' ? 1 : 0,
      period: o.period, dur: o.dur, warn: o.warn, off: o.off || 0, dir: o.dir, len: o.len, warning: false, slots: [] };
    // línguas de fogo: fora laranja, dentro amarelo
    const n = f.kind === 'jet' ? Math.round(f.len * 3.2) : f.kind === 'brazier' ? 5 : Math.round(5 + r * r * 5);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, d = Math.sqrt(Math.random());
      const sl = { f, a: i / n, ox: Math.cos(a) * d, oz: Math.sin(a) * d, s: 0.7 + Math.random() * 0.6, ph: Math.random() * 6.28 };
      this.slots.push(sl, { ...sl, inner: true, s: sl.s * 0.6, ph: sl.ph + 1 });
    }
    f.spot = { x, y: (f.y || 0) + 1.0, z, k: f.k, big: r > 1.1 };
    if (f.kind === 'jet') { f.spot.x = x + f.dir[0] * f.len * 0.5; f.spot.z = z + f.dir[1] * f.len * 0.5; }
    this.lightSpots.push(f.spot);
    this.fires.push(f);
    return f;
  }
  // passo de 60 Hz: ciclos, intensidade, fagulhas e sons (fx/sfx/jogador vêm do jogo)
  stepFires(fx, sfx, player) {
    this.frame++;
    const px = player.pos.x, pz = player.pos.z;
    for (const f of this.fires) {
      let want = 0;
      if (!f.on) { f.k = 0; f.spot.k = 0; continue; }
      if (f.kind === 'pit' || f.kind === 'brazier') want = 1;
      else if (f.kind === 'temp') { want = f.life > 40 ? 1 : f.life / 40; if (--f.life <= 0) { f.on = false; } }
      else {
        const ph = (this.frame + f.off) % f.period;
        want = ph < f.dur ? 1 : 0;
        f.warning = ph >= f.period - f.warn;
        if (ph === 0 && (px - f.x) ** 2 + (pz - f.z) ** 2 < 300) sfx.play('jet');
      }
      f.k += (want - f.k) * (want > f.k ? 0.25 : 0.08);
      f.spot.k = f.kind === 'jet' || f.kind === 'vent' ? Math.max(f.k, f.warning ? 0.25 : 0) : f.k;
      const near = (px - f.x) ** 2 + (pz - f.z) ** 2 < 1300;
      if (!near) continue;
      // fagulhas subindo (e aviso antes de acender)
      const rate = f.kind === 'brazier' ? 0.15 : f.k * f.r * 0.35 + (f.warning ? 0.5 : 0);
      for (let n = rate; n > 0; n--) {
        if (n < 1 && Math.random() > n) break;
        let x, z, y = f.y + 0.2;
        if (f.kind === 'jet') { const t = f.warning && f.k < 0.2 ? Math.random() * 0.3 : Math.random(); x = f.x + f.dir[0] * f.len * t; z = f.z + f.dir[1] * f.len * t; y = 0.6 + Math.random() * 0.6; }
        else { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * f.r * (f.warning && f.k < 0.2 ? 0.4 : 1); x = f.x + Math.cos(a) * d; z = f.z + Math.sin(a) * d; }
        fx.ember(x, y, z, (Math.random() - 0.5) * 0.6, 1.2 + Math.random() * 2.2, (Math.random() - 0.5) * 0.6, Math.random() < 0.6 ? 0xff7a26 : 0xffc050, 35 + Math.random() * 35);
      }
    }
  }
  // distância de p até a área de um fogo (negativa = dentro)
  _fireDist(f, x, z) {
    if (f.kind === 'jet') {
      const dx = x - f.x, dz = z - f.z, t = clamp(dx * f.dir[0] + dz * f.dir[1], 0, f.len);
      return Math.hypot(dx - f.dir[0] * t, dz - f.dir[1] * t) - f.r;
    }
    return Math.hypot(x - f.x, z - f.z) - f.r * 0.85;
  }
  // fogo que está queimando quem está em p (raio rad)
  fireHurt(p, rad) {
    for (const f of this.fires) if (f.on && f.hurt && f.k > 0.55 && this._fireDist(f, p.x, p.z) < rad) return f;
    return null;
  }
  // empurrão para longe de fogos acesos ou prestes a acender (desvio da IA)
  fireRepel(p, rad, out) {
    out.set(0, 0, 0);
    let any = false;
    for (const f of this.fires) {
      if (!f.on || !f.hurt || (f.k < 0.2 && !f.warning)) continue;
      const d = this._fireDist(f, p.x, p.z);
      if (d > rad) continue;
      let cx = f.x, cz = f.z;
      if (f.kind === 'jet') { const t = clamp((p.x - f.x) * f.dir[0] + (p.z - f.z) * f.dir[1], 0, f.len); cx += f.dir[0] * t; cz += f.dir[1] * t; }
      const dx = p.x - cx, dz = p.z - cz, l = Math.hypot(dx, dz) || 1, w = 1 - Math.max(0, d) / rad;
      out.x += dx / l * w; out.z += dz / l * w; any = true;
    }
    return any;
  }
  tickFlames(t) {
    const M = this.flameMesh, m4 = this._m4, q = this._q4, sc = this._s4, P = this._p4, C = this._col;
    let n = 0;
    for (const sl of this.slots) {
      const f = sl.f;
      if (!f.on || f.k < 0.02) continue;
      const fl = 0.75 + 0.25 * Math.sin(t * 14 + sl.ph) + 0.12 * Math.sin(t * 31 + sl.ph * 2);
      let h = sl.s * f.k * fl, w = sl.s * (0.6 + f.k * 0.4);
      if (f.kind === 'jet') {
        // jato horizontal: cones deitados ao longo da linha, crescendo para a ponta
        const along = sl.a * f.len * f.k;
        P.set(f.x + f.dir[0] * along + sl.oz * 0.2, f.y + sl.ox * 0.15, f.z + f.dir[1] * along + sl.ox * 0.2);
        q.setFromAxisAngle(this._ax || (this._ax = new THREE.Vector3()), 0);
        this._ax.set(f.dir[1], 0, -f.dir[0]); q.setFromAxisAngle(this._ax, Math.PI / 2);
        h *= 1.6 + sl.a * 1.4; w *= 1.6 + sl.a * 2;
      } else {
        const rr = f.r * (f.kind === 'temp' ? Math.min(1, (f.max - f.life) / 15 + 0.3) : 1);
        P.set(f.x + sl.ox * rr * 0.9, f.y, f.z + sl.oz * rr * 0.9);
        q.identity();
        if (f.kind === 'pit' || f.kind === 'temp') h *= 1.5 + (1 - Math.hypot(sl.ox, sl.oz)) * 1.6;
        if (f.kind === 'vent') h *= 2.5 + (1 - Math.hypot(sl.ox, sl.oz)) * 4;
      }
      if (sl.inner) { h *= 0.7; w *= 0.7; }
      sc.set(w, h, w);
      m4.compose(P, q, sc);
      M.setMatrixAt(n, m4);
      M.setColorAt(n, C.setHex(sl.inner ? 0xffc24a : 0xff5a14));
      if (++n >= 700) break;
    }
    M.count = n;
    M.instanceMatrix.needsUpdate = true;
    if (M.instanceColor) M.instanceColor.needsUpdate = true;
  }

  tick(t, camPos) {
    // luzes do pool → fogos mais próximos da câmera
    if (camPos && this.frame % 8 === 0) {
      const L = this.lightSpots.filter((p) => p.k > 0.05).map((p) => [p, (p.x - camPos.x) ** 2 + (p.z - camPos.z) ** 2]).sort((a, b) => a[1] - b[1]);
      this.lights.forEach((l, i) => { l.userData.spot = L[i] ? L[i][0] : null; });
    }
    this.lights.forEach((l, i) => {
      const sp = l.userData.spot;
      if (!sp) { l.intensity = 0; return; }
      l.position.set(sp.x, sp.y, sp.z);
      l.intensity = (26 + Math.sin(t * 13 + i * 3) * 2.5 + Math.sin(t * 29 + i) * 1.8) * sp.k * (sp.big ? 1.4 : 1);
    });
    this.tickFlames(t);
    this.flames.forEach((f, i) => { f.scale.y = 1 + Math.sin(t * 17 + i * 1.7) * 0.15; });
    if (camPos) this.sky.position.copy(camPos);
    this.fogMat.uniforms.t.value = t;
    if (this.cloudMat) this.cloudMat.uniforms.t.value = t;
    for (const f of this.fogs) f.mesh.visible = f.on;
  }
}
