import { expect, test } from 'vitest';
import { describeCard, requiresTarget, validateCard } from '../../src/effects/index';
import type { Ability, Effect, Trigger } from '../../src/effects/index';
import { card } from './fake';

const healed: Trigger = { on: 'healed', who: 'any', targetKind: 'minion' };
const ability: Ability = { trigger: healed, effects: [{ type: 'draw', count: 1 }] };
const fixture = (trigger: Trigger = healed, effects: Effect[] = ability.effects) => card({
  id: 'healed-fixture', name: 'Тестовый наблюдатель', type: 'minion', cost: 1, attack: 1, health: 3,
  abilities: [{ trigger, effects }],
});
const agreedText = 'Каждый раз, когда любое существо получает исцеление, возьмите карту.';

test('public healed contract validates and describes any minion, including its bearer', () => {
  const definition = fixture();
  expect(validateCard(definition)).toEqual([]);
  expect(requiresTarget(definition)).toBe(false);
  expect(describeCard(definition)).toBe(agreedText);
  expect(describeCard({ ...definition, id: 'unrelated-fixture', name: 'Другое имя' })).toBe(agreedText);
});

test.each([
  { ...healed, activeIn: ['board'] },
  { ...healed, whose: 'any' },
  { ...healed, whose: 'any', activeIn: ['board'] },
] satisfies Trigger[])('explicit defaults preserve the agreed text: %j', trigger => {
  expect(validateCard(fixture(trigger))).toEqual([]);
  expect(describeCard(fixture(trigger))).toBe(agreedText);
});

test.each([
  [{ ...healed, who: 'source' }, 'кто: источник; цель: существу'],
  [{ ...healed, who: 'friendly' }, 'кто: союзник; цель: существу'],
  [{ ...healed, who: 'enemy' }, 'кто: противник; цель: существу'],
  [{ ...healed, whose: 'friendly' }, 'кто: любой; чьё: союзник; цель: существу'],
  [{ ...healed, whose: 'enemy' }, 'кто: любой; чьё: противник; цель: существу'],
  [{ ...healed, targetKind: 'hero' }, 'кто: любой; цель: герою'],
  [{ ...healed, targetKind: 'character' }, 'кто: любой; цель: персонажу'],
  [{ ...healed, tribe: 'beast' }, 'субъект: Зверь; кто: любой; цель: существу'],
  [{ ...healed, activeIn: ['hand', 'deck'] }, 'кто: любой; цель: существу; активно: рука, колода'],
  [{ ...healed, activeIn: ['graveyard', 'board'] }, 'кто: любой; цель: существу; активно: кладбище, стол'],
  [{ ...healed, activeIn: [] }, 'кто: любой; цель: существу; активно: нигде'],
] satisfies [Trigger, string][])('healed retains restrictions: %j', (trigger, restrictions) => {
  expect(describeCard(fixture(trigger))).toBe(`При получении исцеления (${restrictions}): возьмите карту.`);
  expect(validateCard(fixture(trigger))).toEqual([]);
});

test('combined healed constraints survive together in the public description', () => {
  expect(describeCard(fixture({ on: 'healed', who: 'source', whose: 'enemy', targetKind: 'hero',
    activeIn: ['hand'], tribe: 'mech' }))).toBe('При получении исцеления '
      + '(субъект: Механизм; кто: источник; чьё: противник; цель: герою; активно: рука): возьмите карту.');
});

test('healed accepts eventTarget effects without asking for a player-selected target', () => {
  const definition = fixture(healed, [{ type: 'addStatus', target: 'eventTarget', status: 'immune', duration: 'thisTurn' }]);
  expect(validateCard(definition)).toEqual([]);
  expect(requiresTarget(definition)).toBe(false);
});

test.each(['chosen', 'chosenAndAdjacent'] as const)('healed rejects %s directly and recursively', type => {
  const effect: Effect = { type: 'heal', target: { type, filter: { kind: 'character' } }, amount: 1 };
  const invalid = fixture(healed, [effect, { type: 'if',
    condition: { type: 'targetMatches', filter: { kind: 'minion' } }, then: [effect] }]);
  const message = 'healed-fixture: цель «выбранная» недоступна в healed; используйте случайную цель или фильтр';
  expect(validateCard(invalid)).toEqual([message, message]);
  const registration = card({ id: 'healed-fixture', abilities: [{ trigger: { on: 'battlecry' }, effects: [
    { type: 'addTrigger', owner: 'source', once: false, ability: { trigger: healed, effects: [effect] } },
  ] }] });
  expect(validateCard(registration)).toEqual([message]);
});
