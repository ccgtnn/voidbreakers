import { catalog } from './catalog';
import { expect, test } from 'vitest';
import { createMatchState, dispatch } from '../../src/engine/index';

function started() {
  const deck = Array.from({ length: 30 }, (_, index) => `card-${index}`);
  return dispatch(createMatchState(), { type: 'startMatch', seed: 42, decks: [deck, deck] }, catalog);
}

test('inactive endTurn returns an error without changing state or existing events', () => {
  const initial = started();
  // A pending death must not be resolved before the actor is authorized.
  initial.state.players[0].hero.damage = 30;
  const snapshot = structuredClone(initial);
  const player = initial.state.activePlayer === 0 ? 1 : 0;
  const result = dispatch(initial.state, { type: 'endTurn', player }, catalog);
  expect(result.error).toBeDefined();
  expect(result.state).toBe(initial.state);
  expect(result.events).toEqual([]);
  expect(initial).toEqual(snapshot);
});

test('either player may concede at any turn and their opponent wins', () => {
  for (const player of [0, 1] as const) {
    for (const advance of [false, true]) {
      const initial = started();
      const state = advance
        ? dispatch(initial.state, { type: 'endTurn', player: initial.state.activePlayer }, catalog).state
        : initial.state;
      const snapshot = structuredClone(state);
      const result = dispatch(state, { type: 'concede', player }, catalog);
      const winner = player === 0 ? 1 : 0;
      expect(result.error).toBeUndefined();
      expect(result.state.winner).toBe(winner);
      expect(result.events).toEqual([{ type: 'matchEnded', winner }]);
      expect(state).toEqual(snapshot);
    }
  }
});
