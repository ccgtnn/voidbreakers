import { expect, test } from 'vitest';
import type { Effect } from '../../src/effects/index';
import { createCardInstance, createEffectApi, createMatchState, dispatch, legalActions } from '../../src/engine/index';
import type { Action, MatchState } from '../../src/engine/index';
import { availableMana } from '../../src/engine/state';
import { cloneState } from '../../src/engine/clone';
import { definition } from './catalog';

const growth: Effect = { type: 'gainManaCrystal', count: 1, full: false };
const spell = (id: string, effects: Effect[], cost = 0, overload = 0) => definition(id, {
  type: 'spell', cost, overload, abilities: [{ trigger: { on: 'spell' }, effects }],
});
const cards = new Map([
  spell('growth', [growth], 2),
  spell('free-growth', [growth]),
  spell('fill-growth', [{ type: 'createCard', cardId: 'filler', zone: 'hand' }, growth]),
  spell('temporary', [{ type: 'modifyStat', target: 'friendlyPlayer', stat: 'tempMana',
    op: 'add', value: 1, duration: 'thisTurn' }]),
  spell('overload', [], 0, 2),
  spell('two', [], 2), spell('three', [], 3), spell('filler', []),
].map(card => [card.id, card]));
function fixture(mana = 4) {
  const state = createMatchState();
  state.turn = 3;
  state.players[0].manaCrystals = mana;
  for (const owner of state.players) owner.stats.drawsPerTurn.base = 0;
  state.players[0].deck = [createCardInstance(state.nextInstanceId++, 'filler')];
  return state;
}
function act(state: MatchState, action: Action) {
  const result = dispatch(state, action, cards);
  expect(result.error).toBeUndefined();
  return result;
}
function put(state: MatchState, id: string) {
  createEffectApi(state, cards, []).createCard(0, id, 'hand');
  return { type: 'playCard' as const, player: 0 as const, instanceId: state.players[0].hand.at(-1)!.instanceId };
}
const play = (state: MatchState, id: string) => act(state, put(state, id));
const end = (state: MatchState) => act(state, { type: 'endTurn', player: state.activePlayer }).state;

test('paid growth raises permanent capacity, preserves available mana and fills next own turn', () => {
  const state = fixture();
  const action = put(state, 'growth');
  const before = structuredClone(state);
  const result = act(state, action);
  const owner = result.state.players[0];
  expect(state).toEqual(before);
  expect(owner).toMatchObject({ manaCrystals: 5, manaSpent: 3 });
  expect(availableMana(owner)).toBe(2);
  expect(owner.counters.manaSpentThisTurn).toBe(2);
  expect(result.events).toContainEqual({ type: 'manaGained', player: 0, amount: 1, manaCrystals: 5 });
  const two = put(result.state, 'two');
  const three = put(result.state, 'three');
  expect(legalActions(result.state, cards, 0)).toContainEqual(two);
  expect(legalActions(result.state, cards, 0)).not.toContainEqual(three);
  expect(dispatch(result.state, three, cards).error).toBe('Not enough mana');
  const opponent = end(result.state);
  expect(opponent.players[0]).toMatchObject({ manaCrystals: 5, manaSpent: 3 });
  const own = end(opponent);
  expect(own.players[0]).toMatchObject({ manaCrystals: 6, manaSpent: 0 });
  expect(availableMana(own.players[0])).toBe(6);
});

test('nine to ten gains an empty crystal without drawing, then fills at the cap', () => {
  const result = play(fixture(9), 'free-growth');
  expect(result.state.players[0]).toMatchObject({ manaCrystals: 10, manaSpent: 1 });
  expect(availableMana(result.state.players[0])).toBe(9);
  expect(result.events.some(event => event.type === 'cardDrawn')).toBe(false);
  const own = end(end(result.state));
  expect(own.players[0].manaCrystals).toBe(10);
  expect(availableMana(own.players[0])).toBe(10);
});

test('at the cap one crystal becomes exactly one ordinary draw', () => {
  const result = play(fixture(10), 'growth');
  expect(result.state.players[0]).toMatchObject({ manaCrystals: 10, manaSpent: 2, fatigue: 0 });
  expect(result.events.filter(event => event.type === 'cardDrawn')).toHaveLength(1);
  expect(result.events.some(event => event.type === 'manaGained')).toBe(false);
  expect(result.state.players[0].deck).toHaveLength(0);
  expect(result.state.players[0].hand.map(card => card.cardId)).toEqual(['filler']);
});

