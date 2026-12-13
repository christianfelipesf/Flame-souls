// Sala fechada: chão + 4 paredes. Textura xadrez minúscula gerada em canvas (referência de movimento).
import * as THREE from 'three';
import { ARENA } from './Character.js';

export function buildArena(scene) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  g.fillStyle = '#4a463f'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#433f39'; g.fillRect(0, 0, 32, 32); g.fillRect(32, 32, 32, 32);
  g.strokeStyle = '#2f2c28'; g.lineWidth = 2; g.strokeRect(0, 0, 64, 64); g.strokeRect(0, 0, 32, 32); g.strokeRect(32, 32, 32, 32);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(ARENA, ARENA);
  tex.magFilter = THREE.NearestFilter; tex.colorSpace = THREE.SRGBColorSpace;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ARENA * 2, ARENA * 2), new THREE.MeshLambertMaterial({ map: tex }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const wm = new THREE.MeshLambertMaterial({ color: 0x3a3631, flatShading: true });
  const H = 6, T = 0.6;
  for (const [x, z, w, d] of [[0, -ARENA - T / 2, ARENA * 2 + T * 2, T], [0, ARENA + T / 2, ARENA * 2 + T * 2, T], [-ARENA - T / 2, 0, T, ARENA * 2], [ARENA + T / 2, 0, T, ARENA * 2]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, H, d), wm);
    m.position.set(x, H / 2, z); scene.add(m);
  }
  // pilastras nas paredes (apenas para leitura de profundidade)
  const pm = new THREE.MeshLambertMaterial({ color: 0x2e2b27, flatShading: true });
  const pg = new THREE.BoxGeometry(0.9, H, 0.9);
  for (let i = -1; i <= 1; i++) {
    for (const [x, z] of [[i * 6.5, -ARENA], [i * 6.5, ARENA], [-ARENA, i * 6.5], [ARENA, i * 6.5]]) {
      const m = new THREE.Mesh(pg, pm); m.position.set(x, H / 2, z); scene.add(m);
    }
  }
  const hemi = new THREE.HemisphereLight(0xc9c0ae, 0x2a241f, 1.6);
  const dir = new THREE.DirectionalLight(0xffe8c8, 1.4); dir.position.set(4, 10, 6);
  scene.add(hemi, dir);
  scene.background = new THREE.Color(0x141210);
  scene.fog = new THREE.Fog(0x141210, 14, 34);
}
