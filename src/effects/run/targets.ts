import type { EffectContext } from '../api';
import type { Aura, CardDef } from '../types/cards';
import type { Effect } from '../types/effects';
import type { EntityRef, Filter, Side, TargetSpec } from '../types/entities';
import { queryEntities, sameEntity } from './filters';
export { sameEntity } from './filters';

export const playerFor = (side: Side, context: EffectContext): 0 | 1 =>
  side === 'friendly' ? context.player : context.player === 0 ? 1 : 0;

export function uniqueEntities(entities: EntityRef[]): EntityRef[] {
  return entities.filter((entity, i) => entities.findIndex((other) => sameEntity(entity, other)) === i);
}

export function pickDistinct<T>(items: readonly T[], count: number, random: () => number): T[] {
  const pool = [...items];
  const result: T[] = [];
  const limit = Math.min(pool.length, Math.max(0, Math.floor(count)));
  while (result.length < limit) {
    const [picked] = pool.splice(Math.floor(random() * pool.length), 1);
    result.push(picked!);
  }
  return result;
}

export function resolveTargets(target: TargetSpec, context: EffectContext): EntityRef[] {
  const { api } = context;
  const current = (ref: EntityRef): EntityRef => api.currentRef?.(ref) ?? ref;
  const chosenTarget = context.chosenTarget && current(context.chosenTarget);
  if (typeof target === 'string') {
    if (target === 'source') return [current(context.source)];
    if (target === 'eventTarget') return context.eventTarget ? [current(context.eventTarget)] : [];
    const side = target.startsWith('friendly') ? 'friendly' : 'enemy';
    const kind = target.endsWith('Hero') ? 'hero' : 'player';
    return [{ kind, player: playerFor(side, context) }];
  }
  const candidates = uniqueEntities(queryEntities(target.filter, context));
  if (target.type === 'all') return candidates;
  if (target.type === 'random') {
    return pickDistinct(candidates, target.count, () => api.random());
  }
  if (!chosenTarget || !candidates.some((item) => sameEntity(item, chosenTarget))) return [];
  if (target.type === 'chosen') return [chosenTarget];
  const adjacent = queryEntities({ ...target.filter, adjacentTo: chosenTarget }, context);
  return uniqueEntities([chosenTarget, ...adjacent]);
}

function chosenFilters(effects: readonly Effect[]): Filter[] {
  return effects.flatMap((effect): Filter[] => {
    if (effect.type === 'if') return [...chosenFilters(effect.then), ...chosenFilters(effect.else ?? [])];
    if (effect.type === 'discover') return [];
    if ('target' in effect && typeof effect.target !== 'string'
        && ['chosen', 'chosenAndAdjacent'].includes(effect.target.type)) return [effect.target.filter];
    return [];
  });
}

function playFilters(card: Pick<CardDef, 'abilities'>): Filter[] {
  return card.abilities.filter(({ trigger }) => ['spell', 'battlecry'].includes(trigger.on))
    .flatMap(({ effects }) => chosenFilters(effects));
}

/** Chosen effects of play abilities share a target: intersect all their filters. */
export function validTargets(card: Pick<CardDef, 'abilities'>, context: EffectContext): EntityRef[] {
  const filters = playFilters(card);
  if (!filters.length) return [];
  let candidates = uniqueEntities(queryEntities(filters[0]!, context));
  for (const filter of filters.slice(1)) {
    const matching = queryEntities(filter, context);
    candidates = candidates.filter((candidate) => matching.some((item) => sameEntity(item, candidate)));
  }
  return candidates;
}

export function requiresTarget(card: Pick<CardDef, 'abilities'>): boolean {
  return playFilters(card).length > 0;
}

/** Target selection only; engine evaluates the aura condition and lifetime. */
export function resolveAuraTargets(aura: Aura, context: EffectContext): EntityRef[] {
  return aura.scope === 'source' ? [context.source]
    : uniqueEntities(queryEntities(aura.scope, context));
}