test('cap draw burns exactly one card with a full hand', () => {
  const state = fixture(10);
  const action = put(state, 'fill-growth');
  for (let i = 0; i < 9; i++) put(state, 'filler');
  const result = act(state, action);
  expect(result.state.players[0].hand).toHaveLength(10);
  expect(result.state.players[0].deck).toHaveLength(0);
  expect(result.events.filter(event => event.type === 'cardBurned')).toHaveLength(1);
  expect(result.events.some(event => event.type === 'cardDrawn')).toBe(false);
});

test.each([false, true])('cap draw with an empty deck applies fatigue; full hand=%s', fullHand => {
  const state = fixture(10);
  state.players[0].deck = [];
  const action = put(state, fullHand ? 'fill-growth' : 'free-growth');
  if (fullHand) for (let i = 0; i < 9; i++) put(state, 'filler');
  const result = act(state, action);
  expect(result.state.players[0]).toMatchObject({ manaCrystals: 10, manaSpent: 0, fatigue: 1 });
  expect(result.state.players[0].hero.damage).toBe(1);
  expect(result.events.filter(event => event.type === 'fatigueDamage')).toEqual([
    { type: 'fatigueDamage', player: 0, amount: 1 },
  ]);
});

test('uses the existing modified maximum rather than a hardcoded ten', () => {
  const state = fixture(4);
  createEffectApi(state, cards, []).addModifier({ kind: 'player', player: 0 }, 'maxMana',
    'set', 5, 'permanent', { kind: 'hero', player: 0 });
  const first = play(state, 'free-growth');
  expect(first.state.players[0].manaCrystals).toBe(5);
  const second = play(first.state, 'free-growth');
  expect(second.state.players[0].manaCrystals).toBe(5);
  expect(second.events.filter(event => event.type === 'cardDrawn')).toHaveLength(1);
});

test('temporary mana, current locks and pending overload remain independent of empty capacity', () => {
  let state = fixture(4);
  state.players[0].manaLocked = 1;
  state = play(state, 'temporary').state;
  expect(availableMana(state.players[0])).toBe(4);
  state = play(state, 'overload').state;
  state = play(state, 'growth').state;
  expect(state.players[0]).toMatchObject({ manaCrystals: 5, manaSpent: 3, manaLocked: 1, overloadPending: 2 });
  expect(availableMana(state.players[0])).toBe(2);
  expect(state.players[0].counters.manaSpentThisTurn).toBe(2);
  const copy = cloneState(state);
  expect(copy.players[0]).toEqual(state.players[0]);
  copy.players[0].manaSpent++;
  expect(state.players[0].manaSpent).toBe(3);
  const opponent = end(state);
  expect(availableMana(opponent.players[0])).toBe(2);
  const own = end(opponent);
  expect(own.players[0]).toMatchObject({ manaCrystals: 6, manaSpent: 0, manaLocked: 2 });
  expect(own.players[0].overloadPending).toBeUndefined();
  expect(availableMana(own.players[0])).toBe(4);
});


test('locks exceeding capacity stay blocking after growth; temporary mana can fund a paid card', () => {
  let state = fixture(1);
  state.players[0].manaLocked = 4;
  state = play(state, 'free-growth').state;
  expect(state.players[0]).toMatchObject({ manaCrystals: 2, manaSpent: 1, manaLocked: 4 });
  expect(availableMana(state.players[0])).toBe(0);
  const two = put(state, 'two');
  expect(dispatch(state, two, cards).error).toBe('Not enough mana');
  state.players[0].manaLocked = 0;
  state = play(state, 'temporary').state;
  expect(availableMana(state.players[0])).toBe(2);
  expect(availableMana(act(state, two).state.players[0])).toBe(0);
});

test('cap replacement still draws while overload blocks mana and temporary mana exceeds the cap', () => {
  let state = fixture(10);
  state.players[0].manaLocked = 2;
  state = play(state, 'temporary').state;
  const result = play(state, 'free-growth');
  expect(result.state.players[0]).toMatchObject({ manaCrystals: 10, manaSpent: 0, manaLocked: 2 });
  expect(availableMana(result.state.players[0])).toBe(9);
  expect(result.events.filter(event => event.type === 'cardDrawn')).toHaveLength(1);
});

test('fatigue from the cap replacement resolves lethal damage through dispatch', () => {
  const state = fixture(10);
  state.players[0].deck = [];
  state.players[0].hero.damage = 29;
  const result = play(state, 'free-growth');
  expect(result.state.players[0].fatigue).toBe(1);
  expect(result.state.winner).toBe(1);
});
