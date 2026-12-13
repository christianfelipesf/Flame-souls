// Dados de golpes. TODOS os tempos em frames de 60 Hz.
//  keys       : chaves de animação [frame, pose, ease]
//  frames     : duração total
//  active     : [ini, fim] frames em que a hitbox da arma está viva
//  iframes    : frames de invencibilidade (rolagem)
//  ha         : hyper armor (dano de equilíbrio recebido x0.5, não interrompe)
//  parry      : janela de aparar
//  track      : [ini, fim] + trackRate (graus/frame) — giro em direção ao alvo no começo do golpe
//  motion     : curva de velocidade (m/s) ao longo da direção do golpe (negativo = para trás)
//  bufferFrom : a partir de quando um input é guardado no buffer
//  chainFrom  : quando o input guardado é executado (encadeamento)
//  cancel     : a partir de quando movimento/rolagem liberam o personagem
import { P } from './Pose.js';

// Desacelera um golpe (todas as janelas e curvas) mantendo a forma — DS1 tem preparação e
// recuperação longas, o que dá peso e torna cada ataque um compromisso.
function slow(m, k) {
  const r = (f) => Math.round(f * k);
  const w = (a) => a && [r(a[0]), r(a[1])];
  m.frames = r(m.frames);
  m.keys = m.keys.map(([f, p, e]) => [r(f), p, e]);
  for (const key of ['active', 'active2', 'ha', 'track', 'iframes', 'parry', 'charge']) if (m[key]) m[key] = w(m[key]);
  if (m.motion) m.motion = m.motion.map(([f, v]) => [r(f), v / k]);
  if (m.sfx) m.sfx = [m.sfx[0], r(m.sfx[1])];
  if (m.events) m.events = m.events.map((e) => ({ ...e, f: r(e.f) }));
  for (const key of ['bufferFrom', 'chainFrom', 'cancel']) if (m[key] !== undefined) m[key] = r(m[key]);
  if (m.trackRate) m.trackRate /= k;
  return m;
}

// ------------------------------------------------------------------ JOGADOR
export { slow };
export const PGUARD = P(null, {
  pY: -0.05, pYaw: -12, sp: 8, chY: 10, chP: 4, nk: -10,
  hRx: 12, hRz: -4, kR: 10, hLx: -14, hLz: 5, kL: 12,
  rAz: -28, rEl: -28, rRe: 0.72, bY: 5, bP: 38, bR: 0,
  lAz: 30, lEl: -32, lRe: 0.62, sY: 30, sP: 0, sR: 0,
});
export const PBLOCK = { lAz: 4, lEl: 0, lRe: 0.5, sY: -5, sP: 4, sR: 0, rAz: -40, rEl: -35, rRe: 0.65, bP: 25, chY: 14 };

const L1_WIND = P(PGUARD, { chY: -38, pYaw: -24, sp: 12, rAz: -95, rEl: 18, rRe: 0.85, bY: -140, bP: 18, lAz: 40, lEl: -18, hLx: -22, kL: 20, hRx: 16, pY: -0.07 });
const L1_HOLD = P(L1_WIND, { rAz: -102, bY: -152, chY: -42 });
const L1_HIT = P(L1_WIND, { chY: 30, pYaw: 8, rAz: 30, rEl: -4, rRe: 0.97, bY: 72, bP: -6, sp: 18, pY: -0.11, hLx: -32, kL: 30 });
const L1_FOL = P(L1_HIT, { chY: 44, rAz: 55, rEl: -16, rRe: 0.9, bY: 118, bP: -18 });

const L2_WIND = P(L1_FOL, { rAz: 58, rEl: 10, rRe: 0.82, bY: 132, bP: 14, chY: 40, sp: 12 });
const L2_HOLD = P(L2_WIND, { rAz: 64, bY: 142 });
const L2_HIT = P(L2_WIND, { chY: -30, pYaw: -20, rAz: -42, rEl: -4, rRe: 0.97, bY: -82, bP: -6, sp: 18, pY: -0.11 });
const L2_FOL = P(L2_HIT, { chY: -40, rAz: -70, rEl: -14, bY: -122, bP: -16 });

const H_RAISE = P(PGUARD, { pYaw: 0, rAz: -8, rEl: 72, rRe: 0.72, bY: 8, bP: 128, bR: 90, chP: -12, sp: -4, chY: 2, pY: -0.02, hLx: -10, hRx: 12, lAz: 35, lEl: -10 });
const H_PEAK = P(H_RAISE, { rEl: 82, bP: 142, chP: -16 });
const H_HIT = P(H_PEAK, { rAz: -2, rEl: -2, rRe: 1, bP: 16, chP: 26, sp: 22, pY: -0.2, hLx: -36, kL: 40, hRx: 22, kR: 24, lAz: 45, lEl: -35 });
const H_SET = P(H_HIT, { bP: 6, rEl: -10, pY: -0.22 });

