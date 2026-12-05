import { expect, it } from 'vitest';
import { drawHealing } from '../../src/ui/discharge/healing';
import { DEFAULT_HEALING_PRESET as defaults } from '../../src/ui/discharge/healingPreset';
function paint(progress: number, count = 1, reduced = false, preset = defaults) {
  const motes: number[][] = [], alpha: number[] = [], offsets: number[] = [], widths: number[] = [];
  const ctx = { save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, stroke() {}, setLineDash() {}, fillRect() {},
    set globalAlpha(v: number) { alpha.push(v); }, set lineWidth(v: number) { widths.push(v); },
    set lineDashOffset(v: number) { offsets.push(v); },
    createRadialGradient(...args: number[]) { motes.push(args); return { addColorStop() {} }; },
  } as unknown as CanvasRenderingContext2D;
  drawHealing(ctx, Array.from({ length: count }, () => ({ x: 500, y: 400 })), progress, reduced, preset);
  return { motes, alpha, offsets, widths };
}
it('keeps exact legacy/default output and analytic trajectories independent of sampled frames', () => {
  const legacy = paint(.7);
  expect(legacy.motes).toHaveLength(32); expect(legacy.widths).toEqual([2]);
  expect(legacy.motes.every(([x, y, , , , r]) => x! >= 464 && x! <= 536 && y! >= 344 && y! <= 444 && r! >= 3 && r! <= 5)).toBe(true);
  for (const fps of [30, 60, 144]) {
    for (let i = 0; i < fps; i++) paint(i / fps);
    expect(paint(.7)).toEqual(legacy);
  }
});
it.each([1, 7, 14])('caps the entire healing at 128 motes for %s targets and fades to nothing', targets => {
  const max = { ...defaults, count: 128 };
  expect(paint(.7, targets, false, max).motes).toHaveLength(128);
  for (const progress of [.5, 1, 1.2]) expect(paint(progress, targets, false, max).alpha).toEqual([]);
  expect(paint(.7, targets, true, max).motes).toHaveLength(0);
  expect(paint(.99999, targets, false, max).alpha.every(a => a >= 0 && a < .0001)).toBe(true);
});
it('applies all controls independently while reduced motion has a stationary contour', () => {
  const custom = { ...defaults, size: 2, riseSpeed: 0, height: 0, width: 0,
    brightness: 0, contourBrightness: 0, contourWidth: 4, contourSpeed: 0 };
  const frame = paint(.7, 1, false, custom);
  expect(frame.alpha.every(a => a === 0)).toBe(true);
  expect(frame.motes.every(([x, y, , , , r]) => x === 500 && y === 444 && r! >= 6 && r! <= 10)).toBe(true);
  expect(frame.widths).toEqual([4]); expect(Math.abs(frame.offsets[0]!)).toBe(0);
  expect(paint(.7, 1, true).offsets).toEqual([0]);
  expect(paint(.7, 0).motes).toEqual([]);
  expect(paint(.7, 14, false, { ...defaults, count: 10000 }).motes).toHaveLength(128);
});
