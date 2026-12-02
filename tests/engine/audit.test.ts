import { expect, test } from 'vitest';
import type { Ability, CardDef, EntityRef } from '../../src/effects/index';
import { createCardInstance, createEffectApi, createMatchState, dispatch } from '../../src/engine/index';
import { definition } from './catalog';
import { hasProperty } from '../../src/engine/entities/properties';

const hero = (player: 0 | 1): EntityRef => ({ kind: 'hero', player });
function fixture(cards: CardDef[] = []) {
  const catalog = new Map([definition('unit'), ...cards].map((card) => [card.id, card]));
  const state = createMatchState();
  state.turn = 3;
  for (const owner of state.players) { owner.manaCrystals = 10; owner.stats.drawsPerTurn.base = 0; }
  const api = createEffectApi(state, catalog, []);
  const summon = (player: 0 | 1, cardId = 'unit'): EntityRef => {
    api.summon(player, cardId);
    const minion = state.players[player].board.at(-1)!;
    minion.summonedOnTurn = 0;
    return { kind: 'minion', player, instanceId: minion.instanceId };
  };
  const play = (cardId: string, target?: EntityRef) => {
    const card = createCardInstance(state.nextInstanceId++, cardId);
    state.players[0].hand.push(card);
    return dispatch(state, { type: 'playCard', player: 0, instanceId: card.instanceId, ...(target ? { target } : {}) }, catalog);
  };
  return { state, api, summon, play, catalog };
}
const spell = (id: string, effects: Ability['effects']) => definition(id,
  { type: 'spell', abilities: [{ trigger: { on: 'spell' }, effects }] });

test('turnEnd damage and deathrattles see frozen targets before thaw and expiration', () => {
  const f = fixture([
    definition('watcher', { abilities: [{ trigger: { on: 'turnEnd', whose: 'enemy' }, effects: [
      { type: 'damage', target: { type: 'all', filter: { kind: 'minion', side: 'enemy', status: 'frozen' } }, amount: 2 },
    ] }] }),
    definition('dying', { health: 2, abilities: [{ trigger: { on: 'deathrattle' }, effects: [
      { type: 'damage', target: { type: 'all', filter: { kind: 'minion', side: 'friendly', status: 'frozen' } }, amount: 1 },
    ] }] }),
  ]);
  f.state.turn = 2;
  f.summon(0, 'watcher');
  const dying = f.summon(1, 'dying'), survivor = f.summon(1);
  for (const target of [dying, survivor]) f.api.addStatus(target, 'frozen', 'permanent', hero(0));
  f.api.addStatus(survivor, 'stealth', 'thisTurn', hero(0));
  f.state.turn = 3;
  f.state.activePlayer = 1;
  const result = dispatch(f.state, { type: 'endTurn', player: 1 }, f.catalog);
  expect(result.error).toBeUndefined();
  expect(result.state.players[1].board).toHaveLength(1);
  expect(result.state.players[1].board[0]!.damage).toBe(3);
  expect(result.state.players[1].board[0]!.statuses).toEqual([]);
  const death = result.events.findIndex((event) => event.type === 'minionDied');
  const thaw = result.events.findIndex((event) => event.type === 'unfrozen');
  expect(death).toBeGreaterThan(-1);
  expect(thaw).toBeGreaterThan(death);
});

test('destroy enemyHero ends the match with the opponent defeated', () => {
  const f = fixture([spell('destroyHero', [{ type: 'destroy', target: 'enemyHero' }])]);
  const result = f.play('destroyHero');
  expect(result.error).toBeUndefined();
  expect(result.state.winner).toBe(0);
  expect(result.events.filter((event) => event.type === 'matchEnded')).toEqual([{ type: 'matchEnded', winner: 0 }]);
});

test.each(['chosen', 'chosenAndAdjacent'] as const)('%s excludes enemy stealth but allows friendly stealth and immune', (type) => {
  const f = fixture([spell('bolt', [{ type: 'damage', target: { type, filter: { kind: 'character' } }, amount: 1 }])]);
  const enemy = f.summon(1), own = f.summon(0);
  f.api.addStatus(enemy, 'stealth', 'permanent', hero(1));
  f.api.addStatus(own, 'stealth', 'permanent', hero(0));
  const denied = f.play('bolt', enemy);
  expect(denied.error).toBeDefined();
  expect(denied.state).toBe(f.state);
  expect(denied.events).toEqual([]);
  expect(f.play('bolt', own).error).toBeUndefined();
  f.api.addStatus(hero(1), 'stealth', 'permanent', hero(1));
  expect(f.play('bolt', hero(1)).error).toBeDefined();
  f.api.addStatus(hero(0), 'immune', 'permanent', hero(0));
  const immune = f.play('bolt', hero(0));
  expect(immune.error).toBeUndefined();
  expect(immune.state.players[0].hero.damage).toBe(0);
});

