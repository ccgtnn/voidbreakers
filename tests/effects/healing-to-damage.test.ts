import { expect, test, vi } from 'vitest';
import { describeCard, runEffects, validateCard } from '../../src/effects/index';
import type { Aura } from '../../src/effects/index';
import { card, context, FakeApi } from './fake';

const aura: Aura = { scope: { kind: 'player', side: 'friendly' }, stat: 'healingToDamage', op: 'add', value: 1 };
test('conversion aura is data with the requested text and no card identity dependency', () => {
  const data = card({ type: 'minion', auras: [aura] });
  expect(validateCard(data)).toEqual([]);
  expect(describeCard(data)).toBe('Ваши карты и сила героя, восстанавливающие здоровье, вместо этого наносят урон.');
  expect(describeCard({ ...data, id: 'another', name: 'Другая' })).toBe(describeCard(data));
  expect(describeCard(card({ type: 'minion', auras: [{ ...aura, condition: 'opponentTurn' }] })))
    .toContain('Во время хода противника ваши карты');
});

test.each([0, -1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])('rejects unsupported aura value %s', (value) => {
  expect(validateCard(card({ auras: [{ ...aura, value }] }))).toHaveLength(1);
});
test.each(['minion', 'hero', 'card', 'character'] as const)('conversion requires player scope, not %s', (kind) => {
  expect(validateCard(card({ auras: [{ ...aura, scope: { kind } }] }))).toEqual([
    'fixture.auras[0]: healingToDamage requires player targets',
  ]);
});
test('source scope and a different operation are rejected', () => {
  expect(validateCard(card({ auras: [{ ...aura, scope: 'source', op: 'set' }] }))).toHaveLength(2);
});

test('heal evaluates once and passes the whole target list with effect provenance', () => {
  const api = new FakeApi();
  const heal = vi.spyOn(api, 'heal');
  const ctx = context(api, { player: 1, sourceType: 'spell' });
  runEffects([{ type: 'heal', target: { type: 'all', filter: { kind: 'minion' } },
    amount: { type: 'counter', name: 'played', of: 'friendly' } }], ctx);
  expect(heal.mock.calls[0]).toEqual([api.entities.map(entry => entry.ref), 7,
    { player: 1, source: ctx.source, sourceType: 'spell' }]);
  expect(api.calls.filter(call => call[0] === 'counter')).toHaveLength(1);
  expect(api.calls.some(call => call[0] === 'spellDamage')).toBe(false);
});
