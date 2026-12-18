// Entry point: loop de passo fixo a 60 Hz (timings de frame determinísticos), render a cada rAF.
import * as THREE from 'three';
import { DT } from './src/util.js';
import { World } from './src/World.js';
import { Player } from './src/Player.js';
import { Enemy, Skeleton, Archer, Giant, Duelist, DUEL } from './src/Enemy.js';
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
const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.1, 1500);
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
});

const game = {
  scene: new THREE.Scene(), time: 0, started: false, debug: false, over: 0,
  onEvent: (ch, type, ev) => game.combat.onEvent(ch, type, ev),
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
// Quanto mais difícil, mais longe do começo (estrada ao sul):
//  estrada: esqueletos sozinhos (fundamentos) → pátio: grupo + arqueiros → leste: gigante →
//  galeria em chamas (esqueletos + arqueiro entre o fogo) → norte: Cavaleiro Carcomido →
//  fundo da ala oeste: Duelista do Balde (o exame de aparar)
game.boss = new Enemy(game, [0, -22, 0]);
game.giant = new Giant(game, [33, 8, -Math.PI / 2]);
game.duelist = new Duelist(game, [-28.4, -25, 0]);
game.enemies = [
  game.boss, game.giant, game.duelist,
  new Skeleton(game, [-1, 40, 0]), new Skeleton(game, [2, 31, 0]),
  new Skeleton(game, [-6, 11, 0]), new Skeleton(game, [6, 6.5, 0]), new Skeleton(game, [-3, -1.5, 0]), new Skeleton(game, [10, 11, -Math.PI / 2]),
  new Archer(game, [-11.5, -5.6, 0]), new Archer(game, [11.5, -5.6, 0]),
  new Skeleton(game, [-27, 4, Math.PI / 2]), new Skeleton(game, [-30, -3, Math.PI / 2]), new Archer(game, [-37, -11, Math.PI / 4]),
];
game.chars = [game.player, ...game.enemies];
game.enemy = game.boss; // compatibilidade (debug/HUD)
game.combat.game = game;
// arenas: dentro da zona, o inimigo vira "chefe" (barra de vida e música própria).
// lock = névoa que prende o jogador lá dentro até ele cair.
const W0 = game.world;
game.arenas = [
  { boss: game.boss, track: 'knight', lock: W0.fog, fogs: [W0.fog], inside: (x, z) => z < -9.4 && Math.abs(x) < 10 },
  { boss: game.giant, track: 'giant', fogs: W0.giantFogs, inside: (x, z) => x > 16.4 && x < 44.2 && z > -8.2 && z < 24.2 },
  { boss: game.duelist, track: 'duel', lock: W0.duelFog, fogs: [W0.duelFog], inside: (x, z) => x > DUEL[0] && x < DUEL[1] && z < -14.4 },
];
// matar cura (mais para inimigos mais fortes) e estanca o sangramento
game.onKill = (victim, killer) => {
  const P = game.player;
  if (killer !== P || P.dead) return;
  const heal = victim.cfg.heal ?? Math.round(Math.min(150, 25 + victim.maxHp * 0.14));
  const got = Math.min(heal, P.maxHp - P.hp);
  P.hp += got; P.bleedT = Math.min(P.bleedT, 40);
  game.fx.heal(P.pos, 18 + Math.round(heal / 6));
  game.sfx.play('heal');
  if (got > 0) game.ui.heal?.(got);
};

const SPAWN = [0, 52, Math.PI];
function restart() {
  game.player.reset(...SPAWN);
  cleanRig(game.player.rig);
  for (const e of game.enemies) e.reset();
  game.combat.clearArrows();
  game.fx.clearDecals();
  for (const f of game.world.fogs) f.on = true;
  for (const f of game.world.fogs) f.all = false;
  for (const f of game.world.temps) f.on = false;
  game.heartT = 0;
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
  if (!mobile) game.input.lock();
}

// pausa: ao trocar de aba, clicar fora da janela ou soltar o mouse (Esc). Clique/toque volta ao jogo.
const pauseEl = document.getElementById('pause'), pauseTxt = document.getElementById('pauseTxt');
game.paused = false;
function setPaused(v) {
  if (!game.started) return;
  game.paused = v; pauseEl.classList.toggle('hidden', !v);
  if (v) { game.input.releaseAll(); if (document.pointerLockElement) document.exitPointerLock?.(); pauseTxt.textContent = mobile ? 'toque para continuar' : 'clique para continuar'; }
}
function unpause(e) {
  e?.preventDefault();
  game.sfx.init(); // retoma o áudio (celular exige um gesto do usuário)
  if (mobile) setPaused(false);
  else game.input.lock(); // a pausa sai no pointerlockchange
}
pauseEl.addEventListener('click', unpause);
pauseEl.addEventListener('touchend', unpause);
game.input.onLockFail = () => { pauseTxt.textContent = 'clique de novo para continuar'; };
document.addEventListener('pointerlockchange', () => {
  if (mobile || !game.started) return;
  setPaused(document.pointerLockElement !== renderer.domElement);
});
document.addEventListener('pointerlockerror', () => game.input.onLockFail());
document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });
addEventListener('blur', () => setPaused(true));
addEventListener('pagehide', () => setPaused(true));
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
    e.rig.root.visible = d < 55;
    e.asleep = d > 40 && !e.active;
  }
}

