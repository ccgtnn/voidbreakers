import { afterEach, expect, it, vi } from 'vitest';
import { createRenderer, h, nextTick, ssrContextKey } from 'vue';
import type { createAnimationPlayback } from '../../src/ui/game/animationPlayback';
import { animateCast } from '../../src/ui/game/animateCast';
import AnimationLayer from '../../src/ui/components/AnimationLayer.vue';
import { armorWave, armorScene } from './waveArmorFixture';

vi.mock('../../src/ui/game/catalog', async () => ({ catalog: (await import('./waveArmorFixture')).armorCatalog }));
vi.mock('../../src/ui/game/store', async () => {
  const { createAnimationPlayback } = await import('../../src/ui/game/animationPlayback');
  const { createMatchState } = await import('../../src/engine/index');
  const reduced = { value: false };
  const playback = createAnimationPlayback(createMatchState(), () => ({ combat: 10, effects: 1, choices: 10, service: 10 }));
  return { testPlayback: playback, retainBoardMotion: playback.retainMotion, startVisualPhase: playback.startVisual,
    arriveAnimationItem: playback.arrive, animationArrived: playback.arrived, testReduced: reduced, animationStep: playback.step, animationPaused: playback.paused, reducedMotion: () => reduced.value, skipAnimations: playback.skip, shownViewer: { value: 0 }, heroes: [{ powerCardId: 'power-warrior' }, { powerCardId: 'power-mage' }] };
});
vi.mock('../../src/ui/game/animateStep', () => ({ animateStep: animateCast }));
vi.mock('../../src/ui/components/MechanicEffects.vue', () => ({ default: { render: () => null } }));
vi.mock('../../src/ui/components/CastEffects.vue', () => ({ default: { render: () => null } }));
vi.mock('../../src/ui/components/StructureEffects.vue', () => ({ default: { render: () => null } }));
interface Host { parentElement?: Host; style: { setProperty: () => void } }
const node = (): Host => ({ style: { setProperty: () => {} } });
const renderer = createRenderer<Host, Host>({
  createElement: node, createText: node, createComment: node,
  insert: (child, parent) => { child.parentElement = parent; },
  remove: () => {}, setText: () => {}, setElementText: () => {}, patchProp: () => {},
  parentNode: child => child.parentElement ?? null, nextSibling: () => null,
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
it.each((['skip', 'reset', 'unmount'] as const).flatMap(action => [false, true].map(reduced => ({ action, reduced }))))(
  '$action / reduced=$reduced cancels mass-wave armor WAAPI and queue in every phase', async ({ action, reduced }) => {
  vi.useFakeTimers();
  const { testPlayback: playback, testReduced } = await vi.importMock<{ testPlayback: ReturnType<typeof createAnimationPlayback>; testReduced: { value: boolean } }>('../../src/ui/game/store');
  testReduced.value = reduced;
  for (const fraction of [.1, .4, .8]) {
    const { before, state, events } = armorWave(1);
    playback.start(before, state, events, reduced);
    const { scene, calls } = armorScene(playback.step.value!);
    Object.assign(scene, node());
    const app = renderer.createApp({ ...AnimationLayer,
      render(this: { $: { setupState: { layer: Host | null } } }) {
        return h('div', { ref: element => { this.$.setupState.layer = element as unknown as Host | null; } });
      },
    });
    app.provide(ssrContextKey, {}); app.mount(scene as unknown as Host);
    await nextTick(); await nextTick();
    expect(calls).toHaveLength(1);
    vi.advanceTimersByTime(playback.step.value!.duration * fraction);
    if (action === 'unmount') app.unmount();
    else {
      if (action === 'skip') playback.skip(); else playback.reset(state);
      await nextTick(); await nextTick();
      app.unmount();
    }
    expect(calls.every(c => c.cancel.mock.calls.length >= 1)).toBe(true);
    expect(playback.busy.value).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  }
});