const R_TUCK = P(PGUARD, { pY: -0.28, sp: 45, chP: 25, nk: 20, hRx: -70, kR: 100, hLx: -80, kL: 110, rAz: -25, rEl: -40, rRe: 0.45, bP: 0, lAz: 25, lEl: -30, lRe: 0.45, sY: 20 });
const R_RISE = P(PGUARD, { pY: -0.14, sp: 22, chP: 10, hLx: -30, kL: 40, roll: 360 });

const PARRY_OUT = P(PGUARD, { lAz: 72, lEl: 2, lRe: 0.85, sY: 85, chY: 22, pYaw: 5 });
const PARRY_SW = P(PGUARD, { lAz: -12, lEl: 6, lRe: 0.82, sY: -32, chY: -18 });

const RIP_WIND = P(PGUARD, { rAz: -30, rEl: -2, rRe: 0.3, bY: -4, bP: 2, bR: 90, chY: -30, pYaw: -15, pY: -0.1, hLx: -25, kL: 25 });
const RIP_STAB = P(RIP_WIND, { rAz: -6, rEl: -6, rRe: 1, bY: 0, bP: -8, chY: 15, pYaw: 5, sp: 22, pY: -0.16 });
const RIP_PULL = P(RIP_STAB, { rRe: 0.35, rAz: -30, chY: -10, sp: 10 });

const BSTEP = P(PGUARD, { sp: -6, chP: -8, pY: -0.08, hRx: 30, kR: 20, hLx: 10, kL: 25 });

export const PLAYER_MOVES = {
  light1: {
    type: 'attack', rebound: true, bounce: true, frames: 46, stamina: 18, sfx: ['swing', 12],
    keys: [[0, PGUARD], [11, L1_WIND, 'out'], [14, L1_HOLD], [20, L1_HIT, 'in'], [25, L1_FOL, 'out'], [46, PGUARD]],
    active: [15, 23], track: [0, 13], trackRate: 5,
    motion: [[0, 0], [12, 0.5], [16, 2.8], [22, 0.8], [28, 0]],
    bufferFrom: 14, chainFrom: 28, cancel: 34, next: 'light2',
    dmg: 68, poise: 20, stDmg: 26, hitstop: 5, radius: 0.07,
  },
  light2: {
    type: 'attack', rebound: true, bounce: true, frames: 46, stamina: 18, sfx: ['swing', 11],
    keys: [[0, L1_FOL], [8, L2_WIND, 'out'], [12, L2_HOLD], [19, L2_HIT, 'in'], [24, L2_FOL, 'out'], [46, PGUARD]],
    active: [13, 22], track: [0, 11], trackRate: 5,
    motion: [[0, 0], [10, 0.5], [14, 2.6], [20, 0.8], [26, 0]],
    bufferFrom: 13, chainFrom: 28, cancel: 34, next: 'light1',
    dmg: 72, poise: 20, stDmg: 26, hitstop: 5, radius: 0.07,
  },
  heavy: {
    type: 'attack', rebound: true, frames: 72, stamina: 32, sfx: ['heavySwing', 29],
    keys: [[0, PGUARD], [18, H_RAISE, 'out'], [27, H_PEAK], [34, H_HIT, 'in3'], [40, H_SET, 'out'], [72, PGUARD]],
    active: [29, 37], ha: [8, 37], track: [0, 24], trackRate: 4,
    motion: [[0, 0], [26, 0.3], [30, 3.4], [37, 0.8], [44, 0]],
    bufferFrom: 34, chainFrom: 52, cancel: 58,
    dmg: 112, poise: 42, stDmg: 48, hitstop: 8, radius: 0.08, shake: 0.08,
  },
  roll: {
    type: 'roll', frames: 44, stamina: 22, sfx: ['roll', 2], useDir: true, blend: 2,
    keys: [[0, PGUARD], [4, R_TUCK, 'out'], [14, P(R_TUCK, { roll: 180, lift: 0.42 }), 'lin'], [24, P(R_TUCK, { roll: 360 }), 'lin'], [30, R_RISE, 'out'], [44, P(PGUARD, { roll: 360 })]],
    iframes: [4, 25],
    motion: [[0, 3], [3, 9], [18, 7.5], [26, 3], [32, 0]],
    bufferFrom: 18, chainFrom: 34, cancel: 34,
  },
  backstep: {
    type: 'roll', frames: 32, stamina: 15, sfx: ['roll', 1], blend: 2,
    keys: [[0, PGUARD], [5, BSTEP, 'out'], [16, BSTEP], [32, PGUARD]],
    iframes: [2, 11],
    motion: [[0, -6.5], [8, -5.5], [14, -1], [18, 0]],
    bufferFrom: 10, chainFrom: 22, cancel: 22,
  },
  parry: {
    type: 'parry', frames: 36, stamina: 12, sfx: ['swing', 3], blend: 2,
    keys: [[0, PGUARD], [4, PARRY_OUT, 'out'], [11, PARRY_SW, 'in'], [36, PGUARD]],
    parry: [4, 12],
    bufferFrom: 26, chainFrom: 32, cancel: 32,
  },
  riposte: {
    type: 'special', frames: 92, invuln: true,
    keys: [[0, PGUARD], [16, RIP_WIND, 'out'], [24, RIP_STAB, 'in'], [50, RIP_STAB], [62, RIP_PULL, 'out'], [92, PGUARD]],
    events: [{ f: 25, type: 'riposteHit' }],
    motion: [[0, 0], [22, 0], [24, 1.5], [28, 0]],
    bufferFrom: 70, chainFrom: 84, cancel: 84,
  },
  backstab: {
    type: 'special', frames: 100, invuln: true,
    keys: [[0, PGUARD], [18, RIP_WIND, 'out'], [26, RIP_STAB, 'in'], [56, P(RIP_STAB, { rEl: 10, bP: 20 })], [70, RIP_PULL, 'out'], [100, PGUARD]],
    events: [{ f: 27, type: 'backstabHit' }],
    motion: [[0, 0], [22, 0], [26, 1.2], [30, 0]],
    bufferFrom: 78, chainFrom: 92, cancel: 92,
  },
  // R1 logo após rolar: golpe rápido saindo do chão
  rollAttack: {
    type: 'attack', rebound: true, bounce: true, frames: 50, stamina: 20, sfx: ['swing', 9], blend: 3,
    keys: [[0, P(PGUARD, { pY: -0.2, sp: 28, chY: -20, rAz: -70, rEl: -20, bY: -100 })], [8, L1_HOLD, 'out'], [15, L1_HIT, 'in'], [20, L1_FOL, 'out'], [50, PGUARD]],
    active: [10, 18], track: [0, 8], trackRate: 6,
    motion: [[0, 2.5], [10, 3], [18, 1], [24, 0]],
    bufferFrom: 18, chainFrom: 34, cancel: 40, next: 'light2',
    dmg: 64, poise: 18, stDmg: 24, hitstop: 5, radius: 0.07,
  },
  // R1 correndo: golpe vertical com investida
  runAttack: {
    type: 'attack', rebound: true, frames: 64, stamina: 24, sfx: ['heavySwing', 14],
    keys: [[0, P(PGUARD, { sp: 24, rAz: -40, rEl: -50, bP: -10 })], [10, H_RAISE, 'out'], [20, H_HIT, 'in3'], [26, H_SET, 'out'], [64, PGUARD]],
    active: [15, 23], track: [0, 10], trackRate: 4,
    motion: [[0, 5.5], [12, 4.5], [22, 1.5], [28, 0]],
    bufferFrom: 26, chainFrom: 44, cancel: 50,
    dmg: 88, poise: 32, stDmg: 40, hitstop: 7, radius: 0.08, shake: 0.06,
  },
};
slow(PLAYER_MOVES.light1, 1.3);
slow(PLAYER_MOVES.light2, 1.3);
slow(PLAYER_MOVES.heavy, 1.22);
slow(PLAYER_MOVES.roll, 1.08);

