import { expect, test } from 'vitest';
import type { Effect } from '../../src/effects/index';
import { dispatch, getMinionHealth, getStat } from '../../src/engine/index';
import { definition } from './catalog';
import { healingFixture } from './triggers/healed-fixture';

const target = { type: 'chosen', filter: { kind: 'minion' } } as const;
const growth: Effect = { type: 'modifyStat', target, stat: 'health', op: 'add',
  value: { type: 'targetStat', stat: 'health' }, duration: 'permanent' };
const fixture = () => {
  const f = healingFixture();
  const selected = f.summon('unit');
  return { ...f, selected };
};

test.each([0, 2])('current health doubles for a minion with %i damage without healing or reacting', damage => {
  const f = fixture();
  f.summon(); f.stock(1); f.damage(f.selected, damage);
  const result = f.play([growth], f.selected);
  const minion = result.state.players[0].board[0]!;
  expect([getMinionHealth(minion), getStat(minion.stats.health), minion.damage])
    .toEqual([2 * (5 - damage), 10 - damage, damage]);
  expect(minion.stats.health.modifiers.map(m => m.value)).toEqual([5 - damage]);
  expect(result.events.some(e => ['healed', 'cardDrawn', 'fatigueDamage'].includes(e.type))).toBe(false);
});

test('repeat dispatch reads the new current health: 3/5 to 6/8 to 12/14', () => {
  const f = fixture(); f.damage(f.selected, 2);
  const nextCard = f.put('heal-action');
  const first = f.play([growth], f.selected);
  const action = { type: 'playCard' as const, player: 0 as const, instanceId: nextCard, target: f.selected };
  const before = structuredClone(first.state);
  const second = dispatch(first.state, action, f.catalog);
  expect(second.error).toBeUndefined(); expect(first.state).toEqual(before);
  expect(dispatch(first.state, action, f.catalog)).toEqual(second);
  const minion = second.state.players[0].board[0]!;
  expect([getMinionHealth(minion), getStat(minion.stats.health), minion.damage]).toEqual([12, 14, 2]);
  expect(minion.stats.health.modifiers.map(m => m.value)).toEqual([3, 6]);
});

test('each effect reads health after preceding modifiers and damage in the same list', () => {
  const f = fixture(); f.damage(f.selected, 2);
  const result = f.play([growth, { type: 'damage', target, amount: 1 }, growth], f.selected);
  const minion = result.state.players[0].board[0]!;
  expect([getMinionHealth(minion), getStat(minion.stats.health), minion.damage]).toEqual([10, 13, 3]);
  expect(minion.stats.health.modifiers.map(m => m.value)).toEqual([3, 5]);
  expect(result.events.some(e => e.type === 'healed')).toBe(false);
});

test.each(['destroy', 'silence'] as const)('growth reads active aura and modifiers; %s aura source follows ordinary rules', removal => {
  const f = fixture(); f.damage(f.selected, 2);
  f.api.addModifier(f.selected, 'health', 'add', 2, 'permanent', f.selected);
  f.catalog.set('health-aura', definition('health-aura', { auras: [
    { stat: 'health', op: 'add', value: 3, scope: { kind: 'minion', side: 'friendly' } },
  ] }));
  const aura = f.summon('health-aura');
  const silence: Effect = { type: 'addStatus', target, status: 'silenced', duration: 'permanent' };
  f.catalog.set('remove-aura', definition('remove-aura', { type: 'spell', cost: 0,
    abilities: [{ trigger: { on: 'spell' }, effects: [removal === 'destroy' ? { type: 'destroy', target } : silence] }] }));
  f.catalog.set('silence-target', definition('silence-target', { type: 'spell', cost: 0,
    abilities: [{ trigger: { on: 'spell' }, effects: [silence] }] }));
  const removeId = f.put('remove-aura'), silenceId = f.put('silence-target');
  const grown = f.play([growth], f.selected);
  const minion = grown.state.players[0].board[0]!;
  expect([getMinionHealth(minion), getStat(minion.stats.health), minion.damage]).toEqual([16, 18, 2]);
  expect(minion.stats.health.modifiers.filter(m => !m.aura).map(m => m.value)).toEqual([2, 8]);
  const removed = dispatch(grown.state, { type: 'playCard', player: 0, instanceId: removeId, target: aura }, f.catalog);
  expect(removed.error).toBeUndefined();
  const reduced = removed.state.players[0].board[0]!;
  expect([getMinionHealth(reduced), getStat(reduced.stats.health), reduced.damage]).toEqual([13, 15, 2]);
  const silenced = dispatch(removed.state, { type: 'playCard', player: 0, instanceId: silenceId, target: f.selected }, f.catalog);
  expect(silenced.error).toBeUndefined();
  const final = silenced.state.players[0].board[0]!;
  expect(final.statuses.some(s => s.status === 'silenced')).toBe(true);
  expect([getMinionHealth(final), getStat(final.stats.health), final.damage]).toEqual([13, 15, 2]);
});

test.each(['missingTarget', 'hero', 'missingEntity', 'mana'] as const)('invalid growth rejects atomically: %s', reason => {
  const f = fixture(); f.damage(f.selected, 2);
  const base = f.prepare([growth]);
  const selected = reason === 'hero' ? { kind: 'hero' as const, player: 0 as const }
    : reason === 'missingEntity' ? { ...f.selected, instanceId: 999 } : f.selected;
  if (reason === 'mana') {
    f.catalog.set('heal-action', { ...f.catalog.get('heal-action')!, cost: 2 });
    f.state.players[0].manaCrystals = 0;
  }
  const action = { ...base, ...(reason === 'missingTarget' ? {} : { target: selected }) };
  const before = structuredClone(f.state);
  const result = dispatch(f.state, action, f.catalog);
  expect(result.error).toBeDefined(); expect(result.state).toBe(f.state);
  expect(result.events).toEqual([]); expect(f.state).toEqual(before);
});
