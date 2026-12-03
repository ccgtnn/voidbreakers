import { setAllSpeeds } from './speedFixture';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { effectScope } from 'vue';
import { createEffectApi } from '../../src/engine/index';
import { act, actions, animationBusy, animationStep, goToMenu, inputBusy, lastEvents, match,
  newMatch, presentChoice, skipAnimations, viewer } from '../../src/ui/game/store';
import { useBattleTimer } from '../../src/ui/game/useBattleTimer';
import { playerSettings } from '../../src/ui/game/playerSettings';
import { turnExpired } from '../../src/ui/game/turnTimerState';
import { choiceKey } from '../../src/ui/game/structureSteps';
import { catalog } from '../../src/ui/game/catalog';

let scope: ReturnType<typeof effectScope>;
beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(0);
  vi.spyOn(performance, 'now').mockImplementation(() => Date.now());
  vi.spyOn(Math, 'random').mockReturnValue(0);
  scope = effectScope(); playerSettings.setTurnTimer(true); setAllSpeeds(1);
});
afterEach(() => {
  scope.stop(); goToMenu(); playerSettings.setTurnTimer(true); setAllSpeeds(.4);
  vi.restoreAllMocks(); vi.useRealTimers();
});
function openDiscoverBeforeExpiry() {
  newMatch('hot-seat');
  while (match.value.pendingChoices.length) {
    expect(act({ type: 'mulligan', player: viewer.value, replace: [] })).toBe(true);
    skipAnimations();
  }
  const cancelSelection = vi.fn();
  const reading = scope.run(() => useBattleTimer(cancelSelection, () => false))!;
  vi.advanceTimersByTime(59_000);
  const player = match.value.activePlayer, turn = match.value.turn;
  const api = createEffectApi(match.value, catalog, []);
  api.discover!(player, { class: 'warrior' }, [], { api, player, sourceType: 'spell', source: { kind: 'hero', player } });
  const pending = structuredClone(match.value.pendingChoices[0]!);
  const key = choiceKey(match.value, player);
  presentChoice();
  expect(animationStep.value?.kind).toBe('discoverEnter');
  skipAnimations();
  expect(animationBusy.value).toBe(false);
  return { player, turn, pending, key, reading, cancelSelection };
}

test('expiry chooses through the real store path, clears presentation memory and waits for the selection flight', () => {
  const { player, turn, pending, key, reading, cancelSelection } = openDiscoverBeforeExpiry();
  const handSize = match.value.players[player].hand.length;
  vi.advanceTimersByTime(1000);
  expect(reading.value.phase).toBe('expired');
  expect(turnExpired.value).toBe(true);
  expect(inputBusy.value).toBe(true);
  expect(actions.value).toEqual([]);
  expect(cancelSelection).toHaveBeenCalledOnce();
  expect(lastEvents.value).toContainEqual(expect.objectContaining({ type: 'discoverChosen', player, index: 0 }));
  expect(match.value.pendingChoices).toEqual([]);
  expect(match.value.players[player].hand).toHaveLength(handSize + 1);
  expect(animationStep.value?.kind).toBe('discoverPick');
  expect(act({ type: 'endTurn', player })).toBe(false);
  vi.advanceTimersByTime(299);
  expect(match.value.turn).toBe(turn);

  // Cancel the pending endTurn and replay an identical choice fixture in the same turn.
  // A stale private presentedChoices entry would suppress this entrance.
  scope.stop(); skipAnimations();
  match.value.pendingChoices.push(pending);
  expect(choiceKey(match.value, player)).toBe(key);
  presentChoice();
  expect(animationStep.value?.kind).toBe('discoverEnter');
});

test('timeout finishes the discover flight before ending the turn, exactly once', () => {
  const { turn } = openDiscoverBeforeExpiry();
  vi.advanceTimersByTime(1000);
  expect(animationStep.value?.kind).toBe('discoverPick');
  vi.advanceTimersByTime(299);
  expect(match.value.turn).toBe(turn);
  vi.advanceTimersByTime(51);
  expect(match.value.turn).toBe(turn + 1);
  expect(turnExpired.value).toBe(false);
  vi.advanceTimersByTime(1000);
  expect(match.value.turn).toBe(turn + 1);
});

test('mulligan dealing and the next player opening never start a turn timer', () => {
  newMatch('hot-seat');
  const cancelSelection = vi.fn();
  const reading = scope.run(() => useBattleTimer(cancelSelection, () => false))!;
  for (let opening = 0; opening < 2; opening++) {
    presentChoice();
    expect(animationStep.value?.kind).toBe('mulliganDeal');
    expect(reading.value).toMatchObject({ phase: 'hidden', remaining: 0 });
    vi.advanceTimersByTime(120_000);
    expect(match.value.turn).toBe(0);
    expect(turnExpired.value).toBe(false);
    expect(cancelSelection).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    if (opening === 0) {
      expect(act({ type: 'mulligan', player: viewer.value, replace: [] })).toBe(true);
      skipAnimations();
    }
  }
});
