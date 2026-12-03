import { expect, test } from 'vitest';
import { describeCard, runEffects, tribeLabel, validateCard } from '../../src/effects/index';
import type { Effect, Filter, KeywordName, TargetSpec } from '../../src/effects/index';
import { conditionText } from '../../src/effects/text/values';
import { filterText, targetText } from '../../src/effects/text/targets';
import { card, context, FakeApi } from './fake';

const beasts: Filter = { kind: 'minion', side: 'friendly', tribe: 'beast' };
const chosen: TargetSpec = { type: 'chosen', filter: beasts };
const text = (effects: Effect[]) => describeCard(card({ abilities: [{ trigger: { on: 'spell' }, effects }] }));

test('tribe labels, case, number and masculine inanimate Mech', () => {
  expect([tribeLabel('beast'), tribeLabel('mech')]).toEqual(['Зверь', 'Механизм']);
  expect(filterText({ ...beasts, excludeSource: true }, 'nominative', true)).toBe('другие ваши Звери');
  expect(targetText(chosen)).toBe('вашему Зверю');
  expect(targetText({ type: 'random', count: 1, filter: { tribe: 'mech', side: 'enemy' } }, 'nominative'))
    .toBe('случайный вражеский Механизм');
  expect(targetText({ type: 'random', count: 2, filter: { tribe: 'mech', side: 'enemy' } }, 'accusative'))
    .toBe('2 случайных вражеских Механизма');
  expect(filterText({ tribe: 'beast' }, 'accusative', true)).toBe('Зверей');
  expect(filterText({ tribe: 'mech' }, 'accusative', true)).toBe('Механизмы');
});

test.each([[1, 'Зверь'], [2, '2 Зверя'], [5, '5 Зверей'], [11, '11 Зверей'], [21, '21 Зверь'], [22, '22 Зверя']])(
  'countAtLeast text for %i', (value, expected) => {
    expect(conditionText({ type: 'countAtLeast', filter: beasts, value: value as number })).toBe(`у вас есть ${expected}`);
  },
);

test('count condition and branches describe one selected damage operation', () => {
  expect(text([{ type: 'if', condition: { type: 'countAtLeast', filter: beasts, value: 1 },
    then: [{ type: 'damage', target: chosen, amount: 5 }],
    else: [{ type: 'damage', target: chosen, amount: 3 }],
  }])).toBe('Нанесите 3 ед. урона вашему Зверю. Если у вас есть Зверь — 5.');
});

test('conditional alternatives keep distinct targets and nonnumeric amounts explicit', () => {
  const condition = { type: 'countAtLeast', filter: beasts, value: 1 } as const;
  const damage = { type: 'damage', target: chosen, amount: 5 } as const;
  expect(text([{ type: 'if', condition, then: [damage],
    else: [{ ...damage, target: 'enemyHero', amount: 3 }],
  }])).toBe('Если у вас есть Зверь, нанесите 5 ед. урона вашему Зверю, иначе нанесите 3 ед. урона герою противника.');
  expect(text([{ type: 'if', condition, then: [damage], else: [damage] }]))
    .toBe('Если у вас есть Зверь, нанесите 5 ед. урона вашему Зверю, иначе нанесите 5 ед. урона вашему Зверю.');
  expect(text([{ type: 'if', condition,
    then: [{ type: 'draw', count: 2 }], else: [{ type: 'draw', count: { type: 'count', filter: beasts } }],
  }])).toBe('Если у вас есть Зверь, возьмите 2 карты, иначе возьмите 1 карту за каждого вашего Зверя.');
  expect(text([{ type: 'if', condition, then: [{ type: 'draw', count: 2 }], else: [{ type: 'draw', count: 1 }] }]))
    .toBe('Возьмите карту. Если у вас есть Зверь — 2.');
});

test('keyword effect merges with adjacent paired stats of the same target and duration', () => {
  const effects: Effect[] = [
    { type: 'modifyStat', target: chosen, stat: 'attack', op: 'add', value: 2, duration: 'permanent' },
    { type: 'modifyStat', target: chosen, stat: 'health', op: 'add', value: 2, duration: 'permanent' },
    { type: 'addKeyword', target: chosen, keyword: 'taunt', duration: 'permanent' },
  ];
  expect(text(effects)).toBe('Дайте выбранному вашему Зверю +2/+2 и Провокацию.');
  expect(text([{ type: 'addKeyword', target: { type: 'chosen', filter: { kind: 'minion' } }, keyword: 'taunt', duration: 'permanent' }]))
    .toBe('Дайте выбранному существу Провокацию.');
  expect(text([{ type: 'addKeyword', target: chosen, keyword: 'charge', duration: 'thisTurn' }]))
    .toBe('Дайте выбранному вашему Зверю Рывок до конца хода.');
});

test('keyword aura and subject tribe restriction are visible in text', () => {
  expect(describeCard(card({ auras: [{ keyword: 'charge', scope: beasts }] })))
    .toBe('Ваши Звери обладают Рывком.');
  expect(describeCard(card({ type: 'minion', abilities: [{
    trigger: { on: 'minionDied', who: 'friendly', whose: 'friendly', tribe: 'beast' },
    effects: [{ type: 'draw', count: 1 }],
  }] }))).toBe('Каждый раз, когда погибает ваш другой Зверь, возьмите карту.');
});

test('validateCard permits tribes only on minions, even for an empty array', () => {
  expect(validateCard(card({ type: 'minion', tribes: ['beast', 'mech'] }))).toEqual([]);
  for (const type of ['spell', 'weapon', 'heroPower'] as const) {
    expect(validateCard(card({ type, tribes: [] }))).toEqual([expect.stringContaining('tribes')]);
  }
  expect(validateCard(card({ abilities: [{ trigger: { on: 'turnStart' }, effects: [
    { type: 'addKeyword', target: chosen, keyword: 'taunt', duration: 'permanent' },
  ] }] }))).toEqual([expect.stringContaining('выбранная')]);
});

test.each<KeywordName>(['taunt', 'divineShield', 'charge', 'rush', 'windfury', 'stealth', 'poisonous', 'lifesteal', 'reborn', 'elusive'])(
  'addKeyword %s delegates to API and has text', keyword => {
    const api = new FakeApi();
    const effect: Effect = { type: 'addKeyword', target: 'source', keyword, duration: 'thisTurn' };
    runEffects([effect], context(api));
    expect(api.writes()).toEqual([['addKeyword', context(api).source, keyword, 'thisTurn', context(api).source]]);
    expect(text([effect])).not.toContain('undefined');
  },
);
