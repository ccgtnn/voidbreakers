import { afterEach, expect, it, vi } from 'vitest';
import { createRenderer, h, nextTick, ssrContextKey } from 'vue';
import AnimationLayer from '../../src/ui/components/AnimationLayer.vue';
import type { createSandboxSession } from '../../src/ui/sandbox/session';
import type { createProjectileTuning } from '../../src/ui/sandbox/projectileTuning';
import { scenes } from '../../src/ui/sandbox/scenes';
import EffectsSandbox from '../../src/ui/sandbox/EffectsSandbox.vue';
import { animationBusy, animationStep, match, mode } from '../../src/ui/game/store';

const motions = vi.hoisted(() => ({ cancel: [] as ReturnType<typeof vi.fn>[] }));
vi.mock('../../src/ui/game/animateStep', () => ({ animateStep: () => {
  const timer = setTimeout(() => {}, 100_000);
  const cancel = vi.fn(() => clearTimeout(timer)); motions.cancel.push(cancel);
  return cancel;
} }));
vi.mock('../../src/ui/components/MechanicEffects.vue', () => ({ default: { render: () => null } }));
vi.mock('../../src/ui/components/CastEffects.vue', () => ({ default: { render: () => null } }));
vi.mock('../../src/ui/components/StructureEffects.vue', () => ({ default: { render: () => null } }));

type Host = { parentElement?: Host; children: Host[]; text: string; props: Record<string, unknown>;
  style: { setProperty: () => void } };
function mount(sceneId: string) {
  const nodes: Host[] = [];
  function node(): Host {
    const element = { children: [], text: '', props: {}, style: { setProperty() {} } };
    nodes.push(element); return element;
  }
  const renderer = createRenderer<Host, Host>({
    createElement: node, createText: node, createComment: node,
    insert: (child, parent) => { child.parentElement = parent; parent.children.push(child); },
    remove() {}, setText: (node, text) => { node.text = text; },
    setElementText: (node, text) => { node.text = text; },
    patchProp: (node, key, _, value) => { node.props[key] = value; },
    parentNode: child => child.parentElement ?? null, nextSibling: () => null,
  });
  let controls: { session: ReturnType<typeof createSandboxSession>; menu: () => void; tuning: ReturnType<typeof createProjectileTuning>; priestPreview: boolean; showTuning: boolean; selected: number; select: () => void };
  // Vitest compiles SFCs for SSR; supply a host render while keeping real setup/lifecycle.
  const layer = { ...AnimationLayer, render(this: { $: { setupState: { layer: Host | null } } }) {
    return h('div', { ref: element => { this.$.setupState.layer = element as unknown as Host | null; } });
  } };
  const app = renderer.createApp({ ...EffectsSandbox,
    render(this: { $: { setupState: typeof controls } }) {
      controls = this.$.setupState;
      return h('main', [h(layer)]);
    },
  });
  app.provide(ssrContextKey, {}); app.mount(node());
  controls!.selected = scenes.findIndex(scene => scene.id === sceneId); controls!.select();
  function click(text: string) {
    const operations: Record<string, () => void> = { 'Воспроизвести': controls.session.play,
      'Повторить': controls.session.repeat, 'Сбросить': controls.session.reset,
      'internal skip': controls.session.skip, 'В меню': controls.menu };
    operations[text]!();
  }
  return { app, click, controls: controls! };
}
afterEach(() => { motions.cancel.length = 0; vi.useRealTimers(); });

it.each(['Повторить', 'Сбросить', 'internal skip', 'В меню', 'unmount'].flatMap(action =>
  ['projectile', 'priest-projectile'].map(sceneId => ({ action, sceneId }))))(
  '$action cancels $sceneId effects and all timers without a browser', async ({ action, sceneId }) => {
    vi.useFakeTimers();
    const { app, click } = mount(sceneId);
    expect(vi.getTimerCount()).toBe(0);
    click('Воспроизвести'); await nextTick(); await nextTick();
    expect(animationBusy.value).toBe(true); expect(motions.cancel.length).toBeGreaterThan(0);
    const previous = [...motions.cancel];
    if (action === 'unmount') app.unmount(); else click(action);
    await nextTick(); await nextTick();
    expect(previous.every(cancel => cancel.mock.calls.length > 0)).toBe(true);
    if (action === 'Повторить') {
      expect(animationStep.value?.kind).toBe('projectile');
      click('Сбросить'); await nextTick(); await nextTick();
    }
    if (action !== 'unmount') app.unmount();
    expect(animationBusy.value).toBe(false); expect(vi.getTimerCount()).toBe(0);
    expect(mode.value).toBeNull(); expect(match.value.turn).toBe(0);
  },
);

it('shows tuning only for the priest preview and snapshots each actual play/repeat, across consequences', async () => {
  vi.useFakeTimers();
  const { app, click, controls } = mount('priest-projectile');
  expect(controls.priestPreview).toBe(true);
  controls.tuning.update({ ...controls.tuning.draft.value, trailCount: 144 });
  click('Воспроизвести'); await nextTick();
  expect(controls.tuning.active.value.trailCount).toBe(144);
  controls.tuning.update({ ...controls.tuning.draft.value, trailCount: 256 });
  controls.showTuning = false; await nextTick();
  expect(controls.tuning.draft.value.trailCount).toBe(256);
  expect(controls.tuning.active.value.trailCount).toBe(144);
  controls.showTuning = true; await nextTick();
  expect(controls.tuning.draft.value.trailCount).toBe(256);
  click('Повторить'); await nextTick();
  expect(controls.tuning.active.value.trailCount).toBe(256);
  controls.selected = scenes.findIndex(scene => scene.id === 'priest-wave'); controls.select();
  expect(controls.priestPreview).toBe(false);
  controls.selected = 0; controls.select(); expect(controls.priestPreview).toBe(false);
  app.unmount(); expect(vi.getTimerCount()).toBe(0);
});
