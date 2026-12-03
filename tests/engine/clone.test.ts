import { expect, test } from 'vitest';
import { cloneState } from '../../src/engine/clone';
import { createMatchState } from '../../src/engine/index';

test('working copy matches structuredClone and preserves aliases without sharing input', () => {
  const state = createMatchState();
  state.players[0].hero.stats.attack = state.players[1].hero.stats.attack;
  state.players[0].counters = Object.fromEntries([['__proto__', 3], ['a', 2]]);
  state.players[0].hand.push({ instanceId: 1, cardId: 'test', stats: {} });
  Object.defineProperty(state.players[0].hand[0], 'destroyed', { value: undefined, enumerable: true });
  const copy = cloneState(state);
  expect(copy).toStrictEqual(structuredClone(state));
  expect(copy.players[0].hero.stats.attack).toBe(copy.players[1].hero.stats.attack);
  copy.players[0].hero.stats.attack.base = 9;
  copy.players[0].hand[0]!.stats.cost = { base: 3, modifiers: [] };
  expect(state.players[0].hero.stats.attack.base).toBe(0);
  expect(state.players[0].hand[0]!.stats).toEqual({});
});
