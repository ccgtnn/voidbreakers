import { afterEach, expect, it, vi } from 'vitest';
import { createRenderer, createSSRApp, h, nextTick, ssrContextKey } from 'vue';
import { renderToString } from 'vue/server-renderer';
import HealingTuning from '../../src/ui/sandbox/HealingTuning.vue';
import { DEFAULT_HEALING_PRESET as defaults } from '../../src/ui/discharge/healingPreset';
import { encodeHealingPreset } from '../../src/ui/sandbox/healingTuning';
afterEach(() => vi.unstubAllGlobals());
it('renders nine named sliders with bounded ranges, current values and all three actions', async () => {
  const html = await renderToString(createSSRApp({ render: () => h(HealingTuning, { preset: { ...defaults } }) }));
  expect(html.match(/type="range"/g)).toHaveLength(9);
  expect(html.match(/<output\b/g)).toHaveLength(9);
  expect(html).toContain('max="128"'); expect(html).toContain('max="240"');
  for (const label of ['Повторить', 'Сбросить настройки', 'Скопировать настройки', 'Количество частиц', 'Скорость света по контуру']) expect(html).toContain(label);
});
it('Clipboard failure exposes selectable JSON; unmount ignores a late copy result', async () => {
  type Host = { parent?: Host };
  const renderer = createRenderer<Host, Host>({ createElement: () => ({}), createText: () => ({}), createComment: () => ({}),
    insert: (child, parent) => { child.parent = parent; }, remove() {}, setText() {}, setElementText() {}, patchProp() {},
    parentNode: node => node.parent ?? null, nextSibling: () => null });
  let controls: { copy: () => Promise<void>; reset: () => void; fallback: string; message: string; text: { select: () => void } };
  const reset = vi.fn();
  const app = renderer.createApp({ ...HealingTuning, render(this: { $: { setupState: typeof controls } }) {
    controls = this.$.setupState; return h('div');
  } }, { preset: { ...defaults }, onReset: reset });
  app.provide(ssrContextKey, {}); app.mount({});
  const select = vi.fn(); controls!.text = { select };
  vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(Error('denied')) } });
  await controls!.copy();
  expect(controls!.fallback).toBe(encodeHealingPreset(defaults)); expect(select).toHaveBeenCalledOnce();
  controls!.reset(); expect(controls!.fallback).toBe(''); expect(reset).toHaveBeenCalledOnce();
  let resolve!: () => void;
  vi.stubGlobal('navigator', { clipboard: { writeText: () => new Promise<void>(done => { resolve = done; }) } });
  const pending = controls!.copy();
  app.unmount(); resolve(); await pending; await nextTick();
  expect(controls!.fallback).toBe(''); expect(controls!.message).toBe('');
});