// ferido sangra por um tempo: pinga e deixa rastro no chão enquanto anda; depois estanca
const _drop = new THREE.Vector3();
function bleedTrails() {
  for (const c of game.chars) {
    if (c.bleedT <= 0) continue;
    if (c.dead || c.cfg.brittle || !c.rig.root.visible) { c.bleedT = 0; continue; }
    c.bleedT--;
    const k = Math.min(1, c.bleedT / 300), sc = c.rig.o.scale;
    c._lastDrop ??= c.pos.clone();
    const moved = Math.hypot(c.pos.x - c._lastDrop.x, c.pos.z - c._lastDrop.z);
    if (moved > 0.4 + Math.random() * 0.4) {
      c._lastDrop.copy(c.pos);
      game.fx.decal(c.pos.x + (Math.random() - 0.5) * 0.3 * sc, c.pos.z + (Math.random() - 0.5) * 0.3 * sc, (0.12 + Math.random() * 0.22) * (0.4 + k * 0.8) * sc);
    } else if (Math.random() < 0.012 + k * 0.03) {
      c._lastDrop.copy(c.pos);
      game.fx.burst(_drop.set(c.pos.x, 1.0 * sc, c.pos.z), 0x7a0808, 1, 0.5, null, true); // gota caindo parado
    }
  }
}
// fogo: quem entra nas chamas queima (e continua ardendo um pouco ao sair; rolar apaga mais rápido)
function burning() {
  const g = game, P = g.player, W = g.world;
  W.stepFires(g.fx, g.sfx, P);
  if (P.dead) { P.burnT = 0; return; }
  const f = W.fireHurt(P.pos, P.radius * 0.6);
  if (f && !P.iframes) {
    if (P.burnT <= 0) { hurtPlayer(22); g.sfx.play('ignite'); g.music.hit('hurt'); }
    P.burnT = 80;
    if (W.frame % 10 === 0) hurtPlayer(7);
  } else if (P.burnT > 0) {
    P.burnT -= P.moveName === 'roll' ? 4 : 1;
    if (P.burnT > 0 && W.frame % 15 === 0) hurtPlayer(3);
  }
  if (P.burnT > 0) {
    for (let i = 0; i < 2; i++) g.fx.ember(P.pos.x + (Math.random() - 0.5) * 0.5, 0.3 + Math.random() * 1.3, P.pos.z + (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5, 1.5 + Math.random() * 1.5, (Math.random() - 0.5) * 0.5, Math.random() < 0.5 ? 0xff6a1a : 0xffb040, 30);
    if (W.frame % 20 === 0) g.sfx.play('burn');
  }
  g.ui.burn?.(Math.min(1, P.burnT / 60));
}
function hurtPlayer(n) {
  const P = game.player;
  P.hp -= n; game.ui.bloodFlash?.(0.15);
  if (P.hp <= 0 && !P.dead) { P.hp = 0; P.die(); game.sfx.play('death'); }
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
  // rastro da lâmina durante a janela ativa do golpe
  for (const c of C) if (c.stepped && c.hitboxActive && c.rig.root.visible) g.fx.trail(c, c === g.player ? 0xdfe8ff : c.cfg.brittle ? 0xd8cfb4 : 0xffa070);
  g.fx.step();

  const pz = g.player.pos.z, px = g.player.pos.x;
  // arenas como no DS: atravessou a névoa, ela prende você lá dentro até o chefe cair
  let arena = null;
  for (const a of g.arenas) {
    const inside = a.inside(px, pz);
    if (a.boss.dead) { for (const f of a.fogs) { f.on = false; f.all = false; } continue; }
    if (a.lock && !a.lock.all && inside) { a.lock.all = true; g.sfx.play('fog'); }
    if (inside || a.lock?.all) { g.bossFight = a.boss; arena = a; }
  }
  if (!arena && g.bossFight && !g.bossFight.dead) g.bossFight = null;
  const bfNow = g.bossFight, P0 = g.player;
  const arenaOf = (b) => g.arenas.find((a) => a.boss === b);
  // música: cada chefe tem a sua, só durante a luta
  let track = bfNow && !bfNow.dead && !g.player.dead && (arenaOf(bfNow)?.lock ? arenaOf(bfNow).lock.all : bfNow.active) ? arenaOf(bfNow).track : null;
  // esqueletos: tema próprio enquanto algum estiver lutando com você por perto
  if (!track && !g.player.dead && g.enemies.some((e) => e.cfg.brittle && e.active && !e.dead && e.distTo(P0) < 22)) track = 'skel';
  if (track !== g.track) {
    if (!track && g.track && g.track !== 'skel' && bfNow?.dead) g.music.victory();
    else if (!track && g.player.dead) g.music.death();
    else g.music.play(track);
    g.track = track;
  }
  // quanto menos vida, mais rápida e épica a música (o chefe ferido também acirra um pouco)
  if (track) {
    // base = vida perdida; chefe ferido e quantos esqueletos estão lutando também pesam
    const fighting = track === 'skel' ? g.enemies.filter((e) => e.cfg.brittle && e.active && !e.dead && e.distTo(P0) < 22).length : 0;
    g.music.setIntensity(Math.max(1 - P0.hp / P0.maxHp, bfNow && track !== 'skel' ? (1 - bfNow.hp / bfNow.maxHp) * 0.4 : 0, Math.min(0.35, (fighting - 1) * 0.1)));
  }
  const P = g.player;
  bleedTrails();
  burning();
  // coração dispara com a vida baixa
  if (!P.dead && P.hp < P.maxHp * 0.3) {
    if (--g.heartT <= 0) { g.sfx.play('heart'); g.heartT = 34 + 40 * (P.hp / (P.maxHp * 0.3)); }
  }
  const bf = g.bossFight;
  if (bf?.dead && !bf.announced) {
    bf.announced = true;
    const txt = bf === g.giant ? 'GIGANTE ABATIDO' : bf === g.duelist ? 'DUELISTA ABATIDO' : 'INIMIGO ABATIDO';
    setTimeout(() => { if (!g.player.dead) { g.ui.show(txt, '', 'won'); setTimeout(() => !g.player.dead && g.ui.show('', ''), 3500); } }, 900);
  }

  if (!g.over && g.player.dead) {
    g.over = 1;
    setTimeout(() => g.ui.show('VOCÊ MORREU', 'R ou toque em Leve para recomeçar', 'died'), 900);
  } else if (g.over) g.over++;
}

let last = performance.now(), acc = 0;
// resolução dinâmica: se os quadros ficam lentos, baixa a resolução interna; se sobra, sobe de volta
const PR_MAX = Math.min(devicePixelRatio, mobile ? 1.25 : 1.75), PR_MIN = mobile ? 0.6 : 0.85;
let pr = PR_MAX, prT = 0, prN = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  prT += dt; prN++;
  if (prT > 1.5) {
    const avg = prT / prN;
    const npr = avg > 1 / 45 ? Math.max(PR_MIN, pr - 0.1) : avg < 1 / 57 ? Math.min(PR_MAX, pr + 0.05) : pr;
    if (Math.abs(npr - pr) > 0.01) { pr = npr; renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight); }
    prT = 0; prN = 0;
  }
  if (game.paused) acc = 0; else acc += dt;
  let n = 0;
  while (acc >= DT && n < 6) { tick(); acc -= DT; n++; }
  if (n === 6) acc = 0;
  const p = game.player, t = p.target;
  game.cam.update(dt, p, t || p, game.input.consumeLook(), p.lockOn && !!t);
  if (game.debug || game.fx.dbg.visible) game.fx.debug(game.chars.filter((c) => c.rig.root.visible && c.pos.distanceTo(p.pos) < 12), game.debug);
  game.ui.update(game, camera);
  game.world.tick(now / 1000, camera.position);
  renderer.render(game.scene, camera);
}
requestAnimationFrame(frame);
game.tick = tick;
game.renderer = renderer;
window.__game = game; // depuração no console
