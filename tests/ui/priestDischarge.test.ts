import { afterEach, expect, it, vi } from 'vitest';
import { bufferSize, curve, point, reveal, DISCHARGE as S } from '../../src/ui/game/discharge/model';
import { drawDischarge } from '../../src/ui/game/discharge/draw';
const origin = { x: 900, y: 540 }, target = { x: 470, y: 395 };
function paint(progress: number, count = 14, reduced = false, healing = 0) {
  const gradients: number[][] = [], curves: number[][] = [];
  const ctx = { save() {}, restore() {}, fillRect() {}, beginPath() {}, moveTo() {}, stroke() {}, setLineDash() {}, lineTo() {}, closePath() {},
    bezierCurveTo(...args: number[]) { curves.push(args); },
    createRadialGradient(...args: number[]) { gradients.push(args); return { addColorStop() {} }; },
  } as unknown as CanvasRenderingContext2D;
  drawDischarge(ctx, { origin, healing: Array.from({ length: healing }, () => target), targets: Array.from({ length: count }, (_, i) => ({ x: 300 + i % 7 * 170, y: i < 7 ? 395 : 630 })), progress, reduced });
  return { gradients, curves };
}
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
it('preserves exact endpoints with curved, coherent deterministic motion and common accelerated arrival', () => {
  const c = curve(origin, target, 3, .4);
  expect(point(c, 0)).toEqual(origin); expect(point(c, 1)).toEqual(target);
  expect(point(c, .5).x).not.toBe((origin.x + target.x) / 2);
  const next = curve(origin, target, 3, .401);
  expect(Math.hypot(next.b.x - c.b.x, next.b.y - c.b.y)).toBeLessThan(1);
  expect(reveal(S.launch)).toBe(0); expect(reveal(S.contact)).toBe(1);
  expect(reveal(.55) - reveal(.5)).toBeGreaterThan(reveal(.35) - reveal(.3));
  const expected = paint(.43);
  for (const fps of [30, 60, 144]) {
    for (let i = 0; i < fps; i++) curve(origin, target, 3, i / fps);
    expect(paint(.43)).toEqual(expected);
  }
});
it.each([3, 7, 14])('paints smooth branching threads, simultaneous contacts and bounded sparks at %s targets', count => {
  expect(paint(.2, count).curves).toHaveLength(0);
  expect(paint(.5, count).curves.length).toBeGreaterThan(count * S.segments * S.layers.length);
  expect(paint(S.contact - .001, count).gradients.filter(g => g[5] === 48)).toHaveLength(0);
  expect(paint(S.contact, count).gradients.filter(g => g[5] === 48)).toHaveLength(count);
  const contact = paint(.7, count);
  expect(contact.gradients.filter(g => g[5] === 3.5)).toHaveLength(S.contactParticles);
  expect(contact.gradients.filter(g => g[5] === 5)).toHaveLength(S.particles - S.chargeParticles - S.contactParticles);
  expect(paint(1, count)).toEqual({ curves: [], gradients: [] });
  expect(paint(.5, count, true)).toEqual({ curves: [], gradients: [] });
  expect(paint(.7, count, true).curves).toHaveLength(0);
});
it.each([[1920, 1080], [2520, 1080], [840, 360], [10000, 5000]])('bounds backing buffer at %s×%s', (width, height) => {
  const size = bufferSize(width, height, 4);
  expect(Math.max(size.width, size.height)).toBeLessThanOrEqual(2048);
  expect(size.width / width).toBeLessThanOrEqual(2);
  expect(size.width / size.height).toBeCloseTo(width / height, 2);
});

it('healing uses a separate upward stream within the shared 96 particle budget', () => {
  const mixed = paint(.7, 7, false, 7);
  expect(mixed.gradients.filter(g => g[5] === 3.5)).toHaveLength(S.contactParticles - S.healingParticles);
  // 2 origin glows + 2 local glows/attack target + exactly 96 allocated motes.
  expect(mixed.gradients.length).toBeLessThanOrEqual(2 + 7 * 2 + S.particles);
  const healing = paint(.7, 0, false, 7);
  expect(healing.curves).toHaveLength(0);
  expect(healing.gradients).toHaveLength(S.healingParticles);
  expect(paint(.5, 0, false, 7).gradients).toHaveLength(0);
  expect(paint(.7, 0, true, 7).gradients).toHaveLength(0);
});
