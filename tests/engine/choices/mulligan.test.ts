import { expect, test } from 'vitest';
import { dispatch } from '../../../src/engine/index';
import { catalog, start } from './fixture';

test('start deals 3/4 and offers both mulligans, without coin, mana or turn start', () => {
  const result = start();
  const { state } = result;
  const first = state.activePlayer, second = first === 0 ? 1 : 0;
  expect(state.turn).toBe(0);
  expect(state.players[first].hand).toHaveLength(3);
  expect(state.players[second].hand).toHaveLength(4);
  expect(state.pendingChoices).toEqual([{ kind: 'mulligan', player: first }, { kind: 'mulligan', player: second }]);
  expect(state.players.map((owner) => owner.manaCrystals)).toEqual([0, 0]);
  expect(state.players.flatMap((owner) => owner.hand).some((card) => card.cardId === 'coin')).toBe(false);
  expect(result.events.filter((event) => event.type === 'mulliganOffered')).toHaveLength(2);
  expect(result.events.some((event) => event.type === 'turnStarted')).toBe(false);
});

test.each([false, true])('zero replacements allow either player to answer first; reversed=%s', (reversed) => {
  const initial = start();
  const first = initial.state.activePlayer, second = first === 0 ? 1 : 0;
  const order = reversed ? [second, first] as const : [first, second] as const;
  const one = dispatch(initial.state, { type: 'mulligan', player: order[0], replace: [] }, catalog);
  expect(one.error).toBeUndefined(); expect(one.state.turn).toBe(0);
  expect(one.state.players[order[0]].hand).toEqual(initial.state.players[order[0]].hand);
  expect(one.state.players[order[0]].deck).toEqual(initial.state.players[order[0]].deck);
  expect(one.state.rng).toEqual(initial.state.rng);
  expect(dispatch(one.state, { type: 'mulligan', player: order[0], replace: [] }, catalog).error).toBeDefined();
  const done = dispatch(one.state, { type: 'mulligan', player: order[1], replace: [] }, catalog);
  expect(done.state.pendingChoices).toEqual([]);
  expect(done.state.turn).toBe(1);
  expect(done.state.players[first].hand).toHaveLength(4);
  expect(done.state.players[second].hand).toHaveLength(5);
  expect(done.state.players[second].hand.at(-1)!.cardId).toBe('coin');
  expect(done.state.players[first].hand.some((card) => card.cardId === 'coin')).toBe(false);
  expect(done.events.filter((event) => event.type === 'turnStarted')).toHaveLength(1);
  expect(dispatch(done.state, { type: 'mulligan', player: order[1], replace: [] }, catalog).error).toBeDefined();
});

test('replacing several cards reshuffles and draws the same number, preserving all instance IDs', () => {
  const initial = start();
  const player = initial.state.activePlayer;
  const owner = initial.state.players[player];
  const allIds = [...owner.hand, ...owner.deck].map((card) => card.instanceId).sort((a, b) => a - b);
  const replace = owner.hand.slice(0, 2).map((card) => card.instanceId);
  const action = { type: 'mulligan' as const, player, replace };
  const snapshot = structuredClone(initial.state);
  const result = dispatch(initial.state, action, catalog);
  expect(result.error).toBeUndefined();
  expect(result.state.players[player].hand).toHaveLength(owner.hand.length);
  expect(result.state.players[player].deck).toHaveLength(owner.deck.length);
  expect(result.events.filter((event) => event.type === 'cardDrawn')).toHaveLength(2);
  expect(result.events).toContainEqual({ type: 'mulliganDone', player, replace });
  const next = result.state.players[player];
  expect([...next.hand, ...next.deck].map((card) => card.instanceId).sort((a, b) => a - b)).toEqual(allIds);
  expect(initial.state).toEqual(snapshot);
  expect(dispatch(initial.state, action, catalog)).toEqual(result);
});

test('invalid replacements and normal actions before both mulligans return unchanged errors', () => {
  const state = start().state;
  const player = state.activePlayer, card = state.players[player].hand[0]!;
  for (const action of [
    { type: 'mulligan' as const, player, replace: [card.instanceId, card.instanceId] },
    { type: 'mulligan' as const, player, replace: [999] },
    { type: 'endTurn' as const, player },
    { type: 'playCard' as const, player, instanceId: card.instanceId },
    { type: 'choose' as const, player, index: 0 },
    { type: 'startMatch' as const, seed: 42, decks: [[], []] as [string[], string[]] },
  ]) {
    const result = dispatch(state, action, catalog);
    expect(result.error).toBeDefined(); expect(result.state).toBe(state); expect(result.events).toEqual([]);
  }
  expect(dispatch(state, { type: 'concede', player }, catalog).state.winner).toBe(player === 0 ? 1 : 0);
});
