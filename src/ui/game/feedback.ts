import type { MatchEvent } from '../../engine/index';
import type { EntityRef } from '../../effects/index';
import { sameRef } from './interaction';

export function characterNumbers(events: readonly MatchEvent[], ref: EntityRef) {
  return events.flatMap((event, index) => {
    const target = event.type === 'heroDamaged' ? { kind: 'hero' as const, player: event.player }
      : event.type === 'minionDamaged' || event.type === 'healed' ? event.target : undefined;
    if (!target || !sameRef(target, ref) || !('amount' in event) || event.amount <= 0) return [];
    const healing = event.type === 'healed';
    return [{ index, healing, text: `${healing ? '+' : '−'}${event.amount}` }];
  });
}

export function deathSnapshots<T extends { instanceId: number }>(previous: readonly T[],
  current: readonly T[], events: readonly MatchEvent[]) {
  return previous.flatMap((entry, index) => events.some(event => event.type === 'minionDied'
    && event.instanceId === entry.instanceId) && !current.some(m => m.instanceId === entry.instanceId)
    ? [{ entry, index }] : []);
}
