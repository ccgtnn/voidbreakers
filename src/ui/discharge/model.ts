export interface Point { x: number; y: number }
export interface Curve { a: Point; b: Point; c: Point; d: Point }
/** Approved study coordinates/timing and shared particle allocation, independent of target count. */
export const DISCHARGE = {
  duration: 1800, launch: .24, contact: .58, dissolve: .84,
  particles: 96, chargeParticles: 20, contactParticles: 60, healingParticles: 32, maxTargets: 14,
  seed: 42, dpr: 2, buffer: 2048, segments: 24,
  white: '#ffffff', mint: '#bafff4', halo: '#56e8d7',
  layers: [{ width: 15, alpha: .045 }, { width: 7, alpha: .16 }, { width: 2.8, alpha: .85 }, { width: .95, alpha: 1 }],
} as const;
export const clamp = (x: number) => Math.max(0, Math.min(1, x));
export function random(index: number) {
  let x = (DISCHARGE.seed ^ Math.imul(index + 1, 0x9e3779b9)) >>> 0;
  x = Math.imul(x ^ x >>> 16, 0x21f0aaad);
  return ((x ^ x >>> 15) >>> 0) / 4294967296;
}
export function bufferSize(width: number, height: number, dpr: number) {
  const ratio = Math.min(DISCHARGE.dpr, Math.max(1, dpr), DISCHARGE.buffer / Math.max(width, height, 1));
  return { width: Math.max(1, Math.floor(width * ratio)), height: Math.max(1, Math.floor(height * ratio)) };
}
export function curve(from: Point, to: Point, index: number, time: number): Curve {
  const dx = to.x - from.x, dy = to.y - from.y, length = Math.hypot(dx, dy) || 1;
  const nx = -dy / length, ny = dx / length;
  const bend = (random(index) - .5) * 170 + Math.sin(time * 4 + random(index + 50) * 6) * 22;
  return { a: from, d: to,
    b: { x: from.x + dx * .28 + nx * bend, y: from.y + dy * .28 + ny * bend },
    c: { x: from.x + dx * .72 - nx * bend * .8, y: from.y + dy * .72 - ny * bend * .8 } };
}
export function point(c: Curve, t: number): Point {
  const u = 1 - t;
  return { x: u ** 3 * c.a.x + 3 * u * u * t * c.b.x + 3 * u * t * t * c.c.x + t ** 3 * c.d.x,
    y: u ** 3 * c.a.y + 3 * u * u * t * c.b.y + 3 * u * t * t * c.c.y + t ** 3 * c.d.y };
}
export function tangent(c: Curve, t: number): Point {
  const u = 1 - t;
  return { x: 3 * u * u * (c.b.x - c.a.x) + 6 * u * t * (c.c.x - c.b.x) + 3 * t * t * (c.d.x - c.c.x),
    y: 3 * u * u * (c.b.y - c.a.y) + 6 * u * t * (c.c.y - c.b.y) + 3 * t * t * (c.d.y - c.c.y) };
}
export function reveal(progress: number) {
  return clamp((progress - DISCHARGE.launch) / (DISCHARGE.contact - DISCHARGE.launch)) ** 2.3;
}
