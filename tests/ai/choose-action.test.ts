import { expect, test, vi } from 'vitest';
import { chooseAction } from '../../src/ai/index';
import { evaluate } from '../../src/ai/evaluate';
import * as engine from '../../src/engine/index';
import { createRng, shuffle } from '../../src/shared/index';
import { apply, catalog, hand, opening, ready, unit } from './fixture';

test('visible lethal attacks the enemy hero', () => {
  const state = ready();
  state.players[1].hero.damage = engine.getStat(state.players[1].hero.maxHealth) - 3;
  const attacker = unit(state, 0, 3, 3);
  const action = chooseAction(state, catalog, 0);
  expect(action).toEqual({ type: 'attack', player: 0,
    attacker: { kind: 'minion', player: 0, instanceId: attacker.instanceId, zone: 'board' },
    defender: { kind: 'hero', player: 1 } });
  expect(apply(state, action).winner).toBe(0);
});

test('taunt permits a profitable trade and prevents attacking the hero', () => {
  const state = ready();
  unit(state, 0, 4, 5);
  const defender = unit(state, 1, 1, 3, true);
  const action = chooseAction(state, catalog, 0);
  expect(engine.legalActions(state, catalog, 0)).toContainEqual(action);
  expect(action).toMatchObject({ type: 'attack', defender: { kind: 'minion', instanceId: defender.instanceId } });
});

test.each([[6, 6], [1, 6]])('4/4 declines the unprofitable attack into %i/%i taunt', (attack, health) => {
  const state = ready();
  unit(state, 0, 4, 4); unit(state, 1, attack, health, true);
  expect(chooseAction(state, catalog, 0)).toEqual({ type: 'endTurn', player: 0 });
});

test('spends three available mana instead of immediately ending the turn', () => {
  const state = ready();
  state.players[0].manaCrystals = 3;
  hand(state, 0, [1, 2, 3]);
  expect(chooseAction(state, catalog, 0).type).toBe('playCard');
});

test('mulligan replaces exactly cards costing more than three', () => {
  const state = opening(), player = state.activePlayer;
  hand(state, player, [1, 3, 4, 7]);
  const action = chooseAction(state, catalog, player);
  expect(action).toEqual({ type: 'mulligan', player,
    replace: state.players[player].hand.slice(2).map((card) => card.instanceId) });
  expect(() => apply(state, action)).not.toThrow();
});

test('does not mutate state; equal state and seed produce equal actions', () => {
  const state = ready();
  hand(state, 0, [1, 2, 3]); state.players[0].manaCrystals = 3;
  const before = structuredClone(state);
  const action = chooseAction(state, catalog, 0, { seed: 9 });
  expect(state).toEqual(before);
  expect(chooseAction(structuredClone(state), catalog, 0, { seed: 9 })).toEqual(action);
});

test('root simulations get the same reseeded, shuffled copy', () => {
  const state = ready(); unit(state, 0, 3, 3);
  const expected = structuredClone(state);
  expected.rng = createRng(7);
  expected.players[0].deck = shuffle(expected.players[0].deck.sort((a, b) => a.instanceId - b.instanceId), expected.rng);
  expected.players[1].deck = shuffle(expected.players[1].deck.sort((a, b) => a.instanceId - b.instanceId), expected.rng);
  const spy = vi.spyOn(engine, 'dispatch');
  try {
    chooseAction(state, catalog, 0, { seed: 7 });
    expect(spy.mock.calls.length).toBeGreaterThan(0);
    const roots = engine.legalActions(expected, catalog, 0).length;
    for (const [copy] of spy.mock.calls.slice(0, roots)) {
      expect(copy).toEqual(expected);
      expect(copy).not.toBe(state);
    }
  } finally { spy.mockRestore(); }
});

