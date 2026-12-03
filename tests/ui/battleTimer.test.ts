import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { effectScope } from 'vue';
import { createCardInstance } from '../../src/engine/index';
import { act, animationBusy, goToMenu, inputBusy, match, newMatch, skipAnimations,
  viewer } from '../../src/ui/game/store';
import { createControls } from '../../src/ui/game/controls';
import { useBattleTimer } from '../../src/ui/game/useBattleTimer';
import { playerSettings } from '../../src/ui/game/playerSettings';
import { turnExpired } from '../../src/ui/game/turnTimerState';

let scope: ReturnType<typeof effectScope>;
beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(0);
  vi.spyOn(performance, 'now').mockImplementation(() => Date.now());
  scope = effectScope(); playerSettings.setTurnTimer(true);
});
afterEach(() => {
  scope.stop(); goToMenu(); playerSettings.setTurnTimer(true);
  vi.restoreAllMocks(); vi.useRealTimers();
});
function start() {
  newMatch('hot-seat'); skipAnimations();
  while (match.value.pendingChoices.length) {
    expect(act({ type: 'mulligan', player: viewer.value, replace: [] })).toBe(true);
    skipAnimations();
  }
  const controls = scope.run(() => createControls())!;
  const reading = scope.run(() => useBattleTimer(controls.cancelSelection))!;
  return { controls, reading };
}

test.each(['target', 'position'] as const)('expiry cancels %s selection, returns the card and blocks input before animation ends', selection => {
  const { controls, reading } = start();
  const player = match.value.activePlayer, turn = match.value.turn;
  const owner = match.value.players[player]; owner.manaCrystals = 10;
  const card = createCardInstance(match.value.nextInstanceId++, selection === 'target' ? 'mage-06' : 'neutral-05');
  owner.hand.push(card);
  // Select a card using the actual controls without dispatching playCard.
  controls.input({ kind: 'card', instanceId: card.instanceId });
  expect(controls.selection.value.kind).toBe('card');
  vi.advanceTimersByTime(59_000);
  // Keep the real playback queue busy across the deadline.
  const spell = createCardInstance(match.value.nextInstanceId++, 'mage-06'); owner.hand.push(spell);
  expect(act({ type: 'playCard', player, instanceId: spell.instanceId,
    target: { kind: 'hero', player: (1 - player) as 0 | 1 } })).toBe(true);
  // A target/position selection is normally impossible during playback, but may still exist at expiry.
  controls.selection.value = { kind: 'card', instanceId: card.instanceId };
  vi.advanceTimersByTime(1000);
  expect(reading.value.phase).toBe('expired');
  expect(animationBusy.value).toBe(true); expect(turnExpired.value).toBe(true);
  expect(inputBusy.value).toBe(true); expect(controls.selection.value.kind).toBe('idle');
  expect(match.value.players[player].hand.some(item => item.instanceId === card.instanceId)).toBe(true);
  expect(act({ type: 'endTurn', player })).toBe(false);
  expect(match.value.turn).toBe(turn);
  skipAnimations(); vi.advanceTimersByTime(50);
  expect(match.value.turn).toBe(turn + 1);
  expect(turnExpired.value).toBe(false);
  skipAnimations(); vi.advanceTimersByTime(1000);
  expect(match.value.turn).toBe(turn + 1);
});

test('disabling the timer persists and cancels a pending timeout; enabling starts a fresh timer', () => {
  const { reading } = start(); const turn = match.value.turn;
  playerSettings.setTurnTimer(false);
  vi.advanceTimersByTime(120_000);
  expect(reading.value.phase).toBe('hidden'); expect(match.value.turn).toBe(turn);
  playerSettings.setTurnTimer(true);
  vi.advanceTimersByTime(60_000);
  expect(match.value.turn).toBe(turn + 1);
});

test('new match and menu cancel timer and pending timeout work', () => {
  const { reading } = start();
  vi.advanceTimersByTime(45_000); expect(reading.value.phase).toBe('rope');
  newMatch('hot-seat'); skipAnimations();
  expect(reading.value.phase).toBe('hidden');
  vi.advanceTimersByTime(60_000); expect(match.value.turn).toBe(0);
  goToMenu(); expect(turnExpired.value).toBe(false);
  expect(vi.getTimerCount()).toBe(0);
});
