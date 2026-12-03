import { createHash } from 'node:crypto';
import { createCatalog, getHero, starterDecks } from '../../src/content/index';
import { chooseAction } from '../../src/ai/index';
import { createMatchState, dispatch } from '../../src/engine/index';
import type { MatchState } from '../../src/engine/index';

export const catalog = createCatalog();
export const seeds = [1, 7, 42];
export function controlMatch(seed: number) {
  let state = dispatch(createMatchState(), { type: 'startMatch', seed,
    decks: [starterDecks[0]!.cards, starterDecks[1]!.cards],
    heroPowers: [getHero(starterDecks[0]!.hero)!.powerCardId,
      getHero(starterDecks[1]!.hero)!.powerCardId] }, catalog).state;
  let middle: MatchState | undefined;
  let actions = 0;
  while (state.winner === null && state.turn <= 60 && actions < 2000) {
    if (!middle && state.turn >= 12 && !state.pendingChoices.length) middle = state;
    const player = state.pendingChoices[0]?.player ?? state.activePlayer;
    const result = dispatch(state, chooseAction(state, catalog, player, { seed, budget: 200 }), catalog);
    if (result.error) throw new Error(result.error);
    state = result.state;
    actions++;
  }
  if (state.winner === null || !middle) throw new Error('Control match did not finish');
  return { middle, result: { seed, winner: state.winner, turns: state.turn, actions,
    hash: createHash('sha256').update(JSON.stringify(state)).digest('hex') } };
}
