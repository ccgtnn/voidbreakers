import { readFileSync } from 'node:fs';
import { parse } from '@vue/compiler-sfc';
import { expect, it } from 'vitest';
import { compile, createSSRApp, h, nextTick, ref, ssrContextKey, type VNode } from 'vue';
import { renderToString } from 'vue/server-renderer';
import RopeFuse from '../../src/ui/components/RopeFuse.vue';
import EndTurnButton from '../../src/ui/components/EndTurnButton.vue';
import { visualRenderer, VisualNode } from './presentationHost';

// Vitest loads SFCs in SSR mode; compile their actual templates for the host renderer.
function client(component: object, file: string) {
  const template = parse(readFileSync(`src/ui/components/${file}.vue`, 'utf8')).descriptor.template!.content;
  const render = compile(template, { hoistStatic: false }) as unknown as (context: object, cache: unknown[]) => VNode;
  return { ...component, render(this: { $: { setupState: object }; $props: object; $emit: (...args: unknown[]) => void }) {
    return render({ ...this.$.setupState, ...this.$props, $emit: this.$emit }, []);
  } };
}

it.each(['hidden', 'expired'] as const)('keeps the rope absent during %s', async phase => {
  const html = await renderToString(createSSRApp({ render: () => h(RopeFuse, { phase, fraction: 0 }) }));
  expect(html).not.toContain('role="status"');
});

it('updates the burning end from remaining time, clamps endpoints and exposes settings pause', async () => {
  const fraction = ref(1), paused = ref(false), root = new VisualNode();
  const component = client(RopeFuse, 'RopeFuse');
  const app = visualRenderer.createApp({ render: () => h(component, { phase: 'rope', fraction: fraction.value, paused: paused.value }) });
  app.provide(ssrContextKey, {}); app.mount(root);
  const rope = root.querySelector('.rope-fuse')!;
  expect(rope.props.role).toBe('status');
  expect(rope.props['aria-label']).toBe('Время хода заканчивается');
  for (const [input, expected] of [[1, 1], [.5, .5], [0, 0], [-1, 0], [2, 1]]) {
    fraction.value = input!;
    await nextTick();
    expect(rope.style['--rope-progress']).toBe(expected);
  }
  paused.value = true;
  await nextTick();
  expect(rope.props['data-paused']).toBe(true);
  paused.value = false;
  await nextTick();
  expect(rope.props['data-paused']).toBeUndefined();
  expect(rope.querySelectorAll('.rope-spark')).toHaveLength(3);
  app.unmount();
});

it.each([true, false])('preserves native end-turn availability: %s', async enabled => {
  const html = await renderToString(createSSRApp({ render: () => h(EndTurnButton, { enabled, onlyEnd: true }) }));
  expect(html).toContain('type="button"');
  expect(html).toContain('Конец хода');
  expect(html.includes(' disabled')).toBe(!enabled);
  expect(html.includes('only-end')).toBe(enabled);
});

it('keeps the end event and opponent status', () => {
  let calls = 0;
  const root = new VisualNode();
  const app = visualRenderer.createApp({ render: () => h(client(EndTurnButton, 'EndTurnButton'), { enabled: true, botBusy: true, onEnd: () => calls++ }) });
  app.provide(ssrContextKey, {}); app.mount(root);
  expect(root.querySelector('.bot-turn-label')?.props.role).toBe('status');
  (root.querySelector('.end-turn')!.props.onClick as () => void)();
  expect(calls).toBe(1);
  app.unmount();
});
