import { expect, test } from 'vitest';
import { describeCard, describeEffects } from '../../src/effects/index';
import type { Effect, Filter } from '../../src/effects/index';
import { card } from './fake';

type Modifier = Extract<Effect, { type: 'modifyStat' }>;
const growth: Modifier = { type: 'modifyStat', target: { type: 'chosen', filter: { kind: 'minion' } },
  stat: 'health', op: 'add', value: { type: 'targetStat', stat: 'health' }, duration: 'permanent' };

test('the equivalent expression has the approved text without depending on id or name', () => {
  const expected = 'Удвойте текущее здоровье выбранного существа.';
  expect(describeEffects([growth])).toBe(expected);
  expect(describeCard(card({ cost: 2, abilities: [{ trigger: { on: 'spell' }, effects: [growth] }] }))).toBe(expected);
  expect(describeCard(card({ id: 'unrelated', name: 'Другое имя',
    abilities: [{ trigger: { on: 'spell' }, effects: [growth] }] }))).toBe(expected);
});

test.each([
  [{ kind: 'minion', side: 'friendly' }, 'выбранного вашего существа'],
  [{ kind: 'minion', side: 'enemy', damaged: true }, 'выбранного раненого вражеского существа'],
  [{ kind: 'minion', tribe: 'beast' }, 'выбранного Зверя'],
] satisfies [Filter, string][])('doubling text preserves target restrictions: %j', (filter, target) => {
  expect(describeEffects([{ ...growth, target: { type: 'chosen', filter } }]))
    .toBe(`Удвойте текущее здоровье ${target}.`);
});

test.each([
  { op: 'set' }, { op: 'multiply' }, { op: 'min' }, { op: 'max' },
  { stat: 'attack' }, { value: { type: 'targetStat', stat: 'attack' } },
  { duration: 'thisTurn' }, { duration: 'nextTurn' },
  { target: 'source' }, { target: 'eventTarget' },
  { target: { type: 'all', filter: { kind: 'minion' } } },
  { target: { type: 'random', count: 1, filter: { kind: 'minion' } } },
  { target: { type: 'chosenAndAdjacent', filter: { kind: 'minion' } } },
  { target: { type: 'chosen', filter: { kind: 'card', zone: 'hand' } } },
] satisfies Partial<Modifier>[])('non-equivalent expression is not described as doubling: %j', changes => {
  const text = describeEffects([{ ...growth, ...changes }]);
  expect(text).not.toContain('Удвойте');
  expect(text).toContain('value' in changes ? 'атака выбранной цели' : 'текущее здоровье выбранной цели');
});

test('ordinary multiply retains its previous meaning and text', () => {
  expect(describeEffects([{ ...growth, op: 'multiply', value: 2 }]))
    .toBe('Дайте существу здоровья × 2.');
});

test('generic health-value text distinguishes remaining health in a modifier and damage', () => {
  expect(describeEffects([{ ...growth, op: 'set' }]))
    .toBe('Здоровье выбранного существа становится равным значению (текущее здоровье выбранной цели).');
  expect(describeEffects([{ type: 'damage', target: 'enemyHero', amount: growth.value }]))
    .toBe('Нанесите урон, равный текущему здоровью выбранной цели, герою противника.');
});

test('targetStat attack retains its existing modifier and damage wording', () => {
  const value = { type: 'targetStat', stat: 'attack' } as const;
  expect(describeEffects([{ ...growth, value }])).toBe('Дайте существу +(атака выбранной цели) к здоровью.');
  expect(describeEffects([{ type: 'destroy', target: growth.target },
    { type: 'damage', target: { type: 'all', filter: { kind: 'minion', side: 'enemy' } }, amount: value }]))
    .toBe('Уничтожьте существо. Нанесите урон, равный его атаке, всем вражеским существам.');
});