// ------------------------------------------------------------------ INIMIGO (pesado, lento, legível)
export const EGUARD = P(null, {
  pY: -0.08, sp: 18, chP: 8, nk: -22,
  hRx: 10, hRz: -8, kR: 12, hLx: -10, hLz: 8, kL: 12,
  rAz: -32, rEl: -48, rRe: 0.88, bY: -8, bP: -28, bR: 0,
  lAz: 32, lEl: -38, lRe: 0.8, sY: 10, sP: -40, sR: 0,
});
const S_WIND = P(EGUARD, { chY: -62, pYaw: -25, rAz: -118, rEl: 26, rRe: 0.92, bY: -162, bP: 14, sp: 10, lAz: 55, lEl: 0, hLx: -16, kL: 22, pY: -0.12 });
const S_HOLD = P(S_WIND, { rAz: -124, bY: -168, chY: -66 });
const S_HIT = P(S_WIND, { chY: 40, pYaw: 14, rAz: 40, rEl: -4, rRe: 1, bY: 80, bP: -6, sp: 22, pY: -0.16 });
const S_FOL = P(S_HIT, { chY: 55, rAz: 66, rEl: -14, bY: 122, bP: -20 });

const B_WIND = P(S_FOL, { chY: 58, rAz: 72, rEl: 16, rRe: 0.9, bY: 142, bP: 10, sp: 12 });
const B_HIT = P(B_WIND, { chY: -40, pYaw: -14, rAz: -58, rEl: -4, rRe: 1, bY: -108, bP: -8, sp: 22 });
const B_FOL = P(B_HIT, { chY: -55, rAz: -80, bY: -140, bP: -18 });

