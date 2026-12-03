import type { EntityRef } from '../../effects/index';
import type { MatchState } from '../state';
import type { MatchEvent } from '../events';

export function thawCharacters(state: MatchState, events: MatchEvent[]): void {
  const player = state.activePlayer;
  const owner = state.players[player];
  for (const entity of [owner.hero, ...owner.board]) {
    const wasFrozen = entity.statuses.some((entry) => entry.status === 'frozen');
    entity.statuses = entity.statuses.filter((entry) => entry.status !== 'frozen' || entry.appliedOnTurn >= state.turn);
    if (wasFrozen && !entity.statuses.some((entry) => entry.status === 'frozen')) {
      const target: EntityRef = 'instanceId' in entity
        ? { kind: 'minion', player, instanceId: entity.instanceId } : { kind: 'hero', player };
      events.push({ type: 'statusLost', target: structuredClone(target), status: 'frozen', reason: 'expired' });
      events.push({ type: 'unfrozen', target });
    }
  }
}
