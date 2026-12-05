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
