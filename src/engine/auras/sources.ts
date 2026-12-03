import type { MinionState, WeaponState } from '../entities/types';
import { getMinionHealth } from '../entities/create';
import { hasProperty } from '../entities/properties';
import { getStat } from '../stats';

/** Shared by full aura rebuilds and immediate status-aura invalidation. */
export function isActiveAuraSource(source: MinionState | WeaponState): boolean {
  return !source.destroyed && ('damage' in source
    ? getMinionHealth(source) > 0 && !hasProperty(source, 'silenced')
    : getStat(source.stats.durability) > 0);
}
