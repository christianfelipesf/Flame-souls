// Entry point: loop de passo fixo a 60 Hz (timings de frame determinísticos), render a cada rAF.
import * as THREE from 'three';
import { DT } from './src/util.js';
import { World } from './src/World.js';
import { Player } from './src/Player.js';
import { Enemy, Skeleton, Archer, Giant } from './src/Enemy.js';
import { Combat } from './src/Combat.js';
import { InputManager } from './src/InputManager.js';
import { CameraRig } from './src/CameraRig.js';
import { UI } from './src/UI.js';
import { Effects } from './src/Effects.js';
import { Sfx } from './src/Audio.js';
import { Music } from './src/Music.js';
import { cleanRig } from './src/Models.js';

const mobile = matchMedia('(pointer: coarse)').matches;
const renderer = new THREE.WebGLRenderer({ antialias: !mobile, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.25 : 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
document.getElementById('app').appendChild(renderer.domElement);
const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.1, 900);
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
});

const game = {
  scene: new THREE.Scene(), time: 0, started: false, debug: false, over: 0,
  onEvent: (ch, type) => game.combat.onEvent(ch, type),
  shake: (a) => game.cam.shake(a),
};
game.world = new World(game.scene, renderer);
game.sfx = new Sfx();
game.music = new Music(game.sfx);
game.input = new InputManager(renderer.domElement);
game.cam = new CameraRig(camera); game.cam.world = game.world;
game.fx = new Effects(game.scene);
game.ui = new UI();
game.combat = new Combat(game);
game.player = new Player(game);
// pátio: esqueletos com espada e escudo + arqueiros atrás das muretas
game.boss = new Enemy(game, [0, -22, 0]);
game.giant = new Giant(game, [33, 8, -Math.PI / 2]);
game.enemies = [
  game.boss, game.giant,
  new Skeleton(game, [-6, 11, 0]), new Skeleton(game, [6, 6.5, 0]), new Skeleton(game, [-3, -1.5, 0]), new Skeleton(game, [10, 11, -Math.PI / 2]),
  new Archer(game, [-11.5, -5.6, 0]), new Archer(game, [11.5, -5.6, 0]),
];
game.chars = [game.player, ...game.enemies];
game.enemy = game.boss; // compatibilidade (debug/HUD)
game.combat.game = game;

const SPAWN = [0, 21, Math.PI];
function restart() {
  game.player.reset(...SPAWN);
  cleanRig(game.player.rig);
  for (const e of game.enemies) e.reset();
  game.combat.clearArrows();
  game.fx.clearDecals();
  for (const f of game.world.fogs) f.on = true;
  game.world.fog.all = false;
  game.bossFight = null; game.track = null; game.music.play(null);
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
  game.music.init(); game.music.play(null);
  game.input.allowLock = !mobile;
  if (!mobile) renderer.domElement.requestPointerLock?.();
}
overlay.addEventListener('click', start);
overlay.addEventListener('touchend', (e) => { e.preventDefault(); document.body.classList.add('touch'); start(); });

// separação entre corpos (o mais pesado empurra mais) e depois de novo contra o mundo
function separate(a, b) {
  if (a.dead || b.dead) return;
  const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
  const d = Math.hypot(dx, dz), min = a.radius + b.radius;
  if (d < min && d > 1e-4) {
    const push = (min - d), nx = dx / d, nz = dz / d, wa = b.mass / (a.mass + b.mass);
    a.pos.x -= nx * push * wa; a.pos.z -= nz * push * wa;
    b.pos.x += nx * push * (1 - wa); b.pos.z += nz * push * (1 - wa);
  }
}

// ativa/desativa personagens longe do jogador (economia no celular)
function cull() {
  const p = game.player.pos;
  for (const e of game.enemies) {
    const d = Math.hypot(e.pos.x - p.x, e.pos.z - p.z);
    e.rig.root.visible = d < 60;
    e.asleep = d > 45 && !e.active;
  }
}

