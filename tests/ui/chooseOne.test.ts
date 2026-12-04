import { afterEach, expect, it, vi } from 'vitest';
import { effectScope, nextTick, ref, shallowRef } from 'vue';
import { createEffectApi, dispatch, legalActions, type Action } from '../../src/engine/index';
import { describeEffects, type ChooseOption, type Effect } from '../../src/effects/index';
import * as store from '../../src/ui/game/store';
import { createControls } from '../../src/ui/game/controls';
import { choiceScene, choiceEntrance } from '../../src/ui/game/structureSteps';
import { buildAnimationQueue } from '../../src/ui/game/animationQueue';
import { useChoicePresentation } from '../../src/ui/game/useChoicePresentation';
import { catalog } from '../../src/ui/game/catalog';
import { ready, summon } from './animationFixture';

const targetEffect: Effect = { type: 'damage', amount: 1,
  target: { type: 'chosen', filter: { kind: 'minion', side: 'enemy' } } };
const branches: ChooseOption[] = [
  { label: 'Урон', effects: [targetEffect] },
  { label: 'Броня', effects: [{ type: 'gainArmor', amount: 2 }] },
];
const scopes: ReturnType<typeof effectScope>[] = [];
afterEach(() => { scopes.splice(0).forEach(scope => scope.stop()); vi.restoreAllMocks(); store.goToMenu(); });
function fixture(options = branches, then: Effect[] = [], withTarget = true) {
  const initial = ready();
  const target = withTarget ? summon(initial, 1) : undefined;
  const api = createEffectApi(initial, catalog, []);
  api.chooseOne!(options, [{ effects: then }], { api, player: 0, sourceType: 'spell', source: { kind: 'hero', player: 0 } });
  const state = shallowRef(initial), blocked = ref(false), busy = ref(false), bot = ref(false);
  vi.spyOn(store.match, 'value', 'get').mockImplementation(() => state.value);
  vi.spyOn(store.shown, 'value', 'get').mockImplementation(() => state.value);
  vi.spyOn(store.shownViewer, 'value', 'get').mockReturnValue(0);
  vi.spyOn(store.viewer, 'value', 'get').mockReturnValue(0);
  vi.spyOn(store.actions, 'value', 'get').mockImplementation(() => legalActions(state.value, catalog, 0));
  vi.spyOn(store.inputBusy, 'value', 'get').mockImplementation(() => busy.value);
  vi.spyOn(store.botBusy, 'value', 'get').mockImplementation(() => bot.value);
  vi.spyOn(store.animationBusy, 'value', 'get').mockReturnValue(false);
  const act = vi.spyOn(store, 'act').mockImplementation((action: Action) => {
    const result = dispatch(state.value, action, catalog);
    expect(result.error).toBeUndefined();
    state.value = result.state;
    return true;
  });
  const scope = effectScope(); scopes.push(scope);
  const controls = scope.run(() => createControls(blocked))!;
  return { state, target: target!, blocked, busy, bot, act, controls, scope };
}
it('projects labels and public effects text without card identities or hand flights', () => {
  const f = fixture();
  const scene = choiceScene(f.state.value, 0)!;
  expect(scene.choice).toBe('chooseOne');
  expect(scene.cards).toEqual([]);
  expect(scene.branches).toEqual(branches);
  expect(describeEffects(branches[1]!.effects)).toBe('Получите 2 ед. брони.');
  expect(choiceEntrance(f.state.value, 0)[0]?.kind).toBe('discoverEnter');
  const before = f.state.value;
  const result = dispatch(before, { type: 'choose', player: 0, index: 1 }, catalog);
  expect(buildAnimationQueue(result.events, false, { before, after: result.state, viewer: 0 })
    .some(step => ['discoverPick', 'discoverFly', 'discoverAuto'].includes(step.kind))).toBe(false);
});
it('keeps targeted choice local, rejects an invalid target, cancels without changing the match and sends the legal target', () => {
  const { controls, target, act, state } = fixture();
  const initial = state.value;
  controls.input({ kind: 'choice', index: 0 });
  expect(act).not.toHaveBeenCalled();
  expect(controls.available.value.targets).toEqual([expect.objectContaining(target)]);
  controls.input({ kind: 'character', ref: { kind: 'hero', player: 1 } });
  expect(act).not.toHaveBeenCalled();
  controls.input({ kind: 'cancel' });
  expect(controls.selection.value.kind).toBe('idle');
  expect(state.value).toBe(initial);
  controls.input({ kind: 'choice', index: 0 });
  controls.input({ kind: 'character', ref: target });
  expect(act).toHaveBeenCalledTimes(1);
  expect(act).toHaveBeenCalledWith(expect.objectContaining({ type: 'choose', index: 0, target: expect.objectContaining(target) }), 'player', undefined);
});
it('sends a targetless branch immediately and never sends an unavailable index', () => {
  const { controls, act } = fixture(branches, [], false);
  controls.input({ kind: 'choice', index: 0 });
  controls.input({ kind: 'choice', index: 99 });
  expect(act).not.toHaveBeenCalled();
  controls.input({ kind: 'choice', index: 1 });
  expect(act).toHaveBeenCalledWith({ type: 'choose', player: 0, index: 1 }, 'player', undefined);
});
it.each(['sequential', 'nested'])('resets a selected branch across %s choices with identical source and kind', mode => {
  const next: Effect = { type: 'chooseOne', options: branches };
  const options = mode === 'nested' ? [{ ...branches[0]!, effects: [targetEffect, next] }, branches[1]!] : branches;
  const { controls, act, target, state } = fixture(options, mode === 'sequential' ? [next] : []);
  controls.input({ kind: 'choice', index: 0 });
  controls.input({ kind: 'character', ref: target });
  expect(state.value.pendingChoices[0]?.kind).toBe('chooseOne');
  expect(controls.selection.value.kind).toBe('idle');
  expect(controls.available.value.targets).toEqual([]);
  controls.input({ kind: 'character', ref: target });
  expect(act).toHaveBeenCalledTimes(1);
  controls.input({ kind: 'choice', index: 1 });
  expect(act).toHaveBeenCalledTimes(2);
  expect(state.value.pendingChoices).toEqual([]);
});
it.each(['handoff', 'settings', 'bot', 'timeout'])('blocks branch and target input during %s', blocker => {
  const { controls, blocked, busy, bot, act, target } = fixture();
  controls.input({ kind: 'choice', index: 0 });
  if (blocker === 'handoff') blocked.value = true;
  else if (blocker === 'bot') bot.value = true;
  else busy.value = true;
  controls.input({ kind: 'character', ref: target });
  controls.input({ kind: 'choice', index: 1 });
  expect(act).not.toHaveBeenCalled();
});
it('gates chooseOne presentation by handoff, viewer and bot/timeout input', async () => {
  const { scope, busy } = fixture();
  vi.spyOn(store, 'presentChoice').mockImplementation(() => {});
  const handoff = ref(true);
  const view = scope.run(() => useChoicePresentation(() => handoff.value))!;
  await nextTick();
  expect(view.interactive.value).toBe(false);
  handoff.value = false; await nextTick();
  expect(view.interactive.value).toBe(true);
  busy.value = true;
  expect(view.interactive.value).toBe(false);
});
