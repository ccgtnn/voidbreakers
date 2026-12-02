import { expect } from 'vitest';
import type { CardDef, EntityRef } from '../../../src/effects/index';
import { createCardInstance, createEffectApi, createMatchState, dispatch } from '../../../src/engine/index';
import type { Action, MatchState } from '../../../src/engine/index';
import { definition } from '../catalog';

export { definition };
export function fixture(cards: CardDef[] = []) {
  const catalog = new Map([definition('unit', { cost: 0 }), ...cards].map((card) => [card.id, card]));
  let state = createMatchState();
  state.turn = 3;
  for (const owner of state.players) { owner.manaCrystals = 10; owner.stats.drawsPerTurn.base = 0; }
  const api = createEffectApi(state, catalog, []);
  const put = (id: string, player: 0 | 1 = 0, zone: 'hand' | 'deck' = 'hand') => {
    const card = createCardInstance(state.nextInstanceId++, id);
    state.players[player][zone].push(card);
    return card.instanceId;
  };
  const summon = (id = 'unit', player: 0 | 1 = 0): EntityRef => {
    api.summon(player, id);
    const minion = state.players[player].board.at(-1)!;
    minion.summonedOnTurn = 0;
    return { kind: 'minion', player, instanceId: minion.instanceId, zone: 'board' };
  };
  const run = (action: Action) => {
    const result = dispatch(state, action, catalog);
    expect(result.error).toBeUndefined();
    state = result.state;
    return result;
  };
  return { get state(): MatchState { return state; }, catalog, api, put, summon, run,
    play: (id: string, target?: EntityRef) => run({ type: 'playCard', player: state.activePlayer,
      instanceId: put(id, state.activePlayer), ...(target ? { target } : {}) }),
    end: () => run({ type: 'endTurn', player: state.activePlayer }),
  };
}
