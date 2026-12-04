import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as ai from '../../src/ai/index';
import { createCardInstance, type Action, type PlayerId } from '../../src/engine/index';
import { createBotRunner, type BotHandIntent, type BotActResult } from '../../src/ui/game/botRunner';
import { createAnimationPlayback } from '../../src/ui/game/animationPlayback';
import { catalog } from '../../src/ui/game/catalog';
import { ready } from './animationFixture';
import { uniformSpeeds } from './speedFixture';

beforeEach(() => vi.useFakeTimers());
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });
function fixture() {
  let state = ready(), bot: PlayerId | null = 0;
  state.players[0].hand = ['neutral-01', 'neutral-02', 'neutral-01']
    .map(id => createCardInstance(state.nextInstanceId++, id));
  const action: Action = { type: 'playCard', player: 0, instanceId: state.players[0].hand[2]!.instanceId };
  const choose = vi.spyOn(ai, 'chooseAction').mockReturnValue(action);
  let touch: BotHandIntent | null = null, busy = false;
  const send = vi.fn<(action: Action) => BotActResult>(() => { bot = null; return 'applied'; });
  const runner = createBotRunner({ read: () => ({ state, bot }), catalog,
    act: send, error: () => undefined, isAnimating: () => busy,
    onIntent: next => { touch = next; } });
  return { runner, send, choose, action, touch: () => touch,
    animate: (next: boolean) => { busy = next; },
    replace: () => { state = structuredClone(state); },
    side: (next: PlayerId | null) => { bot = next; },
    end: () => { state = { ...state, winner: 1 }; } };
}
it('touches exactly the future played position during the existing 700 ms', () => {
  const f = fixture(); f.runner.update();
  expect(f.touch()).toEqual({ player: 0, position: 2 });
  for (let i = 0; i < 5; i++) f.runner.update();
  vi.advanceTimersByTime(699);
  expect(f.choose).toHaveBeenCalledOnce(); expect(f.send).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(f.send).toHaveBeenCalledExactlyOnceWith(f.action);
  expect(f.touch()).toBeNull(); expect(vi.getTimerCount()).toBe(0);
});
it('retains one decision through busy retries and a new active queue', () => {
  const f = fixture();
  f.send.mockReturnValueOnce('busy');
  f.runner.update(); vi.advanceTimersByTime(700);
  expect(f.touch()).toEqual({ player: 0, position: 2 });
  f.animate(true); vi.advanceTimersByTime(1000);
  expect(f.send).toHaveBeenCalledOnce(); expect(f.choose).toHaveBeenCalledOnce();
  f.animate(false); vi.advanceTimersByTime(50);
  expect(f.send).toHaveBeenCalledTimes(2);
  expect(f.send.mock.calls[0]).toEqual(f.send.mock.calls[1]);
  expect(f.touch()).toBeNull(); expect(vi.getTimerCount()).toBe(0);
});
it.each(['replace', 'stop', 'side', 'end'] as const)('discards an obsolete intent on %s', change => {
  const f = fixture(); f.runner.update(); vi.advanceTimersByTime(300);
  if (change === 'side') f.side(1); else if (change === 'end') f.end();
  else if (change === 'stop') f.runner.stop(); else f.replace();
  f.runner.update();
  if (change === 'replace') {
    expect(f.choose).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(400); expect(f.send).not.toHaveBeenCalled();
    f.runner.stop();
  } else if (change === 'stop') f.runner.stop();
  vi.runAllTimers();
  expect(f.send).not.toHaveBeenCalled(); expect(f.touch()).toBeNull();
  expect(vi.getTimerCount()).toBe(0);
});
it('rejects an old state even without an update notification', () => {
  const f = fixture(); f.runner.update(); f.replace();
  vi.advanceTimersByTime(700);
  expect(f.send).not.toHaveBeenCalled(); expect(f.choose).toHaveBeenCalledTimes(2);
  f.runner.stop(); expect(vi.getTimerCount()).toBe(0);
});
it('ignores an already queued callback from the previous generation', () => {
  const f = fixture(), timeout = vi.spyOn(globalThis, 'setTimeout');
  f.runner.update();
  const old = timeout.mock.calls.at(-1)![0] as () => void;
  f.runner.stop(); f.replace(); f.runner.update();
  old();
  expect(f.send).not.toHaveBeenCalled(); expect(vi.getTimerCount()).toBe(1);
  vi.advanceTimersByTime(700);
  expect(f.send).toHaveBeenCalledOnce(); expect(vi.getTimerCount()).toBe(0);
});
it('does not publish a decision if stop runs during chooseAction', () => {
  const f = fixture();
  f.choose.mockImplementation(() => { f.runner.stop(); return f.action; });
  f.runner.update();
  expect(f.touch()).toBeNull(); expect(f.send).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
});
it.each(['heroPower', 'endTurn', 'attack', 'choose', 'mulligan'] as const)('has no hand touch for %s', type => {
  const f = fixture();
  f.choose.mockReturnValue({ type, player: 0 } as Action);
  f.runner.update(); expect(f.touch()).toBeNull();
  vi.advanceTimersByTime(700); expect(f.send).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});
it('waits for actual FLIP release before searching and starting the pause', () => {
  const state = ready(), playback = createAnimationPlayback(state, () => uniformSpeeds(1));
  playback.startSteps(state, state, [{ kind: 'move', items: [], duration: 100 }]);
  const release = playback.retainMotion();
  const choose = vi.spyOn(ai, 'chooseAction').mockReturnValue({ type: 'endTurn', player: 0 });
  let done = false;
  const send = vi.fn(() => { done = true; return true; });
  const runner = createBotRunner({ read: () => ({ state, bot: done ? null : 0 }), catalog,
    act: send, error: () => undefined, isAnimating: () => playback.busy.value });
  runner.update(); vi.advanceTimersByTime(1000);
  expect(choose).not.toHaveBeenCalled();
  release(); vi.advanceTimersByTime(50);
  expect(choose).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(699); expect(send).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1); expect(send).toHaveBeenCalledOnce();
  runner.stop(); playback.skip(); expect(vi.getTimerCount()).toBe(0);
});
