import { createEffectApi, createMatchState, type Action, type MatchState, type PlayerId } from '../../../engine/index';
import { createRng } from '../../../shared/index';
import type { ProjectileAppearance } from '../../game/projectileAppearance';
import { catalog } from '../../game/catalog';

export type ScenePosition = { state: MatchState; actions: Action[] };
export type EffectScene = { id: string; title: string; projectileAppearance?: ProjectileAppearance; create: () => ScenePosition };
export function setup() {
  const state = createMatchState();
  state.turn = 3;
  state.rng = createRng(42);
  for (const player of state.players) player.manaCrystals = 10;
  const api = createEffectApi(state, catalog, []);
  function summon(player: PlayerId, id = 'neutral-18') {
    api.summon(player, id);
    return { kind: 'minion' as const, player, instanceId: state.players[player].board.at(-1)!.instanceId };
  }
  function spell(id: string, target?: Extract<Action, { type: 'playCard' }>['target']): Action {
    api.createCard(0, id, 'hand');
    return { type: 'playCard', player: 0, instanceId: state.players[0].hand.at(-1)!.instanceId,
      ...(target ? { target } : {}) };
  }
  return { state, api, summon, spell };
}
