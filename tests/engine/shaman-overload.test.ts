import { expect, test } from 'vitest';
import { createEffectApi, dispatch, legalActions } from '../../src/engine/index';
import { cloneState } from '../../src/engine/clone';
import { act, cards, end, fixture, hero, put } from './shaman-fixture';

test('overload accumulates in a working copy, locks mana on the next own turn and expires', () => {
  const state = fixture(4);
  const first = act(state, put(state, 'overload'));
  expect(first.events).toContainEqual({ type: 'overloaded', player: 0, amount: 2 });
  expect(state.players[0].overloadPending).toBeUndefined();
  expect(first.state.players[0].overloadPending).toBe(2);
  expect(first.state.players[0].manaLocked).toBeUndefined();

  const second = act(first.state, put(first.state, 'overload')).state;
  expect(second.players[0].overloadPending).toBe(4);
  const opponent = end(second);
  expect(opponent.events.some(event => event.type === 'manaLocked')).toBe(false);
  expect(opponent.state.players[0].overloadPending).toBe(4);

  const own = end(opponent.state);
  expect(own.events.filter(event => event.type === 'manaLocked')).toEqual([
    { type: 'manaLocked', player: 0, amount: 4 },
  ]);
  expect(own.state.players[0]).toMatchObject({ manaCrystals: 5, manaLocked: 4, manaSpent: 0 });
  expect(own.state.players[0].overloadPending).toBeUndefined();
  const costTwo = put(own.state, 'two');
  expect(legalActions(own.state, cards, 0)).not.toContainEqual(costTwo);
  expect(dispatch(own.state, costTwo, cards)).toEqual({ state: own.state, events: [], error: 'Not enough mana' });
  expect(legalActions(own.state, cards, 0)).not.toContainEqual({ type: 'heroPower', player: 0 });

  const nextOpponent = end(own.state);
  expect(nextOpponent.state.players[0].manaLocked).toBeUndefined();
  const unlocked = end(nextOpponent.state);
  expect(unlocked.events.some(event => event.type === 'manaLocked')).toBe(false);
  expect(legalActions(unlocked.state, cards, 0)).toContainEqual(costTwo);
});

test('two locked crystals apply at the ten-crystal cap; temporary mana and spent mana count', () => {
  const state = fixture();
  const played = act(state, put(state, 'overload')).state;
  const own = end(end(played).state);
  expect(own.events).toContainEqual({ type: 'manaLocked', player: 0, amount: 2 });
  expect(own.state.players[0]).toMatchObject({ manaCrystals: 10, manaLocked: 2 });
  const nine = put(own.state, 'nine');
  expect(legalActions(own.state, cards, 0)).not.toContainEqual(nine);

  const source = hero();
  createEffectApi(own.state, cards, []).addModifier({ kind: 'player', player: 0 },
    'tempMana', 'add', 1, 'thisTurn', source);
  expect(legalActions(own.state, cards, 0)).toContainEqual(nine);
  const spent = act(own.state, nine).state;
  expect(legalActions(spent, cards, 0)).not.toContainEqual({ type: 'heroPower', player: 0 });
  const again = act(own.state, put(own.state, 'overload')).state;
  expect(cloneState(again).players[0]).toMatchObject({ overloadPending: 2, manaLocked: 2 });
});

test('overload above the available crystals still allows free cards and blocks paid actions', () => {
  const state = fixture(2);
  const first = act(state, put(state, 'overload')).state;
  const second = act(first, put(first, 'overload')).state;
  const own = end(end(second).state).state;
  expect(own.players[0]).toMatchObject({ manaCrystals: 3, manaLocked: 4 });
  const free = put(own, 'free');
  expect(legalActions(own, cards, 0)).toContainEqual(free);
  expect(legalActions(own, cards, 0)).not.toContainEqual(put(own, 'two'));
  act(own, free);
});
