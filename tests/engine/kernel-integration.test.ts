import { expect, test } from 'vitest';
import { runEffects, validTargets } from '../../src/effects/index';
import { createEffectApi, dispatch } from '../../src/engine/index';
import { hero, kernelCatalog, setup } from './kernel-fixture';

test('frost from catalog damages then freezes a chosen character through real EffectApi', () => {
  const { api, state, summon, context, events } = setup();
  const enemy = summon(1);
  const frost = kernelCatalog.get('frost')!;
  expect(validTargets(frost, context)).toContainEqual(enemy);
  events.length = 0;
  runEffects(frost.abilities[0]!.effects, { ...context, chosenTarget: enemy });
  expect(state.players[1].board[0]!.damage).toBe(3);
  expect(api.hasStatus(enemy, 'frozen')).toBe(true);
  expect(events).toEqual([{ type: 'minionDamaged', source: hero, target: enemy, amount: 3 },
    { type: 'statusGained', target: enemy, status: 'frozen', source: hero }]);
});

test('wave from catalog damages frozen enemy for 2 and other enemy for 1, each exactly once', () => {
  const { api, state, summon, context, events } = setup();
  const frozen = summon(1), unfrozen = summon(1);
  const ally = summon(0);
  api.addStatus(frozen, 'frozen', 'permanent', hero);
  events.length = 0;
  runEffects(kernelCatalog.get('wave')!.abilities[0]!.effects, context);
  expect(events).toEqual([{ type: 'minionDamaged', source: hero, target: unfrozen, amount: 1 },
    { type: 'minionDamaged', source: hero, target: frozen, amount: 2 }]);
  expect(state.players[1].board.map((minion) => minion.damage)).toEqual([2, 1]);
  expect(api.hasStatus(ally, 'frozen')).toBe(false);
  expect(state.players[0].board[0]!.damage).toBe(0);
});

test('kernel mutates explicit working copy and dispatch clones it without storing catalog', () => {
  const { state } = setup();
  const original = structuredClone(state);
  const working = structuredClone(state);
  const api = createEffectApi(working, kernelCatalog, []);
  api.summon(0, 'unit');
  api.gainArmor(0, 5);
  expect(state).toEqual(original);
  const snapshot = structuredClone(working);
  const result = dispatch(working, { type: 'endTurn', player: 0 }, kernelCatalog);
  expect(working).toEqual(snapshot);
  expect(result.state).not.toHaveProperty('catalog');
  expect(JSON.parse(JSON.stringify(result.state))).toEqual(result.state);
});

test('stale and mismatched-zone refs ignore mutations without events or id allocations', () => {
  const { api, state, summon, events } = setup();
  const removed = summon(0);
  state.players[0].board.length = 0;
  api.createCard(0, 'unit', 'deck');
  const staleCard = { kind: 'card', player: 0, instanceId: state.players[0].deck[0]!.instanceId, zone: 'hand' } as const;
  const snapshot = structuredClone(state);
  events.length = 0;
  for (const target of [removed, staleCard, { kind: 'weapon', player: 0, instanceId: 900 } as const]) {
    api.damage(hero, target, 3);
    api.heal(target, 3);
    api.destroy(target);
    api.addModifier(target, 'attack', 'add', 2, 'permanent', hero);
    api.addStatus(target, 'frozen', 'permanent', hero);
    api.removeStatus(target, 'frozen');
    api.addTrigger(target, { trigger: { on: 'turnStart' }, effects: [] }, true, hero);
    expect(api.hasStatus(target, 'frozen')).toBe(false);
  }
  expect(state).toEqual(snapshot);
  expect(events).toEqual([]);
});
