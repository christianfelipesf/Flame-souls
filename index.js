// Entry point: loop de passo fixo a 60 Hz (timings de frame determinísticos), render a cada rAF.
import * as THREE from 'three';
import { DT } from './src/util.js';
import { buildArena } from './src/Arena.js';
import { Player } from './src/Player.js';
import { Enemy } from './src/Enemy.js';
import { Combat } from './src/Combat.js';
import { InputManager } from './src/InputManager.js';
import { CameraRig } from './src/CameraRig.js';
import { UI } from './src/UI.js';
import { Effects } from './src/Effects.js';
import { Sfx } from './src/Audio.js';

const mobile = matchMedia('(pointer: coarse)').matches;
const renderer = new THREE.WebGLRenderer({ antialias: !mobile, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.25 : 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
document.getElementById('app').appendChild(renderer.domElement);
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 80);
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
});

const game = {
  scene: new THREE.Scene(), time: 0, started: false, debug: false, over: 0,
  onEvent: (ch, type) => game.combat.onEvent(ch, type),
  shake: (a) => game.cam.shake(a),
};
const arenaTick = buildArena(game.scene, renderer);
game.sfx = new Sfx();
game.input = new InputManager(renderer.domElement);
game.cam = new CameraRig(camera);
game.fx = new Effects(game.scene);
game.ui = new UI();
game.player = new Player(game);
game.enemy = new Enemy(game);
game.combat = new Combat(game);

function restart() {
  game.player.reset(0, 5, Math.PI);
  game.enemy.reset(0, -4, 0);
  game.cam.snap(game.player);
  game.over = 0;
  game.ui.show('', '');
}
restart();

const overlay = document.getElementById('start');
function start() {
  if (game.started) return;
  game.started = true;
  overlay.classList.add('hidden');
  game.sfx.init();
  game.input.allowLock = !mobile;
  if (!mobile) renderer.domElement.requestPointerLock?.();
}
overlay.addEventListener('click', start);
overlay.addEventListener('touchend', (e) => { e.preventDefault(); document.body.classList.add('touch'); start(); });

// separação entre personagens (o inimigo, mais pesado, empurra mais)
function separate(a, b) {
  const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
  const d = Math.hypot(dx, dz), min = a.radius + b.radius;
  if (d < min && d > 1e-4 && !a.dead && !b.dead) {
    const push = (min - d), nx = dx / d, nz = dz / d;
    a.pos.x -= nx * push * 0.8; a.pos.z -= nz * push * 0.8;
    b.pos.x += nx * push * 0.2; b.pos.z += nz * push * 0.2;
  }
}

function tick() {
  const g = game, inp = g.input;
  inp.update();
  if (inp.debugToggle !== g.debug) g.debug = inp.debugToggle;
  if (inp.has('restart') || (g.over > 150 && (inp.has('light') || inp.has('roll')))) { restart(); return; }
  if (!g.started) inp.events.clear();
  g.time += DT;
  g.player.step();
  g.enemy.step();
  separate(g.player, g.enemy);
  g.combat.step();
  g.fx.step();
  if (!g.over && (g.player.dead || g.enemy.dead)) {
    g.over = 1;
    setTimeout(() => g.player.dead
      ? g.ui.show('VOCÊ MORREU', 'R ou toque em Leve para recomeçar', 'died')
      : g.ui.show('INIMIGO ABATIDO', 'R ou toque em Leve para recomeçar', 'won'), 900);
  } else if (g.over) g.over++;
}

let last = performance.now(), acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  acc += dt;
  let n = 0;
  while (acc >= DT && n < 6) { tick(); acc -= DT; n++; }
  if (n === 6) acc = 0;
  game.cam.update(dt, game.player, game.enemy, game.input.consumeLook(), game.player.lockOn && !game.enemy.dead);
  game.fx.debug([game.player, game.enemy], game.debug);
  game.ui.update(game, camera);
  arenaTick(now / 1000);
  renderer.render(game.scene, camera);
}
requestAnimationFrame(frame);
game.tick = tick;
window.__game = game; // depuração no console
