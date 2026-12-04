import { expect, test } from 'vitest';
import { describeCard, runEffects, validateCard } from '../../src/effects/index';
import type { Effect, EntityRef } from '../../src/effects/index';
import { card, context, enemy, FakeApi } from './fake';

const take: Effect = { type: 'takeControl', target: { type: 'chosen', filter: { kind: 'minion', side: 'enemy', zone: 'board' } } };
test('takeControl forwards the effect owner and resolves the selected minion once', () => {
  const api = new FakeApi();
  runEffects([take], context(api, { chosenTarget: enemy }));
  expect(api.writes()).toEqual([['takeControl', 0, enemy]]);
  runEffects([{ type: 'takeControl', target: 'eventTarget' }], context(api, { player: 1, eventTarget: enemy }));
  expect(api.writes().at(-1)).toEqual(['takeControl', 1, enemy]);
});
test('text and validation depend only on data, with cost fixed at 10 in the fixture', () => {
  const data = card({ cost: 10, abilities: [{ trigger: { on: 'spell' }, effects: [take] }] });
  expect(describeCard(data)).toBe('Получите контроль над выбранным существом соперника.');
  expect(describeCard({ ...data, id: 'other' })).toBe(describeCard(data));
  expect(validateCard(data)).toEqual([]); expect(data.cost).toBe(10);
});
test.each(['hero', 'character', 'card', 'weapon'] as const)('rejects non-minion target %s', kind => {
  expect(validateCard(card({ abilities: [{ trigger: { on: 'spell' }, effects: [
    { type: 'takeControl', target: { type: 'chosen', filter: { kind } } },
  ] }] }))).toHaveLength(1);
});
test.each(['hand', 'deck', 'graveyard'] as const)('rejects off-board zone %s', zone => {
  expect(validateCard(card({ abilities: [{ trigger: { on: 'spell' }, effects: [
    { type: 'takeControl', target: { type: 'chosen', filter: { kind: 'minion', zone } } },
  ] }] }))).toHaveLength(1);
});
test('execution follows a selected live identity without mutating historical source references', () => {
  const api = new FakeApi();
  const current: EntityRef = { ...enemy, player: 0 };
  api.entities = [{ ref: current }];
  const ctx = { ...context(api, { chosenTarget: enemy }),
    api: Object.assign(api, { currentRef: () => current }) };
  runEffects([{ type: 'takeControl', target: { type: 'chosen', filter: { kind: 'minion' } } }], ctx);
  expect(api.writes()).toEqual([['takeControl', 0, current]]);
  expect(ctx.chosenTarget).toBe(enemy); expect(enemy.player).toBe(1);
});
