import { expect, test } from 'vitest';
import { createCatalog } from '../../src/content/index';
import type { EntityRef, PlayerId } from '../../src/effects/index';
import { createCardInstance, createEffectApi, createMatchState, dispatch, getMinionHealth,
  getStat, legalActions, type MatchState } from '../../src/engine/index';

const catalog = createCatalog();
const hero: EntityRef = { kind: 'hero', player: 0 };
const enemyHero: EntityRef = { kind: 'hero', player: 1 };
function fixture() {
  const state = createMatchState();
  state.turn = 1;
  state.players[0].manaCrystals = 10;
  state.players[0].heroPower = { cardId: 'power-serafina', usedThisTurn: false };
  state.players[0].stats.heroPowerCost.base = 2;
  const api = createEffectApi(state, catalog, []);
  const summon = (id: string, player: PlayerId = 0): EntityRef => {
    api.summon(player, id);
    return { kind: 'minion', player, instanceId: state.players[player].board.at(-1)!.instanceId, zone: 'board' };
  };
  const stock = (player: PlayerId, ...ids: string[]) => {
    state.players[player].deck.push(...ids.map(id => createCardInstance(state.nextInstanceId++, id)));
  };
  return { state, summon, stock };
}
function prepare(state: MatchState, id: string, target?: EntityRef) {
  const card = createCardInstance(state.nextInstanceId++, id);
  state.players[0].hand.push(card);
  return { type: 'playCard' as const, player: 0 as const, instanceId: card.instanceId,
    ...(catalog.get(id)!.type === 'minion' ? { position: state.players[0].board.length } : {}),
    ...(target ? { target } : {}) };
}
function play(state: MatchState, id: string, target?: EntityRef) {
  const action = prepare(state, id, target);
  expect(legalActions(state, catalog, 0)).toContainEqual(action);
  const result = dispatch(state, action, catalog);
  expect(result.error).toBeUndefined();
  return result;
}

test('Liturgy grants health then draws; current-health doubling preserves existing damage', () => {
  const f = fixture(), target = f.summon('priest-09');
  f.stock(0, 'priest-02');
  f.state.players[0].board[0]!.damage = 1;
  const first = play(f.state, 'priest-01', target);
  expect(first.state.players[0].hand.map(card => card.cardId)).toEqual(['priest-02']);
  expect(getMinionHealth(first.state.players[0].board[0]!)).toBe(5);
  const second = play(first.state, 'priest-06', target);
  const unit = second.state.players[0].board[0]!;
  expect([getMinionHealth(unit), getStat(unit.stats.health), unit.damage]).toEqual([10, 11, 1]);
  expect(second.events.some(event => event.type === 'healed')).toBe(false);
});

test.each(['priest-02', 'priest-04'] as const)('%s deals its approved damage to the enemy hero', id => {
  const result = play(fixture().state, id, id === 'priest-02' ? enemyHero : undefined);
  expect(result.state.players[1].hero.damage).toBe(id === 'priest-02' ? 2 : 5);
});

test.each([
  ['priest-05', 'priest-09', true], ['priest-05', 'neutral-15', false],
  ['priest-07', 'neutral-15', false], ['priest-07', 'priest-12', true],
] as const)('%s attack threshold with %s permits=%s', (id, victim, allowed) => {
  const f = fixture(), target = f.summon(victim, 1);
  const action = prepare(f.state, id, target), before = structuredClone(f.state);
  const result = dispatch(f.state, action, catalog);
  if (allowed) expect(legalActions(f.state, catalog, 0)).toContainEqual(action);
  else expect(legalActions(f.state, catalog, 0)).not.toContainEqual(action);
  expect(result.error === undefined).toBe(allowed);
  expect(f.state).toEqual(before);
  if (allowed) expect(result.state.players[1].board).toEqual([]);
  else { expect(result.state).toBe(f.state); expect(result.events).toEqual([]); }
});

