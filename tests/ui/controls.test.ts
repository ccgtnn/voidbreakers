import { afterEach, expect, it, vi } from 'vitest';
import { effectScope, ref } from 'vue';
import * as store from '../../src/ui/game/store';
import { createControls } from '../../src/ui/game/controls';

afterEach(() => { store.goToMenu(); vi.restoreAllMocks(); });
it.each(['handoff', 'bot'])('ignores card and character input during %s without dispatch', blocker => {
  store.newMatch('hot-seat');
  const blocked = ref(blocker === 'handoff');
  vi.spyOn(store.botBusy, 'value', 'get').mockReturnValue(blocker === 'bot');
  vi.spyOn(store.actions, 'value', 'get').mockReturnValue([
    { type: 'playCard', player: 0, instanceId: 42, target: { kind: 'hero', player: 1 } },
  ]);
  const act = vi.spyOn(store, 'act');
  const scope = effectScope();
  const controls = scope.run(() => createControls(blocked))!;
  const initial = controls.selection.value;
  controls.input({ kind: 'card', instanceId: 42 });
  expect(controls.selection.value).toBe(initial);
  const selected = { kind: 'card' as const, instanceId: 42 };
  controls.selection.value = selected;
  controls.input({ kind: 'character', ref: { kind: 'hero', player: 1 } });
  expect(controls.selection.value).toBe(selected);
  expect(act).not.toHaveBeenCalled();
  scope.stop();
});
