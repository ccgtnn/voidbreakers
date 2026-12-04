import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { botPauseFixture } from './botPauseFixture';

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(0); });
afterEach(() => {
  expect(vi.getTimerCount()).toBe(0);
  vi.restoreAllMocks(); vi.useRealTimers();
});
it('pauses before any decision even without an active animation', () => {
  const f = botPauseFixture(), r = f.runner;
  r.pause(); r.update(); vi.advanceTimersByTime(10000);
  expect(f.choose).not.toHaveBeenCalled(); expect(f.send).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
  r.resume();
  expect(f.choose).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(699); expect(f.send).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1); expect(f.send).toHaveBeenCalledExactlyOnceWith(f.action);
});
it('keeps the hand intent and the exact remaining 450 ms without recomputing', () => {
  const f = botPauseFixture(), r = f.runner;
  r.update(); vi.advanceTimersByTime(250); r.pause();
  expect(f.onIntent).toHaveBeenCalledExactlyOnceWith({ player: 0, position: 0 });
  vi.advanceTimersByTime(10000); r.update();
  expect(f.choose).toHaveBeenCalledOnce(); expect(f.send).not.toHaveBeenCalled();
  expect(f.onIntent).toHaveBeenCalledOnce(); expect(vi.getTimerCount()).toBe(0);
  r.resume(); vi.advanceTimersByTime(449); expect(f.send).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(f.send).toHaveBeenCalledExactlyOnceWith(f.action);
  expect(f.choose).toHaveBeenCalledOnce(); expect(f.onIntent).toHaveBeenLastCalledWith(null);
});
it('makes repeated pause/resume idempotent over several cycles', () => {
  const f = botPauseFixture(), r = f.runner;
  r.update(); r.resume();
  for (let i = 0; i < 3; i++) {
    vi.advanceTimersByTime(100); r.pause(); r.pause();
    vi.advanceTimersByTime(1000); r.resume(); r.resume();
    expect(vi.getTimerCount()).toBe(1);
  }
  vi.advanceTimersByTime(399); expect(f.send).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1); expect(f.send).toHaveBeenCalledOnce();
  expect(f.choose).toHaveBeenCalledOnce();
});
it.each([false, true])('invalidates changed state on resume, update notified=%s', notified => {
  const f = botPauseFixture(), r = f.runner;
  r.update(); vi.advanceTimersByTime(250); r.pause(); f.replace();
  const fresh = { type: 'heroPower', player: 0 } as const; f.choose.mockReturnValue(fresh);
  if (notified) { r.update(); expect(f.onIntent).toHaveBeenLastCalledWith(null); }
  vi.advanceTimersByTime(10000); expect(f.choose).toHaveBeenCalledOnce();
  r.resume(); expect(f.choose).toHaveBeenCalledTimes(2);
  vi.advanceTimersByTime(699); expect(f.send).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1); expect(f.send).toHaveBeenCalledExactlyOnceWith(fresh);
});
it.each(['side', 'menu', 'end'] as const)('discards a paused decision on %s', change => {
  const f = botPauseFixture(), r = f.runner;
  r.update(); r.pause();
  if (change === 'side') f.side(1); else if (change === 'menu') f.side(null); else f.end();
  r.resume(); vi.runAllTimers();
  expect(f.send).not.toHaveBeenCalled(); expect(f.choose).toHaveBeenCalledOnce();
  expect(f.onIntent).toHaveBeenLastCalledWith(null); r.stop();
});
it('freezes the animation poll and waits the remainder before making one decision', () => {
  const f = botPauseFixture(), r = f.runner;
  f.animate(true); r.update(); vi.advanceTimersByTime(20); r.pause();
  f.animate(false); vi.advanceTimersByTime(10000); r.update();
  expect(f.choose).not.toHaveBeenCalled();
  r.resume(); vi.advanceTimersByTime(29); expect(f.choose).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1); expect(f.choose).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(699); expect(f.send).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1); expect(f.send).toHaveBeenCalledOnce();
});
it('retains a busy action through a paused retry instead of repeating chooseAction', () => {
  const f = botPauseFixture(), r = f.runner;
  f.send.mockReturnValueOnce('busy'); r.update(); vi.advanceTimersByTime(720); r.pause();
  vi.advanceTimersByTime(10000); expect(f.send).toHaveBeenCalledOnce();
  r.resume(); vi.advanceTimersByTime(29); expect(f.send).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(1); expect(f.send).toHaveBeenCalledTimes(2);
  expect(f.send.mock.calls[0]).toEqual(f.send.mock.calls[1]); expect(f.choose).toHaveBeenCalledOnce();
});
it('keeps the result of a synchronous search that pauses the runner', () => {
  const f = botPauseFixture(), r = f.runner;
  f.choose.mockImplementationOnce(() => { r.pause(); return f.action; });
  r.update(); vi.advanceTimersByTime(10000); r.update();
  expect(f.choose).toHaveBeenCalledOnce(); expect(f.send).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
  r.resume(); vi.advanceTimersByTime(699); expect(f.send).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1); expect(f.send).toHaveBeenCalledOnce();
});
it('ignores a cleared callback during pause and after resume', () => {
  const f = botPauseFixture(), r = f.runner, timeout = vi.spyOn(globalThis, 'setTimeout');
  r.update(); const old = timeout.mock.calls.at(-1)![0] as () => void;
  vi.advanceTimersByTime(250); r.pause(); old();
  vi.advanceTimersByTime(10000); r.resume(); old();
  expect(f.choose).toHaveBeenCalledOnce(); expect(f.send).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(1);
  vi.advanceTimersByTime(450); expect(f.send).toHaveBeenCalledOnce();
});
it('stop clears pause, intent and callbacks before a fresh match decision', () => {
  const f = botPauseFixture(), r = f.runner, timeout = vi.spyOn(globalThis, 'setTimeout');
  r.update(); const old = timeout.mock.calls.at(-1)![0] as () => void;
  r.pause(); r.stop(); r.resume(); old();
  expect(vi.getTimerCount()).toBe(0); expect(f.onIntent).toHaveBeenLastCalledWith(null);
  f.replace(); r.update(); old();
  expect(f.choose).toHaveBeenCalledTimes(2); expect(vi.getTimerCount()).toBe(1);
  vi.advanceTimersByTime(699); expect(f.send).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1); expect(f.send).toHaveBeenCalledOnce();
});
