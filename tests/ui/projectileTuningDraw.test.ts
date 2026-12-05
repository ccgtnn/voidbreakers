import { expect, it } from 'vitest';
import { drawPriestCanvas, type PriestFrame } from '../../src/ui/game/drawPriestCanvas';
import { DEFAULT_PROJECTILE_PRESET as defaults, normalizeProjectilePreset, PROJECTILE_CONTROLS, PROJECTILE_PARAMETERS } from '../../src/ui/game/priestProjectilePreset';
import { trailParticle } from '../../src/ui/game/priestCanvasModel';
const from = { x: 100, y: 500 }, to = { x: 1500, y: 200 };
function paint(frame: Partial<PriestFrame> = {}) {
  const arcs: number[][] = [], strips: number[][] = [], alphas: number[] = [], lines: number[][] = [];
  const ctx = { save() {}, restore() {}, beginPath() {}, fill() {}, stroke() {}, rotate() {}, translate() {}, lineTo() {},
    arc(...v: number[]) { arcs.push(v); }, drawImage(_: unknown, ...v: number[]) { strips.push(v); },
    moveTo(...v: number[]) { lines.push(v); }, set globalAlpha(value: number) { alphas.push(value); },
  } as unknown as CanvasRenderingContext2D;
  drawPriestCanvas(ctx, {} as CanvasImageSource, { from, to, progress: .9, seed: 42, contact: false, reduced: false, ...frame });
  return { arcs, strips, alphas, lines };
}
it('explicit defaults preserve the original preset and each scale is independent of contact', () => {
  expect(paint({ preset: defaults })).toEqual(paint());
  const changed = paint({ preset: { ...defaults, coreScale: .5, glowScale: 2, ribbonThickness: .5, ribbons: 1 } });
  expect(changed.arcs.at(-1)![2]).toBeCloseTo(14.4 * .5);
  expect(changed.arcs.at(-2)![2]).toBeCloseTo(32.4 * 2);
  expect(changed.strips[0]![3]).toBeCloseTo(57.6 * .5);
  const impact = paint({ contact: true, preset: { ...defaults, coreScale: 3, glowScale: 3, ribbons: 5, bend: -2 } });
  const original = paint({ contact: true });
  expect(impact.arcs.slice(0, 3)).toEqual(original.arcs.slice(0, 3));
  expect(impact.lines).toEqual(original.lines);
});
it('limits hostile counts and keeps multiple fibers separated and translucent', () => {
  const result = paint({ preset: { ...defaults, trailCount: 1e9, ribbons: 1e9 } });
  expect(result.arcs).toHaveLength(256 + 2);
  expect(result.strips).toHaveLength(5 * 12);
  expect(new Set(result.strips.filter((_, i) => i % 12 === 0).map(s => s[1])).size).toBe(5);
  expect(result.strips.every(s => s[3]! < 57.6)).toBe(true);
  expect(result.alphas.every(a => a >= 0 && a <= 1)).toBe(true);
});
it('moves backwards along birth tangent with seeded lateral spread and no frame history', () => {
  const a = { x: 0, y: 0 }, b = { x: 1000, y: 0 }, base = { ...defaults, bend: 0 };
  const preset = { ...base, backwardSpeed: 150, spread: 60 };
  const old = trailParticle(a, b, .8, 42, 10, base), next = trailParticle(a, b, .8, 42, 10, preset);
  expect(next.x).toBeLessThan(old.x); expect(next.y).not.toBe(old.y);
  const expected = paint({ preset });
  for (const fps of [30, 60, 144]) {
    for (let i = 0; i < fps; i++) trailParticle(a, b, i / fps, 42, 10, preset);
    expect(paint({ preset })).toEqual(expected);
  }
  expect(paint({ preset, seed: 43 })).not.toEqual(expected);
});
it('all allowed extremes fade before aftermath ends, reduced motion remains local and particle-free', () => {
  for (const limit of ['min', 'max'] as const) {
    const preset = normalizeProjectilePreset(Object.fromEntries(PROJECTILE_PARAMETERS.map(key => [key, PROJECTILE_CONTROLS[key][limit]])));
    for (const progress of [.55, .8, 1]) expect(paint({ preset, contact: true, progress }).alphas.every(a => a === 0)).toBe(true);
    expect(paint({ preset, reduced: true }).arcs).toHaveLength(0);
    const reduced = paint({ preset, reduced: true, contact: true, progress: 0 });
    expect(reduced.arcs).toHaveLength(2); expect(reduced.strips).toHaveLength(0);
    expect(reduced.arcs.every(a => a[0] === to.x && a[1] === to.y)).toBe(true);
  }
});
