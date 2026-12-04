import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { effectScope, ref } from 'vue';
import { createCardInstance } from '../../src/engine/index';
import * as engine from '../../src/engine/index';
import { act, animationBusy, canOpenSettings, goToMenu, match, newMatch, skipAnimations } from '../../src/ui/game/store';
import { settingsOpen, setSettingsOpen } from '../../src/ui/game/settingsPanelState';
import { useBattleTimer } from '../../src/ui/game/useBattleTimer';
import { playerSettings } from '../../src/ui/game/playerSettings';
import { startSettingsMatch } from './settingsFixture';

let scope: ReturnType<typeof effectScope>;
beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(0); vi.spyOn(performance, 'now').mockImplementation(Date.now);
  scope = effectScope(); playerSettings.setTurnTimer(true);
});
afterEach(() => {
  scope.stop(); goToMenu(); playerSettings.setTurnTimer(true);
  expect(vi.getTimerCount()).toBe(0); vi.restoreAllMocks(); vi.useRealTimers();
});
function clock(handoff = ref(false)) {
  return scope.run(() => useBattleTimer(vi.fn(), () => handoff.value))!;
}
it('freezes the remaining 15 seconds and opening never dispatches', () => {
  startSettingsMatch(); const reading = clock(), turn = match.value.turn;
  vi.advanceTimersByTime(45000); const dispatch = vi.spyOn(engine, 'dispatch');
  setSettingsOpen(true); vi.advanceTimersByTime(120000);
  expect(reading.value.remaining).toBe(15000); expect(match.value.turn).toBe(turn);
  expect(dispatch).not.toHaveBeenCalled();
  setSettingsOpen(false); vi.advanceTimersByTime(14900); expect(match.value.turn).toBe(turn);
  vi.advanceTimersByTime(100); expect(match.value.turn).toBe(turn + 1);
  skipAnimations();
});
it('supports repeated open/close and rejects stale interval callbacks at expiry', () => {
  const intervals = vi.spyOn(globalThis, 'setInterval');
  startSettingsMatch(); const reading = clock(), turn = match.value.turn;
  const stale = intervals.mock.calls[0]![0] as () => void;
  vi.advanceTimersByTime(59999); setSettingsOpen(true); setSettingsOpen(true);
  vi.advanceTimersByTime(10000); stale();
  expect(reading.value.remaining).toBe(1); expect(match.value.turn).toBe(turn);
  setSettingsOpen(false); setSettingsOpen(false); stale();
  vi.advanceTimersByTime(99); expect(match.value.turn).toBe(turn);
  vi.advanceTimersByTime(1); expect(match.value.turn).toBe(turn + 1); skipAnimations();
});
it('suspends an already expired timeout between playback completion and its poll', () => {
  startSettingsMatch(); clock(); const turn = match.value.turn, player = match.value.activePlayer;
  vi.advanceTimersByTime(59000);
  const owner = match.value.players[player], card = createCardInstance(match.value.nextInstanceId++, 'mage-06');
  owner.manaCrystals = 10; owner.hand.push(card);
  expect(act({ type: 'playCard', player, instanceId: card.instanceId, target: { kind: 'hero', player: (1-player) as 0|1 } })).toBe(true);
  const timers = vi.spyOn(globalThis, 'setTimeout'); vi.advanceTimersByTime(1000);
  expect(animationBusy.value).toBe(true);
  const stale = timers.mock.calls.at(-1)![0] as () => void;
  skipAnimations(); expect(canOpenSettings.value).toBe(true);
  setSettingsOpen(true); vi.advanceTimersByTime(10000); stale();
  expect(match.value.turn).toBe(turn);
  setSettingsOpen(false); stale(); vi.advanceTimersByTime(49); expect(match.value.turn).toBe(turn);
  vi.advanceTimersByTime(1); expect(match.value.turn).toBe(turn + 1); skipAnimations();
});
it('preserves disable-now and reenable-next-turn while settings are open', () => {
  startSettingsMatch(); const reading = clock(), turn = match.value.turn;
  vi.advanceTimersByTime(45000); setSettingsOpen(true);
  playerSettings.setTurnTimer(false); playerSettings.setTurnTimer(true);
  setSettingsOpen(false); vi.advanceTimersByTime(120000);
  expect(reading.value.remaining).toBe(0); expect(match.value.turn).toBe(turn);
  expect(act({ type: 'endTurn', player: match.value.activePlayer })).toBe(true); skipAnimations();
  expect(reading.value.remaining).toBe(60000);
});
it('starts hot-seat time only after handoff and settings both close', () => {
  startSettingsMatch(); const handoff = ref(true), reading = clock(handoff);
  setSettingsOpen(true); handoff.value = false; vi.advanceTimersByTime(120000);
  expect(reading.value.remaining).toBe(0);
  setSettingsOpen(false); expect(reading.value.remaining).toBe(60000);
});
it.each(['reset', 'menu', 'unmount'])('%s cancels paused clock work without dispatching', action => {
  startSettingsMatch(); clock(); vi.advanceTimersByTime(59999); setSettingsOpen(true);
  if (action === 'reset') newMatch('hot-seat'); else if (action === 'menu') goToMenu(); else scope.stop();
  setSettingsOpen(false); const state = match.value;
  vi.advanceTimersByTime(120000); expect(match.value).toBe(state);
  if (action !== 'unmount') expect(settingsOpen.value).toBe(false);
});
it('creates no turn clock when settings open in the main menu', () => {
  goToMenu(); clock(); setSettingsOpen(true); vi.advanceTimersByTime(120000);
  expect(vi.getTimerCount()).toBe(0);
});
