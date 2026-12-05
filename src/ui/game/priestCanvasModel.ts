import { DEFAULT_PROJECTILE_PRESET, type ProjectilePreset } from './priestProjectilePreset';
export interface Point { x: number; y: number }
export const PRIEST_PARTICLES = { charge: 12, trail: 48, shards: 18 } as const;
/** Independent preview sizes in logical scene pixels; impact is intentionally separate. */
export const PRIEST_CORE = { radius: 4.8 * 3, glowRadius: 10.8 * 3 } as const;
export const PRIEST_RIBBON = { thickness: 19.2 * 3, strips: 12, spacing: .017 } as const;
export const PRIEST_TRAIL = { lifetime: .82, radius: 1.7, residualRadius: 1.5, drift: 6, alpha: .65 } as const;
export const PRIEST_DPR = 2;
export const PRIEST_BUFFER = 2048;
const clamp = (p: number) => Math.max(0, Math.min(1, p));
export function visualRandom(seed: number, index: number, preset: Readonly<ProjectilePreset> = DEFAULT_PROJECTILE_PRESET) {
  let x = (seed ^ Math.imul(index + 1, 0x9e3779b9)) >>> 0;
  x = Math.imul(x ^ x >>> 16, 0x21f0aaad);
  x = Math.imul(x ^ x >>> 15, 0x735a2d97);
  return ((x ^ x >>> 15) >>> 0) / 4294967296;
}
export function priestPath(from: Point, to: Point, t: number, bendScale = 1): Point {
  t = clamp(t);
  const dx = to.x - from.x, dy = to.y - from.y;
  const distance = Math.hypot(dx, dy) || 1;
  const bend = Math.min(130, distance * .22) * bendScale;
  const control = { x: (from.x + to.x) / 2 - dy / distance * bend,
    y: (from.y + to.y) / 2 + dx / distance * bend };
  return { x: (1 - t) ** 2 * from.x + 2 * (1 - t) * t * control.x + t * t * to.x,
    y: (1 - t) ** 2 * from.y + 2 * (1 - t) * t * control.y + t * t * to.y };
}
export function flightProgress(progress: number) { return clamp((progress - .18) / .82) ** 1.65; }
export function trailParticle(from: Point, to: Point, progress: number, seed: number, index: number, preset: Readonly<ProjectilePreset> = DEFAULT_PROJECTILE_PRESET) {
  // Equal path bins, inverse of flightProgress for birth time: no bunching at the head.
  const path = (index + .5) / Math.max(1, preset.trailCount);
  const birth = .18 + path ** (1 / 1.65) * .82;
  const age = (progress - birth) / preset.lifetime;
  const point = priestPath(from, to, path, preset.bend);
  const angle = visualRandom(seed, index) * Math.PI * 2;
  // Analytic tangent at birth; extra velocity never follows the moving head.
  const dx = to.x - from.x, dy = to.y - from.y, distance = Math.hypot(dx, dy) || 1;
  const bend = Math.min(130, distance * .22) * preset.bend;
  const vx = dx + (1 - 2 * path) * (-dy / distance * bend * 2);
  const vy = dy + (1 - 2 * path) * (dx / distance * bend * 2);
  const length = Math.hypot(vx, vy) || 1;
  const backwards = Math.max(0, progress - birth) * preset.backwardSpeed;
  const sideways = (visualRandom(seed, index + 256) - .5) * 2 * age * preset.spread;
  return { x: point.x + Math.cos(angle) * age * PRIEST_TRAIL.drift - vx / length * backwards - vy / length * sideways,
    y: point.y + Math.sin(angle) * age * PRIEST_TRAIL.drift - vy / length * backwards + vx / length * sideways,
    alpha: age < 0 || age > 1 ? 0 : (1 - age) * PRIEST_TRAIL.alpha };
}
export function canvasSize(width: number, height: number, dpr: number) {
  const ratio = Math.min(PRIEST_DPR, Math.max(1, dpr), PRIEST_BUFFER / Math.max(width, height, 1));
  return { width: Math.max(1, Math.floor(width * ratio)), height: Math.max(1, Math.floor(height * ratio)) };
}
