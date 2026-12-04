import { expect, test } from 'vitest';
import type { StatOp } from '../../src/effects/index';
import { getMinionHealth, getStat } from '../../src/engine/index';
import { definition } from './catalog';
import { cast, damage, fixture, growth, modifier, selected, silence } from './silence-fixture';

test.each([
  ['add', 3, 0, 5, 0], ['add', 3, 2, 5, 0], ['add', 3, 5, 3, 2], ['add', 3, 7, 1, 4],
  ['add', -2, 0, 5, 0], ['add', -2, 1, 4, 1],
  ['set', 8, 2, 5, 0], ['set', 3, 1, 4, 1],
  ['multiply', 2, 7, 3, 2], ['multiply', 0.5, 1, 4, 1],
] satisfies [StatOp, number, number, number, number][])(
  'health %s %i then damage %i: silence yields current %i and damage %i', (op, value, hit, current, remainingDamage) => {
    const f = fixture(); f.summon(); f.stock(1);
    const result = cast(f.state, f.catalog, [modifier('health', op, value), damage(hit), silence], f.unit);
    const unit = result.state.players[0].board[0]!;
    expect([getStat(unit.stats.health), getMinionHealth(unit), unit.damage]).toEqual([5, current, remainingDamage]);
    expect(unit.stats.health).toEqual({ base: 5, modifiers: [] });
    expect(result.events.some(e => ['healed', 'cardDrawn', 'fatigueDamage', 'minionDied'].includes(e.type))).toBe(false);
  },
);

test.each([['add', 2], ['add', -2], ['set', 1], ['multiply', 2]] satisfies [StatOp, number][])(
  'silence removes attack %s %i and keeps its base', (op, value) => {
    const f = fixture();
    const result = cast(f.state, f.catalog, [modifier('attack', op, value), modifier('health', 'add', 3), silence], f.unit);
    const unit = result.state.players[0].board[0]!;
    expect([getStat(unit.stats.attack), getStat(unit.stats.health)]).toEqual([3, 5]);
    expect(unit.stats.attack).toEqual({ base: 3, modifiers: [] });
  },
);

test('current-health doubling then silence clamps health without creating healing', () => {
  const f = fixture(); f.summon(); f.stock(1); f.damage(f.unit, 2);
  const grown = cast(f.state, f.catalog, [growth], f.unit);
  expect([getMinionHealth(grown.state.players[0].board[0]!), getStat(grown.state.players[0].board[0]!.stats.health)])
    .toEqual([6, 8]);
  const result = cast(grown.state, f.catalog, [silence], f.unit);
  expect([getMinionHealth(result.state.players[0].board[0]!), result.state.players[0].board[0]!.damage]).toEqual([5, 0]);
  expect(result.events.some(e => ['healed', 'cardDrawn', 'fatigueDamage'].includes(e.type))).toBe(false);
});

test('new buffs work after silence and the next silence removes them again', () => {
  const f = fixture();
  const first = cast(f.state, f.catalog, [silence, modifier('attack', 'add', 2), modifier('health', 'add', 3)], f.unit);
  const buffed = first.state.players[0].board[0]!;
  expect([getStat(buffed.stats.attack), getStat(buffed.stats.health)]).toEqual([5, 8]);
  const second = cast(first.state, f.catalog, [silence], f.unit);
  const repeated = cast(second.state, f.catalog, [silence], f.unit);
  for (const result of [second, repeated]) {
    const unit = result.state.players[0].board[0]!;
    expect([getStat(unit.stats.attack), getMinionHealth(unit), unit.damage]).toEqual([3, 5, 0]);
  }
  expect(repeated.events.some(e => e.type === 'statusGained' || e.type === 'healed')).toBe(false);
});

test('silence removes enchantments with every duration and every stored stat, leaving bases', () => {
  const f = fixture();
  for (const duration of ['permanent', 'thisTurn', 'nextTurn', 'whileSourceAlive', { turns: 2 }] as const) {
    f.api.addModifier(f.unit, 'attack', 'add', 1, duration, f.unit);
  }
  f.api.addModifier(f.unit, 'cost', 'add', 4, 'permanent', f.unit);
  const result = cast(f.state, f.catalog, [silence], f.unit);
  expect(result.state.players[0].board[0]!.stats).toEqual({
    attack: { base: 3, modifiers: [] }, health: { base: 5, modifiers: [] }, cost: { base: 0, modifiers: [] },
  });
});

test('transformed minions return to the new definition rather than their original base', () => {
  const f = fixture();
  f.catalog.set('new-form', definition('new-form', { attack: 1, health: 4 }));
  const transformed = cast(f.state, f.catalog, [{ type: 'transform', target: selected, cardId: 'new-form' }], f.unit);
  const unit = transformed.state.players[0].board[0]!;
  expect(unit.instanceId).not.toBe(f.unit.instanceId);
  const ref = { ...f.unit, instanceId: unit.instanceId };
  const result = cast(transformed.state, f.catalog, [modifier('attack', 'add', 3), modifier('health', 'add', 4), damage(5), silence], ref);
  const final = result.state.players[0].board[0]!;
  expect(final.cardId).toBe('new-form');
  expect([getStat(final.stats.attack), getMinionHealth(final), getStat(final.stats.health), final.damage]).toEqual([1, 3, 4, 1]);
  expect([final.stats.attack.base, final.stats.health.base]).toEqual([1, 4]);
});
