import { createCardInstance, createEffectApi, createMatchState, dispatch, type Action, type MatchState, type PlayerId } from '../../src/engine/index';
import { createRng } from '../../src/shared/index';
import { catalog } from '../../src/ui/game/catalog';
import { heroes } from '../../src/ui/game/store';
import { expect } from 'vitest';
export function ready() {
  const state = createMatchState();
  state.turn = 3; state.activePlayer = 0; state.rng = createRng(42);
  for (const [i, p] of state.players.entries()) {
    p.manaCrystals = 10; p.stats.drawsPerTurn.base = 0;
    p.heroPower = { cardId: heroes[i]!.powerCardId, usedThisTurn: false };
  }
  return state;
}
export function summon(state: MatchState, player: PlayerId, id = 'neutral-09') {
  createEffectApi(state, catalog, []).summon(player, id);
  const minion = state.players[player].board.at(-1)!;
  minion.summonedOnTurn = 1;
  return { kind: 'minion' as const, player, instanceId: minion.instanceId };
}
export function run(state: MatchState, action: Action) {
  const result = dispatch(state, action, catalog);
  expect(result.error).toBeUndefined();
  return result;
}
export function play(state: MatchState, id: string, extra: Partial<Extract<Action, { type: 'playCard' }>> = {}) {
  const card = createCardInstance(state.nextInstanceId++, id);
  state.players[state.activePlayer].hand.push(card);
  return run(state, { type: 'playCard', player: state.activePlayer, instanceId: card.instanceId, ...extra });
}
