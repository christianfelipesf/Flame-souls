// Representação de pose: objeto plano de números (graus, exceto pY e alcances).
// Braços são resolvidos por IK: a mão é posicionada em coordenadas esféricas a partir do
// ombro (azimute/elevação/alcance) e a arma/escudo recebem uma direção própria.
// Interpolar ângulos gera arcos naturais de golpe — e a hitbox segue exatamente a lâmina.
import { EASE, lerp } from './util.js';

export const POSE_KEYS = [
  'pY', 'pYaw', 'pP', 'roll', 'lift',
  'sp', 'chY', 'chP', 'chR', 'nk',
  'hRx', 'hRz', 'kR', 'hLx', 'hLz', 'kL',
  // braço direito (arma): azimute, elevação, alcance(0..1), direção da lâmina (yaw, pitch, roll)
  'rAz', 'rEl', 'rRe', 'bY', 'bP', 'bR',
  // braço esquerdo (escudo): idem, direção da face do escudo
  'lAz', 'lEl', 'lRe', 'sY', 'sP', 'sR',
];

export function makePose(src) {
  const p = {};
  for (const k of POSE_KEYS) p[k] = src && src[k] !== undefined ? src[k] : 0;
  return p;
}
export const P = (base, ov) => Object.assign(makePose(base), ov);
export function copyPose(dst, src) { for (const k of POSE_KEYS) dst[k] = src[k]; return dst; }
export function lerpPose(dst, a, b, t) {
  for (const k of POSE_KEYS) dst[k] = lerp(a[k], b[k], t);
  return dst;
}

// keys: [[frame, pose, ease?], ...] — ease aplica-se ao segmento que TERMINA nessa chave.
export function sampleKeys(keys, f, dst) {
  if (f <= keys[0][0]) return copyPose(dst, keys[0][1]);
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (f <= b[0]) {
      const t = (f - a[0]) / Math.max(1e-6, b[0] - a[0]);
      return lerpPose(dst, a[1], b[1], (EASE[b[2] || 'io'])(t));
    }
  }
  return copyPose(dst, keys[keys.length - 1][1]);
}
