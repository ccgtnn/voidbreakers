import { expect, test, vi } from 'vitest';
import { requiresTarget, runEffects, validTargets } from '../../src/effects/index';
import type { Effect, EntityRef } from '../../src/effects/index';
import { card, context, enemy, FakeApi, friend, source } from './fake';

test('random picks different targets deterministically and never calls Math.random', () => {
  const forbidden = vi.spyOn(Math, 'random').mockImplementation(() => { throw new Error('ambient RNG'); });
  try {
    const effect: Effect = { type: 'damage', target: { type: 'random', filter: { kind: 'minion' }, count: 2 }, amount: 2 };
    const apis = [new FakeApi(), new FakeApi()];
    for (const api of apis) runEffects([effect], context(api));
    expect(apis[0]!.writes()).toEqual(apis[1]!.writes());
    expect(apis[0]!.writes()).toEqual([['damage', source, friend, 2], ['damage', source, source, 2]]);
    expect(forbidden).not.toHaveBeenCalled();
  } finally { forbidden.mockRestore(); }
});

test('random caps count at candidates and skips zero or empty selections', () => {
  const api = new FakeApi();
  runEffects([{ type: 'destroy', target: { type: 'random', filter: { side: 'enemy' }, count: 99 } },
    { type: 'destroy', target: { type: 'random', filter: {}, count: 0 } },
    { type: 'destroy', target: { type: 'random', filter: { kind: 'weapon' }, count: 2 } },
  ], context(api));
  expect(api.writes()).toEqual([['destroy', enemy]]);
  expect(api.calls.filter(([name]) => name === 'random')).toHaveLength(1);
});

test('split is deterministic, uses single points and adds spell damage once to total', () => {
  const effect: Effect = { type: 'damage', target: { type: 'all', filter: { kind: 'minion' } }, amount: 3, split: true };
  const apis = [new FakeApi(), new FakeApi()];
  for (const api of apis) runEffects([effect], context(api, { sourceType: 'spell' }));
  expect(apis[0]!.writes()).toEqual(apis[1]!.writes());
  expect(apis[0]!.writes()).toEqual([friend, source, enemy, friend, source].map((target) => ['damage', source, target, 1]));
  expect(apis[0]!.calls.filter(([name]) => name === 'spellDamage')).toHaveLength(1);
});

test('split re-queries after deaths and stops when no eligible target remains', () => {
  const api = new FakeApi();
  const original = api.damage.bind(api);
  api.damage = (from, target, amount) => {
    original(from, target, amount);
    api.entities = api.entities.filter(({ ref }) => ref !== target);
  };
  runEffects([{ type: 'damage', target: { type: 'all', filter: { side: 'enemy' } }, amount: 9, split: true }], context(api));
  expect(api.writes()).toEqual([['damage', source, enemy, 1]]);
  expect(api.calls.filter(([name]) => name === 'query')).toHaveLength(2);
});

test('explicit card pools use api.random; empty pool skips and positions are forwarded', () => {
  const apis = [new FakeApi(), new FakeApi()];
  for (const api of apis) runEffects([
    { type: 'createCard', pool: ['a', 'b', 'c'], zone: 'deck', position: 'random' },
    { type: 'createCard', pool: [], zone: 'hand' },
    { type: 'createCard', cardId: 'a', zone: 'deck', position: 'top' },
  ], context(api));
  expect(apis[0]!.writes()).toEqual(apis[1]!.writes());
  expect(apis[0]!.writes()).toEqual([
    ['createCard', 0, 'c', 'deck', 'random'], ['createCard', 0, 'a', 'deck', 'top'],
  ]);
});

test('chosenAndAdjacent delegates neighbourhood to query and keeps primary first', () => {
  const api = new FakeApi();
  const right: EntityRef = { kind: 'minion', player: 0, instanceId: 4, zone: 'board' };
  api.entities.push({ ref: right });
  runEffects([{ type: 'heal', target: { type: 'chosenAndAdjacent', filter: { kind: 'minion' } }, amount: 2 }],
    context(api, { chosenTarget: friend }));
  expect(api.writes()).toEqual([friend, source, right].map((target) => ['heal', target, 2]));
  expect(api.calls.some(([name, filter]) => name === 'query' && (filter as { adjacentTo?: EntityRef }).adjacentTo === friend)).toBe(true);
});

test('validTargets forwards full filter and returns only wounded enemy minions', () => {
  const api = new FakeApi();
  api.entities[1]!.damaged = true;
  api.entities[2]!.damaged = true;
  api.entities.push({ ref: { kind: 'hero', player: 1 }, damaged: true },
    { ref: { kind: 'minion', player: 1, instanceId: 7, zone: 'board' } });
  const filter = { side: 'enemy', kind: 'minion', damaged: true } as const;
  const definition = card({ abilities: [{ trigger: { on: 'spell' }, effects: [
    { type: 'heal', target: { type: 'chosen', filter }, amount: 3 },
  ] }] });
  expect(requiresTarget(definition)).toBe(true);
  expect(validTargets(definition, context(api))).toEqual([enemy]);
  expect(api.calls[0]!.slice(0, 2)).toEqual(['query', filter]);
  runEffects(definition.abilities[0]!.effects, context(api, { chosenTarget: friend }));
  expect(api.writes()).toEqual([]);
});

test('play targets intersect filters including nested branches; passive triggers do not ask at play', () => {
  const api = new FakeApi();
  api.entities[1]!.attack = 5;
  const definition = card({ abilities: [{ trigger: { on: 'battlecry' }, effects: [
    { type: 'damage', target: { type: 'chosen', filter: { side: 'enemy' } }, amount: 1 },
    { type: 'if', condition: { type: 'counterAtLeast', name: 'played', value: 1 }, then: [
      { type: 'destroy', target: { type: 'chosen', filter: { attackAtLeast: 4 } } },
    ] },
  ] }] });
  expect(validTargets(definition, context(api))).toEqual([enemy]);
  definition.abilities[0]!.trigger.on = 'deathrattle';
  expect(requiresTarget(definition)).toBe(false);
  expect(validTargets(definition, context(api))).toEqual([]);
  expect(requiresTarget(card())).toBe(false);
});
