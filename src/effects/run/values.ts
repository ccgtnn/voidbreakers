import type { EffectContext } from '../api';
import type { Condition, Value } from '../types/entities';
import { playerFor, sameEntity, uniqueEntities } from './targets';
import { queryEntities } from './filters';

export function evaluateValue(value: Value, context: EffectContext): number {
  if (typeof value === 'number') return value;
  if (value.type === 'targetStat') {
    if (!context.chosenTarget) return 0;
    return value.stat === 'health' ? context.api.readStat(context.chosenTarget, value.stat, 'current')
      : context.api.readStat(context.chosenTarget, value.stat);
  }
  if (value.type === 'counter') return context.api.counter(value.name, playerFor(value.of, context));
  const amount = value.type === 'armor'
    ? Math.floor(context.api.getArmor(playerFor(value.of, context)) * (value.multiplier ?? 1))
    : uniqueEntities(queryEntities(value.filter, context)).length * (value.multiplier ?? 1);
  return value.max === undefined ? amount : Math.min(amount, value.max);
}

export function matchesCondition(condition: Condition, context: EffectContext): boolean {
  if (condition.type === 'countAtLeast') return uniqueEntities(queryEntities(condition.filter, context)).length >= condition.value;
  if (condition.type === 'counterAtLeast') {
    return context.api.counter(condition.name, context.player) >= condition.value;
  }
  if (condition.type === 'targetDied') return false;
  const reference = context.chosenTarget ?? context.eventTarget ?? context.source;
  const target = context.api.currentRef?.(reference) ?? reference;
  return queryEntities(condition.filter, context).some((item) => sameEntity(item, target))
    && (!condition.filter.status || context.api.hasStatus(target, condition.filter.status));
}
