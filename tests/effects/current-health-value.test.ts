import { expect, expectTypeOf, test } from 'vitest';
import { evaluateValue, runEffects, validateCard } from '../../src/effects/index';
import type { Effect, EffectApi, EntityRef, StatName, Value } from '../../src/effects/index';
import { card, context, enemy, FakeApi, source } from './fake';

const currentHealth = { type: 'targetStat', stat: 'health' } satisfies Value;
const attack = { type: 'targetStat', stat: 'attack' } satisfies Value;
const selected = { type: 'chosen', filter: { kind: 'minion' } } as const;
const growth: Effect = { type: 'modifyStat', target: selected, stat: 'health', op: 'add',
  value: currentHealth, duration: 'permanent' };

function readingApi() {
  const base = new FakeApi();
  const api: EffectApi = base;
  const reads: Parameters<EffectApi['readStat']>[] = [];
  const health = { maximum: 5, remaining: 3, attack: 7 };
  api.readStat = (...args) => {
    reads.push(args);
    return args[1] === 'health' ? args[2] === 'current' ? health.remaining : health.maximum : health.attack;
  };
  return { base, api, reads, health, ctx: context(base, { chosenTarget: enemy }) };
}

test('public types retain attack and add health plus an optional current mode', () => {
  expectTypeOf<Extract<Value, { type: 'targetStat' }>['stat']>().toEqualTypeOf<'attack' | 'health'>();
  expectTypeOf<Parameters<EffectApi['readStat']>>()
    .toEqualTypeOf<[target: EntityRef, stat: StatName, mode?: 'current']>();
});

test('targetStat health explicitly requests current health; ordinary readStat still requests the characteristic', () => {
  const f = readingApi();
  expect(f.api.readStat(enemy, 'health')).toBe(5);
  expect(evaluateValue(currentHealth, f.ctx)).toBe(3);
  expect(f.reads).toEqual([[enemy, 'health'], [enemy, 'health', 'current']]);
});

test('modifyStat forwards remaining health to addModifier without a heal', () => {
  const f = readingApi();
  runEffects([growth], f.ctx);
  expect(f.reads).toEqual([[enemy, 'health', 'current']]);
  expect(f.base.writes()).toEqual([['addModifier', enemy, 'health', 'add', 3, 'permanent', source]]);
});

test('remaining health is read at execution for every modifier, rather than cached in the effect', () => {
  const f = readingApi();
  f.api.addModifier = (...args) => {
    f.base.calls.push(['addModifier', ...args]);
    f.health.remaining += args[3];
  };
  runEffects([growth, growth], f.ctx);
  expect(f.reads).toEqual([[enemy, 'health', 'current'], [enemy, 'health', 'current']]);
  expect(f.base.writes()).toEqual([
    ['addModifier', enemy, 'health', 'add', 3, 'permanent', source],
    ['addModifier', enemy, 'health', 'add', 6, 'permanent', source],
  ]);
});

test.each([currentHealth, attack])('missing chosenTarget gives zero without reading source or eventTarget: %j', value => {
  const f = readingApi();
  expect(evaluateValue(value, context(f.base, { eventTarget: enemy }))).toBe(0);
  runEffects([growth], context(f.base, { eventTarget: enemy }));
  expect(f.reads).toEqual([]);
  expect(f.base.writes()).toEqual([]);
});

test('targetStat attack retains two-argument reading and its value in a modifier', () => {
  const f = readingApi();
  runEffects([{ ...growth, value: attack }], f.ctx);
  expect(f.reads).toEqual([[enemy, 'attack']]);
  expect(f.base.writes()).toEqual([['addModifier', enemy, 'health', 'add', 7, 'permanent', source]]);
});

test.each(['attack', 'health'] as const)('destroy snapshot stays exclusive to attack: %s', stat => {
  const f = readingApi();
  f.api.destroy = target => {
    f.base.calls.push(['destroy', target]);
    f.health.remaining = 0; f.health.attack = 0;
  };
  runEffects([{ type: 'destroy', target: selected },
    { type: 'damage', target: 'enemyHero', amount: { type: 'targetStat', stat } }], f.ctx);
  expect(f.reads).toEqual([stat === 'health' ? [enemy, 'health', 'current'] : [enemy, 'attack']]);
  expect(f.base.writes()).toEqual([
    ['destroy', enemy], ['damage', source, { kind: 'hero', player: 1 }, stat === 'attack' ? 7 : 0],
  ]);
});

test('validateCard accepts the expression in spells/battlecries and retains chosen-target restrictions', () => {
  for (const on of ['spell', 'battlecry', 'turnEnd'] as const) {
    const definition = card({ abilities: [{ trigger: { on }, effects: [growth] }] });
    expect(validateCard(definition)).toEqual(on === 'turnEnd'
      ? ['fixture: цель «выбранная» недоступна в turnEnd; используйте случайную цель или фильтр'] : []);
  }
});
