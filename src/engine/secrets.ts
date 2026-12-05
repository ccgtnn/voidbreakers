import type { CardDef, PlayerId } from '../effects/index';
import type { CardCatalog, CardInstance } from './entities/types';
import type { MatchState } from './state';
import type { MatchEvent } from './events';
import type { TriggerSource } from './triggers/sources';
import { readEntityStat } from './entities/resolve';

export function secretPlayError(state: MatchState, player: PlayerId, card: CardDef, catalog: CardCatalog) {
  if (card.type !== 'spell') return 'A secret must be a spell';
  const owner = state.players[player], secrets = owner.secrets ?? [];
  if (secrets.some(entry => entry.cardId === card.id)) return 'That secret is already active';
  const limit = readEntityStat({ kind: 'player', value: owner, ref: { kind: 'player', player } }, 'maxSecrets', catalog);
  if (secrets.length >= limit) return 'Secret zone is full';
}

export function setSecret(state: MatchState, player: PlayerId, card: CardInstance, events: MatchEvent[]) {
  (state.players[player].secrets ??= []).push(card);
  events.push({ type: 'secretSet', player, instanceId: card.instanceId });
}

/** Play order comes from the zone, not from when a hand instance was created. */
export function secretSources(state: MatchState, catalog: CardCatalog, events: MatchEvent[]): TriggerSource[] {
  const player = state.activePlayer === 0 ? 1 : 0;
  const owner = state.players[player];
  return (owner.secrets ?? []).flatMap((card, order) => {
    const ability = catalog.get(card.cardId)?.secret;
    if (!ability || card.destroyed) return [];
    return [{ ability, source: { kind: 'card' as const, player, instanceId: card.instanceId, zone: 'secret' as const },
      sourceType: 'spell' as const, order, remove: () => {},
      silenced: () => !(owner.secrets ?? []).includes(card),
      reveal: () => {
        owner.secrets!.splice(owner.secrets!.indexOf(card), 1);
        owner.graveyard.push(card);
        events.push({ type: 'secretRevealed', player, card: structuredClone(card) });
      } }];
  });
}
