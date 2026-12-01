import { expect, test } from 'vitest';
import { describeCard, runEffects, UnsupportedEffectError, validateCard } from '../../src/effects/index';
import type { Effect, EffectApi } from '../../src/effects/index';
import { card, context, FakeApi } from './fake';

const discover: Effect = { type: 'discover', pool: { class: 'mage', cardType: 'spell' } };
const draw: Effect = { type: 'draw', count: 1 };
const condition = { type: 'counterAtLeast', name: 'played', value: 1 } as const;
const definition = (effects: Effect[]) => card({ abilities: [{ trigger: { on: 'spell' }, effects }] });

test('discover passes the owner, pool, deferred effects and original context without executing then', () => {
  const api = new FakeApi();
  const ctx = context(api, { player: 1 });
  const pool = { class: 'mage', cardType: 'spell' } as const;
  const then: Effect[] = [{ type: 'modifyStat', target: 'eventTarget', stat: 'cost', op: 'set', value: 0, duration: 'permanent' }];
  runEffects([draw, { type: 'discover', pool, then }], ctx);
  expect(api.writes()).toEqual([['draw', 1, 1], ['discover', 1, pool, then, ctx]]);
  const call = api.calls.at(-1)!;
  expect(call[2]).toBe(pool);
  expect(call[3]).toBe(then);
  expect(call[4]).toBe(ctx);
});

test.each([
  { label: 'top-level', effects: [discover, draw], path: 'effects[0]' },
  { label: 'if.then', effects: [{ type: 'if', condition, then: [discover, draw] }], path: 'effects[0].then[0]' },
  { label: 'if.else', effects: [{ type: 'if', condition, then: [], else: [discover, draw] }], path: 'effects[0].else[0]' },
  { label: 'discover.then', effects: [{ ...discover, then: [discover, draw] }], path: 'effects[0].then[0]' },
  { label: 'addTrigger', effects: [{ type: 'addTrigger', owner: 'player', once: true,
    ability: { trigger: { on: 'turnStart' }, effects: [discover, draw] } }], path: 'effects[0].ability.effects[0]' },
] satisfies { label: string; effects: Effect[]; path: string }[])('rejects effects after discover in $label', ({ effects, path }) => {
  const errors = validateCard(definition(effects));
  expect(errors).toHaveLength(1);
  expect(errors[0]).toContain(path);
  expect(errors[0]).toContain('discover must be the last effect');
});

test('collects all errors across abilities and deeply nested lists without mutating the card', () => {
  const data = definition([{ type: 'if', condition, then: [discover, draw],
    else: [{ ...discover, then: [{ type: 'if', condition, then: [discover, discover, draw] }] }] }]);
  data.abilities.push({ trigger: { on: 'deathrattle' }, effects: [discover, draw] });
  const before = structuredClone(data);
  expect(validateCard(data)).toHaveLength(4);
  expect(data).toEqual(before);
});

test('accepts final discover in every nested list and in registered abilities', () => {
  const data = definition([draw, { type: 'if', condition,
    then: [draw, discover], else: [{ ...discover, then: [draw, discover] }] },
  { type: 'addTrigger', owner: 'source', once: true,
    ability: { trigger: { on: 'deathrattle' }, effects: [draw, discover] } },
  { ...discover, then: [draw, { type: 'if', condition, then: [discover], else: [] }] }]);
  expect(validateCard(data)).toEqual([]);
  expect(validateCard(card())).toEqual([]);
  expect(validateCard(definition([draw]))).toEqual([]);
});

test('temporary mana uses the canonical text and forwards an ordinary player modifier', () => {
  const effect: Effect = { type: 'modifyStat', target: 'friendlyPlayer', stat: 'tempMana', op: 'add', value: 1, duration: 'thisTurn' };
  expect(describeCard(definition([effect]))).toBe('Получите 1 временной маны до конца хода.');
  const api = new FakeApi();
  const ctx = context(api, { player: 1 });
  runEffects([effect], ctx);
  expect(api.writes()).toEqual([['addModifier', { kind: 'player', player: 1 }, 'tempMana', 'add', 1, 'thisTurn', ctx.source]]);
});

test('other temporary mana operations keep their target, operation and duration in text', () => {
  const text = describeCard(definition([{ type: 'modifyStat', target: 'enemyPlayer', stat: 'tempMana',
    op: 'max', value: 2, duration: 'nextTurn' }]));
  expect(text).toContain('Противнику');
  expect(text).toContain('временной маны не меньше 2');
  expect(text).toContain('на следующий ход');
});


test('discover throws UnsupportedEffectError when the engine has no discover method', () => {
  const api: EffectApi = new FakeApi();
  Object.defineProperty(api, 'discover', { value: undefined });
  const ctx = { ...context(), api };
  expect(() => runEffects([discover], ctx)).toThrow(UnsupportedEffectError);
  expect(() => runEffects([discover], ctx)).toThrow('Effect executor is not implemented: discover');
});
