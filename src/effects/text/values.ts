import type { Condition, StatName, StatOp, Value } from '../types/entities';
import { eachText, filterText } from './targets';
import { plural } from './quantity';
export { plural } from './quantity';
import { signed, statNames } from './words';

export function valueText(value: Value): string {
  if (typeof value === 'number') return String(value);
  if (value.type === 'counter') return `счётчик «${value.name}» (${value.of === 'friendly' ? 'ваш' : 'противника'})`;
  const base = value.type === 'armor'
    ? `броня ${value.of === 'friendly' ? 'вашего героя' : 'героя противника'}${value.multiplier === undefined ? '' : ` × ${value.multiplier}`} (округление вниз)`
    : `число целей: ${filterText(value.filter)}${value.multiplier === undefined ? '' : ` × ${value.multiplier}`}`;
  return `${base}${value.max === undefined ? '' : `, не более ${value.max}`}`;
}

export function armorText(value: Extract<Value, { type: 'armor' }>): string {
  const base = value.multiplier === 0.5 ? 'половине брони' : 'броне';
  const owner = value.of === 'friendly' ? 'вашей' : 'противника';
  const multiplier = value.multiplier === undefined || value.multiplier === 1 || value.multiplier === 0.5
    ? '' : ` × ${value.multiplier} (округление вниз)`;
  const amount = value.of === 'friendly'
    ? value.multiplier === 0.5 ? 'половине вашей брони' : `${owner} ${base}`
    : `${base} ${owner}`;
  return `${amount}${multiplier}`;
}

export function countedText(value: Value, forms: readonly [string, string, string]): string {
  if (typeof value === 'object' && value.type === 'count') {
    const count = value.multiplier ?? 1;
    return `${count} ${plural(count, forms)} за ${eachText(value.filter)} ${filterText(value.filter, 'accusative')}${value.max === undefined ? '' : ` (не больше ${value.max})`}`;
  }
  return `${valueText(value)} ${typeof value === 'number' ? plural(value, forms) : forms[2]}`;
}

export function modificationText(stat: StatName, op: StatOp, value: Value): string {
  const amount = valueText(value);
  const operations: Record<StatOp, string> = {
    add: `${typeof value === 'number' ? signed(value) : `+(${amount})`} ${statNames[stat]}`,
    set: `${statNames[stat]} = ${amount}`, multiply: `${statNames[stat]} × ${amount}`,
    min: `${statNames[stat]} не больше ${amount}`, max: `${statNames[stat]} не меньше ${amount}`,
  };
  if (op === 'add' && (stat === 'attack' || stat === 'health')) {
    return `${typeof value === 'number' ? signed(value) : `+(${amount})`} к ${stat === 'attack' ? 'атаке' : 'здоровью'}`;
  }
  return operations[op];
}

export function conditionText(condition: Condition): string {
  return condition.type === 'counterAtLeast'
    ? `ваш счётчик «${condition.name}» не меньше ${condition.value}`
    : condition.filter.status === 'frozen' && Object.keys(condition.filter).length === 1
      ? 'персонаж заморожен' : `цель подходит: ${filterText(condition.filter)}`;
}

export function resourceText(value: Value, noun: 'здоровья' | 'брони'): string {
  if (typeof value === 'object' && value.type === 'armor') {
    return `количество ${noun}, равное ${armorText(value)}${value.max === undefined ? '' : ` (не больше ${value.max})`}`;
  }
  return countedText(value, [`ед. ${noun}`, `ед. ${noun}`, `ед. ${noun}`]);
}
