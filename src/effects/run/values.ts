import type { EffectContext } from '../api';
import type { Condition, Value } from '../types/entities';
import { playerFor, sameEntity, uniqueEntities } from './targets';

export function evaluateValue(value: Value, context: EffectContext): number {
  if (typeof value === 'number') return value;
  if (value.type === 'counter') return context.api.counter(value.name, playerFor(value.of, context));
  const amount = value.type === 'armor'
    ? Math.floor(context.api.getArmor(playerFor(value.of, context)) * (value.multiplier ?? 1))
    : uniqueEntities(context.api.query(value.filter, context)).length;
  return value.max === undefined ? amount : Math.min(amount, value.max);
}

export function matchesCondition(condition: Condition, context: EffectContext): boolean {
  if (condition.type === 'counterAtLeast') {
    return context.api.counter(condition.name, context.player) >= condition.value;
  }
  const target = context.chosenTarget ?? context.eventTarget ?? context.source;
  return context.api.query(condition.filter, context).some((item) => sameEntity(item, target))
    && (!condition.filter.status || context.api.hasStatus(target, condition.filter.status));
}
