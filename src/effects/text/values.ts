import type { Condition, StatName, StatOp, Value } from '../types/entities';
import { filterText } from './targets';
import { signed, statNames } from './words';

export function valueText(value: Value): string {
  if (typeof value === 'number') return String(value);
  if (value.type === 'counter') return `счётчик «${value.name}» (${value.of === 'friendly' ? 'ваш' : 'противника'})`;
  const base = value.type === 'armor'
    ? `броня ${value.of === 'friendly' ? 'вашего героя' : 'героя противника'}${value.multiplier === undefined ? '' : ` × ${value.multiplier}`} (округление вниз)`
    : `число целей: ${filterText(value.filter)}${value.multiplier === undefined ? '' : ` × ${value.multiplier}`}`;
  return `${base}${value.max === undefined ? '' : `, не более ${value.max}`}`;
}

export function modificationText(stat: StatName, op: StatOp, value: Value): string {
  const amount = valueText(value);
  const operations: Record<StatOp, string> = {
    add: `${typeof value === 'number' ? signed(value) : `+(${amount})`} ${statNames[stat]}`,
    set: `${statNames[stat]} = ${amount}`,
    multiply: `${statNames[stat]} × ${amount}`,
    min: `${statNames[stat]} не больше ${amount}`,
    max: `${statNames[stat]} не меньше ${amount}`,
  };
  return operations[op];
}

export function conditionText(condition: Condition): string {
  return condition.type === 'counterAtLeast'
    ? `ваш счётчик «${condition.name}» не меньше ${condition.value}`
    : `цель подходит: ${filterText(condition.filter)}`;
}
