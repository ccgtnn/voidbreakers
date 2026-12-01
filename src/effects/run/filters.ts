import type { EffectContext } from '../api';
import type { EntityRef, Filter } from '../types/entities';

/** Stable identity across zones; a missing instanceId denotes a singleton. */
export function sameEntity(a: EntityRef, b: EntityRef): boolean {
  return a.kind === b.kind && a.player === b.player && a.instanceId === b.instanceId;
}

/** Resolve NOT here so every consumer shares recursive exclusion semantics. */
export function queryEntities(filter: Filter, context: EffectContext): EntityRef[] {
  if (!filter.not) return context.api.query(filter, context);
  const { not, ...positive } = filter;
  const candidates = context.api.query(positive, context);
  const excluded = queryEntities(not, context);
  return candidates.filter((candidate) => !excluded.some((entity) => sameEntity(entity, candidate)));
}
