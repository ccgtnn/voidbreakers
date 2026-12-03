import { expect, test } from 'vitest';
import { describeCard } from '../../src/effects/index';
import type { CardDef, Effect, TargetSpec } from '../../src/effects/index';
import { targetText } from '../../src/effects/text/targets';
import { card } from './fake';

const chosen: TargetSpec = { type: 'chosen', filter: { kind: 'minion' } };
const adjacent: TargetSpec = { type: 'chosenAndAdjacent', filter: { kind: 'minion' } };
const enemies: TargetSpec = { type: 'all', filter: { kind: 'character', side: 'enemy' } };
const describe = (effects: Effect[], lookup?: (id: string) => CardDef | undefined): string =>
  describeCard(card({ abilities: [{ trigger: { on: 'spell' }, effects }] }), lookup);
const buff = (target: TargetSpec, stat: 'attack' | 'health' = 'attack'): Extract<Effect, { type: 'modifyStat' }> =>
  ({ type: 'modifyStat', target, stat, op: 'add', value: 2, duration: 'thisTurn' });

test('1: quantities use units; single split damage selects one random target', () => {
  expect(describe([
    { type: 'damage', target: chosen, amount: 1 },
    { type: 'gainArmor', amount: 2 }, { type: 'heal', target: chosen, amount: 3 },
    { type: 'damage', target: enemies, amount: 3, split: true },
    { type: 'damage', target: enemies, amount: 1, split: true },
  ])).toBe('Нанесите 1 ед. урона существу. Получите 2 ед. брони. Восстановите 3 ед. здоровья существу. '
    + 'Нанесите 3 ед. урона, распределённые случайным образом между врагами. '
    + 'Нанесите 1 ед. урона случайному вражескому персонажу.');
});

test.each([[1, 'кристалл'], [2, 'кристалла'], [5, 'кристаллов'], [11, 'кристаллов'], [21, 'кристалл']])(
  '1: temporary mana %i', (value, noun) => {
    expect(describe([{ type: 'modifyStat', target: 'friendlyPlayer', stat: 'tempMana', op: 'add',
      value: Number(value), duration: 'thisTurn' }])).toBe(`Получите ${value} ${noun} маны до конца хода.`);
  },
);

test('2: summon resolves stats and keywords, including inside deathrattle', () => {
  const token = card({ id: 'token', name: 'Жетон', attack: 0, health: 2, keywords: ['taunt', 'divineShield'] });
  const summon: Effect = { type: 'summon', cardId: 'token', count: 2 };
  expect(describe([summon], () => token))
    .toBe('Призовите двух существ 0/2 «Жетон» с провокацией и свойством «божественный щит».');
  expect(describeCard(card({ abilities: [{ trigger: { on: 'deathrattle' }, effects: [{ ...summon, count: 1 }] }] }),
    () => ({ ...token, attack: 2, health: 1, keywords: [] })))
    .toBe('Предсмертный хрип: призовите существо 2/1 «Жетон».');
  expect(describe([summon])).toBe('Призовите двух существ «token».');
  expect(describe([summon], () => undefined)).toBe(describe([summon]));
});

test('count-based summoning declines supported names and puts the filter last', () => {
  const summon: Effect = { type: 'summon', cardId: 'token',
    count: { type: 'count', filter: { kind: 'minion', side: 'enemy' } } };
  const token = card({ name: 'Гончая-ищица', attack: 1, health: 2, keywords: ['rush', 'divineShield'] });
  expect(describe([summon], () => token))
    .toBe('Призовите Гончую-ищицу 1/2 с Натиском и Божественным щитом за каждое вражеское существо.');
  expect(describe([{ ...summon, count: { type: 'count', filter: { kind: 'card' }, multiplier: 3, max: 5 } }],
    () => ({ ...token, name: 'Щенок стаи', keywords: [] })))
    .toBe('Призовите 3 существа «Щенок стаи» 1/2 за каждую карту (не больше 5).');
  expect(describe([summon], () => ({ ...token, name: 'Щенок стаи', keywords: [] })))
    .toBe('Призовите существо «Щенок стаи» 1/2 за каждое вражеское существо.');
  expect(describe([summon])).toBe('Призовите существо «token» за каждое вражеское существо.');
});

test.each([
  [{ type: 'chosen', filter: { kind: 'character' } }, 'персонажу', 'персонажа', 'ему', '', 'его'],
  [adjacent, 'существу и соседним с ним существам', 'существо и соседних с ним существ', 'им', 'по ', 'их'],
] as const)('3: freeze/damage preserve effect order (%#)', (target, dative, accusative, to, per, pronoun) => {
  const damage: Effect = { type: 'damage', target, amount: 3 };
  const freeze: Effect = { type: 'addStatus', target, status: 'frozen', duration: { turns: 2 } };
  expect(describe([damage, freeze]))
    .toBe(`Нанесите ${dative} ${per}3 ед. урона и заморозьте ${pronoun} на 2 хода.`);
  expect(describe([freeze, damage]))
    .toBe(`Заморозьте ${accusative} на 2 хода, затем нанесите ${to} ${per}3 ед. урона.`);
});

test('3: different, random and split targets stay separate', () => {
  const random: TargetSpec = { type: 'random', filter: { kind: 'minion' }, count: 1 };
  for (const [target, freezeTarget, split] of [[chosen, enemies, false], [random, random, false],
    [chosen, chosen, true]] as const) {
    expect(describe([{ type: 'damage', target, amount: 2, split },
      { type: 'addStatus', target: freezeTarget, status: 'frozen', duration: 'permanent' }]))
      .toContain('. Заморозьте');
  }
});

