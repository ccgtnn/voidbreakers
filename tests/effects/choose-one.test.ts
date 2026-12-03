import { expect, test } from 'vitest';
import { describeCard, requiresTarget, runEffects, UnsupportedEffectError, validateCard } from '../../src/effects/index';
import type { Effect, EffectApi } from '../../src/effects/index';
import { card, context, FakeApi } from './fake';

const damage = (amount: number): Effect => ({ type: 'damage', target: { type: 'chosen', filter: { kind: 'minion' } }, amount });
const choice: Extract<Effect, { type: 'chooseOne' }> = { type: 'chooseOne', options: [
  { label: 'Урон', effects: [damage(3)] }, { label: 'Добор', effects: [damage(1), { type: 'draw', count: 1 }] },
] };
const definition = (effects: Effect[], on: 'spell' | 'battlecry' | 'beforeAttack' | 'afterAttack' = 'spell') =>
  card({ type: on === 'spell' ? 'spell' : 'minion', abilities: [{ trigger: { on }, effects }] });

test('chooseOne delegates options, serializable continuation and context without executing a branch', () => {
  const api: EffectApi = new FakeApi();
  const calls: unknown[][] = [];
  (api as EffectApi).chooseOne = (...args) => { calls.push(args); return true; };
  const ctx = { ...context(), api }; const after: Effect = { type: 'draw', count: 2 };
  expect(runEffects([choice, after], ctx)).toBe(true);
  expect(calls).toEqual([[choice.options, [{ effects: [after] }], ctx]]);
  expect((api as FakeApi).writes()).toEqual([]);
});

test('missing chooseOne implementation reports the unsupported effect', () => {
  expect(() => runEffects([choice], context(new FakeApi()))).toThrow(UnsupportedEffectError);
});

test('chosen branch targets are deferred to choose and validate inside spell and battlecry', () => {
  for (const trigger of ['spell', 'battlecry'] as const) {
    const data = definition([choice], trigger);
    expect(validateCard(data)).toEqual([]); expect(requiresTarget(data)).toBe(false);
  }
});

test.each(['beforeAttack', 'afterAttack'] as const)('rejects suspension inside nested %s choices', on => {
  const data = definition([{ type: 'if', condition: { type: 'counterAtLeast', name: 'x', value: 0 }, then: [choice] }], on);
  expect(validateCard(data).some(error => error.includes(`chooseOne недоступен в ${on}`))).toBe(true);
});

test('validates option count, labels, effects and deeply nested card references', () => {
  expect(validateCard(definition([{ type: 'chooseOne', options: [] }])).join(' ')).toContain('at least two');
  const invalid: Effect = { type: 'chooseOne', options: [
    { label: ' ', effects: [] }, { label: 'Оружие', effects: [{ type: 'equipWeapon', cardId: 'missing' }] },
  ] };
  const errors = validateCard(definition([invalid]), () => undefined).join(' ');
  expect(errors).toContain('non-empty labels'); expect(errors).toContain('non-empty effects');
  expect(errors).toContain('options[1].effects[0]'); expect(errors).toContain('existing weapon');
});

test('discover.then and registered non-play abilities retain their manual-target restrictions', () => {
  const data = definition([{ type: 'discover', pool: {}, then: [choice] }]);
  expect(validateCard(data).some(error => error.includes('discover.then'))).toBe(true);
  const nested = definition([{ type: 'chooseOne', options: [
    { label: 'Триггер', effects: [{ type: 'addTrigger', owner: 'source', once: true,
      ability: { trigger: { on: 'turnStart' }, effects: [damage(1)] } }] }, choice.options[1]!,
  ] }]);
  expect(validateCard(nested).some(error => error.includes('turnStart'))).toBe(true);
});

test('Wrath text describes effects recursively with the required punctuation', () => {
  expect(describeCard(definition([choice]))).toBe('Выберите эффект: Нанесите 3 ед. урона существу; или Нанесите 1 ед. урона существу. Возьмите карту.');
});

test('draw/heal and self-buff battlecry texts use their ordinary templates', () => {
  const lore: Effect = { type: 'chooseOne', options: [
    { label: 'Добор', effects: [{ type: 'draw', count: 2 }] },
    { label: 'Лечение', effects: [{ type: 'heal', target: 'friendlyHero', amount: 5 }] },
  ] };
  expect(describeCard(definition([lore], 'battlecry'))).toBe('Боевой клич: выберите эффект: Возьмите 2 карты; или Восстановите 5 ед. здоровья вашему герою.');
  const buff: Effect = { type: 'chooseOne', options: [
    { label: 'Рывок', effects: [{ type: 'addKeyword', target: 'source', keyword: 'charge', duration: 'permanent' }] },
    { label: 'Здоровье', effects: [{ type: 'modifyStat', target: 'source', stat: 'health', op: 'add', value: 2, duration: 'permanent' }] },
  ] };
  expect(describeCard(definition([buff], 'battlecry'))).toBe('Боевой клич: выберите эффект: Это существо получает Рывок; или Это существо получает +2 к здоровью.');
});
