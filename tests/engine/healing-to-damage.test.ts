import { expect, test } from 'vitest';
import { dispatch, getStat } from '../../src/engine/index';
import { fixture, hero } from './healing-to-damage-fixture';

test.each([0, 1] as const)('effect owner, not target owner %i, determines conversion', (targetPlayer) => {
  const f = fixture();
  f.summon('converter', 0);
  f.state.players[targetPlayer].hero.damage = 5;
  const a = f.act([{ type: 'heal', target: targetPlayer === 0 ? 'friendlyHero' : 'enemyHero', amount: 3 }]);
  expect(a.state.players[targetPlayer].hero.damage).toBe(8);
  expect(a.events.some(event => event.type === 'healed')).toBe(false);
  const b = f.act([{ type: 'heal', target: targetPlayer === 1 ? 'friendlyHero' : 'enemyHero', amount: 3 }], 'spell', 1);
  expect(b.state.players[targetPlayer].hero.damage).toBe(2);
  expect(b.events.filter(event => event.type === 'healed')).toEqual([{ type: 'healed', target: hero(targetPlayer), amount: 3 }]);
});

test.each([[0, 3], [1, 9], [5, 2], [5, 0]] as const)('declared healing %i/%i converts before missing-health caps', (damage, amount) => {
  const f = fixture(); f.summon('converter');
  f.state.players[0].hero.damage = damage;
  const result = f.act([{ type: 'heal', target: 'friendlyHero', amount }]);
  expect(result.state.players[0].hero.damage).toBe(damage + amount);
  expect(result.events.filter(event => event.type === 'heroDamaged')).toHaveLength(amount > 0 ? 1 : 0);
  expect(result.events.some(event => event.type === 'healed')).toBe(false);
});

test.each(['spell', 'minion', 'heroPower'] as const)('%s healing applies spellDamage only for spells and retains source type', (type) => {
  const f = fixture(); f.summon('converter'); f.summon('bonus');
  const result = f.act([{ type: 'heal', target: 'enemyHero', amount: 3 }], type);
  const hits = result.events.filter(event => event.type === 'heroDamaged');
  expect(hits).toHaveLength(1);
  expect(hits[0]).toMatchObject({ amount: type === 'spell' ? 5 : 3, sourceType: type,
    source: { player: 0, kind: type === 'spell' ? 'card' : type === 'minion' ? 'minion' : 'hero' } });
});

test.each(['divineShield', 'immune'] as const)('converted heal respects %s', (keyword) => {
  const f = fixture(); f.summon('converter');
  const target = f.summon('unit', 1);
  f.state.players[1].board[0]!.keywords.push(keyword === 'divineShield' ? 'divineShield' : 'taunt');
  if (keyword === 'immune') f.api.addStatus(target, 'immune', 'permanent', hero(1));
  const result = f.act([{ type: 'heal', target: { type: 'chosen', filter: { kind: 'minion' } }, amount: 3 }], 'spell', 0, target);
  expect(result.state.players[1].board[0]!.damage).toBe(0);
  expect(result.events.some(event => event.type === 'healed' || event.type === 'minionDamaged')).toBe(false);
  expect(result.events.some(event => event.type === 'shieldPopped')).toBe(keyword === 'divineShield');
});

test('converted healing consumes armor and lethal damage resolves through the normal death phase', () => {
  const f = fixture(); f.summon('converter');
  f.state.players[1].hero.damage = 29; f.state.players[1].hero.armor = 2;
  const result = f.act([{ type: 'heal', target: 'enemyHero', amount: 3 }]);
  expect(result.events.find(event => event.type === 'heroDamaged')).toMatchObject({ amount: 3, armorAbsorbed: 2, healthDamage: 1 });
  expect(result.state.winner).toBe(0);
  expect(result.events.at(-1)).toEqual({ type: 'matchEnded', winner: 0 });
});

test('two sources enable conversion without doubling damage; immune hero remains protected', () => {
  const f = fixture(); f.summon('converter'); f.summon('converter');
  const result = f.act([{ type: 'heal', target: 'enemyHero', amount: 3 }]);
  expect(result.state.players[1].hero.damage).toBe(3);
  f.api.addStatus(hero(1), 'immune', 'permanent', hero(1));
  const immune = f.act([{ type: 'heal', target: 'enemyHero', amount: 3 }]);
  expect(immune.events.some(event => event.type === 'heroDamaged' || event.type === 'healed')).toBe(false);
});

test('converted heal raises damage reactions and never healed reactions', () => {
  const f = fixture(); f.summon('converter');
  const target = f.summon('unit', 1);
  f.state.players[0].triggers.push(...(['healed', 'damaged'] as const).map(on => ({
    ability: { trigger: { on, who: 'any' as const }, effects: [{ type: 'gainArmor' as const, amount: on === 'healed' ? 9 : 1 }] },
    source: hero(0), sourceType: 'spell' as const, once: false,
  })));
  const result = f.act([{ type: 'heal', target: { type: 'chosen', filter: { kind: 'minion' } }, amount: 3 }], 'spell', 0, target);
  expect(result.state.players[0].hero.armor).toBe(1);
  expect(result.events.some(event => event.type === 'healed')).toBe(false);
});

test('mass heal snapshots mode, dynamic amount and spellDamage before lethally hitting sources', () => {
  const f = fixture(); f.summon('converter'); f.summon('bonus'); f.summon('unit', 1);
  const result = f.act([{ type: 'heal', target: { type: 'all', filter: { kind: 'minion' } },
    amount: { type: 'count', filter: { kind: 'minion' }, multiplier: 2 } }]);
  expect(result.events.filter(event => event.type === 'minionDamaged').map(event => event.amount)).toEqual([8, 8, 8]);
  expect(result.events.filter(event => event.type === 'minionDied')).toHaveLength(3);
  expect(result.events.some(event => event.type === 'healed')).toBe(false);
  expect(getStat(result.state.players[0].stats.healingToDamage!)).toBe(0);
});

test('modifyStat health remains a stat change while conversion is active', () => {
  const f = fixture(); f.summon('converter');
  const target = f.summon('unit'); f.state.players[0].board[1]!.damage = 3;
  const result = f.act([{ type: 'modifyStat', target: { type: 'chosen', filter: { kind: 'minion' } },
    stat: 'health', op: 'add', value: 4, duration: 'permanent' }], 'spell', 0, target);
  expect(result.state.players[0].board[1]!.damage).toBe(3);
  expect(getStat(result.state.players[0].board[1]!.stats.health)).toBe(12);
  expect(result.events.some(event => ['healed', 'minionDamaged'].includes(event.type))).toBe(false);
});

test('conversion stat modifiers and source records are independent across dispatch branches', () => {
  const f = fixture(); f.summon('converter');
  const result = f.act([{ type: 'heal', target: 'enemyHero', amount: 1 }]);
  const input = structuredClone(result.state);
  const a = dispatch(input, { type: 'endTurn', player: 0 }, f.catalog);
  const b = dispatch(input, { type: 'endTurn', player: 0 }, f.catalog);
  expect(a).toEqual(b);
  a.state.players[0].stats.healingToDamage!.modifiers[0]!.source.player = 1;
  expect(b.state.players[0].stats.healingToDamage!.modifiers[0]!.source.player).toBe(0);
  expect(input).toEqual(result.state);
});
