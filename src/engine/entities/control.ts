import type { EntityRef, PlayerId } from '../../effects/index';
import type { MatchState } from '../state';
import type { CardCatalog } from './types';
import type { MatchEvent } from '../events';
import { resolveEntity } from './resolve';
import { currentReference } from './reference';
import { getStat } from '../stats';
import { refreshAuras } from '../auras/index';
import { invalidateSourceAuras } from '../auras/statuses';

export function takeControl(state: MatchState, catalog: CardCatalog, events: MatchEvent[],
  player: PlayerId, target: EntityRef): void {
  const entity = resolveEntity(state, currentReference(state, target));
  if (entity?.kind !== 'minion' || entity.value.owner === player) return;
  const minion = entity.value, fromPlayer = minion.owner;
  const receiver = state.players[player];
  if (receiver.board.length >= getStat(receiver.stats.boardSlots)) {
    // Resolution-time failure destroys on the old side; no partially completed transfer.
    minion.destroyed = true;
    invalidateSourceAuras(state, minion);
    return;
  }
  state.players[fromPlayer].board.splice(state.players[fromPlayer].board.indexOf(minion), 1);
  // Inactive owners may retain last turn's counter. Repeated control this turn must not reset it.
  if (fromPlayer !== state.activePlayer && minion.summonedOnTurn !== state.turn) minion.attacksThisTurn = 0;
  minion.summonedOnTurn = state.turn;
  minion.owner = player;
  receiver.board.push(minion);
  events.push({ type: 'minionControlChanged', fromPlayer, player,
    target: { kind: 'minion', player, instanceId: minion.instanceId, zone: 'board' } });
  refreshAuras(state, catalog, events);
}
