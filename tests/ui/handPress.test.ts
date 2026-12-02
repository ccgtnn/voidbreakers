import { afterEach, expect, it, vi } from 'vitest';
import { createHandPress } from '../../src/ui/game/handPress';

afterEach(() => vi.useRealTimers());
it.each(['pointerup', 'pointercancel', 'contextmenu'])('pins a long preview and resets the gesture on %s', () => {
  vi.useFakeTimers();
  const open = vi.fn(), close = vi.fn();
  const press = createHandPress(open, close);
  press.start();
  vi.advanceTimersByTime(450);
  expect(open).toHaveBeenCalledOnce();
  expect(press.isLongPressed()).toBe(true);
  press.end();
  expect(press.isLongPressed()).toBe(false);
  expect(press.isPinned()).toBe(true);
  expect(press.choose()).toBe(false);
  expect(close).not.toHaveBeenCalled();
  press.dismiss(); // outside pointer or global Escape
  expect(close).toHaveBeenCalledOnce();
  expect(press.isPinned()).toBe(false);
  expect(press.choose()).toBe(true);
  press.start(); press.end();
  expect(press.choose()).toBe(true);
  expect(vi.getTimerCount()).toBe(0);
});
it('cancels a pending long press after movement or unmount', () => {
  vi.useFakeTimers();
  const open = vi.fn();
  const press = createHandPress(open, vi.fn());
  press.start(); press.cancelTimer();
  vi.runAllTimers();
  expect(open).not.toHaveBeenCalled();
});
