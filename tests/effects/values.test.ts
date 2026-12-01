import { expect, test } from 'vitest';
import { evaluateValue, runEffects } from '../../src/effects/index';
import { context, FakeApi, source } from './fake';

test('armor caps after multiplier, rounds down and resolves either side', () => {
  const api = new FakeApi();
  const ctx = context(api);
  expect(evaluateValue({ type: 'armor', of: 'friendly', max: 10 }, ctx)).toBe(10);
  expect(evaluateValue({ type: 'armor', of: 'friendly', multiplier: 0.5 }, ctx)).toBe(13);
  expect(evaluateValue({ type: 'armor', of: 'friendly', multiplier: 0.5, max: 10 }, ctx)).toBe(10);
  expect(evaluateValue({ type: 'armor', of: 'enemy' }, ctx)).toBe(8);
  expect(evaluateValue(-1, ctx)).toBe(-1);
});

test('count filters friendly minions, caps and counts each entity once', () => {
  const api = new FakeApi();
  api.entities.push({ ref: source });
  const filter = { side: 'friendly', kind: 'minion' } as const;
  expect(evaluateValue({ type: 'count', filter }, context(api))).toBe(2);
  expect(evaluateValue({ type: 'count', filter, max: 1 }, context(api))).toBe(1);
});

test('counter values and relative sides work when player is 1', () => {
  const api = new FakeApi();
  const ctx = context(api, { player: 1 });
  expect(evaluateValue({ type: 'counter', name: 'played', of: 'friendly' }, ctx)).toBe(7);
  expect(evaluateValue({ type: 'counter', name: 'played', of: 'enemy' }, ctx)).toBe(3);
  runEffects([{ type: 'destroyWeapon', side: 'enemy' },
    { type: 'damage', target: 'enemyHero', amount: { type: 'counter', name: 'played', of: 'friendly' } },
  ], ctx);
  expect(api.writes()).toEqual([['destroyWeapon', 0], ['damage', source, { kind: 'hero', player: 0 }, 7]]);
});

test('values are read at each effect, not cached across a sequence', () => {
  const api = new FakeApi();
  api.gainArmor = (player, amount) => { api.armor[player] += amount; };
  runEffects([{ type: 'gainArmor', amount: 3 },
    { type: 'heal', target: 'source', amount: { type: 'armor', of: 'friendly' } },
  ], context(api));
  expect(api.writes()).toEqual([['heal', source, 30]]);
});
