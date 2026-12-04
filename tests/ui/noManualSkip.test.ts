import { readFileSync } from 'node:fs';
import { parse } from '@vue/compiler-sfc';
import { afterEach, expect, it, vi } from 'vitest';
import { compile, createRenderer, nextTick, ssrContextKey, type VNode } from 'vue';
import { createSSRApp } from 'vue';
import { renderToString } from 'vue/server-renderer';
import BattleScreen from '../../src/ui/components/BattleScreen.vue';
import EffectsSandbox from '../../src/ui/sandbox/EffectsSandbox.vue';
import { useControls } from '../../src/ui/game/controls';
import { animationBusy, animationStep, goToMenu, match, shown } from '../../src/ui/game/store';
import { humanPosition } from './nonblockingFixture';
import { setAllSpeeds } from './speedFixture';

interface Host { props: Record<string, unknown>; text: string; style: { setProperty: () => void } }
const nodes: Host[] = [];
const node = (): Host => { const element = { props: {}, text: '', style: { setProperty() {} } }; nodes.push(element); return element; };
const renderer = createRenderer<Host, Host>({
  createElement: node, createText: node, createComment: node,
  insert: () => {}, remove: () => {}, setText: (n, text) => { n.text = text; },
  setElementText: (n, text) => { n.text = text; }, patchProp: (n, key, _, value) => { n.props[key] = value; },
  parentNode: () => null, nextSibling: () => null,
});
afterEach(() => { goToMenu(); setAllSpeeds(.4); nodes.length = 0; vi.unstubAllGlobals(); vi.useRealTimers(); });
it('the real empty-table click cancels selection while both accepted FIFO packets continue', async () => {
  vi.useFakeTimers(); setAllSpeeds(1);
  vi.stubGlobal('window', { innerWidth: 1600, innerHeight: 900, matchMedia: () => ({ matches: false }),
    addEventListener: () => {}, removeEventListener: () => {} });
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => '1600' }));
  const f = humanPosition(['warrior-08', 'warrior-08', 'mage-06']);
  const template = parse(readFileSync('src/ui/components/BattleScreen.vue', 'utf8')).descriptor.template!.content;
  const render = compile(template) as unknown as (context: object, cache: unknown[]) => VNode;
  const app = renderer.createApp({ ...BattleScreen, render(this: { $: { setupState: Record<string, unknown> }; $props: object }) {
    return render({ ...this.$.setupState, ...this.$props, $slots: {} }, []);
  } });
  let controls: ReturnType<typeof useControls> | undefined;
  for (const name of ['Hero', 'BoardRow', 'HandRow', 'Deck', 'ManaColumn', 'RopeFuse', 'EndTurnButton',
    'AnimationLayer', 'TurnBanner', 'PointerLayer', 'MatchOverlays']) app.component(name, { render: () => null });
  app.component('TurnLog', { setup() { controls = useControls(); return () => null; } });
  app.provide(ssrContextKey, {});
  const vm = app.mount(node()) as unknown as { $: { setupState: { handoff: boolean } } };
  vm.$.setupState.handoff = false; await nextTick();
  expect(f.play(0)).toBe(true); expect(f.play(1)).toBe(true);
  controls!.input({ kind: 'card', instanceId: f.cards[2]!.instanceId });
  expect(controls!.selection.value.kind).toBe('card');
  const first = animationStep.value, final = match.value;
  const table = nodes.find(n => n.props.class === 'battle-table')!;
  const scene = nodes.find(n => n.props.class === 'battle-scene')!;
  expect(scene.props.onClickCapture).toBeUndefined();
  expect(nodes.some(n => /Пропуст/i.test(n.text))).toBe(false);
  (table.props.onClick as () => void)();
  expect(controls!.selection.value).toEqual({ kind: 'idle' });
  expect(animationStep.value).toBe(first); expect(animationBusy.value).toBe(true);
  expect(match.value).toBe(final); expect(shown.value).not.toBe(final);
  vi.advanceTimersByTime(250);
  expect(animationBusy.value).toBe(true); expect(animationStep.value).not.toBe(first);
  vi.advanceTimersByTime(250);
  expect(animationBusy.value).toBe(false); expect(shown.value).toBe(final);
  app.unmount(); expect(vi.getTimerCount()).toBe(0);
});
it('effects.html exposes playback/reset controls but no manual skip button', async () => {
  const html = await renderToString(createSSRApp(EffectsSandbox));
  expect(html).toContain('Воспроизвести'); expect(html).toContain('Сбросить');
  expect(html).not.toMatch(/Пропуст/i);
});
