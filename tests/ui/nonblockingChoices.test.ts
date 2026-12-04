import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { effectScope, nextTick } from 'vue';
import { createEffectApi } from '../../src/engine/index';
import { act, animationBusy, animationStep, goToMenu, match, skipAnimations } from '../../src/ui/game/store';
import { useChoicePresentation } from '../../src/ui/game/useChoicePresentation';
import { createControls } from '../../src/ui/game/controls';
import { catalog } from '../../src/ui/game/catalog';
import { humanPosition } from './nonblockingFixture';

beforeEach(() => vi.useFakeTimers());
afterEach(() => { goToMenu(); expect(vi.getTimerCount()).toBe(0); vi.useRealTimers(); });
it('keeps current discover tokens but admits input only at their visible phase', async () => {
  const f = humanPosition(['mage-08', 'mage-08']);
  const scope = effectScope(), view = scope.run(() => useChoicePresentation(() => false))!;
  expect(f.play(0)).toBe(true); const step = animationStep.value;
  await nextTick();
  expect(view.interactive.value).toBe(true);
  const token = view.scene.value!.token;
  expect(act(view.chooseAction(0, token)!)).toBe(true);
  expect(match.value.players[f.player].hand).toHaveLength(2);
  expect(f.play(1)).toBe(true); const second = view.scene.value!.token;
  expect(second).not.toBe(token); expect(view.isCurrent(token)).toBe(false);
  expect(view.chooseAction(0, token)).toBeUndefined();
  expect(view.chooseAction(0, second)).toBeUndefined();
  expect(view.interactive.value).toBe(false);
  expect(animationStep.value).toBe(step); expect(animationBusy.value).toBe(true);
  vi.advanceTimersByTime(10000);
  expect(view.interactive.value).toBe(true);
  expect(act(view.chooseAction(0, second)!)).toBe(true);
  skipAnimations(); expect(view.scene.value).toBeUndefined(); scope.stop();
});
it.each(['sequential', 'nested'] as const)('accepts %s choices during playback and invalidates the preceding token/target selection', mode => {
  const f = humanPosition(['warrior-08']);
  const branches = [{ label: 'Броня', effects: [{ type: 'gainArmor' as const, amount: 2 }] }];
  const next = { type: 'chooseOne' as const, options: branches };
  const api = createEffectApi(match.value, catalog, []);
  api.chooseOne!(mode === 'nested' ? [{ label: 'Ещё', effects: [next] }] : branches,
    mode === 'sequential' ? [{ effects: [next] }] : [],
    { api, player: f.player, sourceType: 'spell', source: { kind: 'hero', player: f.player } });
  const scope = effectScope(), view = scope.run(() => useChoicePresentation(() => false))!;
  const controls = scope.run(() => createControls())!;
  const first = view.scene.value!.token;
  expect(act(view.chooseAction(0, first)!)).toBe(true);
  const second = view.scene.value!.token;
  expect(second.kind).toBe(first.kind); expect(second).not.toBe(first);
  expect(view.chooseAction(0, first)).toBeUndefined();
  expect(controls.selection.value).toEqual({ kind: 'idle' });
  if (!view.interactive.value) vi.advanceTimersByTime(10000);
  expect(view.interactive.value).toBe(true);
  controls.input({ kind: 'choice', index: 0 });
  expect(match.value.pendingChoices).toEqual([]);
  skipAnimations(); scope.stop();
});
