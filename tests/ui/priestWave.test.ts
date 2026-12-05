import { createSSRApp, h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import MechanicEffects from '../../src/ui/components/MechanicEffects.vue';
import { createSandboxSession } from '../../src/ui/sandbox/session';
import { afterEach, expect, it, vi } from 'vitest';
import { dispatch } from '../../src/engine/index';
import { catalog } from '../../src/ui/game/catalog';
import { buildAnimationQueue } from '../../src/ui/game/animationQueue';
import { createAnimationPlayback } from '../../src/ui/game/animationPlayback';
import { waveTargets, dischargeProgress } from '../../src/ui/game/priestWaveModel';
import { priestWave } from '../../src/ui/sandbox/scenes/priestWave';
import { setup } from '../../src/ui/sandbox/scenes/setup';
import { scenes } from '../../src/ui/sandbox/scenes';
afterEach(() => vi.useRealTimers());
it('selects actual shield, damage and healing contacts, and keeps deaths after the wave', () => {
  const { state, actions } = priestWave.create(), result = dispatch(state, actions[0]!, catalog);
  const steps = buildAnimationQueue(result.events), wave = steps.find(s => s.kind === 'wave')!;
  expect(waveTargets(wave)).toHaveLength(6);
  expect(wave.items.filter(i => i.kind === 'shieldPop')).toHaveLength(1);
  expect(wave.items.filter(i => i.kind === 'impact')).toHaveLength(5);
  expect(steps.findIndex(s => s.kind === 'death')).toBeGreaterThan(steps.indexOf(wave));
  expect(result.state.players[1].board.some(m => m.cardId === 'neutral-09')).toBe(true);
  expect(scenes).toContain(priestWave);
  expect(waveTargets(wave).filter(t => t.healing)).toHaveLength(3);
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
it('maps approved phases to the existing playback contact', () => {
  expect(dischargeProgress(.18)).toBe(.24);
  expect(dischargeProgress(.6)).toBe(.58);
  expect(dischargeProgress(.599)).toBeLessThan(.58);
  expect(dischargeProgress(1)).toBe(1);
});

it('sandbox wave replaces only its DOM front and reset/close remove the Canvas', async () => {
  vi.useFakeTimers();
  const session = createSandboxSession(priestWave); session.play();
  const app = createSSRApp({ render: () => h(MechanicEffects) });
  const preview = await renderToString(app);
  expect(preview.match(/<canvas/g)).toHaveLength(1);
  expect(preview).toContain('data-phase="wave"');
  expect(preview).not.toContain('wave-front');
  const ordinary = await renderToString(createSSRApp({ render: () => h(MechanicEffects) }));
  expect(ordinary.match(/<canvas/g)).toHaveLength(1); expect(ordinary).not.toContain('wave-front');
  session.reset(); expect(await renderToString(app)).not.toContain('<canvas');
  session.play(); session.close();
  expect(await renderToString(app)).not.toContain('<canvas'); expect(vi.getTimerCount()).toBe(0);
});
