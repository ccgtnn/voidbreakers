import { expect, test } from 'vitest';
import { describeCard, resolveAuraTargets, validateCard } from '../../src/effects/index';
import type { Aura } from '../../src/effects/index';
import { card, context, FakeApi } from './fake';

const aura: Aura = { status: 'immune', scope: { kind: 'hero', side: 'friendly' } };

test('hero immunity is data with Russian text and valid card definition', () => {
  const source = card({ type: 'minion', auras: [aura] });
  expect(validateCard(source)).toEqual([]);
  expect(describeCard(source)).toBe('Ваш герой обладает Неуязвимостью.');
  expect(describeCard(card({ auras: [{ ...aura, condition: 'opponentTurn' }] })))
    .toBe('Во время хода противника ваш герой обладает Неуязвимостью.');
  expect(describeCard(card({ auras: [{ status: 'immune', scope: 'source' }] })))
    .toBe('Это существо обладает Неуязвимостью.');
});

test('hero status aura uses the common relative target resolver', () => {
  const api = new FakeApi();
  api.entities.push({ ref: { kind: 'hero', player: 0 } }, { ref: { kind: 'hero', player: 1 } });
  expect(resolveAuraTargets(aura, context(api))).toEqual([{ kind: 'hero', player: 0 }]);
});

test.each([
  { ...aura, status: 'frozen' },
  { ...aura, keyword: 'charge' },
  { ...aura, stat: 'health', op: 'add', value: 2 },
  { ...aura, scope: { kind: 'weapon' } },
])('validateCard rejects unsupported or ambiguous status aura: %j', invalid => {
  expect(validateCard(card({ auras: [invalid as Aura] }))).not.toEqual([]);
});
