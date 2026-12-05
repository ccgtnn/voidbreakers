import { computed, createSSRApp, h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import MechanicEffects from '../../src/ui/components/MechanicEffects.vue';
import { createSandboxSession } from '../../src/ui/sandbox/session';
import { projectileAppearanceKey } from '../../src/ui/game/projectileAppearance';
import { afterEach, expect, it, vi } from 'vitest';
import { dispatch } from '../../src/engine/index';
import { catalog } from '../../src/ui/game/catalog';
import { buildAnimationQueue } from '../../src/ui/game/animationQueue';
import { createAnimationPlayback } from '../../src/ui/game/animationPlayback';
import { drawPriestWave, type PriestWaveFrame } from '../../src/ui/game/drawPriestWave';
import { waveTargets, PRIEST_WAVE } from '../../src/ui/game/priestWaveModel';
import { priestWave } from '../../src/ui/sandbox/scenes/priestWave';
import { setup } from '../../src/ui/sandbox/scenes/setup';
import { scenes } from '../../src/ui/sandbox/scenes';
afterEach(() => vi.useRealTimers());
function drawing() {
  const arcs: number[][] = [], alphas: number[] = [], curves: number[][] = [];
  const ctx = { save() {}, restore() {}, beginPath() {}, fill() {}, stroke() {}, moveTo() {},
    arc(...args: number[]) { arcs.push(args); }, quadraticCurveTo(...args: number[]) { curves.push(args); },
    set globalAlpha(value: number) { alphas.push(value); } } as unknown as CanvasRenderingContext2D;
  return { ctx, arcs, alphas, curves };
}
function frame(count = 14): PriestWaveFrame {
  return { targets: Array.from({ length: count }, (_, i) => ({ x: 300 + i % 7 * 150, y: i < 7 ? 300 : 700, player: i < 7 ? 1 : 0 })),
    progress: .7, reduced: false, seed: 42, middle: 500 };
}
it('selects actual shield, damage and healing contacts, and keeps deaths after the wave', () => {
  const { state, actions } = priestWave.create(), result = dispatch(state, actions[0]!, catalog);
  const steps = buildAnimationQueue(result.events), wave = steps.find(s => s.kind === 'wave')!;
  expect(waveTargets(wave)).toHaveLength(6);
  expect(wave.items.filter(i => i.kind === 'shieldPop')).toHaveLength(1);
  expect(wave.items.filter(i => i.kind === 'impact')).toHaveLength(5);
  expect(steps.findIndex(s => s.kind === 'death')).toBeGreaterThan(steps.indexOf(wave));
  expect(result.state.players[1].board.some(m => m.cardId === 'neutral-09')).toBe(true);
  expect(scenes.filter(s => s.projectileAppearance === 'priest-wave-preview')).toEqual([priestWave]);
});
it.each(Array.from({ length: 10 }, (_, i) => i + 1).flatMap(effects => [false, true].map(reduced => ({ effects, reduced }))))(
  'reveals all consequences at the same contact with FIFO and pause, $effects/$reduced', ({ effects, reduced }) => {
    vi.useFakeTimers();
    const { state, actions } = priestWave.create(), result = dispatch(state, actions[0]!, catalog);
    const p = createAnimationPlayback(state, () => ({ effects, combat: 10, choices: 10, service: 10 }));
    p.start(state, result.state, result.events, reduced);
    while (p.step.value?.kind !== 'wave') vi.advanceTimersByTime(p.step.value!.duration);
    const step = p.step.value!, duration = step.duration;
    p.enqueue(state, result.state, result.events, reduced);
    vi.advanceTimersByTime(duration * .6 - 1);
    expect(p.visibleItems.value.map(i => i.kind)).toEqual(['wave']);
    p.pause(); vi.advanceTimersByTime(9000);
    expect(p.visibleItems.value.map(i => i.kind)).toEqual(['wave']);
    p.resume(); vi.advanceTimersByTime(1);
    expect(p.visibleItems.value).toEqual(step.items);
    vi.advanceTimersByTime(duration * .4);
    expect(p.step.value?.kind).toBe('death');
    vi.runAllTimers(); expect(p.busy.value).toBe(false);
    p.reset(state); expect(vi.getTimerCount()).toBe(0);
  });
it.each([false, true])('uses real priest rules on one/both sides, maximum 14 contacts: %s', both => {
  const { state, summon, spell, api } = setup();
  for (let i = 0; i < 7; i++) {
    summon(1);
    if (both) { const target = summon(0); api.damage({ kind: 'hero', player: 1 }, target, 3); }
  }
  const result = dispatch(state, spell('priest-11'), catalog);
  const wave = buildAnimationQueue(result.events).find(s => s.kind === 'wave')!;
  expect(waveTargets(wave)).toHaveLength(both ? 14 : 7);
  expect(new Set(waveTargets(wave).map(t => t.player)).size).toBe(both ? 2 : 1);
});
it('draws simultaneous local white contacts and caps particles globally at 56', () => {
  const f = frame(), before = drawing();
  drawPriestWave(before.ctx, { ...f, progress: .599 });
  expect(before.arcs).toHaveLength(0); expect(before.curves).toHaveLength(12);
  const at = drawing(); drawPriestWave(at.ctx, { ...f, progress: .6 });
  expect(at.arcs.filter(a => a[2] === 4).map(a => a.slice(0, 2))).toEqual(f.targets.map(t => [t.x, t.y]));
  for (const count of [3, 7, 14]) {
    const d = drawing(); drawPriestWave(d.ctx, frame(count));
    expect(d.arcs.filter(a => a[2] === 1.7)).toHaveLength(PRIEST_WAVE.particles);
  }
});
it('is seed/FPS deterministic and reduced motion has stationary pulses without travel or particles', () => {
  const f = frame();
  const sample = (value = f) => { const d = drawing(); drawPriestWave(d.ctx, value); return d; };
  const expected = sample().arcs;
  for (const fps of [30, 60, 144]) {
    for (let i = 0; i < fps; i++) sample({ ...f, progress: i / fps });
    expect(sample().arcs).toEqual(expected);
  }
  expect(sample({ ...f, seed: 43 }).arcs).not.toEqual(expected);
  expect(sample({ ...f, reduced: true, progress: .59 }).arcs).toHaveLength(0);
  const reduced = sample({ ...f, reduced: true });
  expect(reduced.curves).toHaveLength(0); expect(reduced.arcs).toHaveLength(14 * 3);
  expect(reduced.arcs.every(a => f.targets.some(t => t.x === a[0] && t.y === a[1]))).toBe(true);
  expect(sample({ ...f, progress: 1 }).alphas.every(a => a === 0)).toBe(true);
});

it('sandbox wave replaces only its DOM front and reset/close remove the Canvas', async () => {
  vi.useFakeTimers();
  const session = createSandboxSession(priestWave); session.play();
  const app = createSSRApp({ render: () => h(MechanicEffects) });
  app.provide(projectileAppearanceKey, computed(() => 'priest-wave-preview' as const));
  const preview = await renderToString(app);
  expect(preview.match(/<canvas/g)).toHaveLength(1);
  expect(preview).toContain('data-phase="wave"');
  expect(preview).not.toContain('wave-front');
  const ordinary = await renderToString(createSSRApp({ render: () => h(MechanicEffects) }));
  expect(ordinary).not.toContain('<canvas'); expect(ordinary).toContain('wave-front');
  session.reset(); expect(await renderToString(app)).not.toContain('<canvas');
  session.play(); session.close();
  expect(await renderToString(app)).not.toContain('<canvas'); expect(vi.getTimerCount()).toBe(0);
});
