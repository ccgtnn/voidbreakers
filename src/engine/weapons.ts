import type { CardDef } from '../effects/index';
import type { MatchState, PlayerId } from './state';
import type { CardInstance } from './entities/types';
import type { MatchEvent } from './events';
import { destroyWeapon } from './deaths';
import { createStat } from './stats';

/** Shared replacement path for hand cards and effect-created weapons. */
export function equipWeapon(state: MatchState, player: PlayerId, definition: CardDef,
  card: CardInstance, events: MatchEvent[]): void {
  destroyWeapon(state, player, events);
  state.players[player].weapon = { ...card, stats: { attack: createStat(definition.attack ?? 0),
    durability: createStat(definition.durability ?? 0), ...card.stats } };
  events.push({ type: 'weaponEquipped', player, instanceId: card.instanceId, cardId: card.cardId });
}
