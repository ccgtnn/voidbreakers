import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as ai from '../../src/ai/index';
import { getDeck } from '../../src/content/index';
import { catalog } from '../../src/ui/game/catalog';
import { actions, act, botBusy, botPlayer, goToMenu, heroes, lastError, match,
  mode, skipAnimations, newMatch, viewer } from '../../src/ui/game/store';
import { battleSides } from '../../src/ui/game/view';

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(123456); });
afterEach(() => { goToMenu(); vi.restoreAllMocks(); vi.useRealTimers(); });

function keepHand() {
  expect(act({ type: 'mulligan', player: viewer.value, replace: [] })).toBe(true);
  skipAnimations();
}
function playerTurn() {
  newMatch('bot'); skipAnimations(); vi.runAllTimers();
  keepHand();
  vi.runAllTimers();
  expect(match.value.activePlayer).toBe(viewer.value);
}
function pass() { expect(act({ type: 'endTurn', player: viewer.value })).toBe(true); skipAnimations(); vi.advanceTimersByTime(50); }

describe('bot runner with the real store and engine, without DOM', () => {
  it('mulligans after opening flights and leaves the human choice', () => {
    const choose = vi.spyOn(ai, 'chooseAction');
    newMatch('bot'); skipAnimations(); vi.runAllTimers();
    expect(mode.value).toBe('bot');
    expect(botPlayer.value).toBe(0);
    expect(viewer.value).toBe(1);
    expect(heroes[viewer.value]!.id).toBe(getDeck('starter-soladris')!.hero);
    expect(match.value.players[viewer.value].deck.length).toBeGreaterThan(0);
    expect(match.value.pendingChoices).toEqual([{ kind: 'mulligan', player: viewer.value }]);
    expect(choose).toHaveBeenCalledWith(expect.anything(), catalog, 0,
      { seed: match.value.turn });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('runs a bot turn after human endTurn and returns control to the human', () => {
    playerTurn();
    const choose = vi.spyOn(ai, 'chooseAction');
    pass();
    const before = match.value;
    expect(botBusy.value).toBe(true);
    vi.advanceTimersByTime(699);
    expect(match.value).toBe(before);
    expect(choose).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(choose).toHaveBeenCalledTimes(1);
    vi.runAllTimers();
    expect(match.value.activePlayer).toBe(viewer.value);
    expect(botBusy.value).toBe(false);
    expect(actions.value).toContainEqual({ type: 'endTurn', player: viewer.value });
  });

  it('rejects human input and keeps the bot hand private throughout its turn', () => {
    playerTurn();
    pass();
    const before = match.value;
    expect(actions.value).toEqual([]);
    expect(act({ type: 'endTurn', player: viewer.value })).toBe(false);
    expect(act({ type: 'endTurn', player: botPlayer.value! })).toBe(false);
    expect(match.value).toBe(before);
    expect(lastError.value).toBeUndefined();
    while (botBusy.value) {
      const sides = battleSides(match.value, actions.value, heroes, viewer.value);
      expect(viewer.value).toBe(1);
      expect(sides[0]!.id).toBe(botPlayer.value);
      expect(sides[0]!.hand).toEqual([]);
      expect(sides[1]!.id).toBe(viewer.value);
      vi.advanceTimersByTime(700);
    }
  });

  it('logs a rejected action and ends the bot turn instead of hanging', () => {
    playerTurn();
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(ai, 'chooseAction').mockReturnValue({ type: 'playCard', player: 0, instanceId: -1 });
    pass();
    vi.advanceTimersByTime(700);
    expect(log).toHaveBeenCalledWith('Bot action failed', expect.anything(), expect.any(String));
    expect(match.value.activePlayer).toBe(viewer.value);
    expect(botBusy.value).toBe(false);
    expect(lastError.value).toBeUndefined();
    skipAnimations();
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each(['bot', 'hot-seat'] as const)('cancels scheduled bot actions when starting a new %s match', nextMode => {
    playerTurn();
    pass();
    expect(vi.getTimerCount()).toBe(1);
    newMatch(nextMode); skipAnimations(); vi.runAllTimers();
    const fresh = match.value;
    const choose = vi.spyOn(ai, 'chooseAction');
    expect(vi.getTimerCount()).toBe(0);
    vi.runAllTimers();
    expect(choose).not.toHaveBeenCalled();
    expect(match.value).toBe(fresh);
  });

  it('cancels timers on menu and starts a fresh bot match with its own timer', () => {
    playerTurn();
    pass();
    goToMenu();
    expect(mode.value).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
    expect(act({ type: 'endTurn', player: 1 })).toBe(false);
    newMatch('bot'); skipAnimations(); vi.runAllTimers();
    keepHand();
    const choose = vi.spyOn(ai, 'chooseAction');
    vi.advanceTimersByTime(700);
    expect(choose.mock.calls.length).toBeLessThanOrEqual(1);
  });

  it('recovers from a thrown AI decision', () => {
    playerTurn();
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(ai, 'chooseAction').mockImplementation(() => { throw new Error('decision failure'); });
    pass();
    vi.advanceTimersByTime(700);
    expect(log).toHaveBeenCalled();
    expect(match.value.activePlayer).toBe(viewer.value);
    skipAnimations();
    expect(vi.getTimerCount()).toBe(0);
  });
});
