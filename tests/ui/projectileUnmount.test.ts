import { afterEach, expect, it, vi } from 'vitest';
import { createRenderer, h, nextTick, ssrContextKey } from 'vue';
import type { createAnimationPlayback } from '../../src/ui/game/animationPlayback';
import { createCardInstance, createMatchState, type MatchEvent } from '../../src/engine/index';
import { animateMechanics } from '../../src/ui/game/animateMechanics';
import AnimationLayer from '../../src/ui/components/AnimationLayer.vue';
import { projectileScene } from './projectileFixture';

vi.mock('../../src/ui/game/store', async () => {
  const { createAnimationPlayback } = await import('../../src/ui/game/animationPlayback');
  const { createMatchState } = await import('../../src/engine/index');
  const playback = createAnimationPlayback(createMatchState(), () => ({ combat: 10, effects: 1, choices: 10, service: 10 }));
  return { testPlayback: playback, retainBoardMotion: playback.retainMotion, startVisualPhase: playback.startVisual,
    arriveAnimationItem: playback.arrive, animationArrived: playback.arrived, animationStep: playback.step, animationPaused: playback.paused, reducedMotion: () => false, skipAnimations: playback.skip };
});
vi.mock('../../src/ui/game/animateStep', () => ({ animateStep: animateMechanics }));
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
it.each((['skip', 'reset', 'unmount'] as const).flatMap(action =>
  ['mage-06', 'priest-02'].map(card => ({ action, card }))))(
  '$action cancels $card WAAPI and queue in every phase', async ({ action, card }) => {
  vi.useFakeTimers();
  const { testPlayback: playback } = await vi.importMock<{ testPlayback: ReturnType<typeof createAnimationPlayback> }>('../../src/ui/game/store');
  for (const elapsed of [100, 1700, 3300]) {
    const state = createMatchState();
    const events: MatchEvent[] = [{ type: 'cardPlayed', player: 0, card: createCardInstance(1, card),
      target: { kind: 'hero', player: 1 } }];
    playback.start(state, state, events);
    const { scene, calls } = projectileScene();
    Object.assign(scene, node());
    const app = renderer.createApp({ ...AnimationLayer,
      render(this: { $: { setupState: { layer: Host | null } } }) {
        return h('div', { ref: element => { this.$.setupState.layer = element as unknown as Host | null; } });
      },
    });
    app.provide(ssrContextKey, {}); app.mount(scene as unknown as Host);
    await nextTick(); await nextTick();
    expect(calls).toHaveLength(7);
    vi.advanceTimersByTime(elapsed);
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
