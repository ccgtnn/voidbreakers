export interface Point { x: number; y: number }
export const PRIEST_PARTICLES = { charge: 12, trail: 48, shards: 18 } as const;
export const PRIEST_DPR = 2;
export const PRIEST_BUFFER = 2048;
const clamp = (p: number) => Math.max(0, Math.min(1, p));
export function visualRandom(seed: number, index: number) {
  let x = (seed ^ Math.imul(index + 1, 0x9e3779b9)) >>> 0;
  x = Math.imul(x ^ x >>> 16, 0x21f0aaad);
  x = Math.imul(x ^ x >>> 15, 0x735a2d97);
  return ((x ^ x >>> 15) >>> 0) / 4294967296;
}
export function priestPath(from: Point, to: Point, t: number): Point {
  t = clamp(t);
  const dx = to.x - from.x, dy = to.y - from.y;
  const distance = Math.hypot(dx, dy) || 1;
  const bend = Math.min(130, distance * .22);
  const control = { x: (from.x + to.x) / 2 - dy / distance * bend,
    y: (from.y + to.y) / 2 + dx / distance * bend };
  return { x: (1 - t) ** 2 * from.x + 2 * (1 - t) * t * control.x + t * t * to.x,
    y: (1 - t) ** 2 * from.y + 2 * (1 - t) * t * control.y + t * t * to.y };
}
export function flightProgress(progress: number) { return clamp((progress - .18) / .82) ** 1.65; }
export function trailParticle(from: Point, to: Point, progress: number, seed: number, index: number) {
  // One birth per equal time bin across the entire flight; the last fade continues into impact.
  const birth = .18 + (index + .5) / PRIEST_PARTICLES.trail * .82;
  const age = (progress - birth) / .24;
  const point = priestPath(from, to, flightProgress(birth));
  const angle = visualRandom(seed, index) * Math.PI * 2;
  return { x: point.x + Math.cos(angle) * age * 18,
    y: point.y + Math.sin(angle) * age * 18, alpha: age < 0 || age > 1 ? 0 : (1 - age) * .65 };
}
export function canvasSize(width: number, height: number, dpr: number) {
  const ratio = Math.min(PRIEST_DPR, Math.max(1, dpr), PRIEST_BUFFER / Math.max(width, height, 1));
  return { width: Math.max(1, Math.floor(width * ratio)), height: Math.max(1, Math.floor(height * ratio)) };
}