test.each(['all', 'random'] as const)('%s damage still hits enemy stealth', (type) => {
  const target = type === 'all'
    ? { type, filter: { kind: 'minion', side: 'enemy' } } as const
    : { type, filter: { kind: 'minion', side: 'enemy' }, count: 1 } as const;
  const f = fixture([spell('wave', [{ type: 'damage', target, amount: 1 }])]);
  const enemy = f.summon(1);
  f.api.addStatus(enemy, 'stealth', 'permanent', hero(1));
  const result = f.play('wave');
  expect(result.error).toBeUndefined();
  expect(result.state.players[1].board[0]!.damage).toBe(1);
});

test('keyword stealth protects a newly summoned minion and is consumed when it attacks', () => {
  const f = fixture([definition('hidden', { keywords: ['stealth'] })]);
  const enemy = f.summon(1, 'hidden'), own = f.summon(0);
  expect(f.api.hasStatus(enemy, 'stealth')).toBe(true);
  const denied = dispatch(f.state, { type: 'attack', player: 0, attacker: own, defender: enemy }, f.catalog);
  expect(denied.error).toBe('Defender is stealthed');
  f.state.activePlayer = 1;
  const attack = dispatch(f.state, { type: 'attack', player: 1, attacker: enemy, defender: hero(0) }, f.catalog);
  expect(attack.error).toBeUndefined();
  expect(hasProperty(attack.state.players[1].board[0]!, 'stealth')).toBe(false);
});

test('effect-granted poisonous works on attacks and retaliation even after lethal damage', () => {
  const f = fixture();
  const own = f.summon(0), enemy = f.summon(1);
  f.api.addStatus(own, 'poisonous', 'permanent', own);
  f.api.addStatus(enemy, 'poisonous', 'permanent', enemy);
  f.state.players[1].board[0]!.stats.health.base = 1;
  const result = dispatch(f.state, { type: 'attack', player: 0, attacker: own, defender: enemy }, f.catalog);
  expect(result.error).toBeUndefined();
  expect(result.state.players.map((owner) => owner.board.length)).toEqual([0, 0]);
});

test('ability damage from a minion applies keyword lifesteal and status poisonous', () => {
  const f = fixture([definition('vampire', { keywords: ['lifesteal'], abilities: [
    { trigger: { on: 'turnEnd', whose: 'friendly' }, effects: [
      { type: 'damage', target: { type: 'all', filter: { kind: 'minion', side: 'enemy' } }, amount: 2 },
    ] },
  ] })]);
  const source = f.summon(0, 'vampire');
  f.summon(1);
  f.api.addStatus(source, 'poisonous', 'permanent', source);
  f.state.players[0].hero.damage = 8;
  const result = dispatch(f.state, { type: 'endTurn', player: 0 }, f.catalog);
  expect(result.error).toBeUndefined();
  expect(result.state.players[0].hero.damage).toBe(6);
  expect(result.state.players[1].board).toEqual([]);
});

test.each(['stealth', 'poisonous', 'lifesteal', 'taunt', 'divineShield', 'windfury', 'charge', 'rush'] as const)(
  'hasProperty accepts %s in either keywords or statuses', (name) => {
    expect(hasProperty({ keywords: [name] }, name)).toBe(true);
    expect(hasProperty({ statuses: [{ status: name }] }, name)).toBe(true);
    expect(hasProperty({}, name)).toBe(false);
  });


test('a spell with only stealthed candidates is rejected, while a battlecry can be played without a target', () => {
  const effects: Ability['effects'] = [{ type: 'damage',
    target: { type: 'chosen', filter: { kind: 'minion', side: 'enemy' } }, amount: 2 }];
  const f = fixture([spell('bolt', effects), definition('cry', {
    abilities: [{ trigger: { on: 'battlecry' }, effects }],
  })]);
  const enemy = f.summon(1);
  f.api.addStatus(enemy, 'stealth', 'permanent', enemy);
  expect(f.play('bolt').error).toBe('No valid targets');
  const result = f.play('cry');
  expect(result.error).toBeUndefined();
  expect(result.state.players[1].board[0]!.damage).toBe(0);
});
