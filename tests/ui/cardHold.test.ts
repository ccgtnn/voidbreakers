import { afterEach, expect, it, vi } from 'vitest';
import { createCardHold } from '../../src/ui/game/cardHold';

afterEach(() => vi.useRealTimers());
it.each(['touch', 'pen'])('opens %s preview at 450ms and closes on release', type => {
  vi.useFakeTimers();
  const open = vi.fn(), close = vi.fn();
  const hold = createCardHold(open, close);
  hold.start(type);
  vi.advanceTimersByTime(449);
  expect(open).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(open).toHaveBeenCalledOnce();
  hold.end();
  expect(close).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});
it('movement cancels pending inspection, and mouse never starts a long press', () => {
  vi.useFakeTimers();
  const open = vi.fn(), hold = createCardHold(open, vi.fn());
  hold.start('touch'); hold.move();
  vi.advanceTimersByTime(500);
  hold.start('mouse');
  vi.advanceTimersByTime(500);
  expect(open).not.toHaveBeenCalled();
});
it('release before 450ms leaves no delayed preview', () => {
  vi.useFakeTimers();
  const open = vi.fn(), hold = createCardHold(open, vi.fn());
  hold.start('touch'); hold.end();
  vi.advanceTimersByTime(500);
  expect(open).not.toHaveBeenCalled();
});
