// Sala fechada de pedra: chão de lajes, paredes de blocos, pilastras e tochas. Sem sombras dinâmicas.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ARENA } from './Character.js';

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
      g.fillStyle = `rgb(${v},${v - 4},${v - 10})`;
      g.fillRect(x + 2, y + 2, w - 4, h - 4);
      for (let i = 0; i < 26; i++) { // desgaste
        const d = Math.floor((Math.random() - 0.5) * 30);
        g.fillStyle = `rgba(${v + d},${v + d - 4},${v + d - 10},0.5)`;
        g.fillRect(x + 2 + Math.random() * (w - 8), y + 2 + Math.random() * (h - 8), 2 + Math.random() * 7, 2 + Math.random() * 7);
      }
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + 2, y + h - 5, w - 4, 3);
    }
  }
}

export function buildArena(scene, renderer) {
  const floorT = tex(256, (g, n) => stones(g, n, 4, 4, 70, true), ARENA / 2, ARENA / 2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ARENA * 2, ARENA * 2),
    new THREE.MeshStandardMaterial({ map: floorT, roughness: 0.92, metalness: 0 }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const H = 7, T = 0.6;
  const wallT = tex(256, (g, n) => stones(g, n, 8, 4, 60, true), 1, 1);
  for (const [x, z, w, d] of [[0, -ARENA - T / 2, ARENA * 2 + T * 2, T], [0, ARENA + T / 2, ARENA * 2 + T * 2, T], [-ARENA - T / 2, 0, T, ARENA * 2], [ARENA + T / 2, 0, T, ARENA * 2]]) {
    const t = wallT.clone(); t.needsUpdate = true; t.repeat.set(Math.max(w, d) / 3, H / 3);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, H, d), new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 }));
    m.position.set(x, H / 2, z); scene.add(m);
  }
  // pilastras com base e capitel
  const pm = new THREE.MeshStandardMaterial({ color: 0x8a8378, roughness: 0.9, map: wallT });
  const col = new THREE.CylinderGeometry(0.42, 0.42, H, 12), cap = new THREE.BoxGeometry(1.1, 0.35, 1.1);
  const torches = [];
  for (let i = -1; i <= 1; i++) {
    for (const [x, z, rot] of [[i * 6.5, -ARENA, 0], [i * 6.5, ARENA, Math.PI], [-ARENA, i * 6.5, Math.PI / 2], [ARENA, i * 6.5, -Math.PI / 2]]) {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot; scene.add(g);
      const c = new THREE.Mesh(col, pm); c.position.set(0, H / 2, 0.15); g.add(c);
      const b1 = new THREE.Mesh(cap, pm); b1.position.set(0, 0.17, 0.15); g.add(b1);
      const b2 = new THREE.Mesh(cap, pm); b2.position.set(0, H - 0.17, 0.15); g.add(b2);
      if (i !== 0) torches.push(g);
    }
  }
  // tochas (só 2 com luz de verdade, as outras só brilham)
  const iron = new THREE.MeshStandardMaterial({ color: 0x2a2622, metalness: 0.7, roughness: 0.6 });
  const flameM = new THREE.MeshBasicMaterial({ color: 0xffa24a });
  const flames = [];
  torches.forEach((g) => {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.04, 0.3, 8), iron); s.position.set(0, 2.6, 0.7); s.rotation.x = 0.4; g.add(s);
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 8), flameM); f.position.set(0, 2.85, 0.78); g.add(f);
    flames.push(f);
  });
  const lights = [];
  for (const [x, z] of [[-6.5, -ARENA + 1], [6.5, ARENA - 1]]) {
    const l = new THREE.PointLight(0xff9a50, 28, 16, 1.6); l.position.set(x, 2.9, z); scene.add(l); lights.push(l);
  }

  const hemi = new THREE.HemisphereLight(0x8f8a82, 0x2a221c, 0.7);
  const key = new THREE.DirectionalLight(0xfff0dc, 1.3); key.position.set(3, 10, 5);
  const rim = new THREE.DirectionalLight(0x9fb4d0, 0.7); rim.position.set(-5, 6, -8);
  scene.add(hemi, key, rim);

  // reflexos para o metal (ambiente gerado uma vez)
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.22;
  scene.background = new THREE.Color(0x0e0c0a);
  scene.fog = new THREE.Fog(0x0e0c0a, 16, 38);

  return (t) => { // cintilar das tochas
    lights.forEach((l, i) => { l.intensity = 26 + Math.sin(t * 13 + i * 3) * 2.5 + Math.sin(t * 29 + i) * 1.8; });
    flames.forEach((f, i) => { f.scale.y = 1 + Math.sin(t * 17 + i * 1.7) * 0.15; });
  };
}
