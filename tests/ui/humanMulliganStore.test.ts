import { afterEach, expect, it, vi } from 'vitest';
import { effectScope, nextTick, watch } from 'vue';
import * as ai from '../../src/ai/index';
import { getDeck } from '../../src/content/index';
import { createMatchState, dispatch } from '../../src/engine/index';
import { act, actions, animationBusy, animationStep, botBusy, goToMenu, inputBusy, lastError,
  match, newMatch, presentChoice, shown, viewer } from '../../src/ui/game/store';
import { catalog } from '../../src/ui/game/catalog';
import { useChoicePresentation } from '../../src/ui/game/useChoicePresentation';
import { setAllSpeeds } from './speedFixture';

let scope: ReturnType<typeof effectScope> | undefined;
afterEach(() => {
  scope?.stop(); scope = undefined; goToMenu(); setAllSpeeds(.4);
  vi.restoreAllMocks(); vi.useRealTimers();
});
function seedFor(first: 0 | 1) {
  for (let seed = 1; seed <= 20; seed++) {
    const opening = dispatch(createMatchState(), { type: 'startMatch', seed,
      decks: [getDeck('starter-virgil')!.cards, getDeck('starter-soladris')!.cards] }, catalog);
    if (opening.state.pendingChoices[0]!.player === first) return seed;
  }
  throw new Error('No opening seed for side');
}
it.each([0, 1] as const)('first response from side %i: own fan once, bot dispatch retained, input and queue drain', async first => {
  vi.useFakeTimers(); vi.setSystemTime(seedFor(first)); setAllSpeeds(1);
  const order: number[] = [];
  const choose = vi.spyOn(ai, 'chooseAction').mockImplementation((state, _catalog, player) => {
    if (state.pendingChoices[0]?.kind === 'mulligan') {
      order.push(player);
      return { type: 'mulligan', player, replace: [state.players[player].hand[0]!.instanceId] };
    }
    return { type: 'endTurn', player };
  });
  newMatch('bot');
  expect(match.value.pendingChoices[0]!.player).toBe(first);
  expect(animationStep.value).toMatchObject({ kind: 'mulliganDeal', structure: { player: 1, faceUp: true } });
  const botOriginalId = match.value.players[0].hand[0]!.instanceId;
  const phases: { kind: string; player: number | undefined }[] = [];
  scope = effectScope();
  const view = scope.run(() => {
    watch(animationStep, step => {
      if (step) phases.push({ kind: step.kind, player: step.structure?.player });
    }, { immediate: true, flush: 'sync' });
    return useChoicePresentation(() => false);
  })!;
  if (first === 0) {
    expect(view.scene.value).toBeUndefined(); // The human fan is historical while the bot owns pendingChoices[0].
    expect(view.interactive.value).toBe(false);
    expect(act({ type: 'mulligan', player: 1, replace: [] })).toBe(false);
  } else {
    expect(view.scene.value).toMatchObject({ choice: 'mulligan', player: 1, faceUp: true });
    expect(view.interactive.value).toBe(true); // Current human choices no longer wait for the fan animation.
  }
  await vi.runAllTimersAsync(); await nextTick();
  expect(view.scene.value).toMatchObject({ player: 1, faceUp: true });
  expect(view.interactive.value).toBe(true);
  expect(viewer.value).toBe(1);
  expect(animationBusy.value).toBe(false);
  presentChoice();
  expect(animationBusy.value).toBe(false); // Opening fan must not replay after the bot's hidden response.
  const before = match.value;
  const action = { type: 'mulligan' as const, player: 1 as const, replace: [before.players[1].hand[0]!.instanceId] };
  const expected = dispatch(before, action, catalog);
  order.push(1);
  expect(act(action)).toBe(true);
  expect(match.value).toEqual(expected.state);
  expect(animationStep.value?.kind).toBe('mulliganReturn');
  await vi.runAllTimersAsync(); await nextTick();
  expect(order).toEqual([first, 1 - first]);
  expect(choose).toHaveBeenCalled();
  expect(match.value.players[0].hand.some(c => c.instanceId === botOriginalId)).toBe(false);
  expect(phases.filter(p => p.kind.startsWith('mulligan')).map(p => [p.kind, p.player])).toEqual([
    ['mulliganDeal', 1], ['mulliganReturn', 1], ['mulliganReplace', 1], ['mulliganSettle', 1],
  ]);
  expect(phases.filter(p => p.kind === 'coinToss' || p.kind === 'coinFly').map(p => p.kind)).toEqual(['coinToss', 'coinFly']);
  expect(match.value.pendingChoices).toEqual([]);
  expect(match.value.turn).toBeGreaterThanOrEqual(1);
  expect(match.value.activePlayer).toBe(1);
  expect(shown.value).toBe(match.value);
  expect(botBusy.value).toBe(false);
  expect(animationBusy.value).toBe(false);
  expect(inputBusy.value).toBe(false);
  expect(view.scene.value).toBeUndefined();
  expect(actions.value).toContainEqual({ type: 'endTurn', player: 1 });
  expect(lastError.value).toBeUndefined();
  expect(vi.getTimerCount()).toBe(0);
});
