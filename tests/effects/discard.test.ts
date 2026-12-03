import { expect, test } from 'vitest';
import { describeCard, runEffects, validateCard, type Effect } from '../../src/effects/index';
import { card, context, FakeApi } from './fake';

const discard = (count: Extract<Effect, { type: 'discard' }>['count']): Effect =>
  ({ type: 'discard', count, random: true });
const spell = (effect: Effect) => card({ abilities: [{ trigger: { on: 'spell' }, effects: [effect] }] });

test.each([
  [1, 'Сбросьте случайную карту.'],
  [2, 'Сбросьте две случайные карты.'],
  [5, 'Сбросьте 5 случайных карт.'],
] as const)('discard %s has a Russian description and validates', (count, text) => {
  const definition = spell(discard(count));
  expect(describeCard(definition)).toBe(text);
  expect(validateCard(definition)).toEqual([]);
});

test('discard validates its form inside nested effect lists', () => {
  const invalid = { type: 'discard', count: -1, random: false } as unknown as Effect;
  expect(validateCard(spell({ type: 'if', condition: { type: 'counterAtLeast', name: 'test', value: 1 },
    then: [invalid] }))).toEqual([
    'fixture.abilities[0].effects[0].then[0]: discard requires random: true',
    'fixture.abilities[0].effects[0].then[0]: discard count must be a non-negative integer',
  ]);
});

test('discard evaluates a dynamic count and uses the effect owner', () => {
  const api = new FakeApi();
  api.counters.test = [1, 3];
  runEffects([discard({ type: 'counter', name: 'test', of: 'friendly' })], context(api, { player: 1 }));
  expect(api.writes()).toEqual([['discardRandom', 1, 3]]);
});
