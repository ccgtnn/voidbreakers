import { setAllSpeeds } from './speedFixture';
import { afterEach, expect, it, vi } from 'vitest';
import { createRenderer, nextTick, ssrContextKey } from 'vue';
import { goToMenu, newMatch, presentChoice, animationBusy } from '../../src/ui/game/store';
import { playerSettings } from '../../src/ui/game/playerSettings';
import AnimationLayer from '../../src/ui/components/AnimationLayer.vue';

const stop = vi.hoisted(() => vi.fn());
vi.mock('../../src/ui/game/animateStep', () => ({ animateStep: () => stop }));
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
afterEach(() => { goToMenu(); vi.useRealTimers(); stop.mockClear(); setAllSpeeds(.4); });
it.each([.5, .4, 1])('unmount at %s clears queue timers', async speed => {
  vi.useFakeTimers(); setAllSpeeds(speed);
  newMatch('hot-seat'); presentChoice();
  expect(animationBusy.value).toBe(true);
  const app = renderer.createApp({ ...AnimationLayer, render: () => null });
  app.provide(ssrContextKey, {});
  app.mount(node());
  await nextTick(); await nextTick();
  app.unmount();
  expect(animationBusy.value).toBe(false);
  expect(vi.getTimerCount()).toBe(0);
});
