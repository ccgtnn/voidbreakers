import { expect, test } from 'vitest';
import { createStat, dispatch } from '../../../src/engine/index';
import { definition } from '../catalog';
import { catalog, fixture, hero } from './fixture';

test('divine shield blocks poison and lifesteal as well as damage', () => {
  const { own, enemy, state, fight } = fixture();
  own.keywords.push('poisonous', 'lifesteal');
  enemy.keywords.push('divineShield');
  state.players[0].hero.damage = 10;
  const result = fight();
  expect(result.state.players[1].board[0]!.damage).toBe(0);
  expect(result.state.players[1].board[0]!.keywords).toEqual([]);
  expect(result.state.players[0].hero.damage).toBe(10);
  expect(result.events.some((e) => e.type === 'shieldPopped')).toBe(true);
});

test('poisonous kills only damaged minions, including on retaliation', () => {
  const { own, enemy, fight } = fixture();
  own.keywords.push('poisonous');
  enemy.keywords.push('poisonous');
  const result = fight();
  expect(result.state.players.map((p) => p.board.length)).toEqual([0, 0]);
  const other = fixture();
  other.own.keywords.push('poisonous');
  expect(other.fight({ defender: hero(1) }).state.winner).toBeNull();
});

test('lifesteal heals both owners by damage dealt, capped by missing health', () => {
  const { own, enemy, state, fight } = fixture();
  own.keywords.push('lifesteal');
  enemy.keywords.push('lifesteal');
  state.players[0].hero.damage = 10;
  state.players[1].hero.damage = 1;
  const result = fight();
  expect(result.state.players.map((p) => p.hero.damage)).toEqual([7, 0]);
  expect(result.events.filter((e) => e.type === 'healed').map((e) => e.amount)).toEqual([3, 1]);
});

test.each(['minion', 'hero'] as const)('immune %s takes no damage through kernel or attacks', (kind) => {
  const { api, own, defender, state, fight } = fixture();
  const target = kind === 'hero' ? hero(1) : defender;
  own.keywords.push('poisonous', 'lifesteal');
  state.players[0].hero.damage = 10;
  api.addStatus(target, 'immune', 'permanent', target);
  api.damage(hero(0), target, 100);
  expect(state.players[1].hero.damage).toBe(0);
  expect(state.players[1].board[0]!.damage).toBe(0);
  const result = fight({ defender: target });
  expect(result.state.players[1].hero.damage).toBe(0);
  expect(result.state.players[1].board[0]!.damage).toBe(0);
  expect(result.state.players[0].hero.damage).toBe(10);
});


test('weapon lifesteal includes armor damage and can save hero before death phase', () => {
  const { state, defender } = fixture();
  const blade = definition('vampireBlade', { type: 'weapon', attack: 4, durability: 2, keywords: ['lifesteal'] });
  const cards = new Map(catalog);
  cards.set(blade.id, blade);
  state.players[0].weapon = { instanceId: 99, cardId: blade.id,
    stats: { attack: createStat(4), durability: createStat(2) } };
  state.players[0].hero.damage = 28;
  const result = dispatch(state, { type: 'attack', player: 0, attacker: hero(0), defender }, cards);
  expect(result.state.players[0].hero.damage).toBe(27);
  expect(result.state.winner).toBeNull();
  state.players[1].hero.armor = 10;
  const armor = dispatch(state, { type: 'attack', player: 0, attacker: hero(0), defender: hero(1) }, cards);
  expect(armor.state.players[0].hero.damage).toBe(24);
  expect(armor.state.players[1].hero.armor).toBe(6);
});

test('immune preserves divine shield and zero damage cannot poison', () => {
  const { api, defender, own, enemy, fight } = fixture();
  own.keywords.push('poisonous');
  enemy.keywords.push('divineShield');
  api.addStatus(defender, 'immune', 'permanent', defender);
  const result = fight();
  expect(result.state.players[1].board[0]!.keywords).toContain('divineShield');
  expect(result.events.some((e) => e.type === 'shieldPopped')).toBe(false);
  const other = fixture();
  other.enemy.stats.attack.base = 0;
  other.enemy.keywords.push('poisonous');
  expect(other.fight().state.players[0].board[0]!.damage).toBe(0);
});
