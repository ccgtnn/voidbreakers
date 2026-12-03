import { afterEach, expect, test, vi } from 'vitest';
import { createEffectApi, dispatch, type Action } from '../../src/engine/index';
import { createTurnTimeout } from '../../src/ui/game/turnTimeout';
import { catalog } from '../../src/ui/game/catalog';
import { ready } from './animationFixture';

afterEach(() => vi.useRealTimers());
test.each([0, 0.5, 0.99])('discover uses legal actions and injected random %s, then waits for its animation', random => {
  vi.useFakeTimers();
  let state = ready(), busy = true;
  const api = createEffectApi(state, catalog, []);
  api.discover!(0, { class: 'mage', cardType: 'spell' }, [], {
    api, player: 0, source: { kind: 'hero', player: 0 }, sourceType: 'spell',
  });
  const choice = state.pendingChoices[0]!;
  if (choice.kind !== 'discover') throw new Error('Expected discover');
  expect(choice.options).toHaveLength(3);
  const act = vi.fn((action: Action) => {
    expect(busy).toBe(false);
    const result = dispatch(state, action, catalog);
    expect(result.error).toBeUndefined(); state = result.state;
    busy = true; // Choosing also queues an animation.
    return true;
  });
  const cancelSelection = vi.fn();
  const timeout = createTurnTimeout({ read: () => state, catalog, act, random: () => random,
    isAnimating: () => busy, isCurrent: () => state.turn === 3, cancelSelection, onFailure: vi.fn() });
  timeout.start(); timeout.start();
  expect(cancelSelection).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(10_000); expect(act).not.toHaveBeenCalled();
  busy = false; vi.advanceTimersByTime(50);
  const index = Math.floor(random * 3);
  expect(act).toHaveBeenCalledExactlyOnceWith({ type: 'choose', player: 0, index });
  expect(state.players[0].hand[0]!.cardId).toBe(choice.options[index]);
  vi.advanceTimersByTime(5000); expect(act).toHaveBeenCalledOnce();
  busy = false; vi.advanceTimersByTime(50);
  expect(act).toHaveBeenLastCalledWith({ type: 'endTurn', player: 0 });
  vi.advanceTimersByTime(5000); timeout.start(); expect(act).toHaveBeenCalledTimes(2);
  timeout.stop();
});

test.each(['stop', 'stale'] as const)('pending timeout is cancelled by %s', reason => {
  vi.useFakeTimers();
  const act = vi.fn(), state = ready();
  let current = true;
  const timeout = createTurnTimeout({ read: () => state, catalog, act, random: () => 0,
    cancelSelection: vi.fn(), isAnimating: () => true, isCurrent: () => current, onFailure: vi.fn() });
  timeout.start();
  if (reason === 'stop') timeout.stop(); else current = false;
  vi.advanceTimersByTime(5000);
  expect(act).not.toHaveBeenCalled(); expect(vi.getTimerCount()).toBe(0);
});

test('reports when no legal timeout action exists', () => {
  const state = ready(), act = vi.fn(), onFailure = vi.fn();
  state.pendingChoices.push({ kind: 'mulligan', player: 0 });
  const timeout = createTurnTimeout({ read: () => state, catalog, act, random: () => 0,
    cancelSelection: vi.fn(), isAnimating: () => false, isCurrent: () => true, onFailure });
  timeout.start();
  expect(act).not.toHaveBeenCalled();
  expect(onFailure).toHaveBeenCalledExactlyOnceWith('no action');
});
