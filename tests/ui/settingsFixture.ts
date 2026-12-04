import { createRenderer, ssrContextKey } from 'vue';
import { vi } from 'vitest';
import SettingsPanel from '../../src/ui/components/SettingsPanel.vue';
import { act, match, newMatch, skipAnimations, viewer } from '../../src/ui/game/store';

export const settingsRenderer = createRenderer<object, object>({
  createElement: () => ({}), createText: () => ({}), createComment: () => ({}),
  insert: () => {}, remove: () => {}, setText: () => {}, setElementText: () => {}, patchProp: () => {},
  parentNode: () => null, nextSibling: () => null,
});
export function startSettingsMatch() {
  newMatch('hot-seat'); skipAnimations();
  while (match.value.pendingChoices.length) {
    if (!act({ type: 'mulligan', player: viewer.value, replace: [] })) throw new Error('Mulligan rejected');
    skipAnimations();
  }
}
export function mountSettings() {
  const app = settingsRenderer.createApp({ ...SettingsPanel, render: () => null });
  app.provide(ssrContextKey, {});
  const vm = app.mount({}) as unknown as { $: { setupState: {
    show: () => Promise<void>; close: () => void; trap: (event: KeyboardEvent) => void;
    gear: unknown; closeButton: unknown;
  } } };
  const api = vm.$.setupState, gearFocus = vi.fn(), closeFocus = vi.fn();
  api.gear = { focus: gearFocus }; api.closeButton = { focus: closeFocus };
  return { app, api, gearFocus, closeFocus };
}