function tick() {
  const g = game, inp = g.input, W = g.world;
  inp.update();
  if (inp.debugToggle !== g.debug) g.debug = inp.debugToggle;
  if (inp.has('restart') || (g.over > 150 && (inp.has('light') || inp.has('roll')))) { restart(); return; }
  if (!g.started) inp.events.clear();
  g.time += DT;
  cull();
  g.player.step();
  for (const e of g.enemies) if (!e.asleep) e.step();
  const C = g.chars;
  for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) separate(C[i], C[j]);
  for (const c of C) W.collideCircle(c.pos, c.radius, !!c.isEnemy);
  g.combat.step();
  g.fx.step();

  // névoa do chefe: ao atravessar, fecha atrás; some com o chefe morto
  const pz = g.player.pos.z, px = g.player.pos.x;
  // como no DS: atravessou a névoa do chefe, ela prende você lá dentro até ele cair
  if (!g.boss.dead && !W.fog.all && pz < -9.4 && Math.abs(px) < 10) { W.fog.all = true; g.sfx.play('fog'); g.bossFight = g.boss; }
  if (g.boss.dead && W.fog.on) { W.fog.on = false; W.fog.all = false; }
  if (g.giant.dead) for (const f of W.giantFogs) f.on = false;
  const inGiant = px > 16.4 && px < 44.2 && pz > -8.2 && pz < 24.2;
  if (!g.giant.dead && inGiant) g.bossFight = g.giant;
  else if (g.bossFight === g.giant && !inGiant) g.bossFight = null;
  // música: cada chefe tem a sua, só durante a luta
  const bfNow = g.bossFight, P0 = g.player;
  let track = bfNow && !bfNow.dead && !g.player.dead && (bfNow === g.boss ? W.fog.all : bfNow.active) ? (bfNow === g.giant ? 'giant' : 'knight') : null;
  // pátio: música dos esqueletos enquanto algum estiver lutando com você
  const inYard = px > -15.6 && px < 15.6 && pz > -8.6 && pz < 24.6;
  if (!track && !g.player.dead && inYard && g.enemies.some((e) => e.cfg.brittle && e.active && !e.dead)) track = 'skel';
  if (track !== g.track) {
    if (!track && g.track && g.track !== 'skel' && bfNow?.dead) g.music.victory();
    else if (!track && g.player.dead) g.music.death();
    else g.music.play(track);
    g.track = track;
  }
  // quanto menos vida, mais rápida e épica a música (o chefe ferido também acirra um pouco)
  if (track) {
    // base = vida perdida; chefe ferido e quantos esqueletos estão lutando também pesam
    const fighting = track === 'skel' ? g.enemies.filter((e) => e.cfg.brittle && e.active && !e.dead).length : 0;
    g.music.setIntensity(Math.max(1 - P0.hp / P0.maxHp, bfNow && track !== 'skel' ? (1 - bfNow.hp / bfNow.maxHp) * 0.4 : 0, Math.min(0.35, (fighting - 1) * 0.1)));
  }
  // jogador ferido sangra: gotas pingando com a vida baixa
  const P = g.player;
  if (!P.dead && P.hp < P.maxHp * 0.35 && Math.random() < 0.05) {
    g.fx.burst(P.pos.clone().setY(1.0), 0x7a0808, 2, 0.6, null, true);
  }
  const bf = g.bossFight;
  if (bf?.dead && !bf.announced) {
    bf.announced = true;
    const txt = bf === g.giant ? 'GIGANTE ABATIDO' : 'INIMIGO ABATIDO';
    setTimeout(() => { if (!g.player.dead) { g.ui.show(txt, '', 'won'); setTimeout(() => !g.player.dead && g.ui.show('', ''), 3500); } }, 900);
  }

  if (!g.over && g.player.dead) {
    g.over = 1;
    setTimeout(() => g.ui.show('VOCÊ MORREU', 'R ou toque em Leve para recomeçar', 'died'), 900);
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
  const p = game.player, t = p.target;
  game.cam.update(dt, p, t || p, game.input.consumeLook(), p.lockOn && !!t);
  game.fx.debug(game.chars.filter((c) => c.rig.root.visible && c.pos.distanceTo(p.pos) < 12), game.debug);
  game.ui.update(game, camera);
  game.world.tick(now / 1000, camera.position);
  renderer.render(game.scene, camera);
}
requestAnimationFrame(frame);
game.tick = tick;
game.renderer = renderer;
window.__game = game; // depuração no console
