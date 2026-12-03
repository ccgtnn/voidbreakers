import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { effectScope, ref, watch } from 'vue';
import { createCardInstance } from '../../src/engine/index';
import * as store from '../../src/ui/game/store';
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
function start(handoff = ref(false)) {
  newMatch('hot-seat'); skipAnimations();
  while (match.value.pendingChoices.length) {
    expect(act({ type: 'mulligan', player: viewer.value, replace: [] })).toBe(true);
    skipAnimations();
  }
  const controls = scope.run(() => createControls())!;
  const reading = scope.run(() => useBattleTimer(controls.cancelSelection, () => handoff.value))!;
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

test('a rejected timeout action warns and restores player input', () => {
  const { reading } = start();
  const player = match.value.activePlayer, turn = match.value.turn;
  const reject = vi.spyOn(store, 'actOnTimeout').mockReturnValue(false);
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

  vi.advanceTimersByTime(60_000);
  expect(reading.value.phase).toBe('expired');
  expect(reject).toHaveBeenCalledExactlyOnceWith({ type: 'endTurn', player });
  expect(warn).toHaveBeenCalledExactlyOnceWith('Turn timeout: action rejected');
  expect(turnExpired.value).toBe(false);
  expect(inputBusy.value).toBe(false);
  vi.advanceTimersByTime(1000);
  expect(match.value.turn).toBe(turn);
  expect(reject).toHaveBeenCalledOnce();
  expect(act({ type: 'endTurn', player })).toBe(true);
});

test('hot-seat gives the next player a full turn after device handoff', () => {
  const handoff = ref(false);
  scope.run(() => watch(store.shownViewer, () => { handoff.value = true; }, { flush: 'sync' }));
  const { reading } = start(handoff);
  handoff.value = false;

  expect(act({ type: 'endTurn', player: match.value.activePlayer })).toBe(true);
  const turn = match.value.turn;
  expect(reading.value.remaining).toBe(0);
  skipAnimations();
  expect(handoff.value).toBe(true);
  vi.advanceTimersByTime(120_000);
  expect(match.value.turn).toBe(turn);
  expect(reading.value.remaining).toBe(0);

  handoff.value = false;
  expect(reading.value.remaining).toBe(60_000);
  vi.advanceTimersByTime(59_900);
  expect(match.value.turn).toBe(turn);
  vi.advanceTimersByTime(100);
  expect(match.value.turn).toBe(turn + 1);
});

test('reenabling the timer takes effect on the next turn', () => {
  const { reading } = start();
  const player = match.value.activePlayer, turn = match.value.turn;
  vi.advanceTimersByTime(45_000);
  expect(reading.value.phase).toBe('rope');

  playerSettings.setTurnTimer(false);
  expect(reading.value.remaining).toBe(0);
  playerSettings.setTurnTimer(true);
  vi.advanceTimersByTime(120_000);
  expect(reading.value.remaining).toBe(0);
  expect(match.value.turn).toBe(turn);

  expect(act({ type: 'endTurn', player })).toBe(true);
  skipAnimations();
  expect(reading.value.remaining).toBe(60_000);
  vi.advanceTimersByTime(60_000);
  expect(match.value.turn).toBe(turn + 2);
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
