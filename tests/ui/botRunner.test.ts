import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as engine from '../../src/engine/index';
import * as ai from '../../src/ai/index';
import { createCardInstance, createMatchState, dispatch, type Action, type MatchState } from '../../src/engine/index';
import { getDeck, getHero } from '../../src/content/index';
import { catalog } from '../../src/ui/game/catalog';
import { createBotRunner } from '../../src/ui/game/botRunner';
import { actions, act, botBusy, botPlayer, goToMenu, heroes, lastError, match,
  mode, skipAnimations, newMatch, viewer, shownViewer, botFailure, inputBusy } from '../../src/ui/game/store';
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
    expect(choose).not.toHaveBeenCalled();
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

function fixture() {
  const decks = [getDeck('starter-virgil')!, getDeck('starter-soladris')!] as const;
  let state = dispatch(createMatchState(), { type: 'startMatch', seed: 123,
    decks: [decks[0].cards, decks[1].cards],
    heroPowers: decks.map(d => getHero(d.hero)!.powerCardId) as [string, string] }, catalog).state;
  while (state.pendingChoices.length) state = dispatch(state,
    { type: 'mulligan', player: state.pendingChoices[0]!.player, replace: [] }, catalog).state;
  return state;
}

it.each([false, true])('resolves discover with a delay and recovers errors (reject first: %s)', rejectFirst => {
  let state = fixture();
  const bot = state.activePlayer;
  state.players[bot].manaCrystals = 10;
  const card = createCardInstance(state.nextInstanceId++, 'mage-08');
  state.players[bot].hand.push(card);
  const discovered = dispatch(state, { type: 'playCard', player: bot, instanceId: card.instanceId }, catalog);
  expect(discovered.error).toBeUndefined();
  state = discovered.state;
  expect(state.pendingChoices[0]).toMatchObject({ kind: 'discover', player: bot });
  const choose = vi.spyOn(ai, 'chooseAction');
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  if (rejectFirst) choose.mockReturnValueOnce({ type: 'playCard', player: bot, instanceId: -1 });
  let error: string | undefined;
  const send = vi.fn((action: Action) => {
    const result = dispatch(state, action, catalog);
    error = result.error;
    if (error) return false;
    state = result.state;
    return true;
  });
  const runner = createBotRunner({ read: () => ({ state, bot }), catalog, act: send, error: () => error });
  runner.update();
  vi.advanceTimersByTime(699);
  expect(send).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(send).toHaveBeenCalledWith(expect.objectContaining({ type: 'choose', player: bot }));
  expect(choose).toHaveBeenCalledWith(expect.anything(), catalog, bot, { seed: state.turn });
  expect(state.pendingChoices).toEqual([]);
  if (rejectFirst) {
    expect(log).toHaveBeenCalled();
    vi.advanceTimersByTime(700);
    expect(state.activePlayer).not.toBe(bot);
    expect(vi.getTimerCount()).toBe(0);
  }
  runner.stop();
});

it('forces endTurn after 40 decisions even if the turn never progresses', () => {
  const state: MatchState = fixture();
  const bot = state.activePlayer;
  const choose = vi.spyOn(ai, 'chooseAction').mockReturnValue({ type: 'heroPower', player: bot });
  let done = false;
  const send = vi.fn((action: Action) => { if (action.type === 'endTurn') done = true; return true; });
  const runner = createBotRunner({ read: () => ({ state, bot: done ? null : bot }),
    catalog, act: send, error: () => undefined });
  runner.update();
  vi.advanceTimersByTime(700 * 40);
  expect(choose).toHaveBeenCalledTimes(40);
  expect(send).toHaveBeenCalledTimes(40);
  vi.advanceTimersByTime(700);
  expect(send).toHaveBeenLastCalledWith({ type: 'endTurn', player: bot });
  expect(vi.getTimerCount()).toBe(0);
  runner.stop();
});

it.each(['mulligan', 'turn', 'discover'] as const)('halts after two rejections during %s', phase => {
  const state = fixture();
  const bot = state.activePlayer;
  if (phase === 'mulligan') state.pendingChoices = [{ kind: 'mulligan', player: bot }];
  if (phase === 'discover') {
    state.players[bot].manaCrystals = 10;
    const card = createCardInstance(state.nextInstanceId++, 'mage-08');
    state.players[bot].hand.push(card);
    Object.assign(state, dispatch(state, { type: 'playCard', player: bot,
      instanceId: card.instanceId }, catalog).state);
  }
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const send = vi.fn(() => false), failed = vi.fn();
  const runner = createBotRunner({ read: () => ({ state, bot }), catalog,
    act: send, error: () => 'rejected', onFailure: failed });
  runner.update();
  vi.runAllTimers();
  runner.update();
  vi.runAllTimers();
  expect(send).toHaveBeenCalledTimes(2);
  expect(failed).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});

it('stops the game after fallback failure, keeps the human side and resets on a new match', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const realDispatch = engine.dispatch;
  const reject = vi.spyOn(engine, 'dispatch').mockImplementation((state, action, cards) =>
    action.type === 'mulligan' && action.player === 0
      ? { state, events: [], error: 'rejected' } : realDispatch(state, action, cards));
  newMatch('bot'); skipAnimations(); vi.runAllTimers();
  expect(botBusy.value).toBe(false);
  expect(botFailure.value).toBe(true);
  expect(inputBusy.value).toBe(true);
  expect(viewer.value).toBe(1);
  expect(shownViewer.value).toBe(1);
  expect(actions.value).toEqual([]);
  vi.runAllTimers();
  expect(vi.getTimerCount()).toBe(0);
  reject.mockRestore();
  expect(act({ type: 'mulligan', player: 0, replace: [] })).toBe(false);
  expect(act({ type: 'mulligan', player: 1, replace: [] })).toBe(false);
  newMatch('bot'); skipAnimations(); vi.runAllTimers();
  expect(botFailure.value).toBe(false);
  expect(viewer.value).toBe(1);
  keepHand();
  if (!botBusy.value) pass();
  expect(botBusy.value).toBe(true);
});

it('stops when no fallback choice exists', () => {
  const state = fixture(), bot = state.activePlayer;
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(ai, 'chooseAction').mockImplementation(() => { throw new Error('failed'); });
  vi.spyOn(engine, 'legalActions').mockReturnValue([]);
  state.pendingChoices = [{ kind: 'mulligan', player: bot }];
  const send = vi.fn(() => false), failed = vi.fn();
  const runner = createBotRunner({ read: () => ({ state, bot }), catalog,
    act: send, error: () => undefined, onFailure: failed });
  runner.update();
  expect(send).not.toHaveBeenCalled();
  expect(failed).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});
