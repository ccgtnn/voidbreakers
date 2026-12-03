import type { MatchState } from '../state';

/** Invalidate only this source's status projection; leave deaths and other auras deferred. */
export function removeSourceStatusAuras(state: MatchState, instanceId: number): void {
  // IDs share refreshAuras' source/index format; the delimiter avoids matching IDs like 1 and 10.
  const prefix = `aura-${instanceId}-`;
  for (const owner of state.players) for (const entity of [owner.hero, ...owner.board]) {
    if (entity.auraStatuses) {
      entity.auraStatuses = entity.auraStatuses.filter(entry => !entry.id.startsWith(prefix));
    }
  }
}
