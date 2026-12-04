import { expect, test, vi } from 'vitest';
import type { Aura } from '../../src/effects/index';
import { describeCard, runEffects, validateCard } from '../../src/effects/index';
import { card, context, FakeApi } from './fake';

const aura: Aura = { scope: { kind: 'player', side: 'friendly' }, stat: 'spellAndHeroPowerMultiplier', op: 'multiply', value: 2 };
test('multiplier aura validates and produces text independently of card identity', () => {
  const data = card({ type: 'minion', auras: [aura] });
  expect(validateCard(data)).toEqual([]);
  expect(describeCard(data)).toBe('Удваивает урон и исцеление от ваших заклинаний и силы героя.');
  expect(describeCard({ ...data, id: 'another', name: 'Другая' })).toBe(describeCard(data));
});
test.each([0, -2, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])('rejects invalid multiplier %s', value => {
  expect(validateCard(card({ auras: [{ ...aura, value }] }))).toHaveLength(1);
});
test.each(['source', 'minion', 'hero', 'card'] as const)('requires player scope, not %s', kind => {
  expect(validateCard(card({ auras: [{ ...aura, scope: kind === 'source' ? kind : { kind } }] }))).toHaveLength(1);
});
test('requires multiply rather than add', () => {
  expect(validateCard(card({ auras: [{ ...aura, op: 'add' }] }))).toHaveLength(1);
});
test.each(['spell', 'heroPower', 'minion', 'weapon'] as const)('damage from %s uses the correct formula and passes Lifesteal provenance', sourceType => {
  const api = new FakeApi();
  api.readStat = () => 2;
  const damage = vi.spyOn(api, 'damage');
  const ctx = context(api, { player: 1, sourceType });
  runEffects([{ type: 'damage', target: 'enemyHero', amount: 3 }], ctx);
  expect(damage.mock.calls).toEqual([[ctx.source, { kind: 'hero', player: 0 },
    sourceType === 'spell' ? 10 : sourceType === 'heroPower' ? 6 : 3, sourceType]]);
});
