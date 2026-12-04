import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { effectScope, watch } from 'vue';
import { createCardInstance, type Action } from '../../src/engine/index';
import { createSandboxPresentation, match, shown, animationAfter, animationStep, animationEvents,
  animationBusy, lastEvents, skipAnimations, goToMenu } from '../../src/ui/game/store';
import { useHistory } from '../../src/ui/game/useHistory';
import { impactDisplay } from '../../src/ui/game/animationView';
import { ready } from './animationFixture';

beforeEach(() => vi.useFakeTimers());
afterEach(() => { goToMenu(); expect(vi.getTimerCount()).toBe(0); vi.useRealTimers(); });
function fixture() {
  const before = ready();
  const cards = Array.from({ length: 3 }, () => createCardInstance(before.nextInstanceId++, 'mage-06'));
  before.players[0].hand.push(...cards);
  const sandbox = createSandboxPresentation(); sandbox.load(before);
  const actions: Action[] = cards.map(card => ({ type: 'playCard', player: 0, instanceId: card.instanceId,
    target: { kind: 'hero', player: 1 } }));
  return { before, sandbox, actions };
}
it.each([false, true])('isolates dispatch snapshots/events and publishes every history entry once, skip=%s', skip => {
  const { before, sandbox, actions } = fixture();
  const scope = effectScope(), history = scope.run(() => useHistory())!;
  const busy: boolean[] = [], seen: number[] = [];
  const stop = watch(animationBusy, value => busy.push(value), { flush: 'sync' });
  const stopStep = watch(animationStep, step => {
    if (step?.kind === 'impact') seen.push(impactDisplay({ kind: 'hero', player: 1 })!.health);
  }, { flush: 'sync' });
  expect(sandbox.act(actions[0]!)).toBe(true);
  const first = animationStep.value, a = match.value, eventsA = lastEvents.value;
  expect(sandbox.act(actions[1]!)).toBe(true); const b = match.value;
  expect(sandbox.act(actions[2]!)).toBe(true); const c = match.value;
  expect(animationStep.value).toBe(first); expect(shown.value).toBe(before);
  expect(animationAfter.value).toBe(a); expect(animationEvents.value).toEqual(eventsA);
  expect(animationAfter.value.players[0].hand).toHaveLength(2);
  expect(lastEvents.value).not.toBe(eventsA); expect(history.value).toEqual([]);
  if (skip) skipAnimations(); else vi.runAllTimers();
  expect(shown.value).toBe(c); expect(animationAfter.value).toBe(c);
  expect(b.players[0].hand).toHaveLength(1);
  expect(history.value).toHaveLength(3);
  expect(new Set(history.value.map(e => e.id)).size).toBe(3);
  expect(busy).toEqual([true, false]);
  if (!skip) expect(seen).toEqual([27, 24, 21]);
  vi.runAllTimers(); expect(history.value).toHaveLength(3);
  stop(); stopStep(); scope.stop();
});
it('a rejected dispatch leaves the active packet, tail and event delivery untouched', () => {
  const { sandbox, actions } = fixture();
  expect(sandbox.act(actions[0]!)).toBe(true);
  const active = animationStep.value, events = lastEvents.value;
  expect(sandbox.act(actions[0]!)).toBe(false);
  expect(animationStep.value).toBe(active); expect(lastEvents.value).toBe(events);
  expect(sandbox.act(actions[1]!)).toBe(true); const final = match.value;
  vi.runAllTimers(); expect(shown.value).toBe(final);
  expect(animationBusy.value).toBe(false);
});
