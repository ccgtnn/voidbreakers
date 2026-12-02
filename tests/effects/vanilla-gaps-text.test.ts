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
    .toBe('Получите 2 ед. брони за каждое вражеское существо (не больше 10).');
});

test('damage text distinguishes nonfrozen and frozen enemy minions', () => {
  expect(describe([
    { type: 'damage', target: { type: 'all', filter: { side: 'enemy', kind: 'minion', not: { status: 'frozen' } } }, amount: 1 },
    { type: 'damage', target: { type: 'all', filter: { side: 'enemy', kind: 'minion', status: 'frozen' } }, amount: 2 },
  ])).toBe('Нанесите 1 ед. урона всем незамороженным вражеским существам. '
    + 'Нанесите 2 ед. урона всем замороженным вражеским существам.');
});

test('nested NOT renders each exclusion', () => {
  expect(describe([{ type: 'destroy', target: { type: 'chosen', filter: {
    kind: 'minion', not: { not: { status: 'frozen' } },
  } } }])).toBe('Уничтожьте существо (кроме: [незамороженного персонажа]).');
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
  ] }] }))).toBe('Боевой клич: заморозьте всех вражеских существ. '
    + 'В начале вашего следующего хода нанесите 2 ед. урона всем замороженным вражеским персонажам.');
});

test('permanent registered ability names source and uses the same trigger wording', () => {
  expect(describe([{ type: 'addTrigger', owner: 'source', once: false, ability: {
    trigger: { on: 'turnEnd' }, effects: [{ type: 'draw', count: 1 }],
  } }])).toBe('Дайте источнику постоянную способность «В конце хода возьмите карту».');
});

test.each([
  ['whileDamaged', 3, 'Пока это существо ранено, оно получает +3 к атаке.'],
  ['opponentTurn', 2, 'Во время хода противника получает +2 к атаке.'],
] as const)('self aura text: %s', (condition, value, text) => {
  expect(describeCard(card({ keywords: ['taunt'], auras: [
    { scope: 'source', stat: 'attack', op: 'add', value, condition },
  ] }))).toBe(`Провокация. ${text}`);
});