test('evaluation reads only opponent hand count and never their deck', () => {
  const state = ready(); unit(state, 0, 2, 3);
  const before = structuredClone(state);
  const expected = evaluate(state, catalog, 0);
  expect(evaluate(state, catalog, 1)).toBe(-expected);
  expect(state).toEqual(before);
  Object.defineProperty(state.players[1], 'deck', { get() { throw new Error('hidden deck'); } });
  state.players[1].hand = new Proxy(state.players[1].hand, { get(target, property) {
    if (property !== 'length') throw new Error('hidden hand');
    return target.length;
  } });
  expect(evaluate(state, catalog, 0)).toBe(expected);
});

test('opponent deck order cannot change the chosen action', () => {
  const first = ready(); unit(first, 0, 3, 3);
  const second = structuredClone(first);
  second.players[1].deck.reverse();
  expect(second.players[1].deck).toEqual(first.players[1].deck.slice().reverse());
  const action = chooseAction(first, catalog, 0, { seed: 11 });
  expect(chooseAction(second, catalog, 0, { seed: 11 })).toEqual(action);
});

test('discover evaluates every option and retains the first equal score', () => {
  const state = ready();
  const options = [...catalog.keys()].slice(0, 3);
  state.pendingChoices = [{ kind: 'discover', player: 0, options, then: [],
    source: { kind: 'hero', player: 0 }, sourceType: 'heroPower' }];
  const spy = vi.spyOn(engine, 'dispatch');
  try {
    expect(chooseAction(state, catalog, 0)).toEqual({ type: 'choose', player: 0, index: 0 });
    expect(spy).toHaveBeenCalledTimes(3);
  } finally { spy.mockRestore(); }
});

test('dispatch budget stops at 2000 and returns the best evaluated legal action', () => {
  const state = ready();
  // A genuine large discover choice exercises the cap without mocking legalActions.
  const cardId = [...catalog.keys()][0]!;
  state.pendingChoices = [{ kind: 'discover', player: 0, options: Array(2001).fill(cardId), then: [],
    source: { kind: 'hero', player: 0 }, sourceType: 'heroPower' }];
  const spy = vi.spyOn(engine, 'dispatch');
  try {
    const action = chooseAction(state, catalog, 0);
    expect(engine.legalActions(state, catalog, 0)).toContainEqual(action);
    expect(action).toEqual({ type: 'choose', player: 0, index: 0 });
    expect(spy).toHaveBeenCalledTimes(2000);
  } finally { spy.mockRestore(); }
});


test('lethal attack is evaluated before more than 500 playCard candidates', () => {
  const state = ready();
  const attacker = unit(state, 0, 3, 3);
  for (let i = 0; i < 5; i++) unit(state, 0, 0, 1);
  for (let i = 0; i < 7; i++) unit(state, 1, 1, 1);
  state.players[1].hero.damage = engine.getStat(state.players[1].hero.maxHealth) - 3;
  state.players[0].manaCrystals = 10;
  state.players[0].hand = Array.from({ length: 10 }, () =>
    engine.createCardInstance(state.nextInstanceId++, 'neutral-01'));
  const candidates = engine.legalActions(state, catalog, 0)
    .filter((action) => action.type === 'playCard');
  expect(candidates.length).toBeGreaterThan(500);

  expect(chooseAction(state, catalog, 0)).toMatchObject({ type: 'attack',
    attacker: { instanceId: attacker.instanceId }, defender: { kind: 'hero', player: 1 } });
});

test.each([0, -1, 1.5, NaN, Infinity])('rejects invalid planner limit %s', (value) => {
  for (const key of ['budget', 'depth', 'width'] as const) {
    expect(() => chooseAction(ready(), catalog, 0, { [key]: value })).toThrow(RangeError);
  }
});

test('depth one evaluates exactly the root actions', () => {
  const state = ready(); unit(state, 0, 3, 4);
  const actions = engine.legalActions(state, catalog, 0);
  const spy = vi.spyOn(engine, 'dispatch');
  try {
    expect(actions).toContainEqual(chooseAction(state, catalog, 0, { depth: 1, width: 1 }));
    expect(spy).toHaveBeenCalledTimes(actions.length);
  } finally { spy.mockRestore(); }
});