test('Serafina heals an enemy minion, triggering the friendly Acolyte exactly once', () => {
  const f = fixture(); f.summon('priest-03');
  const target = f.summon('priest-09', 1); f.state.players[1].board[0]!.damage = 2;
  f.stock(0, 'priest-01');
  const result = dispatch(f.state, { type: 'heroPower', player: 0, target }, catalog);
  expect(result.error).toBeUndefined();
  expect(result.state.players[0].manaSpent).toBe(2);
  expect(result.state.players[0].heroPower!.usedThisTurn).toBe(true);
  expect(getMinionHealth(result.state.players[1].board[0]!)).toBe(4);
  expect(result.state.players[0].hand.map(card => card.cardId)).toEqual(['priest-01']);
});

test('Thought Echo copies two enemy deck instances without drawing or consuming them', () => {
  const f = fixture(); f.stock(1, 'priest-01', 'priest-02');
  const result = play(f.state, 'priest-08');
  expect(result.state.players[1].deck).toEqual(f.state.players[1].deck);
  expect(result.state.players[0].hand.map(card => card.cardId).sort()).toEqual(['priest-01', 'priest-02']);
  expect(result.events.filter(event => event.type === 'cardCreated')).toHaveLength(2);
  expect(result.events.some(event => event.type === 'cardDrawn')).toBe(false);
});

test('Chaplain deathrattle buffs its surviving ally; Keeper adds another three health', () => {
  const f = fixture(), target = f.summon('priest-03'), chaplain = f.summon('priest-09');
  f.state.players[0].board[1]!.damage = 2;
  const first = play(f.state, 'priest-02', chaplain);
  expect(getMinionHealth(first.state.players[0].board[0]!)).toBe(6);
  const next = play(first.state, 'priest-12', target);
  expect(next.state.players[0].board.map(getMinionHealth)).toEqual([9, 6]);
});

test('Cleansing Flash damages only enemy minions and heals friendly characters, drawing per minion', () => {
  const f = fixture(); f.summon('priest-03'); f.summon('priest-09'); f.summon('priest-09', 1);
  for (const unit of f.state.players[0].board) unit.damage = 1;
  f.state.players[0].hero.damage = 5; f.stock(0, 'priest-01', 'priest-02');
  const result = play(f.state, 'priest-11');
  expect(result.state.players[0].board.map(getMinionHealth)).toEqual([3, 4]);
  expect(getMinionHealth(result.state.players[1].board[0]!)).toBe(2);
  expect(result.state.players[0].hero.damage).toBe(3);
  expect(result.state.players[1].hero.damage).toBe(0);
  expect(result.state.players[0].hand).toHaveLength(2);
});

test.each([false, true])('Valaris doubles hero power and Purifying Salvo; conversion=%s', converted => {
  const f = fixture(); f.summon('priest-14'); if (converted) f.summon('priest-10');
  f.state.players[0].hero.damage = 12;
  const first = play(f.state, 'priest-13', enemyHero);
  expect(first.state.players[1].hero.damage).toBe(10);
  expect(first.state.players[0].hero.damage).toBe(converted ? 22 : 2);
  const result = dispatch(first.state, { type: 'heroPower', player: 0, target: hero }, catalog);
  expect(result.error).toBeUndefined();
  expect(result.state.players[0].hero.damage).toBe(converted ? 26 : 0);
  expect(result.events.some(event => event.type === 'healed')).toBe(!converted);
});

test('Subjugation transfers the enemy instance permanently and consumes ten mana', () => {
  const f = fixture(), target = f.summon('priest-14', 1);
  const result = play(f.state, 'priest-15', target);
  expect(result.state.players[0].manaSpent).toBe(10);
  expect(result.state.players[1].board).toEqual([]);
  expect(result.state.players[0].board[0]!.instanceId).toBe(target.instanceId);
  expect(result.events.filter(event => event.type === 'minionControlChanged')).toHaveLength(1);
});
