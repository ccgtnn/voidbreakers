import { afterEach, expect, it, vi } from 'vitest';
import { createRenderer, h, nextTick, ssrContextKey } from 'vue';
import { createCardInstance, createMatchState, type MatchEvent } from '../../src/engine/index';
import { createAnimationPlayback } from '../../src/ui/game/animationPlayback';
import { animateCast } from '../../src/ui/game/animateCast';
import AnimationLayer from '../../src/ui/components/AnimationLayer.vue';

vi.mock('../../src/ui/game/store', async () => {
  const { createAnimationPlayback } = await import('../../src/ui/game/animationPlayback');
  const { createMatchState } = await import('../../src/engine/index');
  const playback = createAnimationPlayback(createMatchState(), () => ({ combat: 10, effects: 4, choices: 10, service: 10 }));
  return { testPlayback: playback, retainBoardMotion: playback.retainMotion, startVisualPhase: playback.startVisual,
    arriveAnimationItem: playback.arrive, animationArrived: playback.arrived, animationStep: playback.step, animationPaused: playback.paused, reducedMotion: () => false, skipAnimations: playback.skip };
});
vi.mock('../../src/ui/game/animateStep', () => ({ animateStep: animateCast }));
vi.mock('../../src/ui/components/MechanicEffects.vue', () => ({ default: { render: () => null } }));
vi.mock('../../src/ui/components/CastEffects.vue', () => ({ default: { render: () => null } }));
vi.mock('../../src/ui/components/StructureEffects.vue', () => ({ default: { render: () => null } }));

const cancel = vi.fn();
interface Host { parentElement?: Host; style: { setProperty: () => void } }
const node = (): Host => ({ style: { setProperty: () => {} } });
const renderer = createRenderer<Host, Host>({
  createElement: node, createText: node, createComment: node,
  insert: (child, parent) => { child.parentElement = parent; },
  remove: () => {}, setText: () => {}, setElementText: () => {}, patchProp: () => {},
  parentNode: child => child.parentElement ?? null, nextSibling: () => null,
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); cancel.mockClear(); });
it.each([100, 900, 1600])('unmount at %i ms cancels the bot reveal WAAPI and queue', async elapsed => {
  vi.useFakeTimers();
  const { testPlayback: playback } = await vi.importMock<{ testPlayback: ReturnType<typeof createAnimationPlayback> }>('../../src/ui/game/store');
  const state = createMatchState();
  const event: MatchEvent = { type: 'cardPlayed', player: 0, card: createCardInstance(1, 'mage-06') };
  playback.start(state, state, [event], false, { bot: 0, viewer: 1 });
  const effect = { style: {}, animate: () => ({ cancel }) };
  const scene = Object.assign(node(), {
    clientWidth: 1920, clientHeight: 1080,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1920, height: 1080 }),
    querySelector: (selector: string) => selector === '[data-cast="0"]' ? effect : {
      getBoundingClientRect: () => ({ left: 830, top: 135, width: 140, height: 160 }),
    },
  });
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => '10' }));
  // Node-mode SFCs have ssrRender only; supply just the real template's layer ref.
  const app = renderer.createApp({ ...AnimationLayer,
    render(this: { $: { setupState: { layer: Host | null } } }) {
      return h('div', { ref: element => { this.$.setupState.layer = element as unknown as Host | null; } });
    },
  });
  app.provide(ssrContextKey, {}); app.mount(scene);
  await nextTick(); await nextTick();
  expect(playback.step.value?.duration).toBe(1800);
  vi.advanceTimersByTime(elapsed);
  app.unmount();
  expect(cancel).toHaveBeenCalledOnce();
  expect(playback.busy.value).toBe(false);
  expect(vi.getTimerCount()).toBe(0);
});
