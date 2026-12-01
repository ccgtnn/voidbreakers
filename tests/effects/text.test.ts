import { expect, test } from 'vitest';
import { describeCard } from '../../src/effects/index';
import type { Effect, TargetSpec, TriggerEvent } from '../../src/effects/index';
import { card } from './fake';

const chosenCharacter: TargetSpec = { type: 'chosen', filter: { kind: 'character' } };
test('Иней', () => {
  expect(describeCard(card({ name: 'Иней', abilities: [{ trigger: { on: 'spell' }, effects: [
    { type: 'damage', target: chosenCharacter, amount: 3 },
    { type: 'addStatus', target: chosenCharacter, status: 'frozen', duration: 'permanent' },
  ] }] }))).toBe('Нанесите 3 урона и заморозьте персонажа.');
});
test('Сомкнуть щиты', () => {
  expect(describeCard(card({ name: 'Сомкнуть щиты', abilities: [{ trigger: { on: 'spell' }, effects: [
    { type: 'gainArmor', amount: 5 }, { type: 'draw', count: 1 },
  ] }] }))).toBe('Получите 5 брони. Возьмите карту.');
});
test('Трюмный сборщик', () => {
  expect(describeCard(card({ name: 'Трюмный сборщик', abilities: [{ trigger: { on: 'deathrattle' },
    effects: [{ type: 'draw', count: 1 }] }] }))).toBe('Предсмертный хрип: возьмите карту.');
});
test('Стражник заставы', () => {
  expect(describeCard(card({ name: 'Стражник заставы', keywords: ['taunt'] }))).toBe('Провокация.');
});
test('Сержант-подстрекатель', () => {
  expect(describeCard(card({ name: 'Сержант-подстрекатель', abilities: [{ trigger: { on: 'battlecry' }, effects: [
    { type: 'modifyStat', target: { type: 'chosen', filter: { kind: 'minion' } },
      stat: 'attack', op: 'add', value: 2, duration: 'thisTurn' },
  ] }] }))).toBe('Боевой клич: существу +2 атаки до конца хода.');
});

test('auras preserve operation order, floor and conditions', () => {
  const scope = { side: 'friendly', kind: 'card', cardType: 'spell' } as const;
  expect(describeCard(card({ auras: [
    { stat: 'cost', op: 'add', value: -2, scope },
    { stat: 'cost', op: 'max', value: 1, scope, condition: 'opponentTurn' },
    { stat: 'attack', op: 'multiply', value: 2, scope: { kind: 'minion' }, condition: 'whileDamaged' },
  ] }))).toBe('Аура: карте (союзная сторона; тип: заклинание) −2 стоимости. '
    + 'В ход противника, аура: карте (союзная сторона; тип: заклинание) стоимости не меньше 1. '
    + 'Пока источник ранен, аура: существу атаки × 2.');
});

test('descriptions cover every effect without relying on card id or name', () => {
  const effects: Effect[] = [
    { type: 'heal', target: 'friendlyHero', amount: 3 },
    { type: 'loseArmor', amount: 2 },
    { type: 'draw', count: { type: 'count', filter: { kind: 'minion' }, max: 5 } },
    { type: 'damage', target: { type: 'random', filter: { side: 'enemy' }, count: 2 }, amount: 3, split: true },
    { type: 'destroy', target: { type: 'all', filter: { kind: 'minion' } } },
    { type: 'removeStatus', target: 'source', status: 'silenced' },
    { type: 'addStatus', target: 'source', status: 'immune', duration: 'whileSourceAlive' },
    { type: 'summon', cardId: 'fixture-token', count: 2 },
    { type: 'createCard', pool: ['a', 'b'], zone: 'deck', position: 'random' },
    { type: 'createCard', cardId: 'a', zone: 'hand' },
    { type: 'destroyWeapon', side: 'enemy' },
    { type: 'if', condition: { type: 'counterAtLeast', name: 'played', value: 2 },
      then: [{ type: 'gainArmor', amount: { type: 'counter', name: 'played', of: 'enemy' } }],
      else: [{ type: 'draw', count: 1 }] },
    { type: 'if', condition: { type: 'targetMatches', filter: { status: 'frozen' } }, then: [] },
    { type: 'discover', pool: { class: 'mage', cardType: 'spell' }, then: [{ type: 'draw', count: 1 }] },
    { type: 'modifyStat', target: 'friendlyPlayer', stat: 'maxMana', op: 'set', value: 10, duration: 'nextTurn' },
    { type: 'modifyStat', target: 'enemyPlayer', stat: 'turnTime', op: 'min',
      value: { type: 'armor', of: 'friendly', multiplier: 0.5, max: 10 }, duration: { turns: 2 } },
    { type: 'addStatus', target: 'eventTarget', status: 'bleeding', duration: 'thisTurn' },
  ];
  const a = card({ abilities: [{ trigger: { on: 'spell' }, effects }] });
  const text = describeCard(a);
  expect(text).toBe(describeCard({ ...a, id: 'another', name: 'Другое имя' }));
  expect(text).not.toMatch(/undefined|NaN/);
  expect(text).toContain('Раскопайте карту');
  expect(text).toContain('округление вниз');
  expect(text).toContain('не более 10');
  expect(text).toContain('Иначе: возьмите карту.');
});

test.each(['battlecry', 'spell', 'deathrattle', 'damaged', 'dealtDamage', 'afterAttack',
  'turnStart', 'turnEnd', 'afterSpell', 'cardDrawn', 'cardPlayed', 'minionSummoned', 'minionDied'] as TriggerEvent[])(
  '%s retains trigger restrictions and active zones', (on) => {
    const text = describeCard(card({ abilities: [{ trigger: { on, who: 'source', whose: 'enemy',
      targetKind: 'hero', activeIn: ['hand', 'deck'] }, effects: [{ type: 'draw', count: 1 }] }] }));
    expect(text).toContain('кто: источник; чьё: противник; цель: герою; активно: рука, колода');
    expect(text).toContain('возьмите карту.');
  },
);

test('empty card, keywords and random damage/freeze do not claim a shared random target', () => {
  expect(describeCard(card())).toBe('');
  expect(describeCard(card({ keywords: ['divineShield', { type: 'spellDamage', amount: 3 }] })))
    .toBe('Божественный щит. Урон от заклинаний +3.');
  const target = { type: 'random', filter: {}, count: 1 } as const;
  expect(describeCard(card({ abilities: [{ trigger: { on: 'spell' }, effects: [
    { type: 'damage', target, amount: 1 }, { type: 'addStatus', target, status: 'frozen', duration: 'permanent' },
  ] }] }))).not.toContain('и заморозьте');
});
