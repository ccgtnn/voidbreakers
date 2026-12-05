import { afterEach, expect, it, vi } from 'vitest';
import { createRenderer, h, nextTick, ssrContextKey } from 'vue';
import AnimationLayer from '../../src/ui/components/AnimationLayer.vue';
import type { createAnimationPlayback } from '../../src/ui/game/animationPlayback';
import { timedAnimation } from './waapiFixture';
const gate = vi.hoisted(() => ({ prepare: vi.fn<() => Promise<void> | undefined>(), stop: vi.fn() }));
vi.mock('../../src/ui/game/animatePriestCanvas', () => ({ preparePriestCanvas: gate.prepare }));
vi.mock('../../src/ui/game/animateStep', () => ({ animateStep: (_: unknown, step: { duration: number }, __: unknown, animations: Animation[]) => {
  const clock = timedAnimation(step.duration);
  animations.push(clock as unknown as Animation);
  return () => { gate.stop(); clock.cancel(); };
} }));
vi.mock('../../src/ui/game/store', async () => {
  const { createAnimationPlayback } = await import('../../src/ui/game/animationPlayback');
  const { createMatchState } = await import('../../src/engine/index');
  const p = createAnimationPlayback(createMatchState());
  return { testPlayback: p, animationStep: p.step, animationPaused: p.paused, reducedMotion: () => false,
    startVisualPhase: p.startVisual, retainBoardMotion: p.retainMotion, skipAnimations: p.skip };
});
vi.mock('../../src/ui/components/MechanicEffects.vue', () => ({ default: { render: () => null } }));
vi.mock('../../src/ui/components/CastEffects.vue', () => ({ default: { render: () => null } }));
vi.mock('../../src/ui/components/StructureEffects.vue', () => ({ default: { render: () => null } }));
interface Host { parentElement?: Host; style: { setProperty: () => void } }
const node = (): Host => ({ style: { setProperty: () => {} } });
const renderer = createRenderer<Host, Host>({
  createElement: node, createText: node, createComment: node,
  insert: (child, parent) => { child.parentElement = parent; }, remove: () => {},
  setText: () => {}, setElementText: () => {}, patchProp: () => {},
  parentNode: child => child.parentElement ?? null, nextSibling: () => null,
});
afterEach(() => { gate.prepare.mockReset(); gate.stop.mockReset(); vi.useRealTimers(); });
async function fixture(kind: 'projectile' | 'wave' = 'projectile') {
  vi.useFakeTimers();
  const { testPlayback: p } = await vi.importMock<{ testPlayback: ReturnType<typeof createAnimationPlayback> }>('../../src/ui/game/store');
  p.startSteps(p.shown.value, p.shown.value, [{ kind, items: [], duration: 350 }]);
  const app = renderer.createApp({ ...AnimationLayer,
    render(this: { $: { setupState: { layer: Host | null } } }) {
      return h('div', { ref: element => { this.$.setupState.layer = element as unknown as Host | null; } });
    } });
  app.provide(ssrContextKey, {}); app.mount(node());
  await nextTick(); await nextTick();
  return { p, app };
}
it('decode holds the existing phase lease, then starts a full duration, including pause', async () => {
  let resolve!: () => void;
  gate.prepare.mockReturnValue(new Promise<void>(done => { resolve = done; }));
  const { p, app } = await fixture();
  vi.advanceTimersByTime(2000);
  expect(p.busy.value).toBe(true); expect(gate.stop).not.toHaveBeenCalled();
  p.pause(); resolve(); await nextTick(); await nextTick();
  vi.advanceTimersByTime(2000); expect(p.busy.value).toBe(true);
  p.resume(); vi.advanceTimersByTime(874); expect(p.busy.value).toBe(true);
  vi.advanceTimersByTime(1); await nextTick();
  expect(p.busy.value).toBe(false); expect(gate.stop).toHaveBeenCalledOnce();
  app.unmount(); expect(vi.getTimerCount()).toBe(0);
});
it.each(['reset', 'skip', 'unmount'])('%s during decode ignores a late resolution', async operation => {
  let resolve!: () => void;
  gate.prepare.mockReturnValue(new Promise<void>(done => { resolve = done; }));
  const { p, app } = await fixture();
  if (operation === 'reset') p.reset(p.shown.value);
  else if (operation === 'skip') p.skip();
  else app.unmount();
  resolve(); await nextTick(); await nextTick();
  expect(gate.stop).not.toHaveBeenCalled(); expect(p.busy.value).toBe(false);
  expect(vi.getTimerCount()).toBe(0);
  if (operation !== 'unmount') app.unmount();
});

it.each(['reset', 'skip', 'unmount'].flatMap(operation =>
  (['projectile', 'wave'] as const).map(kind => ({ operation, kind }))))('$operation during active paused $kind cancels the phase clock', async ({ operation, kind }) => {
  const { p, app } = await fixture(kind);
  vi.advanceTimersByTime(100); p.pause();
  if (operation === 'reset') p.reset(p.shown.value);
  else if (operation === 'skip') p.skip();
  else app.unmount();
  await nextTick(); await nextTick();
  expect(gate.stop).toHaveBeenCalledOnce(); expect(p.busy.value).toBe(false);
  expect(vi.getTimerCount()).toBe(0);
  if (operation !== 'unmount') app.unmount();
});
