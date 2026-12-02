import { expect, test } from 'vitest';
import { createEffectApi, dispatch, getStat } from '../../../src/engine/index';
import { refreshAuras } from '../../../src/engine/auras/index';
import { catalog, end, fixture, hero } from './fixture';

test('whileDamaged adds +3 only while wounded, healing removes it', () => {
  const f = fixture();
  const source = f.summon('hurt');
  refreshAuras(f.state, catalog);
  expect(getStat(f.state.players[0].board[0]!.stats.attack)).toBe(3);
  f.api.damage(hero(1), source, 1);
  refreshAuras(f.state, catalog);
  expect(getStat(f.state.players[0].board[0]!.stats.attack)).toBe(6);
  f.api.heal(source, 1);
  refreshAuras(f.state, catalog);
  expect(getStat(f.state.players[0].board[0]!.stats.attack)).toBe(3);
});

test('opponentTurn adds +2 on enemy turn and removes it on owner turn', () => {
  const f = fixture();
  f.summon('enemyTurn');
  refreshAuras(f.state, catalog);
  expect(getStat(f.state.players[0].board[0]!.stats.attack)).toBe(3);
  const other = end(f.state), own = end(other);
  expect(getStat(other.players[0].board[0]!.stats.attack)).toBe(5);
  expect(getStat(own.players[0].board[0]!.stats.attack)).toBe(3);
});

test('spell discounts create lazy stats, floor at 1 and disappear after source death', () => {
  const f = fixture();
  f.summon('discount');
  f.put('spell2'); f.put('spell1'); f.put('unit'); f.put('spell2', 'deck'); f.put('spell2', 'hand', 1);
  const result = f.play('unit');
  const owner = result.state.players[0];
  expect(owner.hand.map((entry) => entry.stats.cost && getStat(entry.stats.cost))).toEqual([1, 1, undefined]);
  expect(owner.deck[0]!.stats).toEqual({});
  expect(result.state.players[1].hand[0]!.stats).toEqual({});
  createEffectApi(result.state, catalog, []).destroy({ kind: 'minion', player: 0, instanceId: owner.board[0]!.instanceId });
  const after = end(result.state);
  expect(after.players[0].hand.slice(0, 2).map((entry) => getStat(entry.stats.cost!))).toEqual([2, 1]);
});

test('validation reads discounted costs maintained by the previous dispatch', () => {
  const f = fixture();
  const instanceId = f.put('spell2');
  const discounted = f.play('discount');
  expect(discounted.error).toBeUndefined();
  discounted.state.players[0].manaCrystals = 1;
  const result = dispatch(discounted.state, { type: 'playCard', player: 0, instanceId }, catalog);
  expect(result.error).toBeUndefined();
  expect(result.state.players[0].manaSpent).toBe(1);
});

test('player spellDamage aura buffs spells and disappears after silence/death', () => {
  const f = fixture();
  const source = f.summon('mage');
  expect(f.play('spell1').state.players[1].hero.damage).toBe(3);
  f.api.addStatus(source, 'silenced', 'permanent', source);
  expect(f.play('spell1').state.players[1].hero.damage).toBe(2);
  f.api.removeStatus(source, 'silenced');
  f.api.destroy(source);
  expect(f.play('spell1').state.players[1].hero.damage).toBe(2);
});

test('two sources stack, repeated refreshes preserve all modifiers and IDs without accumulation', () => {
  const f = fixture();
  const source = f.summon('banner'); f.summon('banner');
  f.api.addModifier(source, 'attack', 'add', 1, 'permanent', source);
  refreshAuras(f.state, catalog);
  const snapshot = structuredClone(f.state);
  for (let i = 0; i < 10; i++) refreshAuras(f.state, catalog);
  expect(f.state).toEqual(snapshot);
  expect(getStat(f.state.players[0].board[0]!.stats.attack)).toBe(8);
  expect(f.state.players[0].board[0]!.stats.attack.modifiers.filter((entry) => entry.aura)).toHaveLength(2);
});

test('weapon auras work and leave no aura modifiers on board or graveyard after destruction', () => {
  const f = fixture();
  const result = f.play('blade');
  expect(getStat(result.state.players[0].weapon!.stats.attack)).toBe(3);
  createEffectApi(result.state, catalog, []).destroy({ kind: 'weapon', player: 0, instanceId: result.state.players[0].weapon!.instanceId });
  const next = end(result.state);
  expect(next.players[0].graveyard[0]!.stats.attack!.modifiers).toEqual([]);
});

test('evaluateValue calculates aura values from the current board', () => {
  const f = fixture();
  f.summon('counter'); f.summon('unit');
  refreshAuras(f.state, catalog);
  expect(getStat(f.state.players[0].board[0]!.stats.attack)).toBe(5);
});

test('attack validation sees a freshly played self aura on a zero attack minion', () => {
  const f = fixture();
  const played = f.play('zero');
  const state = end(end(played.state));
  const result = dispatch(state, { type: 'attack', player: 0,
    attacker: { kind: 'minion', player: 0, instanceId: state.players[0].board[0]!.instanceId }, defender: hero(1) }, catalog);
  expect(result.error).toBeUndefined();
  expect(result.state.players[1].hero.damage).toBe(2);
});

test('drain refreshes damage-dependent auras before subsequent triggered effects', () => {
  const f = fixture();
  f.summon('hurt'); f.summon('observer');
  const result = f.play('ping');
  expect(result.state.players[0].hero.armor).toBe(1);
});
