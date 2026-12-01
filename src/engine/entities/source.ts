import type { CardType, EntityRef } from '../../effects/index';
import type { MatchState } from '../state';
import type { CardCatalog } from './types';

/** Attribution can refer to a removed entity, including a spell already moved out of hand. */
export function sourceType(state: MatchState, catalog: CardCatalog, source: EntityRef): CardType {
  const owner = state.players[source.player];
  const entity = [owner.weapon, ...owner.board, ...owner.hand, ...owner.deck, ...owner.graveyard]
    .find((entry) => entry && source.instanceId !== undefined && entry.instanceId === source.instanceId);
  return catalog.get(entity?.cardId ?? '')?.type
    ?? (source.kind === 'minion' ? 'minion' : source.kind === 'weapon' ? 'weapon' : 'spell');
}
