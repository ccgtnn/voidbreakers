import { expect, test } from 'vitest';
import { describeCard } from '../../src/effects/index';
import type { CardType, Effect, Tribe, Trigger } from '../../src/effects/index';
import { card } from './fake';

const target = { type: 'chosen', filter: { kind: 'minion', side: 'friendly' } } as const;
const text = (effects: Effect[], trigger: Trigger = { on: 'spell' }, type: CardType = 'spell') =>
  describeCard(card({ type, abilities: [{ trigger, effects }] }));

test('status grants use dative, removals use genitive, targetMatches uses nominative', () => {
  expect(text([{ type: 'addStatus', target, status: 'immune', duration: 'permanent' }]))
    .toBe('Дайте вашему существу «Неуязвимость».');
  expect(text([{ type: 'removeStatus', target, status: 'immune' }]))
    .toBe('Снимите «Неуязвимость» с выбранного вашего существа.');
  expect(text([{ type: 'removeStatus', target: 'eventTarget', status: 'immune' }]))
    .toBe('Снимите «Неуязвимость» с него.');
  expect(text([{ type: 'if', condition: { type: 'targetMatches', filter: { kind: 'minion', damaged: true } },
    then: [{ type: 'draw', count: 1 }] }])).toBe('Если цель — раненое существо, возьмите карту.');
});

test.each<Tribe>(['beast', 'mech'])('tribal death and summon triggers have natural text: %s', tribe => {
  const noun = tribe === 'beast' ? 'Зверь' : 'Механизм';
  const trigger: Trigger = { on: 'minionDied', who: 'friendly', whose: 'friendly', tribe };
  expect(text([{ type: 'draw', count: 1 }], trigger, 'minion'))
    .toBe(`Каждый раз, когда погибает ваш другой ${noun}, возьмите карту.`);
  expect(text([{ type: 'draw', count: 1 }], trigger, 'weapon'))
    .toBe(`Когда погибает ваш ${noun}, возьмите карту.`);
  expect(text([{ type: 'draw', count: 1 }], { ...trigger, on: 'minionSummoned' }, 'minion'))
    .toBe(`Когда вы призываете ${tribe === 'beast' ? 'Зверя' : 'Механизм'}, возьмите карту.`);
  expect(text([{ type: 'draw', count: 1 }], { ...trigger, activeIn: ['hand'] }, 'minion'))
    .toContain('активно: рука');
});

test('keyword grants agree with a feminine selected card and random targets remain separate', () => {
  expect(text([{ type: 'addKeyword', target: { type: 'chosen', filter: { kind: 'card' } },
    keyword: 'taunt', duration: 'thisTurn' }])).toBe('Дайте выбранной карте Провокацию до конца хода.');
  expect(text([{ type: 'addKeyword', target: { type: 'random', count: 2, filter: { tribe: 'beast' } },
    keyword: 'charge', duration: 'permanent' }])).toBe('2 случайных Зверя получают Рывок.');
});
