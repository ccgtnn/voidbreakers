import { expect, it } from 'vitest';
import { canvasSize, flightProgress, priestPath, trailParticle, PRIEST_PARTICLES, PRIEST_CORE, PRIEST_RIBBON, PRIEST_TRAIL } from '../../src/ui/game/priestCanvasModel';
const legacy = { coreScale: 1, glowScale: 1, trailCount: 48, particleSize: 1.7, lifetime: .82,
  backwardSpeed: 0, spread: 0, ribbons: 1, ribbonThickness: 1, ribbonLength: 1, bend: 1 };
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
  const sample = (p: number, seed = 41) => Array.from({ length: PRIEST_PARTICLES.trail }, (_, i) => trailParticle(from, to, p, seed, i, legacy));
  const expected = sample(.7);
  for (const fps of [30, 60, 144]) {
    for (let i = 0; i < fps; i++) sample(i / fps);
    expect(sample(.7)).toEqual(expected);
  }
  expect(sample(.7, 42)).not.toEqual(expected);
  expect(sample(1.82).every(p => p.alpha === 0)).toBe(true);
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
  const frame = { preset: legacy, from, to, progress: .5, seed: 42, contact: false, reduced: true };
  drawPriestCanvas(ctx, undefined, frame);
  expect(arcs).toHaveLength(0);
  drawPriestCanvas(ctx, undefined, { ...frame, contact: true, progress: 0 });
  expect(arcs.every(a => a[0] === to.x && a[1] === to.y && a[2]! <= 12)).toBe(true);
  expect(alphas.some(a => a > 0)).toBe(true);
  alphas.length = 0;
  drawPriestCanvas(ctx, undefined, { ...frame, contact: true, progress: 1 });
  expect(alphas.every(a => a === 0)).toBe(true);
});

it('keeps 12/48/18 slots and a long dense trail along the traversed arc', () => {
  expect(PRIEST_PARTICLES).toEqual({ charge: 12, trail: 48, shards: 18 });
  const sample = (p: number) => Array.from({ length: 48 }, (_, i) => trailParticle(from, to, p, 41, i, legacy));
  expect(sample(.18).every(part => part.alpha === 0)).toBe(true);
  const flight = sample(.95).filter(part => part.alpha > 0);
  expect(flight.length).toBeGreaterThanOrEqual(40);
  const head = priestPath(from, to, flightProgress(.95));
  expect(flight.filter(part => Math.hypot(part.x - head.x, part.y - head.y) > 200).length).toBeGreaterThan(20);
  // At flight end every path bin has a live mote, within six pixels of its birth site.
  const end = sample(1);
  end.forEach((part, i) => {
    const at = priestPath(from, to, (i + .5) / 48);
    expect(part.alpha).toBeGreaterThan(0);
    expect(Math.hypot(part.x - at.x, part.y - at.y)).toBeLessThanOrEqual(6);
    expect(sample(1.2)[i]!.alpha).toBeLessThan(part.alpha);
  });
  expect(sample(1 + PRIEST_TRAIL.lifetime).every(part => part.alpha === 0)).toBe(true);
});

it('triples the current flight core and ribbon thickness with unchanged path and strip lengths', async () => {
  const { drawPriestCanvas } = await import('../../src/ui/game/drawPriestCanvas');
  const arcs: number[][] = [], strips: number[][] = [], centers: number[][] = [];
  const ctx = { save() {}, restore() {}, beginPath() {}, fill() {}, rotate() {},
    arc(...args: number[]) { arcs.push(args); }, translate(...args: number[]) { centers.push(args); },
    drawImage(_: unknown, ...args: number[]) { strips.push(args); } } as unknown as CanvasRenderingContext2D;
  const progress = .7, head = flightProgress(progress), point = priestPath(from, to, head);
  drawPriestCanvas(ctx, {} as CanvasImageSource, { preset: legacy, from, to, progress, seed: 41, contact: false, reduced: false });
  expect(arcs.at(-1)?.slice(0, 3)).toEqual([point.x, point.y, PRIEST_CORE.radius]);
  expect(arcs.at(-2)?.[2]).toBeCloseTo(10.8 * 3);
  expect(PRIEST_CORE.radius).toBeCloseTo(4.8 * 3);
  expect(PRIEST_TRAIL.radius).toBe(1.7);
  expect(strips).toHaveLength(12);
  strips.forEach((strip, index) => {
    const i = 12 - index;
    const a = priestPath(from, to, head - i * .017), b = priestPath(from, to, head - (i - 1) * .017);
    expect(centers[index]).toEqual([b.x, b.y]);
    expect(strip[2]).toBeCloseTo(Math.hypot(b.x - a.x, b.y - a.y) + 2);
    expect(strip[1]).toBe(-PRIEST_RIBBON.thickness / 2); expect(strip[3]).toBeCloseTo(19.2 * 3);
  });
});

it('leaves contact sizes and spread unchanged and fades all residual trail before aftermath ends', async () => {
  const { drawPriestCanvas } = await import('../../src/ui/game/drawPriestCanvas');
  const arcs: number[][] = [], lines: number[][] = [], alphas: number[] = [];
  const ctx = { save() {}, restore() {}, beginPath() {}, fill() {}, stroke() {},
    arc(...args: number[]) { arcs.push(args); }, moveTo(...args: number[]) { lines.push(args); }, lineTo() {},
    set globalAlpha(value: number) { alphas.push(value); },
  } as unknown as CanvasRenderingContext2D;
  const frame = { preset: legacy, from, to, progress: 0, seed: 41, contact: true, reduced: false };
  drawPriestCanvas(ctx, undefined, frame);
  expect(arcs.slice(0, 3).map(a => a[2])).toEqual([16, 5, 8]);
  expect(arcs.slice(3)).toHaveLength(48);
  expect(arcs.slice(3).every(a => a[2] === 1.5)).toBe(true);
  expect(lines).toHaveLength(18);
  for (const progress of [.55, .8, 1]) {
    alphas.length = 0;
    drawPriestCanvas(ctx, undefined, { ...frame, progress });
    expect(alphas.every(alpha => alpha === 0)).toBe(true);
  }
  lines.length = 0;
  drawPriestCanvas(ctx, undefined, { ...frame, progress: .275 });
  expect(lines.every(([x, y]) => Math.hypot(x! - to.x, y! - to.y) <= 22.5)).toBe(true);
});
