import { expect, test } from 'vitest';
import { createEffectApi, dispatch, getStat, hasProperty, legalActions } from '../../src/engine/index';
import { act, cards, fixture, hero, pool, put, summon } from './shaman-fixture';

test('transform replaces a buffed shielded opponent in place without deaths or summons', () => {
  const state = fixture();
  const left = summon(state, 'a', 1);
  const target = summon(state, 'haunted', 1);
  const right = summon(state, 'b', 1);
  const old = state.players[1].board[1]!;
  const api = createEffectApi(state, cards, []);
  api.addModifier(target, 'attack', 'add', 5, 'permanent', hero());
  api.addStatus(target, 'frozen', 'permanent', hero());
  api.addKeyword(target, 'rush', 'permanent', hero());
  api.addTrigger(target, { trigger: { on: 'deathrattle' }, effects: [{ type: 'gainArmor', amount: 7 }] },
    false, target);
  old.damage = 1;
  expect(hasProperty(old, 'divineShield')).toBe(true);

  const action = { ...put(state, 'slime-transform'), target };
  const id = state.nextInstanceId;
  const result = act(state, action);
  const owner = result.state.players[1];
  const slime = owner.board[1]!;
  expect(owner.board.map(unit => unit.instanceId)).toEqual([left.instanceId, id, right.instanceId]);
  expect(result.state.nextInstanceId).toBe(id + 1);
  expect(slime).toMatchObject({ cardId: 'slime', owner: 1, damage: 0, statuses: [], triggers: [] });
  expect(getStat(slime.stats.attack)).toBe(0);
  expect(getStat(slime.stats.health)).toBe(1);
  expect(hasProperty(slime, 'taunt')).toBe(true);
  expect(hasProperty(slime, 'divineShield')).toBe(false);
  expect(hasProperty(slime, 'rush')).toBe(false);
  expect(owner.hero.armor).toBe(0);
  expect(owner.graveyard).toEqual([]);
  expect(result.events.map(event => event.type)).toEqual(['cardPlayed', 'minionTransformed', 'spellResolved']);
  expect(result.events[1]).toEqual({ type: 'minionTransformed', fromInstanceId: old.instanceId,
    fromCardId: 'haunted', toCardId: 'slime', target: { ...target, instanceId: id } });
});

test.each([
  { previousTurn: true, attacks: 0, able: true },
  { previousTurn: true, attacks: 1, able: false },
  { previousTurn: false, attacks: 0, able: false },
])('transform preserves attack readiness (%j)', ({ previousTurn, attacks, able }) => {
  const state = fixture();
  const target = summon(state, 'haunted');
  const old = state.players[0].board[0]!;
  if (previousTurn) old.summonedOnTurn--;
  old.attacksThisTurn = attacks;
  const result = act(state, { ...put(state, 'minion-transform'), target });
  const transformed = result.state.players[0].board[0]!;
  expect(transformed.summonedOnTurn).toBe(old.summonedOnTurn);
  expect(transformed.attacksThisTurn).toBe(attacks);
  const attack = { type: 'attack' as const, player: 0 as const,
    attacker: { ...target, instanceId: transformed.instanceId }, defender: hero(1) };
  expect(legalActions(result.state, cards, 0).some(action => JSON.stringify(action) === JSON.stringify(attack))).toBe(able);
  expect(!dispatch(result.state, attack, cards).error).toBe(able);
});

test('distinct selects the missing card by board ownership then falls back to the pool', () => {
  const state = fixture();
  for (const id of pool.slice(0, 3)) summon(state, id);
  summon(state, 'd', 1);
  const filled = act(state, put(state, 'summon-pool')).state;
  expect(filled.players[0].board.map(minion => minion.cardId)).toEqual(pool);
  const fallback = act(filled, put(filled, 'summon-pool')).state;
  expect(fallback.players[0].board).toHaveLength(5);
  expect(pool).toContain(fallback.players[0].board[4]!.cardId);
});

test('pool updates distinct choices between summons and uses replayable seeded randomness', () => {
  const run = (seed: number) => {
    const state = fixture(10, seed);
    for (const id of pool.slice(0, 2)) summon(state, id);
    return act(state, put(state, 'summon-twice'));
  };
  const first = run(1);
  expect(first).toEqual(run(1));
  const summoned = first.state.players[0].board.slice(2).map(unit => unit.cardId);
  expect(summoned.sort()).toEqual(['c', 'd']);
  expect(first.state.rng).not.toEqual(fixture().rng);
});

test('adjacent aura tracks insertion, deaths and replacement of its source', () => {
  const state = fixture();
  summon(state, 'a');
  const fallen = summon(state, 'b');
  summon(state, 'c');
  summon(state, 'd', 1);
  const banner = put(state, 'banner');
  const played = act(state, { ...banner, position: 2 }).state;
  const attacks = (boardState: typeof state) => boardState.players[0].board.map(unit => getStat(unit.stats.attack));
  expect(attacks(played)).toEqual([3, 5, 3, 5]);
  expect(getStat(played.players[1].board[0]!.stats.attack)).toBe(3);

  const afterDeath = act(played, { ...put(played, 'kill'), target: fallen }).state;
  expect(attacks(afterDeath)).toEqual([5, 3, 5]);
  const source = { ...fallen, instanceId: banner.instanceId };
  const afterTransform = act(afterDeath, { ...put(afterDeath, 'minion-transform'), target: source }).state;
  expect(attacks(afterTransform)).toEqual([3, 3, 3]);
});

test('ordinary battlecry filters target only the minions beside the source', () => {
  const state = fixture();
  for (const id of pool.slice(0, 3)) summon(state, id);
  const played = act(state, { ...put(state, 'adjacent-buff'), position: 1 }).state;
  expect(played.players[0].board.map(unit => getStat(unit.stats.health))).toEqual([6, 5, 6, 5]);
});
