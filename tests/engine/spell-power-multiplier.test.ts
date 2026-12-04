import { expect, test } from 'vitest';
import { createCardInstance, createEffectApi, dispatch, getStat } from '../../src/engine/index';
import { definition } from './catalog';
import { hero } from './healing-to-damage-fixture';
import { fixture, stat } from './spell-power-multiplier-fixture';

test.each(['spell', 'heroPower', 'minion'] as const)('%s damage adds spellDamage before multiplying eligible types', type => {
  const f = fixture(); f.summon('amplifier'); f.summon('bonus');
  const result = f.act([{ type: 'damage', target: 'enemyHero', amount: 3 }], type);
  expect(result.state.players[1].hero.damage).toBe(type === 'spell' ? 10 : type === 'heroPower' ? 6 : 3);
});
test.each(['spell', 'heroPower', 'minion'] as const)('%s healing multiplies before missing-health caps', type => {
  const f = fixture(); f.summon('amplifier'); f.summon('bonus');
  f.state.players[1].hero.damage = 20;
  const result = f.act([{ type: 'heal', target: 'enemyHero', amount: 3 }], type);
  expect(result.state.players[1].hero.damage).toBe(type === 'minion' ? 17 : 14);
  const partial = fixture(); partial.summon('amplifier'); partial.state.players[0].hero.damage = 1;
  const capped = partial.act([{ type: 'heal', target: 'friendlyHero', amount: 3 }], type);
  expect(capped.events.filter(event => event.type === 'healed').map(event => event.amount)).toEqual([1]);
});
test.each([0, 3])('full-health healing amount %i creates no healed event', amount => {
  const f = fixture(); f.summon('amplifier');
  expect(f.act([{ type: 'heal', target: 'friendlyHero', amount }]).events.some(event => event.type === 'healed')).toBe(false);
});
test.each(['divineShield', 'immune'] as const)('multiplied damage respects %s', status => {
  const f = fixture(); f.summon('amplifier'); const target = f.summon('unit', 1);
  if (status === 'divineShield') f.state.players[1].board[0]!.keywords.push(status);
  else f.api.addStatus(target, status, 'permanent', hero(1));
  const result = f.act([{ type: 'damage', target: { type: 'chosen', filter: { kind: 'minion' } }, amount: 20 }], 'spell', 0, target);
  expect(result.state.players[1].board[0]!.damage).toBe(0);
  expect(result.events.some(event => event.type === 'minionDamaged')).toBe(false);
});
test('armor and lethal damage use normal resolution', () => {
  const f = fixture(); f.summon('amplifier'); f.summon('bonus');
  f.state.players[1].hero.damage = 26; f.state.players[1].hero.armor = 6;
  const result = f.act([{ type: 'damage', target: 'enemyHero', amount: 3 }]);
  expect(result.events.find(event => event.type === 'heroDamaged')).toMatchObject({ amount: 10, armorAbsorbed: 6, healthDamage: 4 });
  expect(result.events.at(-1)).toEqual({ type: 'matchEnded', winner: 0 });
});
test('mass damage snapshots bonuses and multiplier before killing both providers', () => {
  const f = fixture(); f.summon('amplifier'); f.summon('bonus'); f.summon('unit', 1);
  const result = f.act([{ type: 'damage', target: { type: 'all', filter: { kind: 'minion' } }, amount: 3 }]);
  expect(result.events.filter(event => event.type === 'minionDamaged').map(event => event.amount)).toEqual([10, 10, 10]);
  expect(getStat(result.state.players[0].stats[stat]!)).toBe(1);
});
test('split damage multiplies the total amount, not each one-point hit', () => {
  const f = fixture(); f.summon('amplifier'); f.summon('bonus');
  const result = f.act([{ type: 'damage', target: 'enemyHero', amount: 3, split: true }]);
  expect(result.events.filter(event => event.type === 'heroDamaged').map(event => event.amount)).toEqual(Array(10).fill(1));
});
test('draw, armor, stat values and random target count are not multiplied', () => {
  const f = fixture(); f.summon('amplifier'); f.summon('unit', 1); f.summon('unit', 1);
  f.state.players[0].deck.push(createCardInstance(f.state.nextInstanceId++, 'unit'));
  const result = f.act([{ type: 'draw', count: 1 }, { type: 'gainArmor', amount: 3 },
    { type: 'modifyStat', target: 'friendlyHero', stat: 'health', op: 'add', value: 3, duration: 'permanent' },
    { type: 'damage', amount: 1, target: { type: 'random', filter: { kind: 'minion', side: 'enemy' }, count: 1 } }]);
  expect(result.events.filter(event => event.type === 'cardDrawn')).toHaveLength(1);
  expect(result.state.players[0].hero.armor).toBe(3);
  expect(getStat(result.state.players[0].hero.maxHealth)).toBe(33);
  expect(result.events.filter(event => event.type === 'minionDamaged').map(event => event.amount)).toEqual([2]);
});
test('missing old-state field reads as one without mutation; aura and ordinary modifiers create base one', () => {
  const f = fixture(); const before = structuredClone(f.state);
  expect(f.api.readStat({ kind: 'player', player: 0 }, stat)).toBe(1);
  expect(f.state).toEqual(before); expect(stat in f.state.players[0].stats).toBe(false);
  const ordinary = f.act([{ type: 'damage', target: 'enemyHero', amount: 3 }, { type: 'heal', target: 'friendlyHero', amount: 3 }]);
  expect(stat in ordinary.state.players[0].stats).toBe(false);
  f.api.addModifier({ kind: 'player', player: 0 }, stat, 'multiply', 2, 'permanent', hero(0));
  expect(f.state.players[0].stats[stat]!.base).toBe(1);
  f.summon('amplifier');
  expect(getStat(f.state.players[0].stats[stat]!)).toBe(4);
  const other = fixture(); other.summon('amplifier');
  expect(other.state.players[0].stats[stat]!.base).toBe(1);
});
test('state branches independently clone aura modifiers and preserve deterministic dispatch', () => {
  const f = fixture(); f.summon('amplifier');
  const before = structuredClone(f.state);
  const a = dispatch(f.state, { type: 'endTurn', player: 0 }, f.catalog);
  const b = dispatch(f.state, { type: 'endTurn', player: 0 }, f.catalog);
  expect(a).toEqual(b); expect(f.state).toEqual(before);
  a.state.players[0].stats[stat]!.modifiers[0]!.source.player = 1;
  expect(b.state.players[0].stats[stat]!.modifiers[0]!.source.player).toBe(0);
  expect(f.state.players[0].stats[stat]!.modifiers[0]!.source.player).toBe(0);
});
test('ordinary weapon effects do not gain a multiplier', () => {
  const f = fixture(); f.summon('amplifier');
  f.catalog.set('blade', definition('blade', { type: 'weapon', durability: 2,
    abilities: [{ trigger: { on: 'turnEnd', whose: 'friendly' }, effects: [{ type: 'damage', target: 'enemyHero', amount: 3 }] }] }));
  createEffectApi(f.state, f.catalog, []).equipWeapon(0, 'blade');
  const result = dispatch(f.state, { type: 'endTurn', player: 0 }, f.catalog);
  expect(result.error).toBeUndefined(); expect(result.state.players[1].hero.damage).toBe(3);
});
