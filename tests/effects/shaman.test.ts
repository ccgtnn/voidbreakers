import { expect, test } from 'vitest';
import { describeCard, validateCard } from '../../src/effects/index';
import type { Effect } from '../../src/effects/index';
import { card } from './fake';

const chosen = { type: 'chosen', filter: { kind: 'minion' } } as const;
const transform = { type: 'transform', target: chosen, cardId: 'slime' } as const;
const slime = card({ id: 'slime', name: 'Слизень', type: 'minion', attack: 0, health: 1, keywords: ['taunt'] });
const spell = (effects: Effect[]) => card({ type: 'spell', abilities: [{ trigger: { on: 'spell' }, effects }] });

test('overload is last and transformation uses the accusative and instrumental cases', () => {
  const source = { ...spell([transform]), overload: 2 };
  expect(describeCard(source, id => id === 'slime' ? slime : undefined))
    .toBe('Превратите выбранное существо в существо «Слизень» 0/1 с Провокацией. Перегрузка: (2).');
  expect(describeCard(spell([transform]))).toBe('Превратите выбранное существо в существо «slime».');
});

test('random summon text enumerates names, supports distinct pools and defaults to one', () => {
  const pool = ['a', 'b', 'c', 'd'];
  const definitions = new Map(pool.map((id, i) => [id, card({ id, name: ['А', 'Б', 'В', 'Г'][i]! })]));
  const lookup = (id: string) => definitions.get(id);
  expect(describeCard(spell([{ type: 'summon', pool }]), lookup))
    .toBe('Призовите случайное существо: «А», «Б», «В» или «Г».');
  expect(describeCard(spell([{ type: 'summon', pool, distinct: true }]), lookup))
    .toBe('Призовите случайное существо: «А», «Б», «В» или «Г», которого у вас ещё нет.');
  expect(describeCard(spell([{ type: 'summon', pool: [] }]), lookup)).toBe('');
});

test('adjacent-source filters have text both in aura subjects and effect targets', () => {
  const neighbors = { adjacentToSource: true } as const;
  expect(describeCard(card({
    auras: [{ scope: neighbors, stat: 'attack', op: 'add', value: 2 }],
  }))).toBe('Соседние существа получают +2 к атаке.');
  expect(describeCard(spell([{ type: 'damage', target: { type: 'all', filter: neighbors }, amount: 1 }])))
    .toBe('Нанесите 1 ед. урона всем соседним существам.');
});

test('validateCard checks transform and every pool ID in nested lists with a lookup', () => {
  const invalid = spell([{ type: 'if', condition: { type: 'counterAtLeast', name: 'played', value: 1 },
    then: [{ ...transform, cardId: 'missing' }], else: [{ type: 'summon', pool: ['slime', 'spell', 'missing'] }] }]);
  const lookup = (id: string) => id === 'slime' ? slime : id === 'spell' ? spell([]) : undefined;
  expect(validateCard(invalid)).toEqual([]);
  expect(validateCard(invalid, lookup)).toEqual([
    expect.stringContaining('transform requires an existing minion: missing'),
    expect.stringContaining('summon requires an existing minion: spell'),
    expect.stringContaining('summon requires an existing minion: missing'),
  ]);
  expect(validateCard(spell([transform, { type: 'summon', pool: ['slime'] }]), lookup)).toEqual([]);
  expect(validateCard(spell([{ ...transform, cardId: 'spell' }]), lookup))
    .toEqual([expect.stringContaining('transform requires an existing minion: spell')]);
});

test.each([-1, 1.5, NaN, Infinity])('validateCard rejects overload %s', overload => {
  expect(validateCard(card({ overload }))).toEqual([expect.stringContaining('overload')]);
});
