import { expect, test } from 'vitest';
import { validateCard } from '../../src/effects/index';
import type { CardType, Effect, TriggerEvent } from '../../src/effects/index';
import { card } from './fake';

const damage = (targetType: 'chosen' | 'chosenAndAdjacent' = 'chosen'): Effect => ({
  type: 'damage',
  target: { type: targetType, filter: { side: 'any', kind: 'character' } },
  amount: 1,
});
const definition = (on: TriggerEvent, effects: Effect[] = [damage()], type: CardType = 'minion') =>
  card({ id: `fixture-${on}`, type, abilities: [{ trigger: { on }, effects }] });
const message = (id: string, trigger: string) =>
  `${id}: цель «выбранная» недоступна в ${trigger}; используйте случайную цель или фильтр`;
const condition = { type: 'counterAtLeast', name: 'played', value: 1 } as const;

test.each(['chosen', 'chosenAndAdjacent'] as const)('rejects %s in a nested deathrattle effect', (targetType) => {
  const data = definition('deathrattle', [{ type: 'if', condition, then: [damage(targetType)] }]);
  expect(validateCard(data)).toEqual([message(data.id, 'deathrattle')]);
});

test('rejects chosen in a turnEnd trigger', () => {
  const data = definition('turnEnd');
  expect(validateCard(data)).toEqual([message(data.id, 'turnEnd')]);
});

test('rejects chosen in discover.then even within a battlecry', () => {
  const data = definition('battlecry', [
    { type: 'discover', pool: { cardType: 'spell' }, then: [damage()] },
  ]);
  expect(validateCard(data)).toEqual([message(data.id, 'discover.then')]);
});

test.each([
  { label: 'battlecry', on: 'battlecry', type: 'minion' },
  { label: 'spell', on: 'spell', type: 'spell' },
  { label: 'hero power', on: 'spell', type: 'heroPower' },
] as const)('accepts chosen in a $label', ({ on, type }) => {
  expect(validateCard(definition(on, [damage()], type))).toEqual([]);
});

test('uses the nested addTrigger trigger instead of the containing battlecry', () => {
  const data = definition('battlecry', [{ type: 'addTrigger', owner: 'source', once: true,
    ability: { trigger: { on: 'turnEnd' }, effects: [damage()] } }]);
  expect(validateCard(data)).toEqual([message(data.id, 'turnEnd')]);
});
