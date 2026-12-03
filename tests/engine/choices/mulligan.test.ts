import { expect, test } from 'vitest';
import { createCatalog, getDeck } from '../../../src/content/index';
import { createMatchState, dispatch } from '../../../src/engine/index';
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

test.each([false, true])('multiple replacements preserve instances and event order; last=%s', (last) => {
  let initial = start();
  const player = initial.state.activePlayer;
  if (last) initial = dispatch(initial.state, { type: 'mulligan', player: player === 0 ? 1 : 0, replace: [] }, catalog);
  const owner = initial.state.players[player];
  const allIds = [...owner.hand, ...owner.deck].map((card) => card.instanceId).sort((a, b) => a - b);
  const replace = owner.hand.slice(0, 2).map((card) => card.instanceId);
  const action = { type: 'mulligan' as const, player, replace };
  const snapshot = structuredClone(initial.state);
  const result = dispatch(initial.state, action, catalog);
  expect(result.error).toBeUndefined();
  expect(result.state.players[player].hand).toHaveLength(owner.hand.length + Number(last));
  expect(result.state.players[player].deck).toHaveLength(owner.deck.length - Number(last));
  expect(result.events.filter((event) => event.type === 'cardDrawn' && event.player === player)).toHaveLength(2 + Number(last));
  expect(result.events.slice(0, 3)).toEqual([
    ...owner.deck.slice(0, 2).map((card) => ({ type: 'cardDrawn', player, card })),
    { type: 'mulliganDone', player, replace },
  ]);
  expect(result.state.rng).not.toEqual(initial.state.rng);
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

test('seed 20 replaces Frost instance 39 from starter decks before returning it to the deck', () => {
  const cards = createCatalog();
  const initial = dispatch(createMatchState(), { type: 'startMatch', seed: 20,
    decks: [getDeck('starter-virgil')!.cards, getDeck('starter-soladris')!.cards] }, cards);
  const selected = initial.state.players[1].hand[0]!;
  expect(selected).toMatchObject({ cardId: 'mage-06', instanceId: 39 });
  const replacement = initial.state.players[1].deck[0]!;
  const result = dispatch(initial.state, { type: 'mulligan', player: 1, replace: [39] }, cards);
  expect(result.error).toBeUndefined();
  expect(result.events).toEqual([
    { type: 'cardDrawn', player: 1, card: replacement },
    { type: 'mulliganDone', player: 1, replace: [39] },
  ]);
  expect(replacement.instanceId).not.toBe(39);
  expect(result.state.players[1].deck).toContainEqual(selected);
  expect(result.state.players[1].hand).not.toContainEqual(selected);
});

test('another copy of the same card can replace it, and the held instance can be the first normal draw', () => {
  const initial = start();
  const player = initial.state.activePlayer;
  const owner = initial.state.players[player];
  const selected = owner.hand[0]!;
  const copy = owner.deck[0]!;
  owner.deck = [copy];
  const result = dispatch(initial.state, { type: 'mulligan', player, replace: [selected.instanceId] }, catalog);
  expect(result.error).toBeUndefined();
  expect(copy.cardId).toBe(selected.cardId);
  expect(copy.instanceId).not.toBe(selected.instanceId);
  expect(result.events).toEqual([
    { type: 'cardDrawn', player, card: copy },
    { type: 'mulliganDone', player, replace: [selected.instanceId] },
  ]);
  expect(result.state.players[player].deck).toEqual([selected]);
  const done = dispatch(result.state, { type: 'mulligan', player: player === 0 ? 1 : 0, replace: [] }, catalog);
  expect(done.error).toBeUndefined();
  expect(done.events.filter((event) => event.type === 'cardDrawn' && event.player === player)).toEqual([
    { type: 'cardDrawn', player, card: selected },
  ]);
  expect(done.state.players[player].hand).toContainEqual(selected);
});

test('short decks allow starting and keeping, but reject replacements without enough cards', () => {
  const deck = Array(4).fill('unit') as string[];
  const initial = dispatch(createMatchState(), { type: 'startMatch', seed: 42, decks: [deck, deck] }, catalog);
  expect(initial.error).toBeUndefined();
  const state = initial.state;
  const second = state.activePlayer === 0 ? 1 : 0;
  expect(state.players[second].hand).toHaveLength(4);
  expect(state.players[second].deck).toEqual([]);
  expect(state.players[second].fatigue).toBe(0);
  const snapshot = structuredClone(state);
  const rejected = dispatch(state, { type: 'mulligan', player: second,
    replace: [state.players[second].hand[0]!.instanceId] }, catalog);
  expect(rejected.error).toBeDefined();
  expect(rejected.events).toEqual([]);
  expect(rejected.state).toBe(state);
  expect(rejected.state).toEqual(snapshot);
  expect(rejected.state.rng).toEqual(snapshot.rng);
  expect(rejected.state.pendingChoices).toEqual(snapshot.pendingChoices);
  expect(rejected.state.players[second].fatigue).toBe(0);
  const kept = dispatch(rejected.state, { type: 'mulligan', player: second, replace: [] }, catalog);
  expect(kept.error).toBeUndefined();
  expect(kept.events).toEqual([{ type: 'mulliganDone', player: second, replace: [] }]);
  expect(kept.state.rng).toEqual(snapshot.rng);
  expect(kept.state.players[second]).toEqual(snapshot.players[second]);
  expect(kept.state.pendingChoices).toEqual([{ kind: 'mulligan', player: state.activePlayer }]);
});
