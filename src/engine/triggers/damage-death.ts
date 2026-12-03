import type { EntityRef } from '../../effects/index';
import { getMinionHealth } from '../entities/create';
import type { MinionState } from '../entities/types';
import type { MatchEvent } from '../events';
import type { MatchState } from '../state';
import { getStat } from '../stats';
import type { Modifier } from '../stats';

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

/** Test whether retaining the lost modifiers from these sources would prevent death. */
function survivedWithModifiers(minion: MinionState, before: Modifier[], sources: Set<number>): boolean {
  if (!sources.size) return false;
  const health = minion.stats.health;
  const remaining = new Set(health.modifiers.map(modifier => modifier.id));
  const lost = before.filter(({ id, source }) => source.instanceId !== undefined
    && sources.has(source.instanceId) && !remaining.has(id));
  if (!lost.length) return false;
  const restored = new Set(lost.map(modifier => modifier.id));
  // Refresh only removes ordinary modifiers. It rebuilds auras in source order.
  const ordinary = before.filter(modifier => !modifier.aura && (remaining.has(modifier.id) || restored.has(modifier.id)));
  const auras = [...health.modifiers.filter(modifier => modifier.aura), ...lost.filter(modifier => modifier.aura)]
    .sort((a, b) => (a.source.instanceId ?? 0) - (b.source.instanceId ?? 0));
  return getStat({ base: health.base, modifiers: [...ordinary, ...auras] }) > minion.damage;
}

/** Track the hit and its reactions without changing event order or persisting provenance. */
export function trackDamageDeath(state: MatchState, events: MatchEvent[]) {
  let pending = pendingDeaths(state);
  const relatedDeaths = new Set<number>();
  const relatedEvents = new Set<MatchEvent>();
  const relatedToHit = (event: MatchEvent): boolean => relatedEvents.has(event)
    || ((event.type === 'minionDied' || event.type === 'weaponDestroyed') && relatedDeaths.has(event.instanceId));

  function record(start: number, related: boolean, deathRelated = (_id: number) => related): void {
    if (related) {
      for (let index = start; index < events.length; index++) relatedEvents.add(events[index]!);
    }
    const next = pendingDeaths(state);
    for (const id of next) {
      if (pending.has(id)) continue;
      if (deathRelated(id)) relatedDeaths.add(id);
      else relatedDeaths.delete(id);
    }
    pending = next;
  }

  return {
    record,
    refresh(update: () => void, related: boolean) {
      const start = events.length;
      const relatedSources = new Set([...pending].filter(id => relatedDeaths.has(id)));
      const unrelatedSources = related ? new Set([...pending].filter(id => !relatedDeaths.has(id))) : new Set<number>();
      const snapshot = new Map<number, { minion: MinionState; modifiers: Modifier[] }>();
      if (relatedSources.size || unrelatedSources.size) {
        for (const { board } of state.players) {
          for (const minion of board) {
            if (!pending.has(minion.instanceId)) {
              snapshot.set(minion.instanceId, { minion, modifiers: minion.stats.health.modifiers });
            }
          }
        }
      }
      update();
      record(start, related, id => {
        const entry = snapshot.get(id);
        if (!entry) return related;
        const { minion, modifiers } = entry;
        return survivedWithModifiers(minion, modifiers, relatedSources)
          || (related && !survivedWithModifiers(minion, modifiers, unrelatedSources));
      });
    },
    relatedToHit,
    killed(target: EntityRef, start: number): boolean {
      return events.slice(start).some(event => event.type === 'minionDied' && event.player === target.player
        && event.instanceId === target.instanceId && relatedToHit(event));
    },
  };
}
