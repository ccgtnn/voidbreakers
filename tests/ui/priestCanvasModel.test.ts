import { expect, it } from 'vitest';
import { canvasSize, flightProgress, priestPath, trailParticle, PRIEST_PARTICLES } from '../../src/ui/game/priestCanvasModel';
const from = { x: 900, y: 900 }, to = { x: 1250, y: 180 };
it('curves between exact endpoints and accelerates after preparation', () => {
  expect(priestPath(from, to, 0)).toEqual(from);
  expect(priestPath(from, to, 1)).toEqual(to);
  const middle = priestPath(from, to, .5);
  expect(Math.abs(middle.x - (from.x + to.x) / 2)).toBeGreaterThan(20);
  expect(flightProgress(.18)).toBe(0);
  expect(flightProgress(1)).toBe(1);
  expect(flightProgress(.9) - flightProgress(.8)).toBeGreaterThan(flightProgress(.4) - flightProgress(.3));
});
it('particles are bounded, seeded, fade and have identical state regardless of sampled frames', () => {
  const sample = (p: number, seed = 41) => Array.from({ length: PRIEST_PARTICLES.trail }, (_, i) => trailParticle(from, to, p, seed, i));
  const expected = sample(.7);
  for (const fps of [30, 60, 144]) {
    for (let i = 0; i < fps; i++) sample(i / fps);
    expect(sample(.7)).toEqual(expected);
  }
  expect(sample(.7, 42)).not.toEqual(expected);
  expect(sample(1.3).every(p => p.alpha === 0)).toBe(true);
  expect(expected.every(p => p.alpha >= 0 && p.alpha <= .65)).toBe(true);
});
it.each([[1920, 1080], [840, 360], [4000, 2000]])('caps buffer and DPR at %s×%s', (width, height) => {
  const buffer = canvasSize(width, height, 4);
  expect(Math.max(buffer.width, buffer.height)).toBeLessThanOrEqual(2048);
  expect(buffer.width / width).toBeLessThanOrEqual(2);
  expect(buffer.width / buffer.height).toBeCloseTo(width / height, 2);
});

it('reduced motion paints only a local target impulse at consequences, then fades completely', async () => {
  const { drawPriestCanvas } = await import('../../src/ui/game/drawPriestCanvas');
  const arcs: number[][] = [], alphas: number[] = [];
  const ctx = { save() {}, restore() {}, beginPath() {}, fill() {},
    arc(...args: number[]) { arcs.push(args); },
    set globalAlpha(alpha: number) { alphas.push(alpha); } } as unknown as CanvasRenderingContext2D;
  const frame = { from, to, progress: .5, seed: 42, contact: false, reduced: true };
  drawPriestCanvas(ctx, undefined, frame);
  expect(arcs).toHaveLength(0);
  drawPriestCanvas(ctx, undefined, { ...frame, contact: true, progress: 0 });
  expect(arcs.every(a => a[0] === to.x && a[1] === to.y && a[2]! <= 12)).toBe(true);
  expect(alphas.some(a => a > 0)).toBe(true);
  alphas.length = 0;
  drawPriestCanvas(ctx, undefined, { ...frame, contact: true, progress: 1 });
  expect(alphas.every(a => a === 0)).toBe(true);
});

it('keeps the 12/48/18 budget and emits throughout flight, fading the final particles within impact', () => {
  expect(PRIEST_PARTICLES).toEqual({ charge: 12, trail: 48, shards: 18 });
  const bin = .82 / 48;
  for (let i = 0; i < 48; i++) {
    const start = .18 + i * bin, end = start + bin;
    const sample = (p: number) => trailParticle(from, to, p, 41, i).alpha;
    expect(sample(start)).toBe(0);
    expect(sample(end)).toBeGreaterThan(0);
    expect(sample(end + .12)).toBeLessThan(sample(end));
    expect(sample(end + .24)).toBe(0);
  }
  const sample = (p: number) => Array.from({ length: 48 }, (_, i) => trailParticle(from, to, p, 41, i));
  expect(sample(.18).every(part => part.alpha === 0)).toBe(true);
  expect(sample(.99).some(part => part.alpha > 0)).toBe(true);
  expect(sample(1).some(part => part.alpha > 0)).toBe(true);
  expect(sample(1.24).every(part => part.alpha === 0)).toBe(true);
});

it('enlarges the flight core and ribbon thickness by 20% with unchanged path and strip lengths', async () => {
  const { drawPriestCanvas } = await import('../../src/ui/game/drawPriestCanvas');
  const arcs: number[][] = [], strips: number[][] = [], centers: number[][] = [];
  const ctx = { save() {}, restore() {}, beginPath() {}, fill() {}, rotate() {},
    arc(...args: number[]) { arcs.push(args); }, translate(...args: number[]) { centers.push(args); },
    drawImage(_: unknown, ...args: number[]) { strips.push(args); } } as unknown as CanvasRenderingContext2D;
  const progress = .7, head = flightProgress(progress), point = priestPath(from, to, head);
  drawPriestCanvas(ctx, {} as CanvasImageSource, { from, to, progress, seed: 41, contact: false, reduced: false });
  expect(arcs.at(-1)?.slice(0, 3)).toEqual([point.x, point.y, 4 * 1.2]);
  expect(arcs.at(-2)?.[2]).toBeCloseTo(9 * 1.2);
  expect(strips).toHaveLength(12);
  strips.forEach((strip, index) => {
    const i = 12 - index;
    const a = priestPath(from, to, head - i * .017), b = priestPath(from, to, head - (i - 1) * .017);
    expect(centers[index]).toEqual([b.x, b.y]);
    expect(strip[2]).toBeCloseTo(Math.hypot(b.x - a.x, b.y - a.y) + 2);
    expect(strip[1]).toBe(-8 * 1.2); expect(strip[3]).toBe(16 * 1.2);
  });
});
