import type { CardDef } from '../../effects/index';
import type { MatchEvent, MatchState, PlayerId } from '../../engine/index';
import type { AnimationItem } from './animationQueue';
import { catalog } from './catalog';

export interface SecretToken { instanceId: number; card?: CardDef | undefined }

/** Only the active packet's shown snapshot and reached events may introduce a token. */
export function secretTokens(before: MatchState, player: PlayerId, viewer: PlayerId,
  completed: readonly AnimationItem[], current: readonly AnimationItem[],
  events: readonly MatchEvent[], concealed = false): SecretToken[] {
  const own = player === viewer && !concealed;
  const result: SecretToken[] = (before.players[player].secrets ?? []).map(card => ({
    instanceId: card.instanceId, ...(own ? { card: catalog.get(card.cardId) } : {}),
  }));
  for (const item of [...completed, ...current]) {
    const event = item.event;
    if (!('player' in event) || event.player !== player) continue;
    if (item.kind === 'secretSet' && event.type === 'secretSet' && !result.some(c => c.instanceId === event.instanceId)) {
      const played = own && events.find(e => e.type === 'cardPlayed' && e.player === player && e.card.instanceId === event.instanceId);
      result.push({ instanceId: event.instanceId,
        ...(played && played.type === 'cardPlayed' ? { card: catalog.get(played.card.cardId) } : {}) });
    }
    if (event.type === 'secretRevealed') {
      const index = result.findIndex(c => c.instanceId === event.card.instanceId);
      if (index >= 0) result.splice(index, 1);
    }
  }
  return result;
}
