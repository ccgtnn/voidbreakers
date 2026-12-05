import { afterEach, expect, it, vi } from 'vitest';
import { type ComputedRef, createRenderer, h, inject, nextTick, ssrContextKey } from 'vue';
import { dispatch, getMinionHealth } from '../../src/engine/index';
import { catalog } from '../../src/ui/game/catalog';
import { createAnimationPlayback } from '../../src/ui/game/animationPlayback';
import { buildAnimationQueue } from '../../src/ui/game/animationQueue';
import { waveTargets } from '../../src/ui/game/priestWaveModel';
import { animationStep, goToMenu } from '../../src/ui/game/store';
import { priestHealing } from '../../src/ui/sandbox/scenes/priestHealing';
import { scenes } from '../../src/ui/sandbox/scenes';
import EffectsSandbox from '../../src/ui/sandbox/EffectsSandbox.vue';
import { DEFAULT_HEALING_PRESET as defaults, healingPresetKey, type HealingPreset } from '../../src/ui/discharge/healingPreset';
afterEach(() => { goToMenu(); vi.useRealTimers(); vi.unstubAllGlobals(); });
it('dispatches priest-11 against only one wounded creature, with no attack strands or invented heals', () => {
  expect(scenes).toContain(priestHealing);
  const { state, actions } = priestHealing.create(), result = dispatch(state, actions[0]!, catalog);
  expect(result.error).toBeUndefined();
  const step = buildAnimationQueue(result.events).find(s => s.kind === 'wave')!;
  expect(waveTargets(step)).toEqual([{ key: `minion-0-${state.players[0].board[0]!.instanceId}`, player: 0, healing: true }]);
  expect(result.events.filter(e => e.type === 'healed')).toMatchObject([{ amount: 2 }]);
  expect(getMinionHealth(result.state.players[0].board[0]!)).toBe(5);
  state.players[0].board[0]!.damage = 0;
  const full = dispatch(state, actions[0]!, catalog);
  expect(waveTargets(buildAnimationQueue(full.events).find(s => s.kind === 'wave') ?? { kind: 'wave', items: [], duration: 500 })).toEqual([]);
  state.players[0].stats.healingToDamage = { base: 1, modifiers: [] };
  const converted = dispatch(state, actions[0]!, catalog);
  expect(converted.events.some(e => e.type === 'healed')).toBe(false);
  expect(waveTargets(buildAnimationQueue(converted.events).find(s => s.kind === 'wave')!).every(t => !t.healing)).toBe(true);
});
it.each(Array.from({ length: 10 }, (_, i) => i + 1).flatMap(effects => [false, true].map(reduced => ({ effects, reduced }))))(
  'preserves real health contact, duration, reset at speed $effects/10 reduced=$reduced', ({ effects, reduced }) => {
  vi.useFakeTimers();
  const { state, actions } = priestHealing.create(), result = dispatch(state, actions[0]!, catalog);
  const p = createAnimationPlayback(state, () => ({ effects, combat: 10, choices: 10, service: 10 }));
  p.start(state, result.state, result.events, reduced);
  // Cast presentation precedes the actual wave.
  while (p.step.value && p.step.value.kind !== 'wave') vi.advanceTimersByTime(p.step.value.duration);
  const wave = p.step.value!;
  expect(wave.kind).toBe('wave');
  expect(wave.duration).toBeCloseTo(5000 / effects * (reduced ? .2 : 1));
  vi.advanceTimersByTime(wave.duration * .6 - 1);
  expect(p.visibleItems.value.some(i => i.kind === 'impact')).toBe(false);
  vi.advanceTimersByTime(1);
  expect(p.visibleItems.value.some(i => i.kind === 'impact' && i.event.type === 'healed')).toBe(true);
  p.reset(state); vi.runAllTimers();
  expect(p.step.value).toBeUndefined(); expect(getMinionHealth(p.shown.value.players[0].board[0]!)).toBe(3);
});
it('sandbox injects one run snapshot only in healing scene; repeat snapshots edits and unmount stops playback', async () => {
  vi.useFakeTimers();
  type Host = { parent?: Host };
  const renderer = createRenderer<Host, Host>({ createElement: () => ({}), createText: () => ({}), createComment: () => ({}),
    insert: (child, parent) => { child.parent = parent; }, remove() {}, setText() {}, setElementText() {}, patchProp() {},
    parentNode: node => node.parent ?? null, nextSibling: () => null });
  let controls!: { selected: number; select(): void; healing: { update(p: HealingPreset): void }; session: { play(): void; repeat(): void }; hasTuning: boolean };
  let provided!: ComputedRef<Readonly<HealingPreset>>;
  const child = { setup() { provided = inject(healingPresetKey)!; return () => h('div'); } };
  const app = renderer.createApp({ ...EffectsSandbox, render(this: { $: { setupState: typeof controls } }) {
    controls = this.$.setupState; return h(child);
  } });
  app.provide(ssrContextKey, {}); app.mount({});
  expect(provided.value).toEqual(defaults);
  controls.selected = scenes.indexOf(priestHealing); controls.select(); await nextTick();
  expect(controls.hasTuning).toBe(true);
  controls.healing.update({ ...defaults, count: 128 }); controls.session.play(); await nextTick();
  expect(provided.value.count).toBe(128);
  controls.healing.update({ ...defaults, count: 0 }); await nextTick(); expect(provided.value.count).toBe(128);
  controls.session.repeat(); await nextTick(); expect(provided.value.count).toBe(0);
  controls.selected = scenes.findIndex(s => s.id === 'priest-wave'); controls.select(); await nextTick();
  expect(provided.value).toEqual(defaults); expect(controls.hasTuning).toBe(false);
  app.unmount(); vi.runAllTimers(); expect(animationStep.value).toBeUndefined(); expect(vi.getTimerCount()).toBe(0);
});
