import type { MatchState } from '../state';
import type { MinionState, WeaponState } from '../entities/types';
import { isActiveAuraSource } from './sources';

/** Invalidate status/conversion/multiplier projections; leave deaths and other numeric auras deferred. */
export function invalidateSourceAuras(state: MatchState, source: MinionState | WeaponState): void {
  if (isActiveAuraSource(source)) return;
  // IDs share refreshAuras' source/index format; the delimiter avoids matching IDs like 1 and 10.
  const prefix = `aura-${source.instanceId}-`;
  for (const owner of state.players) {
    for (const name of ['healingToDamage', 'spellAndHeroPowerMultiplier'] as const) {
      const stat = owner.stats[name];
      if (stat) stat.modifiers = stat.modifiers.filter(entry => !entry.aura || !entry.id.startsWith(prefix));
    }
  }
  for (const owner of state.players) for (const entity of [owner.hero, ...owner.board]) {
    if (entity.auraStatuses) {
      entity.auraStatuses = entity.auraStatuses.filter(entry => !entry.id.startsWith(prefix));
    }
  }
}
