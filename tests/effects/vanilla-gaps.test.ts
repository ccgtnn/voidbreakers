import { expect, test } from 'vitest';
import {
  evaluateValue, requiresTarget, resolveAuraTargets, runEffects, validTargets,
} from '../../src/effects/index';
import type { Ability, Aura, Effect, EntityRef, Filter } from '../../src/effects/index';
import { card, context, enemy, FakeApi, friend, source } from './fake';

test('count multiplies unique enemies before max; missing multiplier preserves old result', () => {
  const api = new FakeApi();
  api.entities.push({ ref: { ...enemy, instanceId: 4 } }, { ref: { ...enemy, instanceId: 5 } }, { ref: enemy });
  const filter = { side: 'enemy', kind: 'minion' } as const;
  const ctx = context(api);
  expect(evaluateValue({ type: 'count', filter }, ctx)).toBe(3);
  expect(evaluateValue({ type: 'count', filter, multiplier: 2 }, ctx)).toBe(6);
  expect(evaluateValue({ type: 'count', filter, multiplier: 0 }, ctx)).toBe(0);
  expect(evaluateValue({ type: 'count', filter, multiplier: 0.5 }, ctx)).toBe(1.5);
  runEffects([{ type: 'gainArmor', amount: { type: 'count', filter, multiplier: 2, max: 5 } }], ctx);
  expect(api.writes()).toEqual([['gainArmor', 0, 5]]);
});

test('negated and positive frozen filters damage each enemy minion exactly once', () => {
  const api = new FakeApi();
  const frozen: EntityRef = { ...enemy, instanceId: 4 };
  api.entities.push({ ref: frozen, statuses: ['frozen'] },
    { ref: { kind: 'hero', player: 1 }, statuses: ['frozen'] });
  api.entities[2]!.statuses = ['frozen'];
  runEffects([
    { type: 'damage', target: { type: 'all', filter: { side: 'enemy', kind: 'minion', not: { status: 'frozen' } } }, amount: 1 },
    { type: 'damage', target: { type: 'all', filter: { side: 'enemy', kind: 'minion', status: 'frozen' } }, amount: 2 },
  ], context(api));
  expect(api.writes()).toEqual([['damage', source, enemy, 1], ['damage', source, frozen, 2]]);
});

test('validTargets and execution honor NOT of a conjunction, nested NOT and NOT of empty filter', () => {
  const api = new FakeApi();
  api.entities[1]!.statuses = ['frozen'];
  const targets = (filter: Filter) => card({ abilities: [{ trigger: { on: 'spell' }, effects: [
    { type: 'destroy', target: { type: 'chosen', filter } },
  ] }] });
  const definition = targets({ kind: 'minion', not: { side: 'enemy', status: 'frozen' } });
  expect(validTargets(definition, context(api))).toEqual([source, friend]);
  runEffects(definition.abilities[0]!.effects, context(api, { chosenTarget: enemy }));
  expect(api.writes()).toEqual([]);
  expect(validTargets(targets({ not: { not: { status: 'frozen' } } }), context(api))).toEqual([enemy]);
  expect(validTargets(targets({ not: {} }), context(api))).toEqual([]);
});

test('count and conditions share negation semantics without requiring host query to implement NOT', () => {
  const api = new FakeApi();
  api.entities[1]!.statuses = ['frozen'];
  const ctx = context(api, { chosenTarget: friend });
  expect(evaluateValue({ type: 'count', filter: { not: { status: 'frozen' } }, multiplier: 2 }, ctx)).toBe(4);
  runEffects([{ type: 'if', condition: { type: 'targetMatches', filter: { not: { status: 'frozen' } } },
    then: [{ type: 'draw', count: 1 }], else: [{ type: 'draw', count: 2 }] }], ctx);
  expect(api.writes()).toEqual([['draw', 0, 1]]);
  expect(api.calls.filter(([name]) => name === 'query').every(([, filter]) => !('not' in (filter as Filter)))).toBe(true);
});

test.each(['source', 'player'] as const)('addTrigger registers on %s, forwards once/source and never executes immediately', (owner) => {
  const api = new FakeApi();
  const ability: Ability = { trigger: { on: 'turnStart', whose: 'friendly' }, effects: [{ type: 'draw', count: 1 }] };
  runEffects([{ type: 'addTrigger', ability, owner, once: true },
    { type: 'addTrigger', ability, owner, once: false }], context(api, { player: 1 }));
  const ref = owner === 'source' ? source : { kind: 'player', player: 1 };
  expect(api.writes()).toEqual([['addTrigger', ref, ability, true, source], ['addTrigger', ref, ability, false, source]]);
});

test('freeze then register delayed damage; damage reads frozen enemies only when invoked later', () => {
  const api = new FakeApi();
  const filter = { side: 'enemy', kind: 'minion' } as const;
  const ability: Ability = { trigger: { on: 'turnStart', whose: 'friendly' }, effects: [
    { type: 'damage', amount: 2, target: { type: 'all', filter: { ...filter, status: 'frozen' } } },
  ] };
  runEffects([{ type: 'addStatus', target: { type: 'all', filter }, status: 'frozen', duration: 'permanent' },
    { type: 'addTrigger', ability, owner: 'player', once: true }], context(api));
  expect(api.writes()).toEqual([['addStatus', enemy, 'frozen', 'permanent', source],
    ['addTrigger', { kind: 'player', player: 0 }, ability, true, source]]);
  api.entities[1]!.statuses = ['frozen'];
  // Simulate engine dispatching the registered ability, after the source died.
  api.entities = api.entities.filter(({ ref }) => ref !== source);
  runEffects(ability.effects, context(api));
  expect(api.writes().slice(2)).toEqual([['damage', source, enemy, 2]]);
});

test('targets in a registered ability are deferred, not requested during battlecry', () => {
  const effects: Effect[] = [{ type: 'addTrigger', owner: 'player', once: true,
    ability: { trigger: { on: 'turnStart' }, effects: [
      { type: 'destroy', target: { type: 'chosen', filter: { kind: 'minion' } } },
    ] } }];
  const definition = card({ abilities: [{ trigger: { on: 'battlecry' }, effects }] });
  expect(requiresTarget(definition)).toBe(false);
  expect(validTargets(definition, context())).toEqual([]);
});

test.each(['whileDamaged', 'opponentTurn'] as const)('self aura with %s targets source only; engine owns condition/modifiers', (condition) => {
  const api = new FakeApi();
  const aura: Aura = { scope: 'source', stat: 'attack', op: 'add', value: 3, condition };
  expect(resolveAuraTargets(aura, context(api))).toEqual([source]);
  expect(api.calls).toEqual([]);
  expect(aura.condition).toBe(condition);
  expect(resolveAuraTargets({ ...aura, scope: { side: 'enemy', not: { status: 'frozen' } } }, context(api)))
    .toEqual([enemy]);
  expect(api.writes()).toEqual([]);
});
