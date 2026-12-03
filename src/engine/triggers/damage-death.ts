import type { EntityRef } from '../../effects/index';
import { getMinionHealth } from '../entities/create';
import type { MatchEvent } from '../events';
import type { MatchState } from '../state';
import { getStat } from '../stats';

function pendingDeaths(state: MatchState): Set<number> {
  const pending = new Set<number>();
  for (const { board, weapon } of state.players) {
    for (const minion of board) {
      if (minion.destroyed || getMinionHealth(minion) <= 0) pending.add(minion.instanceId);
    }
    if (weapon && (weapon.destroyed || getStat(weapon.stats.durability) <= 0)) pending.add(weapon.instanceId);
  }
  return pending;
}

/** Track the hit and its reactions without changing event order or persisting provenance. */
export function trackDamageDeath(state: MatchState, events: MatchEvent[]) {
  let pending = pendingDeaths(state);
  const relatedDeaths = new Set<number>();
  const relatedEvents = new Set<MatchEvent>();
  const relatedToHit = (event: MatchEvent): boolean => relatedEvents.has(event)
    || ((event.type === 'minionDied' || event.type === 'weaponDestroyed') && relatedDeaths.has(event.instanceId));

  return {
    record(start: number, related: boolean) {
      if (related) {
        for (let index = start; index < events.length; index++) relatedEvents.add(events[index]!);
      }
      const next = pendingDeaths(state);
      for (const id of next) {
        if (pending.has(id)) continue;
        if (related) relatedDeaths.add(id);
        else relatedDeaths.delete(id);
      }
      pending = next;
    },
    relatedToHit,
    killed(target: EntityRef, start: number): boolean {
      return events.slice(start).some(event => event.type === 'minionDied' && event.player === target.player
        && event.instanceId === target.instanceId && relatedToHit(event));
    },
  };
}
