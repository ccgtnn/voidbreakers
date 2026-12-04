import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createSSRApp, h, shallowRef } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { validateCard } from '../../src/effects/index';
import { getHeroHealth } from '../../src/engine/index';
import { buildAnimationQueue } from '../../src/ui/game/animationQueue';
import { createAnimationPlayback } from '../../src/ui/game/animationPlayback';
import { animateCast } from '../../src/ui/game/animateCast';
import { heroPresentation } from '../../src/ui/game/mechanicView';
import { impactDisplay } from '../../src/ui/game/animationView';
import { characterNumbers } from '../../src/ui/game/feedback';
import CastEffects from '../../src/ui/components/CastEffects.vue';
import { armorScene, armorSpell, armorWave } from './waveArmorFixture';

vi.mock('../../src/ui/game/catalog', async () => ({ catalog: (await import('./waveArmorFixture')).armorCatalog }));
vi.mock('../../src/ui/game/store', async () => {
  const { createAnimationPlayback } = await import('../../src/ui/game/animationPlayback');
  const { createMatchState } = await import('../../src/engine/index');
  const speeds = { combat: 1, effects: 10, choices: 10, service: 10 };
  const playback = createAnimationPlayback(createMatchState(), () => speeds);
  return { testPlayback: playback, retainBoardMotion: playback.retainMotion, startVisualPhase: playback.startVisual,
    arriveAnimationItem: playback.arrive, animationArrived: playback.arrived, animationAfter: playback.after, testSpeeds: speeds, match: shallowRef(), shown: playback.shown,
    animationStep: playback.step, animationItems: playback.visibleItems, shownViewer: shallowRef(0),
    animationCompleted: playback.completed, animationCompletedSteps: playback.completedSteps };
});
beforeEach(() => vi.useFakeTimers());
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
it.each([1, 2, 4])('dispatch area damage with %i armor remains a single wave', armor => {
  expect(validateCard(armorSpell)).toEqual([]);
  const { before, state, events } = armorWave(armor), source = JSON.stringify(events);
  expect(events.find(e => e.type === 'heroDamaged')).toMatchObject({ amount: 2,
    armorAbsorbed: Math.min(armor, 2), healthDamage: Math.max(0, 2 - armor) });
  const queue = buildAnimationQueue(events, false, { before, after: state });
  expect(queue.map(s => [s.kind, s.duration])).toEqual([['wave', 500]]);
  expect(queue[0]!.items[0]).toMatchObject({ kind: 'wave', players: [1] });
  expect(queue[0]!.items.filter(i => i.kind === 'armorHit')).toHaveLength(1);
  expect(queue[0]!.items.filter(i => i.kind === 'impact')).toHaveLength(armor === 1 ? 3 : 2);
  expect(state.players[1].board.map(m => m.damage)).toEqual([2, 2]);
  expect(JSON.stringify(events)).toBe(source);
});
const cases = [1, 2, 4].flatMap(armor => [false, true].flatMap(reduced =>
  [{ effects: 10, combat: 1 }, { effects: 1, combat: 10 }].map(speeds => ({ armor, reduced, ...speeds }))));
it.each(cases)('armor=$armor effects=$effects combat=$combat reduced=$reduced shares contact', async ({ armor, reduced, effects, combat }) => {
  const store = await vi.importMock<{ testPlayback: ReturnType<typeof createAnimationPlayback>;
    testSpeeds: { combat: number; effects: number }; match: { value: unknown } }>('../../src/ui/game/store');
  const { before, state, events } = armorWave(armor), playback = store.testPlayback;
  store.testSpeeds.effects = effects; store.testSpeeds.combat = combat; store.match.value = state;
  playback.start(before, state, events, reduced);
  store.testSpeeds.effects = effects === 1 ? 10 : 1; // Active queue keeps the snapshot.
  const step = playback.step.value!, { scene, calls } = armorScene(step);
  const stop = animateCast(scene, step, reduced), duration = (reduced ? 1000 : 5000) / effects;
  expect(step).toMatchObject({ kind: 'wave', speed: effects / 10, duration });
  const shownArmor = () => heroPresentation(before.players[1], 1, state.players[1], playback.completed.value, playback.visibleItems.value).armor;
  const numbers = () => characterNumbers(playback.visibleItems.value.filter(i => i.kind === 'impact').map(i => i.event), { kind: 'hero', player: 1 });
  const markup = () => renderToString(createSSRApp({ render: () => h(CastEffects) }));
  expect(shownArmor()).toBe(armor); expect(impactDisplay({ kind: 'hero', player: 1 })).toBeUndefined();
  expect(await markup()).not.toContain('armor-splat');
  vi.advanceTimersByTime(duration * .6 - 1); expect(shownArmor()).toBe(armor); expect(numbers()).toEqual([]);
  vi.advanceTimersByTime(1);
  expect(shownArmor()).toBe(Math.max(0, armor - 2));
  expect(numbers().map(n => n.text)).toEqual(armor === 1 ? ['−1'] : []);
  if (armor === 1) expect(impactDisplay({ kind: 'hero', player: 1 })?.health).toBe(getHeroHealth(before.players[1].hero) - 1);
  else expect(impactDisplay({ kind: 'hero', player: 1 })).toBeUndefined();
  const html = await markup(); expect(html).toContain(`−${Math.min(armor, 2)}`);
  expect(html).toContain('impact-wave');
  expect(html).not.toContain('armor-shard');
  expect(calls).toHaveLength(1);
  expect(calls[0]).toMatchObject({ name: 'effect', duration: duration * .4, delay: duration * .6 });
  expect(calls[0]!.frames[0]!.opacity).toBe(0);
  if (reduced) expect(calls.every(c => c.frames.every(f => !('transform' in f)))).toBe(true);
  for (const minion of before.players[1].board) {
    expect(characterNumbers(playback.visibleItems.value.filter(i => i.kind === 'impact').map(i => i.event), { kind: 'minion', player: 1, instanceId: minion.instanceId })[0]?.text).toBe('−2');
  }
  vi.advanceTimersByTime(duration * .4); expect(playback.busy.value).toBe(false);
  expect(playback.shown.value).toBe(state);
  stop(); expect(vi.getTimerCount()).toBe(0);
});
it('standalone armorHit retains its combat interval, original armor and recoil', () => {
  const { before, state, events } = armorWave(1);
  const damage = events.filter(e => e.type === 'heroDamaged');
  const queue = buildAnimationQueue(damage, false, { before, after: state });
  expect(queue.map(s => [s.kind, s.duration])).toEqual([['armorHit', 300], ['impact', 500]]);
  const step = { ...queue[0]!, speed: .1, duration: 3000 }, { scene, calls } = armorScene(step);
  const stop = animateCast(scene, step, false);
  expect(heroPresentation(before.players[1], 1, state.players[1], [], step.items).armor).toBe(1);
  expect(heroPresentation(before.players[1], 1, state.players[1], step.items, []).armor).toBe(0);
  expect(calls).toHaveLength(8);
  expect(calls.every(c => c.duration === 3000 && c.delay === 0)).toBe(true);
  expect(calls[0]!.name).toBe('badge'); expect(calls[0]!.frames.some(f => 'transform' in f)).toBe(true);
  stop(); expect(vi.getTimerCount()).toBe(0);
});
