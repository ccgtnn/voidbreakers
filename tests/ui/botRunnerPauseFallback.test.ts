import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { botPauseFixture } from './botPauseFixture';

beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(0);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  expect(vi.getTimerCount()).toBe(0);
  vi.restoreAllMocks(); vi.useRealTimers();
});
it('freezes a busy fallback retry with its remaining delay', () => {
  const f = botPauseFixture(), r = f.runner;
  f.send.mockReturnValueOnce('rejected').mockReturnValueOnce('busy');
  r.update(); vi.advanceTimersByTime(950); r.pause();
  expect(f.send).toHaveBeenCalledTimes(2); expect(f.skip).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(10000); r.update();
  expect(f.send).toHaveBeenCalledTimes(2); expect(f.skip).toHaveBeenCalledOnce();
  r.resume(); vi.advanceTimersByTime(449); expect(f.send).toHaveBeenCalledTimes(2);
  vi.advanceTimersByTime(1); expect(f.send).toHaveBeenCalledTimes(3);
  expect(f.send).toHaveBeenLastCalledWith({ type: 'endTurn', player: 0 });
  expect(f.choose).toHaveBeenCalledOnce(); expect(f.failed).not.toHaveBeenCalled();
});
it('freezes fallback after a search error without searching again', () => {
  const f = botPauseFixture(), r = f.runner;
  f.choose.mockImplementationOnce(() => { throw new Error('search failed'); });
  r.update(); vi.advanceTimersByTime(200); r.pause(); vi.advanceTimersByTime(10000);
  expect(f.send).not.toHaveBeenCalled(); expect(f.skip).not.toHaveBeenCalled();
  r.resume(); vi.advanceTimersByTime(499); expect(f.send).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1); expect(f.send).toHaveBeenCalledExactlyOnceWith({ type: 'endTurn', player: 0 });
  expect(f.choose).toHaveBeenCalledOnce();
});
it('does not enter fallback if a rejection synchronously pauses the runner', () => {
  const f = botPauseFixture(), r = f.runner;
  f.send.mockImplementationOnce(() => { r.pause(); return 'rejected'; });
  r.update(); vi.advanceTimersByTime(10700);
  expect(f.send).toHaveBeenCalledOnce(); expect(f.skip).not.toHaveBeenCalled();
  r.resume(); vi.advanceTimersByTime(700);
  expect(f.send).toHaveBeenLastCalledWith({ type: 'endTurn', player: 0 });
});
it('preserves the 40-decision budget across pause', () => {
  const f = botPauseFixture(), r = f.runner;
  f.choose.mockReturnValue({ type: 'heroPower', player: 0 });
  f.send.mockImplementation(action => { if (action.type === 'endTurn') f.side(null); return 'applied'; });
  r.update(); vi.advanceTimersByTime(700 * 39 + 250); r.pause();
  vi.advanceTimersByTime(10000); r.update();
  expect(f.choose).toHaveBeenCalledTimes(40); expect(f.send).toHaveBeenCalledTimes(39);
  r.resume(); vi.advanceTimersByTime(450);
  expect(f.send).toHaveBeenCalledTimes(40);
  vi.advanceTimersByTime(700);
  expect(f.choose).toHaveBeenCalledTimes(40);
  expect(f.send).toHaveBeenLastCalledWith({ type: 'endTurn', player: 0 });
});
it.each(['animation', 'fallback'] as const)('stop cancels a paused %s callback permanently', stage => {
  const f = botPauseFixture(), r = f.runner, timeout = vi.spyOn(globalThis, 'setTimeout');
  if (stage === 'animation') f.animate(true);
  else f.choose.mockImplementationOnce(() => { throw new Error('search failed'); });
  r.update(); const old = timeout.mock.calls.at(-1)![0] as () => void;
  r.pause(); r.stop(); r.resume(); old(); vi.runAllTimers();
  expect(f.send).not.toHaveBeenCalled(); expect(f.skip).not.toHaveBeenCalled();
  expect(f.failed).not.toHaveBeenCalled();
});
it.each(['search', 'intent'] as const)('a synchronous stop during %s cannot schedule old work', stage => {
  const f = botPauseFixture(), r = f.runner;
  if (stage === 'search') f.choose.mockImplementationOnce(() => { r.stop(); throw new Error('cancelled search'); });
  else f.onIntent.mockImplementation(next => { if (next) r.stop(); });
  r.update(); r.resume(); vi.runAllTimers();
  expect(f.send).not.toHaveBeenCalled(); expect(f.skip).not.toHaveBeenCalled();
  expect(f.failed).not.toHaveBeenCalled();
});
it('keeps the immediate first mulligan when search synchronously pauses', () => {
  const f = botPauseFixture(), r = f.runner;
  f.mulligan();
  const action = { type: 'mulligan', player: 0, replace: [] } as const;
  f.choose.mockImplementationOnce(() => { r.pause(); return { ...action, replace: [] }; });
  r.update(); vi.advanceTimersByTime(10000);
  expect(f.send).not.toHaveBeenCalled();
  r.resume(); vi.advanceTimersByTime(0);
  expect(f.send).toHaveBeenCalledExactlyOnceWith(action);
  expect(f.choose).toHaveBeenCalledOnce();
});
