import { expect, test } from 'vitest';
import {
  describeCard, describeEffects, runEffects, UnsupportedEffectError, validateCard,
} from '../../src/effects/index';
import type { Effect, EffectApi, PlayerId, Side, Value } from '../../src/effects/index';
import { card, context, FakeApi } from './fake';

const copy = (side: Side = 'enemy', count: Value = 2): Effect => ({ type: 'copyFromDeck', side, count });
const definition = (effects: Effect[]) => card({ cost: 3, abilities: [{ trigger: { on: 'spell' }, effects }] });
class CopyApi extends FakeApi {
  copyFromDeck(...args: Parameters<NonNullable<EffectApi['copyFromDeck']>>): void {
    this.calls.push(['copyFromDeck', ...args]);
  }
}

test.each([
  [0, 'enemy', 1], [1, 'enemy', 0], [0, 'friendly', 0], [1, 'friendly', 1],
] satisfies [PlayerId, Side, PlayerId][])('owner %i copies from %s player %i in one operation', (player, side, from) => {
  const api = new CopyApi();
  // Source ownership and turn do not determine the recipient (e.g. deathrattle).
  runEffects([copy(side)], context(api, { player, source: { kind: 'minion', player: 0, instanceId: 99 } }));
  expect(api.calls).toEqual([['copyFromDeck', player, from, 2]]);
});

test.each([
  { type: 'counter', name: 'played', of: 'enemy' },
  { type: 'armor', of: 'enemy', multiplier: 0.5, max: 5 },
  { type: 'count', filter: { kind: 'minion', side: 'enemy' }, multiplier: 2, max: 3 },
] satisfies Value[])('evaluates dynamic $type count once through the common path', (count) => {
  const api = new CopyApi();
  runEffects([copy('friendly', count)], context(api, { player: 1 }));
  const expected = count.type === 'counter' ? 3 : count.type === 'armor' ? 5 : 3;
  expect(api.writes()).toEqual([['copyFromDeck', 1, 1, expected]]);
  expect(api.calls).toHaveLength(2);
  expect(api.calls[0]?.[0]).toBe(count.type === 'counter' ? 'counter' : count.type === 'armor' ? 'getArmor' : 'query');
});

test('targetStat uses the shared evaluator without adding rounding or spell damage', () => {
  const api = new CopyApi();
  api.readStat = () => { api.calls.push(['readStat']); return 2.5; };
  runEffects([copy('enemy', { type: 'targetStat', stat: 'attack' })],
    context(api, { chosenTarget: { kind: 'minion', player: 1, instanceId: 2 } }));
  expect(api.calls).toEqual([['readStat'], ['copyFromDeck', 0, 1, 2.5]]);
});

test('zero still delegates exactly once and continues the effect list', () => {
  const api = new CopyApi();
  runEffects([copy('enemy', 0), { type: 'gainArmor', amount: 1 }], context(api));
  expect(api.calls).toEqual([['copyFromDeck', 0, 1, 0], ['gainArmor', 0, 1]]);
});

test.each([0, 2])('missing optional operation explicitly fails even for count %i', (count) => {
  const api: EffectApi = new FakeApi();
  const ctx = { ...context(), api };
  expect(() => runEffects([copy('enemy', count)], ctx)).toThrow(UnsupportedEffectError);
  expect(() => runEffects([copy('enemy', count)], ctx)).toThrow('Effect executor is not implemented: copyFromDeck');
  expect((api as FakeApi).calls).toEqual([]);
});

test('canonical enemy and friendly text is generated from data, independent of card id', () => {
  const data = definition([copy()]);
  expect(describeCard(data)).toBe('Скопируйте 2 случайные карты из колоды соперника и положите их в вашу руку.');
  expect(describeCard({ ...data, id: 'another-fixture', name: 'Другая карта' })).toBe(describeCard(data));
  expect(data.cost).toBe(3);
  expect(describeEffects([copy('friendly')])).toBe('Скопируйте 2 случайные карты из вашей колоды и положите их в вашу руку.');
});

test.each([
  [1, '1 случайную карту', 'её'], [5, '5 случайных карт', 'их'],
  [11, '11 случайных карт', 'их'], [21, '21 случайную карту', 'их'],
] as const)('text agrees with count %i', (count, amount, pronoun) => {
  expect(describeEffects([copy('enemy', count)]))
    .toBe(`Скопируйте ${amount} из колоды соперника и положите ${pronoun} в вашу руку.`);
});

test('dynamic count text retains the shared Value description', () => {
  expect(describeEffects([copy('enemy', { type: 'counter', name: 'played', of: 'friendly' })]))
    .toBe('Скопируйте счётчик «played» (ваш) случайных карт из колоды соперника и положите их в вашу руку.');
});

test.each([-1, 0.5, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1])('rejects invalid numeric count %s', (count) => {
  expect(validateCard(definition([copy('enemy', count)]))).toEqual([
    'fixture.abilities[0].effects[0]: copyFromDeck count must be a non-negative finite safe integer',
  ]);
});

test.each([0, 1, 2, Number.MAX_SAFE_INTEGER])('accepts safe non-negative count %s', (count) => {
  expect(validateCard(definition([copy('friendly', count)]))).toEqual([]);
});

test('all dynamic Value variants remain valid', () => {
  const counts: Value[] = [
    { type: 'counter', name: 'played', of: 'enemy' },
    { type: 'armor', of: 'friendly', multiplier: 0.5 },
    { type: 'count', filter: { kind: 'minion' }, multiplier: 0.5 },
    { type: 'targetStat', stat: 'attack' }, { type: 'targetStat', stat: 'health' },
  ];
  expect(validateCard(definition(counts.map(count => copy('enemy', count))))).toEqual([]);
});

test('numeric validation reaches every nested effect list without mutating data', () => {
  const bad = copy('enemy', -1);
  const condition = { type: 'counterAtLeast', name: 'played', value: 1 } as const;
  const data = definition([
    { type: 'if', condition, then: [bad], else: [bad] },
    { type: 'addTrigger', owner: 'player', once: true,
      ability: { trigger: { on: 'turnStart' }, effects: [bad] } },
    { type: 'chooseOne', options: [{ label: 'A', effects: [bad] }, { label: 'B', effects: [bad] }] },
    { type: 'discover', pool: {}, then: [bad] },
  ]);
  const before = structuredClone(data);
  const errors = validateCard(data);
  expect(errors).toHaveLength(6);
  for (const path of ['.then[0]', '.else[0]', '.ability.effects[0]', '.options[0].effects[0]', '.options[1].effects[0]']) {
    expect(errors.some(error => error.includes(path))).toBe(true);
  }
  expect(data).toEqual(before);
});
