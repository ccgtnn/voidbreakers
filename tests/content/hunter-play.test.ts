import { expect, test } from 'vitest';
import { createCatalog } from '../../src/content/index';
import type { EntityRef, PlayerId } from '../../src/effects/index';
import { createCardInstance, createEffectApi, createMatchState, dispatch, getMinionHealth,
  getStat, hasProperty } from '../../src/engine/index';
import type { MatchState } from '../../src/engine/index';

const catalog = createCatalog();
const enemyHero: EntityRef = { kind: 'hero', player: 1 };
function fixture() {
  const state = createMatchState();
  state.turn = 1;
  state.players[0].manaCrystals = 10;
  const api = createEffectApi(state, catalog, []);
  const summon = (id: string, player: PlayerId = 0): EntityRef => {
    api.summon(player, id);
    return { kind: 'minion', player, instanceId: state.players[player].board.at(-1)!.instanceId };
  };
  return { state, summon };
}
function play(state: MatchState, id: string, target?: EntityRef) {
  const card = createCardInstance(state.nextInstanceId++, id);
  state.players[0].hand.push(card);
  const result = dispatch(state, { type: 'playCard', player: 0, instanceId: card.instanceId,
    ...(target ? { target } : {}) }, catalog);
  expect(result.error).toBeUndefined();
  return result.state;
}
function attack(state: MatchState, instanceId: number) {
  return dispatch(state, { type: 'attack', player: 0,
    attacker: { kind: 'minion', player: 0, instanceId }, defender: enemyHero }, catalog);
}

test('Alpha Hound buffs another beast, excluding itself, Packmaster and enemy beasts', () => {
  const f = fixture();
  f.summon('hunter-16');
  f.summon('hunter-10');
  f.summon('hunter-16', 1);
  const state = play(f.state, 'hunter-03');
  expect(state.players[0].board.map(unit => getStat(unit.stats.attack))).toEqual([3, 4, 1]);
  expect(getStat(state.players[1].board[0]!.stats.attack)).toBe(2);
});

test('Scavenger grows only when another friendly beast dies', () => {
  const f = fixture();
  f.summon('hunter-04');
  const beast = f.summon('hunter-16');
  const nonBeast = f.summon('neutral-01');
  const enemy = f.summon('hunter-16', 1);
  const afterBeast = play(f.state, 'hunter-01', beast);
  expect([getStat(afterBeast.players[0].board[0]!.stats.attack), getMinionHealth(afterBeast.players[0].board[0]!)]).toEqual([4, 3]);
  const afterNonBeast = play(afterBeast, 'hunter-01', nonBeast);
  expect(afterNonBeast.players[0].board).toHaveLength(1);
  const state = play(afterNonBeast, 'hunter-01', enemy);
  expect([getStat(state.players[0].board[0]!.stats.attack), getMinionHealth(state.players[0].board[0]!)]).toEqual([4, 3]);
});

test.each([false, true])('Kill Command deals one hit for 3/5 with friendly beast=%s', beast => {
  const f = fixture();
  f.summon(beast ? 'hunter-16' : 'hunter-10');
  f.summon('hunter-16', 1);
  const state = play(f.state, 'hunter-06', enemyHero);
  expect(state.players[1].hero.damage).toBe(beast ? 5 : 3);
});

test('Call of the Pack summons three hounds against three enemies; all can attack immediately', () => {
  const f = fixture();
  for (let i = 0; i < 3; i++) f.summon('hunter-16', 1);
  let state = play(f.state, 'hunter-07');
  expect(state.players[0].board.map(unit => unit.cardId)).toEqual(Array(3).fill('hunter-15'));
  for (const unit of state.players[0].board) {
    const result = attack(state, unit.instanceId);
    expect(result.error).toBeUndefined();
    state = result.state;
  }
  expect(state.players[1].hero.damage).toBe(3);
});

test('Shellback grants charge to newly played beasts only, and loses its aura on death', () => {
  const f = fixture();
  f.summon('hunter-12');
  f.summon('hunter-10');
  const state = play(f.state, 'hunter-16');
  const pup = state.players[0].board[2]!;
  expect(hasProperty(pup, 'charge')).toBe(true);
  expect(hasProperty(state.players[0].board[1]!, 'charge')).toBe(false);
  expect(attack(state, pup.instanceId).error).toBeUndefined();
  const dead = play(state, 'hunter-06', { kind: 'minion', player: 0, instanceId: state.players[0].board[0]!.instanceId });
  expect(hasProperty(dead.players[0].board[1]!, 'charge')).toBe(false);
  expect(attack(dead, pup.instanceId).error).toBeDefined();
});

test('Prime Predator leaves two 2/2 Pack Pups', () => {
  const f = fixture();
  const predator = f.summon('hunter-13');
  const state = play(f.state, 'hunter-06', predator);
  expect(state.players[0].board.map(unit => [unit.cardId, getStat(unit.stats.attack), getMinionHealth(unit)]))
    .toEqual([['hunter-16', 2, 2], ['hunter-16', 2, 2]]);
});

test('Grond can attack the enemy hero on the turn he is played', () => {
  const state = play(fixture().state, 'hunter-14');
  const result = attack(state, state.players[0].board[0]!.instanceId);
  expect(result.error).toBeUndefined();
  expect(result.state.players[1].hero.damage).toBe(8);
});

test('Irga spends two mana to deal two damage to the enemy hero', () => {
  const { state } = fixture();
  state.players[0].heroPower = { cardId: 'power-irga', usedThisTurn: false };
  state.players[0].stats.heroPowerCost.base = 2;
  const result = dispatch(state, { type: 'heroPower', player: 0 }, catalog);
  expect(result.error).toBeUndefined();
  expect(result.state.players[0].manaSpent).toBe(2);
  expect(result.state.players[1].hero.damage).toBe(2);
});

test('Packmaster permanently buffs a chosen friendly beast and grants taunt', () => {
  const f = fixture();
  const pup = f.summon('hunter-16');
  const state = play(f.state, 'hunter-10', pup);
  const unit = state.players[0].board[0]!;
  expect([getStat(unit.stats.attack), getMinionHealth(unit), hasProperty(unit, 'taunt')]).toEqual([4, 4, true]);
  const next = dispatch(state, { type: 'endTurn', player: 0 }, catalog);
  expect(next.error).toBeUndefined();
  expect(hasProperty(next.state.players[0].board[0]!, 'taunt')).toBe(true);
  expect(getStat(next.state.players[0].board[0]!.stats.attack)).toBe(4);
});

test('Mark sets a damaged minion to one health without changing attack', () => {
  const f = fixture();
  const target = f.summon('hunter-14', 1);
  const wounded = play(f.state, 'hunter-01', target);
  const state = play(wounded, 'hunter-02', target);
  expect(getMinionHealth(state.players[1].board[0]!)).toBe(1);
  expect(getStat(state.players[1].board[0]!.stats.attack)).toBe(8);
});

test('Prismatic Volley hits two distinct opposing minions for three each', () => {
  const f = fixture();
  for (let i = 0; i < 3; i++) f.summon('hunter-14', 1);
  f.summon('hunter-14');
  const state = play(f.state, 'hunter-11');
  expect(state.players[1].board.map(getMinionHealth).sort()).toEqual([5, 5, 8]);
  expect(getMinionHealth(state.players[0].board[0]!)).toBe(8);
});
