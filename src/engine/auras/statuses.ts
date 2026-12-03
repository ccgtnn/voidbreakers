import type { MatchState } from '../state';
import type { MinionState, WeaponState } from '../entities/types';
import { isActiveAuraSource } from './sources';

/** Invalidate only this source's status projection; leave deaths and other auras deferred. */
export function invalidateSourceStatusAuras(state: MatchState, source: MinionState | WeaponState): void {
  if (isActiveAuraSource(source)) return;
  // IDs share refreshAuras' source/index format; the delimiter avoids matching IDs like 1 and 10.
  const prefix = `aura-${source.instanceId}-`;
  for (const owner of state.players) for (const entity of [owner.hero, ...owner.board]) {
    if (entity.auraStatuses) {
      entity.auraStatuses = entity.auraStatuses.filter(entry => !entry.id.startsWith(prefix));
    }
  }
}
