import { expect, test } from 'vitest';
import { createCatalog } from '../../src/content/index';
import { createCardInstance, createEffectApi, createMatchState, dispatch, getMinionHealth,
  getStat, legalActions, type MatchState, type PlayerId } from '../../src/engine/index';

const catalog = createCatalog();
function play(state: MatchState, player: PlayerId, cardId: string) {
  state.activePlayer = player;
  const card = createCardInstance(state.nextInstanceId++, cardId);
  state.players[player].hand.push(card);
  const result = dispatch(state, { type: 'playCard', player, instanceId: card.instanceId }, catalog);
  expect(result.error).toBeUndefined();
  return result;
}

test.each([0, 1] as const)('hunter secrets, player %i: public set/reveal and friendly carbine only', player => {
  const enemy = (1 - player) as PlayerId;
  let state = createMatchState(); state.turn = 3;
  for (const p of state.players) { p.manaCrystals = 10; p.stats.drawsPerTurn.base = 0; }
  const api = createEffectApi(state, catalog, []);
  api.summon(enemy, 'hunter-14'); api.summon(enemy, 'hunter-16'); api.summon(player, 'hunter-14');
  const attacker = state.players[enemy].board[0]!; attacker.summonedOnTurn = 1;
  for (const side of [player, enemy]) state = play(state, side, 'hunter-08').state;
  state = play(state, enemy, 'hunter-05').state;
  const set = play(state, player, 'hunter-05'); state = set.state;
  expect(state.players[player].secrets).toHaveLength(1);
  expect(state.players[player].manaSpent).toBe(5);
  expect(set.events.find(e => e.type === 'secretSet')).toEqual({ type: 'secretSet', player,
    instanceId: state.players[player].secrets![0]!.instanceId });
  expect(set.events.some(e => e.type === 'secretRevealed')).toBe(false);
  const duplicate = createCardInstance(state.nextInstanceId++, 'hunter-05');
  state.players[player].hand.push(duplicate);
  expect(legalActions(state, catalog, player).some(a => a.type === 'playCard' && a.instanceId === duplicate.instanceId)).toBe(false);
  state = dispatch(state, { type: 'endTurn', player }, catalog).state;
  const before = structuredClone(state);
  const result = dispatch(state, { type: 'attack', player: enemy,
    attacker: { kind: 'minion', player: enemy, instanceId: attacker.instanceId },
    defender: { kind: 'hero', player } }, catalog);
  expect(result.error).toBeUndefined(); expect(state).toEqual(before);
  expect(result.state.players[player].secrets).toEqual([]);
  expect(result.state.players[enemy].secrets).toHaveLength(1);
  expect(result.state.players[enemy].hero.damage).toBe(2);
  expect(result.state.players[enemy].board).toHaveLength(1);
  expect(getMinionHealth(result.state.players[enemy].board[0]!)).toBe(6);
  expect(result.state.players[player].board[0]!.damage).toBe(0);
  expect(getStat(result.state.players[player].weapon!.stats.durability)).toBe(3);
  expect(getStat(result.state.players[enemy].weapon!.stats.durability)).toBe(2);
  const reveal = result.events.find(e => e.type === 'secretRevealed')!;
  expect(reveal.card.cardId).toBe('hunter-05');
  expect(result.events.indexOf(reveal)).toBeLessThan(result.events.findIndex(e => e.type === 'heroDamaged'));
  expect(result.state.players[player].counters.spellsCastThisMatch).toBe(1);
});
