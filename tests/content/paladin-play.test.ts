import { expect, test } from 'vitest';
import { createCatalog, getHero } from '../../src/content/index';
import type { EntityRef, PlayerId } from '../../src/effects/index';
import { createCardInstance, createEffectApi, createMatchState, dispatch, getHeroHealth,
  getMinionHealth, getStat } from '../../src/engine/index';
import type { MatchState } from '../../src/engine/index';

const catalog = createCatalog();
const hero: EntityRef = { kind: 'hero', player: 0 };

function fixture() {
  const state = createMatchState();
  state.turn = 1;
  state.players[0].manaCrystals = 10;
  const api = createEffectApi(state, catalog, []);
  const summon = (id: string, player: PlayerId): EntityRef => {
    api.summon(player, id);
    return { kind: 'minion', player, instanceId: state.players[player].board.at(-1)!.instanceId };
  };
  return { state, api, summon };
}

function play(state: MatchState, id: string, target?: EntityRef) {
  const card = createCardInstance(state.nextInstanceId++, id);
  state.players[0].hand.push(card);
  const result = dispatch(state, { type: 'playCard', player: 0, instanceId: card.instanceId,
    ...(target ? { target } : {}) }, catalog);
  expect(result.error).toBeUndefined();
  return result.state;
}

function expectWeapon(state: MatchState, player: PlayerId, cardId: string, attack: number, durability: number) {
  const weapon = state.players[player].weapon!;
  expect(weapon?.cardId).toBe(cardId);
  expect(getStat(weapon.stats.attack)).toBe(attack);
  expect(getStat(weapon.stats.durability)).toBe(durability);
}

test('Call to the Oath summons three 1/1 recruits and equips a 1/4 blade', () => {
  const state = play(fixture().state, 'paladin-07');
  expect(state.players[0].board.map((unit) => [unit.cardId, getStat(unit.stats.attack), getMinionHealth(unit)]))
    .toEqual(Array.from({ length: 3 }, () => ['paladin-15', 1, 1]));
  expectWeapon(state, 0, 'paladin-03', 1, 4);
});

test('Aurelian equips the 4/3 Dawnshard for his owner when killed on the other turn', () => {
  const f = fixture();
  f.summon('paladin-14', 1);
  const state = play(f.state, 'warrior-12');
  expect(state.players[1].board).toEqual([]);
  expect(state.players[0].weapon).toBeNull();
  expectWeapon(state, 1, 'paladin-16', 4, 3);
});

test('Sword of True Light heals the hero before retaliation', () => {
  const f = fixture();
  const defender = f.summon('neutral-14', 1);
  f.state.players[0].hero.damage = 27;
  const armed = play(f.state, 'paladin-11');
  const result = dispatch(armed, { type: 'attack', player: 0, attacker: hero, defender }, catalog);
  expect(result.error).toBeUndefined();
  expect(getHeroHealth(result.state.players[0].hero)).toBe(1);
  const healed = result.events.findIndex((event) => event.type === 'healed');
  expect(healed).toBeGreaterThanOrEqual(0);
  expect(result.events.findIndex((event) => event.type === 'heroDamaged')).toBeGreaterThan(healed);
});

test('Equality leaves a wounded, buffed minion at 1 health and the Pulse clears the opposing board', () => {
  const f = fixture();
  f.summon('paladin-15', 0);
  const defender = f.summon('warrior-13', 1);
  f.summon('warrior-04', 1);
  const buffed = play(f.state, 'paladin-09', defender);
  createEffectApi(buffed, catalog, []).damage(hero, defender, 2);
  expect(getMinionHealth(buffed.players[1].board[0]!)).toBe(9);

  const equalized = play(buffed, 'paladin-05');
  expect(equalized.players[1].board.map(getMinionHealth)).toEqual([1, 1]);
  const unit = equalized.players[1].board[0]!;
  expect(getStat(unit.stats.health)).toBe(1);
  expect(getStat(unit.stats.attack)).toBe(8);
  expect(unit.damage).toBe(0);

  const cleared = play(equalized, 'paladin-10');
  expect(cleared.players[1].board).toEqual([]);
  expect(cleared.players[1].hero.damage).toBe(2);
  expect(cleared.players[0].board.map(getMinionHealth)).toEqual([1]);
  expect(cleared.players[0].hero.damage).toBe(0);
});

test('Kael spends two mana to summon a 1/1 recruit using his hero power', () => {
  const { state } = fixture();
  const powerCardId = getHero('kael')!.powerCardId;
  state.players[0].heroPower = { cardId: powerCardId, usedThisTurn: false };
  state.players[0].stats.heroPowerCost.base = catalog.get(powerCardId)!.cost;
  const result = dispatch(state, { type: 'heroPower', player: 0 }, catalog);
  expect(result.error).toBeUndefined();
  expect(result.state.players[0].manaSpent).toBe(2);
  expect(result.state.players[0].board.map((unit) => [unit.cardId, getStat(unit.stats.attack), getMinionHealth(unit)]))
    .toEqual([['paladin-15', 1, 1]]);
});
