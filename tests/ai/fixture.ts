import { createCatalog, getHero, starterDecks } from '../../src/content/index';
import { createCardInstance, createMatchState, createMinion, createStat, dispatch } from '../../src/engine/index';
import type { Action, MatchState, PlayerId } from '../../src/engine/index';

export const catalog = createCatalog();
export function apply(state: MatchState, action: Action): MatchState {
  const result = dispatch(state, action, catalog);
  if (result.error) throw new Error(result.error);
  return result.state;
}
export function opening(): MatchState {
  return apply(createMatchState(), { type: 'startMatch', seed: 1,
    decks: [starterDecks[0]!.cards, starterDecks[1]!.cards],
    heroPowers: [getHero(starterDecks[0]!.hero)!.powerCardId, getHero(starterDecks[1]!.hero)!.powerCardId] });
}
export function ready(): MatchState {
  let state = opening();
  for (const player of [0, 1] as const) state = apply(state, { type: 'mulligan', player, replace: [] });
  state.activePlayer = 0;
  for (const owner of state.players) {
    owner.hand = [];
    owner.board = [];
    owner.manaCrystals = 0;
    owner.manaSpent = 0;
  }
  return state;
}
export function unit(state: MatchState, player: PlayerId, attack: number, health: number, taunt = false) {
  const def = [...catalog.values()].find((card) => card.type === 'minion'
    && (taunt ? card.keywords?.includes('taunt') : !card.keywords?.length) && !card.abilities?.length)!;
  const minion = createMinion(state.nextInstanceId++, def, player, state.turn - 1);
  minion.stats.attack = createStat(attack);
  minion.stats.health = createStat(health);
  state.players[player].board.push(minion);
  return minion;
}
export function hand(state: MatchState, player: PlayerId, costs: number[]) {
  state.players[player].hand = costs.map((cost) => {
    const def = [...catalog.values()].find((card) => card.type === 'minion' && card.cost === cost
      && !card.auras?.length)!;
    return createCardInstance(state.nextInstanceId++, def.id);
  });
}