const SL_RAISE = P(EGUARD, { rAz: -14, rEl: 80, rRe: 0.86, bY: 0, bP: 118, bR: 90, chP: -16, sp: -4, pY: 0, lAz: 25, lEl: 30, nk: -5 });
const SL_HOLD = P(SL_RAISE, { rEl: 86, bP: 132, chP: -22, pY: 0.03 });
const SL_HIT = P(SL_HOLD, { rAz: 0, rEl: -8, rRe: 1, bP: 30, chP: 30, sp: 26, pY: -0.26, hLx: -40, kL: 50, hRx: 26, kR: 30, lAz: 40, lEl: -40, nk: -30 });
const SL_STUCK = P(SL_HIT, { bP: 26, pY: -0.28 });

const T_WIND = P(EGUARD, { rAz: -42, rEl: 2, rRe: 0.32, bY: -4, bP: 6, bR: 90, chY: -36, pYaw: -20, sp: 6, pY: -0.17, hLx: -26, kL: 36, hRx: 26, kR: 16, lAz: 45, lEl: 2 });
const T_HOLD = P(T_WIND, { rRe: 0.28, chY: -40 });
const T_HIT = P(T_WIND, { rAz: -6, rEl: -2, rRe: 1, bY: -14, bP: 22, chY: 10, pYaw: 5, sp: 26, pY: -0.22, lAz: 20, lEl: -40 });

const LP_CROUCH = P(EGUARD, { pY: -0.3, sp: 32, chP: 14, rAz: -20, rEl: 30, rRe: 0.8, bP: 70, bR: 90, lAz: 40, lEl: 10, hLx: -30, kL: 40, hRx: 20, kR: 40 });
const LP_AIR = P(SL_HOLD, { lift: 0.75, pY: -0.05, hRx: -50, kR: 80, hLx: -70, kL: 90, chP: -10 });

export const ENEMY_MOVES = {
  leap: {
    type: 'attack', frames: 112, stamina: 50, sfx: ['heavySwing', 44],
    keys: [[0, EGUARD], [24, LP_CROUCH, 'out'], [30, LP_CROUCH], [40, LP_AIR, 'out'], [48, P(SL_HIT, { lift: 0.2 }), 'in'], [52, SL_HIT, 'out'], [92, SL_STUCK], [112, EGUARD]],
    active: [44, 53], ha: [20, 53], track: [0, 34], trackRate: 4,
    motion: [[0, 0], [30, 0], [32, 12], [48, 10], [52, 0]],
    events: [{ f: 51, type: 'slamImpact' }],
    dmg: 150, poise: 75, stDmg: 90, hitstop: 9, radius: 0.13, heavyBlock: true, shake: 0.3,
  },
  sweep: {
    type: 'attack', rebound: true, bounce: true, frames: 92, stamina: 30, sfx: ['heavySwing', 44],
    keys: [[0, EGUARD], [34, S_WIND, 'out'], [42, S_HOLD], [50, S_HIT, 'in'], [57, S_FOL, 'out'], [92, EGUARD]],
    active: [44, 54], ha: [40, 54], track: [0, 38], trackRate: 3,
    motion: [[0, 0], [40, 0], [45, 3.4], [54, 1.0], [60, 0]],
    dmg: 105, poise: 45, stDmg: 62, hitstop: 6, radius: 0.12, parryable: true,
  },
  backhand: {
    type: 'attack', rebound: true, bounce: true, frames: 74, stamina: 22, sfx: ['heavySwing', 15], blend: 3,
    keys: [[0, S_FOL], [12, B_WIND, 'out'], [21, B_HIT, 'in'], [26, B_FOL, 'out'], [74, EGUARD]],
    active: [15, 24], ha: [12, 24], track: [0, 11], trackRate: 3.5,
    motion: [[0, 0], [12, 0], [16, 3], [24, 0.5], [30, 0]],
    dmg: 90, poise: 40, stDmg: 55, hitstop: 6, radius: 0.12, parryable: true,
  },
  slam: {
    type: 'attack', frames: 112, stamina: 45, sfx: ['heavySwing', 63],
    keys: [[0, EGUARD], [40, SL_RAISE, 'out'], [60, SL_HOLD], [68, SL_HIT, 'in3'], [100, SL_STUCK], [112, EGUARD]],
    active: [62, 70], ha: [20, 70], track: [0, 56], trackRate: 2.5,
    motion: [[0, 0], [58, 0], [63, 2.6], [70, 0]],
    events: [{ f: 68, type: 'slamImpact' }],
    dmg: 175, poise: 80, stDmg: 95, hitstop: 9, radius: 0.13, heavyBlock: true, shake: 0.3,
  },
  thrust: {
    type: 'attack', rebound: true, frames: 88, stamina: 35, sfx: ['heavySwing', 32],
    keys: [[0, EGUARD], [26, T_WIND, 'out'], [32, T_HOLD], [37, T_HIT, 'in'], [48, T_HIT], [88, EGUARD]],
    active: [35, 44], ha: [30, 44], track: [0, 30], trackRate: 3.5,
    motion: [[0, 0], [31, 0], [33, 11], [42, 8], [48, 0]],
    dmg: 115, poise: 50, stDmg: 60, hitstop: 6, radius: 0.12, parryable: true,
  },
};

