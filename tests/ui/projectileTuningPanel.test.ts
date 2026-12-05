import { afterEach, expect, it, vi } from 'vitest';
import { createRenderer, createSSRApp, h, nextTick, ssrContextKey } from 'vue';
import { renderToString } from 'vue/server-renderer';
import ProjectileTuning from '../../src/ui/sandbox/ProjectileTuning.vue';
import { DEFAULT_PROJECTILE_PRESET as defaults } from '../../src/ui/game/priestProjectilePreset';
import { encodeProjectilePreset } from '../../src/ui/sandbox/projectileTuning';
afterEach(() => vi.unstubAllGlobals());
it('renders eleven named sliders with bounded ranges, current values and all three actions', async () => {
  const html = await renderToString(createSSRApp({ render: () => h(ProjectileTuning, { preset: { ...defaults } }) }));
  expect(html.match(/type="range"/g)).toHaveLength(11);
  expect(html.match(/<output\b/g)).toHaveLength(11);
  expect(html).toContain('max="256"'); expect(html).toContain('max="5"');
  for (const label of ['Повторить', 'Сбросить настройки', 'Скопировать настройки', 'Масштаб ядра', 'Изгиб траектории']) expect(html).toContain(label);
});
it('Clipboard failure exposes selectable JSON; unmount ignores a late copy result', async () => {
  type Host = { parent?: Host };
  const renderer = createRenderer<Host, Host>({ createElement: () => ({}), createText: () => ({}), createComment: () => ({}),
    insert: (child, parent) => { child.parent = parent; }, remove() {}, setText() {}, setElementText() {}, patchProp() {},
    parentNode: node => node.parent ?? null, nextSibling: () => null });
  let controls: { copy: () => Promise<void>; reset: () => void; fallback: string; message: string; text: { select: () => void } };
  const reset = vi.fn();
  const app = renderer.createApp({ ...ProjectileTuning, render(this: { $: { setupState: typeof controls } }) {
    controls = this.$.setupState; return h('div');
  } }, { preset: { ...defaults }, onReset: reset });
  app.provide(ssrContextKey, {}); app.mount({});
  const select = vi.fn(); controls!.text = { select };
  vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(Error('denied')) } });
  await controls!.copy();
  expect(controls!.fallback).toBe(encodeProjectilePreset(defaults)); expect(select).toHaveBeenCalledOnce();
  controls!.reset(); expect(controls!.fallback).toBe(''); expect(reset).toHaveBeenCalledOnce();
  let resolve!: () => void;
  vi.stubGlobal('navigator', { clipboard: { writeText: () => new Promise<void>(done => { resolve = done; }) } });
  const pending = controls!.copy();
  app.unmount(); resolve(); await pending; await nextTick();
  expect(controls!.fallback).toBe(''); expect(controls!.message).toBe('');
});
