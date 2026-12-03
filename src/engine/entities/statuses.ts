import type { EntityRef, Keyword } from '../../effects/index';
import type { MatchEvent, StatusProperty } from '../events';
import type { AuraKeyword, GrantedKeyword, StoredStatus } from './types';
import { hasProperty } from './properties';

type Character = { statuses: StoredStatus[]; keywords?: Keyword[]; grantedKeywords?: GrantedKeyword[]; auraKeywords?: AuraKeyword[] };
type LossReason = Extract<MatchEvent, { type: 'statusLost' }>['reason'];

export function statusProperties(entity: Character): Set<StatusProperty> {
  return new Set<StatusProperty>([
    ...(entity.grantedKeywords ?? []).map(entry => entry.keyword).filter(name => name !== 'spellDamage'),
    ...(entity.auraKeywords ?? []).filter(entry => !entry.consumed).map(entry => entry.keyword).filter(name => name !== 'spellDamage'),
    ...entity.statuses.map(entry => entry.status),
    ...(entity.keywords ?? []).filter((keyword): keyword is Extract<Keyword, StatusProperty> =>
      typeof keyword === 'string' && keyword !== 'spellDamage'),
  ]);
}

export function reportStatusLosses(entity: Character, before: Iterable<StatusProperty>, target: EntityRef,
  reason: LossReason, events: MatchEvent[]): void {
  for (const status of before) if (!hasProperty(entity, status)) {
    events.push({ type: 'statusLost', target: structuredClone(target), status, reason });
  }
}

/** Remove every representation of a property, including intrinsic card keywords. */
export function removeProperty(entity: Character, target: EntityRef, status: StatusProperty,
  reason: LossReason, events: MatchEvent[]): void {
  const present = hasProperty(entity, status);
  entity.statuses = entity.statuses.filter(entry => entry.status !== status);
  if (entity.grantedKeywords) entity.grantedKeywords = entity.grantedKeywords.filter(entry => entry.keyword !== status);
  if (entity.auraKeywords) for (const entry of entity.auraKeywords) {
    if (entry.keyword === status) entry.consumed = true;
  }
  if (entity.keywords) entity.keywords = entity.keywords.filter(keyword => keyword !== status);
  if (present) reportStatusLosses(entity, [status], target, reason, events);
}

export function silenceStatuses(entity: Character, target: EntityRef, events: MatchEvent[]): void {
  const before = statusProperties(entity);
  entity.statuses = entity.statuses.filter(entry => entry.status === 'silenced');
  if (entity.keywords) entity.keywords = [];
  if (entity.grantedKeywords) entity.grantedKeywords = [];
  if (entity.auraKeywords) entity.auraKeywords = [];
  reportStatusLosses(entity, before, target, 'silenced', events);
}
