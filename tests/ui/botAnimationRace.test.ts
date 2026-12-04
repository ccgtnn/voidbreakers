import { uniformSpeeds } from './speedFixture';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as ai from '../../src/ai/index';
import * as engine from '../../src/engine/index';
import { createBotRunner } from '../../src/ui/game/botRunner';
import { createAnimationPlayback } from '../../src/ui/game/animationPlayback';
import { catalog } from '../../src/ui/game/catalog';
import { act, actions, animationBusy, botFailure, goToMenu, inputBusy, lastError, lastEvents,
  match, newMatch, shownViewer, skipAnimations, viewer } from '../../src/ui/game/store';
import { play, ready } from './animationFixture';

beforeEach(() => vi.useFakeTimers());
afterEach(() => { goToMenu(); vi.restoreAllMocks(); vi.useRealTimers(); });
it('waits for the flag when the wall-clock deadline has passed but playback is still busy', () => {
  const before = ready(), result = play(before, 'mage-06', { target: { kind: 'hero', player: 1 } });
  const playback = createAnimationPlayback(before, () => uniformSpeeds(1));
  playback.start(before, result.state, result.events);
  vi.setSystemTime(Date.now() + 10_000); // Browser callbacks have not run despite the clock jump.
  expect(playback.remaining()).toBe(0);
  expect(playback.busy.value).toBe(true);
  const choose = vi.spyOn(ai, 'chooseAction').mockReturnValue({ type: 'endTurn', player: 0 });
  let done = false;
  const send = vi.fn(() => { expect(playback.busy.value).toBe(false); done = true; return 'applied' as const; });
  const failed = vi.fn();
  const runner = createBotRunner({ read: () => ({ state: result.state, bot: done ? null : 0 }), catalog,
    act: send, error: () => undefined, isAnimating: () => playback.busy.value, onFailure: failed });
  runner.update();
  vi.advanceTimersByTime(1549);
  expect(choose).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(playback.busy.value).toBe(false);
  vi.advanceTimersByTime(699);
  expect(send).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(send).toHaveBeenCalledOnce();
  expect(failed).not.toHaveBeenCalled();
  runner.stop(); playback.skip();
});
it('busy rejections do not log errors, fail, or consume the 40-decision budget', () => {
  const state = ready(), failed = vi.fn(), log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const choose = vi.spyOn(ai, 'chooseAction').mockReturnValue({ type: 'heroPower', player: 0 });
  let attempts = 0;
  const send = vi.fn((_action: engine.Action) => ++attempts <= 45 ? 'busy' as const : 'applied' as const);
  const runner = createBotRunner({ read: () => ({ state, bot: 0 }), catalog,
    act: send, error: () => undefined, isAnimating: () => false, onFailure: failed });
  runner.update();
  vi.advanceTimersByTime(700 + 50 * 45);
  // One decision survives every busy response; the next decision follows success.
  expect(choose).toHaveBeenCalledTimes(2);
  expect(send).toHaveBeenCalledTimes(46);
  expect(send.mock.calls.every(([action]) => action.type === 'heroPower')).toBe(true);
  expect(log).not.toHaveBeenCalled();
  expect(failed).not.toHaveBeenCalled();
  runner.stop();
});
it('retries a busy fallback without another AI decision or failure', () => {
  const state = ready(), failed = vi.fn(), skip = vi.fn();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const choose = vi.spyOn(ai, 'chooseAction').mockReturnValue({ type: 'heroPower', player: 0 });
  const send = vi.fn<(action: engine.Action) => 'rejected' | 'busy' | 'applied'>()
    .mockReturnValueOnce('rejected').mockReturnValueOnce('busy').mockReturnValue('applied');
  const runner = createBotRunner({ read: () => ({ state, bot: 0 }), catalog, act: send,
    error: () => 'engine rejected', skipAnimations: skip, onFailure: failed });
  runner.update(); vi.advanceTimersByTime(700);
  expect(send).toHaveBeenLastCalledWith({ type: 'endTurn', player: 0 });
  expect(skip).toHaveBeenCalledOnce();
  expect(failed).not.toHaveBeenCalled();
  vi.advanceTimersByTime(700);
  expect(send).toHaveBeenCalledTimes(3);
  expect(choose).toHaveBeenCalledOnce();
  expect(failed).not.toHaveBeenCalled();
  runner.stop();
});
function humanTurn() {
  newMatch('bot'); skipAnimations(); vi.runAllTimers();
  expect(act({ type: 'mulligan', player: viewer.value, replace: [] })).toBe(true);
  vi.runAllTimers();
  expect(match.value.activePlayer).toBe(1);
}
it('store returns busy without dispatch or an error while an animation is playing', () => {
  humanTurn();
  const owner = match.value.players[1]; owner.manaCrystals = 10; owner.manaSpent = 0;
  const card = engine.createCardInstance(match.value.nextInstanceId++, 'mage-06'); owner.hand.push(card);
  expect(act({ type: 'playCard', player: 1, instanceId: card.instanceId, target: { kind: 'hero', player: 0 } })).toBe(true);
  expect(animationBusy.value).toBe(true);
  const events = lastEvents.value;
  const dispatch = vi.spyOn(engine, 'dispatch');
  expect(act({ type: 'endTurn', player: 0 }, 'bot')).toBe('busy');
  expect(dispatch).not.toHaveBeenCalled();
  expect(lastEvents.value).toBe(events);
  expect(lastError.value).toBeUndefined();
  expect(botFailure.value).toBe(false);
  skipAnimations();
  expect(act({ type: 'endTurn', player: 0 }, 'bot')).toBe('inactive');
});
it('a real AI action rejection attempts endTurn; a rejected endTurn stops the game on the human side', () => {
  humanTurn();
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(ai, 'chooseAction').mockReturnValue({ type: 'playCard', player: 0, instanceId: -1 });
  const realDispatch = engine.dispatch;
  const dispatch = vi.spyOn(engine, 'dispatch').mockImplementation((state, action, cards) =>
    action.type === 'endTurn' && action.player === 0 ? { state, events: [], error: 'endTurn rejected' }
      : realDispatch(state, action, cards));
  expect(act({ type: 'endTurn', player: 1 })).toBe(true);
  skipAnimations(); vi.advanceTimersByTime(750);
  expect(dispatch.mock.calls.some(([, action]) => action.type === 'endTurn' && action.player === 0)).toBe(true);
  expect(botFailure.value).toBe(true);
  expect(animationBusy.value).toBe(false);
  expect(viewer.value).toBe(1); expect(shownViewer.value).toBe(1);
  expect(inputBusy.value).toBe(true); expect(actions.value).toEqual([]);
  expect(act({ type: 'endTurn', player: 0 })).toBe(false);
  expect(act({ type: 'endTurn', player: 1 })).toBe(false);
  expect(log).toHaveBeenCalled();
  goToMenu();
  expect(botFailure.value).toBe(false);
  expect(vi.getTimerCount()).toBe(0);
});
