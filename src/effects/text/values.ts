import type { Condition, StatName, StatOp, Value } from '../types/entities';
import { eachText, filterText } from './targets';
import { plural } from './quantity';
export { plural } from './quantity';
import { signed, statNames } from './words';

export function valueText(value: Value): string {
  if (typeof value === 'number') return String(value);
  if (value.type === 'targetStat') return value.stat === 'health'
    ? 'текущее здоровье выбранной цели' : 'атака выбранной цели';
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

export function perTargetText(value: Extract<Value, { type: 'count' }>): string {
  return `за ${eachText(value.filter)} ${filterText(value.filter, 'accusative')}${value.max === undefined ? '' : ` (не больше ${value.max})`}`;
}

export function countedText(value: Value, forms: readonly [string, string, string]): string {
  if (typeof value === 'object' && value.type === 'count') {
    const count = value.multiplier ?? 1;
    return `${count} ${plural(count, forms)} ${perTargetText(value)}`;
  }
  return `${valueText(value)} ${typeof value === 'number' ? plural(value, forms) : forms[2]}`;
}

const setStatSubjects: Record<StatName, readonly [string, 'равным' | 'равной']> = {
  maxSecrets: ['предел активных секретов', 'равным'],
  attack: ['атака', 'равной'], health: ['здоровье', 'равным'], cost: ['стоимость', 'равной'],
  durability: ['прочность', 'равной'], maxMana: ['максимальная мана', 'равной'],
  manaPerTurn: ['мана за ход', 'равной'], handLimit: ['лимит руки', 'равным'],
  boardSlots: ['количество мест на столе', 'равным'], drawsPerTurn: ['количество карт за ход', 'равным'],
  turnTime: ['время хода в секундах', 'равным'], spellDamage: ['урон от заклинаний', 'равным'],
  heroPowerCost: ['стоимость силы героя', 'равной'], tempMana: ['временная мана', 'равной'],
  healingToDamage: ['преобразование лечения в урон', 'равным'],
  spellAndHeroPowerMultiplier: ['множитель урона и исцеления заклинаний и силы героя', 'равным'],
};

export function setStatText(stat: StatName, owner: string, value: Value, possessive = false): string {
  const [subject, equal] = setStatSubjects[stat];
  const characteristic = possessive ? `${owner} ${subject}` : `${subject} ${owner}`;
  const amount = typeof value === 'number' ? value : `значению (${valueText(value)})`;
  return `${characteristic} становится ${equal} ${amount}`;
}

export function modificationText(stat: StatName, op: Exclude<StatOp, 'set'>, value: Value): string {
  const amount = valueText(value);
  const operations: Record<typeof op, string> = {
    add: `${typeof value === 'number' ? signed(value) : `+(${amount})`} ${statNames[stat]}`,
    multiply: `${statNames[stat]} × ${amount}`,
    min: `${statNames[stat]} не больше ${amount}`, max: `${statNames[stat]} не меньше ${amount}`,
  };
  if (op === 'add' && (stat === 'attack' || stat === 'health')) {
    return `${typeof value === 'number' ? signed(value) : `+(${amount})`} к ${stat === 'attack' ? 'атаке' : 'здоровью'}`;
  }
  return operations[op];
}

export function conditionText(condition: Condition): string {
  if (condition.type === 'targetDied') return 'оно погибает';
  if (condition.type === 'countAtLeast') {
    const { side, ...filter } = condition.filter;
    const count = condition.value;
    const form = plural(count, ['one', 'few', 'many']);
    const noun = filterText(filter, form === 'one' ? 'nominative' : 'genitive', form === 'many');
    return `${side === 'friendly' ? 'у вас' : side === 'enemy' ? 'у противника' : 'на поле'} есть ${count === 1 ? '' : `${count} `}${noun}`;
  }
  return condition.type === 'counterAtLeast'
    ? `ваш счётчик «${condition.name}» не меньше ${condition.value}`
    : condition.filter.status === 'frozen' && Object.keys(condition.filter).length === 1
      ? 'персонаж заморожен' : `цель — ${filterText(condition.filter, 'nominative')}`;
}

export function resourceText(value: Value, noun: 'здоровья' | 'брони'): string {
  if (typeof value === 'object' && value.type === 'armor') {
    return `количество ${noun}, равное ${armorText(value)}${value.max === undefined ? '' : ` (не больше ${value.max})`}`;
  }
  return countedText(value, [`ед. ${noun}`, `ед. ${noun}`, `ед. ${noun}`]);
}
