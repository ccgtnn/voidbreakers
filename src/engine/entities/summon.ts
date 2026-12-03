import type { CardCatalog, MinionState } from './types';
import type { MatchState, PlayerId } from '../state';
import type { MatchEvent } from '../events';
import { createMinion } from './create';
import { getStat } from '../stats';

/** Shared effect/death summon: validate before allocating an id, configure before publishing. */
export function summonMinion(state: MatchState, catalog: CardCatalog, events: MatchEvent[],
  player: PlayerId, cardId: string, position = state.players[player].board.length,
  configure?: (minion: MinionState) => void): MinionState | undefined {
  const owner = state.players[player];
  const card = catalog.get(cardId);
  if (!owner || card?.type !== 'minion' || owner.board.length >= getStat(owner.stats.boardSlots)) return;
  const minion = createMinion(state.nextInstanceId++, card, player, state.turn);
  configure?.(minion);
  owner.board.splice(Math.max(0, Math.min(position, owner.board.length)), 0, minion);
  events.push({ type: 'minionSummoned', player,
    target: { kind: 'minion', player, instanceId: minion.instanceId, zone: 'board' }, cardId });
  return minion;
}