// ------------------------------------------------------------------ REAÇÕES (compartilhadas)
export function makeReactions(G) {
  const stag = P(G, { chP: -26, sp: -10, nk: -22, rAz: -62, rEl: -30, rRe: 0.9, bP: -20, lAz: 62, lEl: -20, pY: -0.06, hLx: 20, kL: 12, hRx: -18, kR: 30 });
  const stagH = P(stag, { chP: -34, sp: -18, pY: -0.2, rAz: -80, rEl: 10, lAz: 80, lEl: 10 });
  const blk = P(G, PBLOCK, { chP: -10, pY: -0.1, hRx: 25, kR: 25 });
  const gb = P(G, { lAz: 95, lEl: 25, lRe: 0.9, sY: 120, chY: 28, chP: -22, sp: -10, rAz: -70, rEl: -20, pY: -0.1, hRx: 20, kR: 25 });
  const prd = P(G, { lAz: 70, lEl: 40, rAz: -75, rEl: 55, rRe: 0.9, bY: -90, bP: 80, chP: -30, sp: -14, nk: -25, pY: -0.08, hRx: 25, kR: 20, hLx: -15 });
  const prd2 = P(prd, { chP: -12, sp: 20, pY: -0.32, rEl: -20, lEl: -10, nk: 10 });
  const imp = P(prd, { chP: -20, sp: -20, pY: -0.15, nk: -35 });
  const down = P(imp, { roll: -82, pY: -0.42, chP: -8, sp: -6, hRx: -60, kR: 40, hLx: -40, kL: 30, rAz: -90, rEl: -10, lAz: 90, lEl: -10 });
  const knee = P(G, { pY: -0.45, hRx: -10, kR: 30, hLx: -60, kL: 60, sp: 30, chP: 15, nk: 20, rAz: -30, rEl: -70, lAz: 30, lEl: -70 });
  const dead = P(knee, { roll: 84, pY: -0.5, sp: 5, chP: 0 });
  return {
    stagger: { type: 'react', frames: 46, blend: 2, keys: [[0, G], [6, stag, 'out'], [28, stag], [46, G]],
      motion: [[0, -4.5], [10, -1.2], [18, 0]], bufferFrom: 30, chainFrom: 38, cancel: 40 },
    staggerHeavy: { type: 'react', frames: 74, blend: 2, keys: [[0, G], [7, stagH, 'out'], [48, stagH], [74, G]],
      motion: [[0, -7], [14, -2], [24, 0]], bufferFrom: 56, chainFrom: 64, cancel: 66 },
    blockHit: { type: 'react', frames: 18, blend: 2, keys: [[0, blk], [4, blk], [18, P(G, PBLOCK)]],
      motion: [[0, -3.2], [8, -0.6], [12, 0]], keepBlock: true, bufferFrom: 8, chainFrom: 14, cancel: 16 },
    blockHitHeavy: { type: 'react', frames: 30, blend: 2, keys: [[0, blk], [6, P(blk, { pY: -0.18 })], [30, P(G, PBLOCK)]],
      motion: [[0, -5.5], [12, -1], [18, 0]], keepBlock: true, bufferFrom: 18, chainFrom: 26, cancel: 28 },
    guardBreak: { type: 'react', frames: 66, blend: 2, keys: [[0, G], [8, gb, 'out'], [46, gb], [66, G]],
      motion: [[0, -3.5], [12, -0.5], [18, 0]], bufferFrom: 50, chainFrom: 58, cancel: 60 },
    parried: { type: 'react', frames: 116, blend: 3, keys: [[0, G], [8, prd, 'out'], [24, prd2, 'io'], [96, prd2], [116, G]],
      motion: [[0, -2.5], [10, 0]] },
    riposted: { type: 'react', frames: 170, blend: 2, invuln: true,
      keys: [[0, prd2], [24, imp, 'out'], [30, imp], [60, down, 'in'], [140, down], [170, G]] },
    death: { type: 'dead', frames: 70, blend: 6, hold: true, invuln: true,
      keys: [[0, stag], [20, knee, 'out'], [45, knee], [70, dead, 'in']] },
    backstabbed: { type: 'react', frames: 180, blend: 2, invuln: true,
      keys: [[0, G], [10, P(stag, { chP: -30, sp: -20, nk: -35, rEl: 20, lEl: 20 }), 'out'], [32, P(stag, { chP: -30, sp: -20 })],
        [62, P(dead, { roll: 84 }), 'in'], [150, P(dead, { roll: 84 })], [180, G]] },
    rebound: { type: 'react', frames: 34, blend: 1, keys: [[0, G], [34, G]],
      motion: [[0, -1.6], [8, -0.3], [12, 0]], bufferFrom: 0, chainFrom: 14, cancel: 20 },
    recoil: { type: 'react', frames: 40, blend: 3,
      keys: [[0, P(G, { chP: -14, sp: -6, rAz: -75, rEl: 12, rRe: 0.75, bY: -125, bP: 25, pY: -0.08, hRx: 20, kR: 20 })], [12, P(G, { chP: -10, rAz: -60, rEl: 0, bY: -90, pY: -0.08 })], [40, G]],
      motion: [[0, -2], [10, 0]], bufferFrom: 26, chainFrom: 34, cancel: 36 },
    deathFront: { type: 'dead', frames: 10, blend: 4, hold: true, invuln: true, keys: [[0, dead], [10, dead]] },
    deathDown: { type: 'dead', frames: 10, blend: 4, hold: true, invuln: true, keys: [[0, down], [10, down]] },
  };
}

