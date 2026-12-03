import { afterEach, expect, test, vi } from 'vitest';
import { effectScope, shallowRef } from 'vue';
import { DEFAULT_SETTINGS } from '../../src/meta/index';
import { createTurnTimer } from '../../src/ui/game/turnTimer';
import { useTurnTimer } from '../../src/ui/game/useTurnTimer';
import { ready } from './animationFixture';

afterEach(() => vi.useRealTimers());
test('timer boundaries, rope fraction, explicit start and reset', () => {
  const timer = createTurnTimer(60, 15);
  expect(timer.read(100_000).phase).toBe('hidden');
  timer.start(1000);
  expect(timer.read(1000)).toEqual({ remaining: 60_000, phase: 'hidden', fraction: 1 });
  expect(timer.read(45_999).phase).toBe('hidden');
  expect(timer.read(46_000)).toEqual({ remaining: 15_000, phase: 'rope', fraction: 1 });
  expect(timer.read(53_500).fraction).toBe(0.5);
  expect(timer.read(61_000)).toEqual({ remaining: 0, phase: 'expired', fraction: 0 });
  expect(timer.remaining(100_000)).toBe(0);
  timer.reset();
  expect(timer.read(100_000).phase).toBe('hidden');
  timer.start(200_000);
  expect(timer.remaining(200_000)).toBe(60_000);
});

test('composable expires once, resets on turns and stops on menu and scope disposal', () => {
  vi.useFakeTimers(); vi.setSystemTime(0);
  const state = shallowRef(ready()), active = shallowRef(true), expire = vi.fn(), reset = vi.fn();
  const scope = effectScope();
  const reading = scope.run(() => useTurnTimer({
    read: () => ({ state: state.value, active: active.value, bot: null, settings: DEFAULT_SETTINGS.turnTimer }),
    now: Date.now, expire, reset,
  }))!;
  vi.advanceTimersByTime(45_000); expect(reading.value.phase).toBe('rope');
  vi.advanceTimersByTime(15_000); expect(expire).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(1000); expect(expire).toHaveBeenCalledOnce();
  state.value = { ...state.value, turn: 4, activePlayer: 1 };
  expect(reading.value.phase).toBe('hidden');
  vi.advanceTimersByTime(60_000); expect(expire).toHaveBeenCalledTimes(2);
  active.value = false;
  expect(reading.value.phase).toBe('hidden');
  expect(vi.getTimerCount()).toBe(0);
  scope.stop(); expect(reset).toHaveBeenCalled();
});

test.each(['disabled', 'bot', 'mulligan', 'winner'] as const)('%s does not start a timer', reason => {
  vi.useFakeTimers();
  const state = ready(), expire = vi.fn(), scope = effectScope();
  if (reason === 'mulligan') state.pendingChoices.push({ kind: 'mulligan', player: 0 });
  if (reason === 'winner') state.winner = 0;
  scope.run(() => useTurnTimer({
    read: () => ({ state, active: true, bot: reason === 'bot' ? 0 : null,
      settings: { ...DEFAULT_SETTINGS.turnTimer, enabled: reason !== 'disabled' } }),
    now: Date.now, expire, reset: vi.fn(),
  }));
  vi.advanceTimersByTime(120_000);
  expect(expire).not.toHaveBeenCalled(); expect(vi.getTimerCount()).toBe(0);
  scope.stop();
});
