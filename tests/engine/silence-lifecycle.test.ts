import { expect, test } from 'vitest';
import { getMinionHealth, getStat } from '../../src/engine/index';
import { definition } from './catalog';
import { cast, damage, fixture, modifier, silence } from './silence-fixture';

test('external health auras stay applied across repeated recipient silence without replay or duplicates', () => {
  const f = fixture();
  f.catalog.set('banner-health', definition('banner-health', { auras: [
    { stat: 'health', op: 'add', value: 2, scope: { kind: 'minion', side: 'friendly' } },
  ] }));
  f.summon('banner-health'); f.summon('banner-health');
  const first = cast(f.state, f.catalog, [modifier('health', 'add', 3), damage(8), silence], f.unit);
  const second = cast(first.state, f.catalog, [silence], f.unit);
  for (const result of [first, second]) {
    const unit = result.state.players[0].board[0]!;
    expect([getMinionHealth(unit), getStat(unit.stats.health), unit.damage]).toEqual([4, 9, 5]);
    expect(unit.stats.health.modifiers).toHaveLength(2);
    expect(unit.stats.health.modifiers.every(m => m.aura)).toBe(true);
    expect(new Set(unit.stats.health.modifiers.map(m => m.id)).size).toBe(2);
    expect(result.state.players[0].board).toHaveLength(3);
  }
});

test('silencing an aura source disables its own aura and abilities but keeps player registrations', () => {
  const f = fixture();
  f.catalog.set('source', definition('source', { keywords: ['taunt'], auras: [
    { stat: 'attack', op: 'add', value: 1, scope: { kind: 'minion', side: 'friendly' } },
  ], abilities: [{ trigger: { on: 'afterSpell', whose: 'friendly' }, effects: [{ type: 'gainArmor', amount: 2 }] }] }));
  const source = f.summon('source');
  const ability = { trigger: { on: 'afterSpell' as const, whose: 'friendly' as const },
    effects: [{ type: 'gainArmor' as const, amount: 4 }] };
  f.api.addTrigger(source, ability, false, source);
  f.api.addTrigger({ kind: 'player', player: 0 }, ability, false, source);
  f.api.addKeyword(source, 'charge', 'permanent', source);
  f.api.addStatus(source, 'frozen', 'permanent', source);
  const result = cast(f.state, f.catalog, [modifier('attack', 'add', 2), silence], source);
  const unit = result.state.players[0].board[1]!;
  expect(unit.keywords).toEqual([]); expect(unit.grantedKeywords).toEqual([]);
  expect(unit.statuses.map(s => s.status)).toEqual(['silenced']);
  expect(unit.stats.attack.modifiers).toEqual([]);
  expect(getStat(result.state.players[0].board[0]!.stats.attack)).toBe(3);
  expect(result.state.players[0].hero.armor).toBe(4);
  expect(result.state.players[0].triggers).toHaveLength(1);
});

test('silencing a source removes its self health aura without lethal damage or temporary rebuff', () => {
  const f = fixture();
  f.catalog.set('self-health', definition('self-health', { auras: [
    { stat: 'health', op: 'add', value: 3, scope: 'source' },
  ] }));
  const source = f.summon('self-health');
  const result = cast(f.state, f.catalog, [damage(5), silence], source);
  const unit = result.state.players[0].board[1]!;
  expect([getMinionHealth(unit), getStat(unit.stats.health), unit.damage]).toEqual([3, 5, 2]);
  expect(unit.stats.health.modifiers).toEqual([]);
  expect(result.events.some(e => e.type === 'minionDied' || e.type === 'healed')).toBe(false);
});

test('an external aura-only damaged recipient does not gain health from silence', () => {
  const f = fixture();
  f.catalog.set('banner', definition('banner', { auras: [
    { stat: 'health', op: 'add', value: 1, scope: { kind: 'minion', side: 'friendly' } },
  ] }));
  f.summon('banner');
  const result = cast(f.state, f.catalog, [damage(4), silence], f.unit);
  expect([getMinionHealth(result.state.players[0].board[0]!), result.state.players[0].board[0]!.damage]).toEqual([2, 4]);
});