// ------------------------------------------------------------------ ESQUELETOS
// Espadachim: mesmos golpes do cavaleiro (corpo do mesmo tamanho), um pouco mais lentos e aparáveis.
const cloneMove = (m, extra) => ({ ...m, ...extra, keys: m.keys.slice(), motion: m.motion && m.motion.slice() });
export const SKELETON_MOVES = {
  slash1: slow(cloneMove(PLAYER_MOVES.light1, { dmg: 58, poise: 22, stDmg: 30, parryable: true, bufferFrom: 999, chainFrom: 999 }), 1.08),
  slash2: slow(cloneMove(PLAYER_MOVES.light2, { dmg: 62, poise: 22, stDmg: 30, parryable: true, bufferFrom: 999, chainFrom: 999 }), 1.08),
  chop: slow(cloneMove(PLAYER_MOVES.heavy, { dmg: 92, poise: 40, stDmg: 46, parryable: true, ha: null, bufferFrom: 999, chainFrom: 999 }), 1.1),
  backstep: cloneMove(PLAYER_MOVES.backstep, {}),
};

// Arqueiro: arco na mão esquerda, puxa a corda até o rosto, solta no frame do evento.
export const AGUARD = P(PGUARD, {
  pYaw: 0, chY: 0, rAz: -20, rEl: -60, rRe: 0.85, bY: 0, bP: -60, bR: 0,
  lAz: 22, lEl: -48, lRe: 0.85, sY: 0, sP: -55, sR: 0,
});
const A_RAISE = P(AGUARD, { chY: -28, pYaw: -20, lAz: 30, lEl: 12, lRe: 0.98, sY: 26, sP: 2, sR: 0, rAz: 42, rEl: 20, rRe: 0.66, bY: 40, bP: 10, hLx: -18, hRx: 14, kL: 14 });
const A_DRAW = P(A_RAISE, { rAz: 26, rEl: 32, rRe: 0.42, bY: 30, chY: -32, sp: 4 });
const A_LOOSE = P(A_DRAW, { rAz: -10, rEl: 30, rRe: 0.6, bY: -20 });
export const ARCHER_MOVES = {
  shoot: {
    type: 'shoot', frames: 78, stamina: 12,
    keys: [[0, AGUARD], [16, A_RAISE, 'out'], [34, A_DRAW, 'io'], [44, A_DRAW], [47, A_LOOSE, 'out'], [78, AGUARD]],
    track: [0, 43], trackRate: 4,
    events: [{ f: 8, type: 'nock' }, { f: 44, type: 'arrow' }],
  },
  backstep: cloneMove(PLAYER_MOVES.backstep, { keys: [[0, AGUARD], [5, P(AGUARD, { sp: -6, chP: -8, pY: -0.08, hRx: 30, kR: 20, hLx: 10, kL: 25 }), 'out'], [16, P(AGUARD, { sp: -6, pY: -0.08 })], [32, AGUARD]] }),
};