test('4: buffs distinguish chosen, adjacent and random targets, also when merged', () => {
  expect(describe([buff(chosen)])).toBe('Дайте существу +2 к атаке до конца хода.');
  expect(describe([buff(adjacent)]))
    .toBe('Дайте существу и соседним с ним существам +2 к атаке до конца хода.');
  expect(describe([buff({ type: 'random', count: 2, filter: { kind: 'minion', side: 'enemy' } })]))
    .toBe('2 случайных вражеских существа получают +2 к атаке до конца хода.');
  expect(describe([buff(adjacent), buff(adjacent, 'health')]))
    .toBe('Дайте существу и соседним с ним существам +2/+2 до конца хода.');
  expect(describe([buff({ type: 'random', filter: { kind: 'minion', side: 'enemy' }, count: 1 })]))
    .toBe('Случайное вражеское существо получает +2 к атаке до конца хода.');
});

test('paired buffs merge unequal stats, keeping target and duration boundaries', () => {
  const attack = buff('source');
  const health = { ...buff('source', 'health'), value: 1 };
  expect(describe([attack, health])).toBe('Это существо получает +2/+1 до конца хода.');
  expect(describeCard(card({ abilities: [{ trigger: { on: 'turnEnd' }, effects: [attack, health] }] })))
    .toBe('В конце хода получает +2/+1 до конца хода.');
  expect(describe([attack, { ...health, duration: 'permanent' }]))
    .toBe('Это существо получает +2 к атаке до конца хода. Это существо получает +1 к здоровью.');
  expect(describe([attack, { ...health, target: chosen }]))
    .toBe('Это существо получает +2 к атаке до конца хода. Дайте существу +1 к здоровью до конца хода.');
  const random = { type: 'random', filter: { kind: 'minion' }, count: 1 } as const;
  expect(describe([{ ...attack, target: random }, { ...health, target: random }]))
    .toBe('Случайное существо получает +2 к атаке до конца хода. Случайное существо получает +1 к здоровью до конца хода.');
});

test('5: adjacent genitive retains animate agreement', () => {
  expect(targetText(adjacent, 'genitive')).toBe('существа и соседних с ним существ');
});

test('5: each, excludeSource and inanimate all agree with their nouns', () => {
  expect(describe(['minion', 'character', 'card'].map((kind) => ({ type: 'gainArmor', amount: {
    type: 'count', filter: { kind: kind as 'minion' | 'character' | 'card' },
  } })))).toBe('Получите 1 ед. брони за каждое существо. '
    + 'Получите 1 ед. брони за каждого персонажа. Получите 1 ед. брони за каждую карту.');
  expect(describe([buff({ type: 'random', count: 1, filter: { kind: 'character', excludeSource: true } }),
    buff({ type: 'random', count: 1, filter: { kind: 'minion', excludeSource: true } }),
    { type: 'destroy', target: { type: 'all', filter: { kind: 'card', side: 'enemy' } } },
    { type: 'destroy', target: adjacent },
  ])).toBe('Случайный остальной персонаж получает +2 к атаке до конца хода. '
    + 'Случайное остальное существо получает +2 к атаке до конца хода. '
    + 'Уничтожьте все вражеские карты. Уничтожьте существо и соседних с ним существ.');
  // removeStatus uses a dative target, while count above uses an accusative filter.
  expect(describe([{ type: 'removeStatus', status: 'frozen', target: adjacent }]))
    .toContain('существу и соседним с ним существам');
});

test.each([[1, 'ход'], [2, 'хода'], [5, 'ходов'], [11, 'ходов'], [21, 'ход']])(
  '6: duration %i', (turns, noun) => {
    expect(describe([{ ...buff(chosen), duration: { turns: Number(turns) } }]))
      .toBe(`Дайте существу +2 к атаке на ${turns} ${noun}.`);
  },
);

test('6: heal count/armor and loseArmor armor use one resource phrase', () => {
  expect(describe([
    { type: 'heal', target: chosen, amount: { type: 'count', filter: { kind: 'card' }, multiplier: 2, max: 5 } },
    { type: 'heal', target: chosen, amount: { type: 'armor', of: 'friendly', max: 10 } },
    { type: 'loseArmor', amount: { type: 'armor', of: 'enemy', multiplier: 0.5, max: 4 } },
  ])).toBe('Восстановите 2 ед. здоровья за каждую карту (не больше 5) существу. '
    + 'Восстановите существу количество здоровья, равное вашей броне (не больше 10). '
    + 'Потеряйте количество брони, равное половине брони противника (не больше 4).');
});

test.each([
  ['minion', 'существо', 'Оно'], ['spell', 'заклинание', 'Оно'],
  ['weapon', 'оружие', 'Оно'], ['heroPower', 'силу героя', 'Она'], [undefined, 'карту', 'Она'],
] as const)('6: discover pronoun follows %s in cost and stat buffs', (cardType, noun, pronoun) => {
  expect(describe([{ type: 'discover', pool: cardType ? { cardType } : {}, then: [
    { type: 'modifyStat', target: 'eventTarget', stat: 'cost', op: 'add', value: -1, duration: 'permanent' },
    buff('eventTarget'),
  ] }])).toBe(`Раскопайте ${noun}. ${pronoun} стоит на 1 меньше. ${pronoun} получает +2 к атаке до конца хода.`);
});
