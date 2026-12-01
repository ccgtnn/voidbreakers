import { expect, test } from 'vitest';
import { describeCard } from '../../src/effects/index';
import type { Effect } from '../../src/effects/index';
import { card } from './fake';

const describe = (effects: Effect[]): string => describeCard(card({
  abilities: [{ trigger: { on: 'spell' }, effects }],
}));

test('count text includes multiplier before cap', () => {
  expect(describe([{ type: 'gainArmor', amount: { type: 'count',
    filter: { side: 'enemy', kind: 'minion' }, multiplier: 2, max: 10 } }]))
    .toBe('Получите число целей: существу (сторона противника) × 2, не более 10 брони.');
});

test('damage text distinguishes nonfrozen and frozen enemy minions', () => {
  expect(describe([
    { type: 'damage', target: { type: 'all', filter: { side: 'enemy', kind: 'minion', not: { status: 'frozen' } } }, amount: 1 },
    { type: 'damage', target: { type: 'all', filter: { side: 'enemy', kind: 'minion', status: 'frozen' } }, amount: 2 },
  ])).toBe('Нанесите 1 урона всем целям: существам (сторона противника; кроме: [персонажам (статус: Заморозка)]). '
    + 'Нанесите 2 урона всем целям: существам (сторона противника; статус: Заморозка).');
});

test('nested NOT renders each exclusion', () => {
  expect(describe([{ type: 'destroy', target: { type: 'chosen', filter: {
    kind: 'minion', not: { not: { status: 'frozen' } },
  } } }])).toBe('Уничтожьте существо (кроме: [персонажа (кроме: [персонажа (статус: Заморозка)])]).');
});

test('battlecry text retains freeze, delayed event, side, owner, once and damage filter', () => {
  expect(describeCard(card({ abilities: [{ trigger: { on: 'battlecry' }, effects: [
    { type: 'addStatus', target: { type: 'all', filter: { side: 'enemy', kind: 'minion' } },
      status: 'frozen', duration: 'permanent' },
    { type: 'addTrigger', owner: 'player', once: true, ability: {
      trigger: { on: 'turnStart', whose: 'friendly' }, effects: [
        { type: 'damage', amount: 2, target: { type: 'all', filter: { side: 'enemy', status: 'frozen' } } },
      ],
    } },
  ] }] }))).toBe('Боевой клич: заморозьте всем целям: существам (сторона противника). '
    + 'Дайте себе одноразовую способность «В начале хода (чьё: союзник): нанесите 2 урона всем целям: персонажам (сторона противника; статус: Заморозка)».');
});

test('permanent registered ability names source and uses the same trigger wording', () => {
  expect(describe([{ type: 'addTrigger', owner: 'source', once: false, ability: {
    trigger: { on: 'turnEnd' }, effects: [{ type: 'draw', count: 1 }],
  } }])).toBe('Дайте источнику постоянную способность «В конце хода: возьмите карту».');
});

test.each([
  ['whileDamaged', 3, 'Пока источник ранен, аура: источнику +3 атаки.'],
  ['opponentTurn', 2, 'В ход противника, аура: источнику +2 атаки.'],
] as const)('self aura text: %s', (condition, value, text) => {
  expect(describeCard(card({ keywords: ['taunt'], auras: [
    { scope: 'source', stat: 'attack', op: 'add', value, condition },
  ] }))).toBe(`Провокация. ${text}`);
});