// ------------------------------------------------------------------ GIGANTE
// Usa a mesma mecânica do chefe, mais lento e devastador; pisão e impactos geram onda de choque.
const ST_UP = P(EGUARD, { hRx: -78, kR: 88, pY: 0.02, chP: -10, sp: 8, hLx: 6, kL: 16, rAz: -48, rEl: -30, lAz: 50, lEl: -10, nk: -10 });
const ST_DOWN = P(EGUARD, { hRx: 18, kR: 6, pY: -0.2, chP: 16, sp: 24, hLx: -24, kL: 40, rAz: -40, rEl: -40, lAz: 42, lEl: -30 });
const gm = (name, extra, k) => slow(cloneMove(ENEMY_MOVES[name], extra), k);
export const GIANT_MOVES = {
  sweep: gm('sweep', { dmg: 190, poise: 90, stDmg: 120, parryable: false, ha: [0, 92], radius: 0.16 }, 1.15),
  backhand: gm('backhand', { dmg: 160, poise: 80, stDmg: 100, parryable: false, ha: [0, 74], radius: 0.16 }, 1.15),
  slam: gm('slam', { dmg: 240, poise: 120, stDmg: 140, ha: [0, 112], radius: 0.18 }, 1.1),
  leap: gm('leap', { dmg: 220, poise: 120, stDmg: 140, ha: [0, 112], radius: 0.18 }, 1.15),
  // golpe carregado: agacha com a marreta no alto (brasas sobem dela), salta e afunda o chão em chamas
  charge: (() => {
    const m = gm('slam', { dmg: 260, poise: 130, stDmg: 160, ha: [0, 200], radius: 0.2, stamina: 60 }, 1.7);
    m.events = [{ f: m.events[0].f, type: 'slamImpact', shock: { r: 4.2, dmg: 110, poise: 90 }, fire: 2.6 }];
    m.charge = [30, m.active[0] - 4];
    return m;
  })(),
  // chute rápido para quem gruda nas pernas dele
  kick: {
    type: 'attack', frames: 70, stamina: 15, sfx: ['swing', 18], ha: [0, 40],
    keys: [[0, EGUARD], [16, P(EGUARD, { chY: -20, sp: 4, hRx: -60, kR: 70, pY: -0.04 }), 'out'], [22, P(EGUARD, { chY: 10, sp: 18, hRx: -88, kR: 4, pY: -0.08 }), 'in'], [34, P(EGUARD, { hRx: -80, kR: 10 })], [70, EGUARD]],
    track: [0, 16], trackRate: 5, motion: [[0, 0], [18, 0], [21, 2], [28, 0]],
    events: [{ f: 22, type: 'kick' }],
  },
  stomp: {
    type: 'attack', frames: 96, stamina: 30, sfx: ['heavySwing', 50], ha: [0, 96],
    keys: [[0, EGUARD], [30, ST_UP, 'out'], [46, ST_UP], [54, ST_DOWN, 'in3'], [76, ST_DOWN], [96, EGUARD]],
    track: [0, 40], trackRate: 2.5,
    events: [{ f: 54, type: 'stomp' }],
  },
};

// troca a pose de guarda das chaves de um golpe (mesmo golpe, outra base)
const rebase = (m, from, to) => { m.keys = m.keys.map(([f, p, e]) => [f, p === from ? to : p, e]); return m; };

