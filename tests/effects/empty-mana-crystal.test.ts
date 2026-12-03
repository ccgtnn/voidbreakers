import { expect, test } from 'vitest';
import { describeCard, runEffects, validateCard } from '../../src/effects/index';
import type { Effect } from '../../src/effects/index';
import { card, context, FakeApi } from './fake';

const growth: Effect = { type: 'gainManaCrystal', count: 1, full: false };
const spell = (effect: Effect) => card({ abilities: [{ trigger: { on: 'spell' }, effects: [effect] }] });

test('empty crystal has the agreed main text and validates', () => {
  expect(describeCard(spell(growth))).toBe('Вы получаете пустой кристалл маны.');
  expect(validateCard(spell(growth))).toEqual([]);
});

test('executor passes the owner and supported parameters to the resource API', () => {
  const api = new FakeApi();
  runEffects([growth], context(api, { player: 1 }));
  expect(api.writes()).toEqual([['gainManaCrystal', 1, 1, false]]);
});

test.each([0, -1, 2, 1.5, NaN, Infinity, { type: 'counter', name: 'played' }])(
  'validateCard rejects unsupported count %j recursively', count => {
    const invalid = { ...growth, count } as Effect;
    const nested: Effect = { type: 'if', condition: { type: 'targetDied' }, then: [invalid], else: [invalid] };
    expect(validateCard(spell(nested)).filter(error => error.includes('requires count: 1'))).toHaveLength(2);
  },
);

test.each([true, undefined])('validateCard rejects unsupported full=%s', full => {
  expect(validateCard(spell({ ...growth, full } as Effect))).toEqual([
    'fixture.abilities[0].effects[0]: gainManaCrystal requires full: false',
  ]);
});
