import type { EntityRef } from '../../../src/effects/index';
import { createEffectApi, createMatchState, dispatch } from '../../../src/engine/index';
import type { AttackAction, MatchState } from '../../../src/engine/index';
import { kernelCatalog as catalog } from '../kernel-fixture';
export { catalog };
export const hero = (player: 0 | 1): EntityRef => ({ kind: 'hero', player });
export function fixture() {
  const state = createMatchState();
  state.turn = 3;
  for (const owner of state.players) owner.stats.drawsPerTurn.base = 0;
  const api = createEffectApi(state, catalog, []);
  const summon = (player: 0 | 1): EntityRef => {
    api.summon(player, 'unit');
    const minion = state.players[player].board.at(-1)!;
    minion.summonedOnTurn = 1;
    return { kind: 'minion', player, instanceId: minion.instanceId };
  };
  const attacker = summon(0), defender = summon(1);
  const fight = (extra: Partial<AttackAction> = {}, current = state) => dispatch(current,
    { type: 'attack', player: 0, attacker, defender, ...extra }, catalog);
  return { state, api, summon, attacker, defender, fight,
    own: state.players[0].board[0]!, enemy: state.players[1].board[0]! };
}
export const end = (state: MatchState) => dispatch(state, { type: 'endTurn', player: state.activePlayer }, catalog);