// ------------------------------------------------------------------ DUELISTA DO BALDE (duas espadas)
// Rápido, pouco telegráfico, fintas e esquivas. Todo golpe pode ser aparado — e ele quase não aguenta.
// Braço esquerdo espelha o direito: lAz = -rAz, sY = -bY.
export const DGUARD = P(PGUARD, {
  pY: -0.12, pYaw: 0, sp: 16, chY: 0, chP: 6, nk: -18, hRx: 20, kR: 26, hLx: -20, kL: 24, hRz: -8, hLz: 8,
  rAz: -26, rEl: -22, rRe: 0.7, bY: -6, bP: 14, bR: 0,
  lAz: 26, lEl: -26, lRe: 0.68, sY: 10, sP: 22, sR: 0,
});
const DR_WIND = P(DGUARD, { chY: -34, pYaw: -14, rAz: -100, rEl: 14, rRe: 0.86, bY: -145, bP: 12, lAz: 40, lEl: -30 });
const DR_HIT = P(DR_WIND, { chY: 26, pYaw: 10, rAz: 36, rEl: -6, rRe: 0.96, bY: 78, bP: -6, sp: 22, pY: -0.16 });
const DL_WIND = P(DGUARD, { chY: 34, pYaw: 14, lAz: 100, lEl: 14, lRe: 0.86, sY: 145, sP: 12, rAz: -40, rEl: -30 });
const DL_HIT = P(DL_WIND, { chY: -26, pYaw: -10, lAz: -36, lEl: -6, lRe: 0.96, sY: -78, sP: -6, sp: 22, pY: -0.16 });
const DX_WIND = P(DGUARD, { rAz: -30, rEl: 4, rRe: 0.3, bY: -6, bP: 2, bR: 90, lAz: 30, lEl: 4, lRe: 0.3, sY: 6, sP: 2, chP: -6, sp: 4, pY: -0.18, hLx: -30, kL: 40 });
const DX_HIT = P(DX_WIND, { rAz: -10, rRe: 1, bY: 4, lAz: 10, lRe: 1, sY: -4, sp: 24, pY: -0.24, chP: 10 });
const DS_LEAN = P(DGUARD, { pY: -0.22, sp: 24, hRx: 30, kR: 50, hLx: -30, kL: 50 });
const DT_UP = P(DGUARD, { rAz: -60, rEl: 50, rRe: 0.8, bY: -90, bP: 70, lAz: 60, lEl: 50, lRe: 0.8, sY: 90, sP: 70, chP: -12, nk: 8, pY: -0.04 });
const fast = { hitstop: 4, radius: 0.06, parryable: true };
export const DUEL_MOVES = {
  slashR: {
    type: 'attack', frames: 36, stamina: 12, sfx: ['swing', 7], blend: 2, ...fast,
    keys: [[0, DGUARD], [6, DR_WIND, 'out'], [12, DR_HIT, 'in'], [16, P(DR_HIT, { rAz: 60, bY: 115 }), 'out'], [36, DGUARD]],
    active: [8, 14], track: [0, 7], trackRate: 7,
    motion: [[0, 0], [5, 1], [9, 3.6], [14, 0.6], [18, 0]],
    dmg: 50, poise: 18, stDmg: 26,
  },
  slashL: {
    type: 'attack', frames: 36, stamina: 12, sfx: ['swing', 7], blend: 2, ...fast,
    keys: [[0, DGUARD], [6, DL_WIND, 'out'], [12, DL_HIT, 'in'], [16, P(DL_HIT, { lAz: -60, sY: -115 }), 'out'], [36, DGUARD]],
    active2: [8, 14], track: [0, 7], trackRate: 7,
    motion: [[0, 0], [5, 1], [9, 3.6], [14, 0.6], [18, 0]],
    dmg: 50, poise: 18, stDmg: 26,
  },
  cross: { // estocada dupla
    type: 'attack', frames: 50, stamina: 18, sfx: ['swing', 15], blend: 2, ...fast,
    keys: [[0, DGUARD], [10, DX_WIND, 'out'], [14, DX_WIND], [18, DX_HIT, 'in'], [24, DX_HIT], [50, DGUARD]],
    active: [16, 23], active2: [16, 23], track: [0, 13], trackRate: 6,
    motion: [[0, 0], [14, 0], [16, 6], [22, 2], [26, 0]],
    dmg: 72, poise: 26, stDmg: 34,
  },
  lunge: { // investida rápida de longe
    type: 'attack', frames: 54, stamina: 20, sfx: ['swing', 13], blend: 2, ...fast,
    keys: [[0, DGUARD], [10, DX_WIND, 'out'], [16, P(DX_HIT, { lAz: 40, lRe: 0.5, sY: 30 }), 'in'], [28, P(DX_HIT, { lAz: 40, lRe: 0.5, sY: 30 })], [54, DGUARD]],
    active: [13, 24], track: [0, 12], trackRate: 6,
    motion: [[0, 0], [10, 0], [12, 11], [22, 8], [28, 0]],
    dmg: 64, poise: 22, stDmg: 30,
  },
  feint: { // ameaça o corte e salta para trás (pune o parry adiantado)
    type: 'feint', frames: 34, stamina: 8, blend: 2,
    keys: [[0, DGUARD], [7, DR_WIND, 'out'], [13, P(DR_WIND, { rAz: -80, bY: -120 })], [20, DS_LEAN, 'out'], [34, DGUARD]],
    track: [0, 30], trackRate: 6,
    motion: [[0, 0], [12, 0], [14, -6], [24, -2], [28, 0]],
  },
  side: { // passo lateral com invencibilidade curta
    type: 'roll', frames: 28, stamina: 12, sfx: ['roll', 1], blend: 2, useDir: true,
    keys: [[0, DGUARD], [5, DS_LEAN, 'out'], [16, DS_LEAN], [28, DGUARD]],
    iframes: [2, 13], track: [0, 28], trackRate: 8,
    motion: [[0, 7.5], [10, 6.5], [16, 1.5], [20, 0]],
  },
  hop: {
    type: 'roll', frames: 30, stamina: 10, sfx: ['roll', 1], blend: 2,
    keys: [[0, DGUARD], [5, DS_LEAN, 'out'], [15, DS_LEAN], [30, DGUARD]],
    iframes: [2, 11], track: [0, 30], trackRate: 8,
    motion: [[0, -7.5], [8, -6], [14, -1], [18, 0]],
  },
  taunt: { // ao ver o jogador: cruza e raspa as lâminas
    type: 'special', frames: 70,
    keys: [[0, DGUARD], [16, DT_UP, 'out'], [30, P(DT_UP, { rAz: -20, bY: -40, lAz: 20, sY: 40 }), 'in'], [52, P(DT_UP, { rAz: -20, bY: -40, lAz: 20, sY: 40 })], [70, DGUARD]],
    events: [{ f: 28, type: 'clang' }],
  },
};
// rápido, mas com preparação suficiente para quem aprende o ritmo conseguir aparar
slow(DUEL_MOVES.slashR, 1.5); slow(DUEL_MOVES.slashL, 1.5); slow(DUEL_MOVES.cross, 1.25);
slow(DUEL_MOVES.lunge, 1.2); slow(DUEL_MOVES.feint, 1.4);
