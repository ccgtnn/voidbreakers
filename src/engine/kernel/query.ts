import { hasProperty } from '../entities/properties';
import type { EffectContext, EntityRef, Filter, PlayerId } from '../../effects/index';
import type { MatchState } from '../state';
import type { CardCatalog } from '../entities/types';
import { readEntityStat, resolveEntity, sameEntity } from '../entities/resolve';
import type { ResolvedEntity } from '../entities/resolve';

export function references(state: MatchState): EntityRef[] {
  return ([0, 1] as const).flatMap((player): EntityRef[] => {
    const owner = state.players[player];
    return [
      { kind: 'hero', player }, { kind: 'player', player },
      ...owner.board.map(({ instanceId }): EntityRef => ({ kind: 'minion', player, instanceId, zone: 'board' })),
      ...(owner.weapon ? [{ kind: 'weapon' as const, player, instanceId: owner.weapon.instanceId, zone: 'board' as const }] : []),
      ...(['hand', 'deck', 'graveyard'] as const).flatMap((zone) => owner[zone]
        .map(({ instanceId }): EntityRef => ({ kind: 'card', player, instanceId, zone }))),
    ];
  });
}

function adjacent(state: MatchState, ref: EntityRef, center: EntityRef): boolean {
  if (center.kind !== 'minion' || ref.kind !== 'minion' || center.player !== ref.player
      || center.zone && center.zone !== 'board') return false;
  const board = state.players[center.player].board;
  const index = board.findIndex((entity) => entity.instanceId === center.instanceId);
  const targetIndex = board.findIndex((entity) => entity.instanceId === ref.instanceId);
  return index >= 0 && Math.abs(targetIndex - index) === 1;
}

function matches(entity: ResolvedEntity, filter: Filter, player: PlayerId,
  source: EntityRef, state: MatchState, catalog: CardCatalog): boolean {
  const { ref, kind, value } = entity;
  if (filter.side && filter.side !== 'any' && (ref.player === player) !== (filter.side === 'friendly')) return false;
  if (filter.kind && (filter.kind === 'character'
    ? kind !== 'minion' && kind !== 'hero' : kind !== filter.kind)) return false;
  if ((ref.zone ?? 'board') !== (filter.zone ?? 'board')) return false;
  if (filter.excludeSource && sameEntity(ref, source)) return false;
  if (filter.adjacentTo && !adjacent(state, ref, filter.adjacentTo)) return false;
  const card = 'cardId' in value ? catalog.get(value.cardId) : undefined;
  if (filter.cardType && card?.type !== filter.cardType) return false;
  if (filter.class && card?.class !== filter.class) return false;
  const keywords = kind === 'minion' ? value.keywords : card?.keywords ?? [];
  if (filter.keyword && !hasProperty({ keywords, ...('statuses' in value ? { statuses: value.statuses } : {}) }, filter.keyword)) return false;
  if (filter.status && (kind !== 'minion' && kind !== 'hero'
      || !hasProperty(entity.value, filter.status))) return false;
  if (filter.damaged !== undefined && (kind !== 'minion' && kind !== 'hero'
      || (entity.value.damage > 0) !== filter.damaged)) return false;
  if (filter.attackAtLeast !== undefined && readEntityStat(entity, 'attack', catalog) < filter.attackAtLeast) return false;
  return true;
}

/** NOT is removed by effects before this positive-filter query is called. */
export function query(state: MatchState, catalog: CardCatalog, filter: Filter, context: EffectContext): EntityRef[] {
  return references(state).filter((ref) => {
    const entity = resolveEntity(state, ref);
    return entity && matches(entity, filter, context.player, context.source, state, catalog);
  });
}
