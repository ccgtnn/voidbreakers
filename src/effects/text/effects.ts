import type { Effect } from '../types/effects';
import type { TargetSpec } from '../types/entities';
import { targetText } from './targets';
import { conditionText, modificationText, valueText } from './values';
import { durationText, lowerFirst, sentence, statusNames } from './words';
import { triggerText } from './triggers';

type TextHandlers = { [K in Effect['type']]: (effect: Extract<Effect, { type: K }>) => string };
const handlers: TextHandlers = {
  damage: (e) => e.split
    ? `Распределите ${valueText(e.amount)} урона по 1 между целями: ${targetText(e.target)}`
    : `Нанесите ${valueText(e.amount)} урона ${targetText(e.target)}`,
  heal: (e) => `Восстановите ${valueText(e.amount)} здоровья ${targetText(e.target)}`,
  gainArmor: (e) => `Получите ${valueText(e.amount)} брони`,
  loseArmor: (e) => `Потеряйте ${valueText(e.amount)} брони`,
  draw: (e) => typeof e.count === 'number' && e.count === 1
    ? 'Возьмите карту' : `Возьмите ${valueText(e.count)} карт(ы)`,
  destroy: (e) => `Уничтожьте ${targetText(e.target, 'accusative')}`,
  modifyStat: (e) => e.stat === 'tempMana' && e.op === 'add' && e.target === 'friendlyPlayer'
    ? `Получите ${valueText(e.value)} временной маны ${durationText(e.duration)}`.trim()
    : `${targetText(e.target)} ${modificationText(e.stat, e.op, e.value)} ${durationText(e.duration)}`.trim(),
  addStatus: (e) => e.status === 'frozen'
    ? `Заморозьте ${targetText(e.target, 'accusative')} ${durationText(e.duration)}`.trim()
    : `Дайте статус «${statusNames[e.status]}» цели: ${targetText(e.target)} ${durationText(e.duration)}`.trim(),
  removeStatus: (e) => `Снимите статус «${statusNames[e.status]}» с цели: ${targetText(e.target)}`,
  summon: (e) => `Призовите ${valueText(e.count)} существ «${e.cardId}»`,
  createCard: (e) => {
    const card = e.cardId === undefined ? `случайную карту из [${e.pool.join(', ')}]` : `карту «${e.cardId}»`;
    const position = e.position ? ` (${({ top: 'наверх', bottom: 'вниз', random: 'случайная позиция' })[e.position]})` : '';
    return `Добавьте ${card} ${e.zone === 'hand' ? 'в руку' : 'в колоду'}${position}`;
  },
  destroyWeapon: (e) => `Уничтожьте ${e.side === 'friendly' ? 'ваше оружие' : 'оружие противника'}`,
  addTrigger: (e) => {
    const trigger = triggerText(e.ability.trigger);
    const effects = describeEffects(e.ability.effects).replace(/\.$/, '');
    const ability = trigger ? `${trigger}: ${lowerFirst(effects)}` : effects;
    return `Дайте ${e.owner === 'source' ? 'источнику' : 'себе'} ${e.once ? 'одноразовую' : 'постоянную'} способность «${ability}»`;
  },
  if: (e) => `Если ${conditionText(e.condition)}: ${lowerFirst(describeEffects(e.then))}${e.else?.length ? ` Иначе: ${lowerFirst(describeEffects(e.else))}` : ''}`.replace(/\.$/, ''),
  discover: (e) => {
    const classes = { warrior: 'воин', mage: 'маг', neutral: 'нейтральный' };
    const types = { minion: 'существо', spell: 'заклинание', weapon: 'оружие' };
    const constraints = [e.pool.class && `класс: ${classes[e.pool.class]}`,
      e.pool.cardType && `тип: ${types[e.pool.cardType]}`].filter(Boolean);
    return `Раскопайте карту${constraints.length ? ` (${constraints.join('; ')})` : ''}${e.then?.length ? `. Затем: ${lowerFirst(describeEffects(e.then)).replace(/\.$/, '')}` : ''}`;
  },
};

function sameTarget(a: TargetSpec, b: TargetSpec): boolean {
  if (typeof a === 'string' || typeof b === 'string') return a === b;
  if (a.type !== b.type) return false;
  // Compare data independent of field insertion order, including nested adjacency refs.
  const canonical = (value: unknown): string => {
    if (!value || typeof value !== 'object') return JSON.stringify(value);
    return Object.entries(value).sort(([x], [y]) => x.localeCompare(y))
      .map(([key, item]) => `${key}:${canonical(item)}`).join('|');
  };
  return canonical(a) === canonical(b);
}

export function describeEffects(effects: readonly Effect[]): string {
  const parts: string[] = [];
  for (let i = 0; i < effects.length; i++) {
    const effect = effects[i]!;
    const next = effects[i + 1];
    if (effect.type === 'damage' && !effect.split
        && (typeof effect.target === 'string' || effect.target.type !== 'random') && next?.type === 'addStatus'
        && next.status === 'frozen' && sameTarget(effect.target, next.target)) {
      parts.push(sentence(`Нанесите ${valueText(effect.amount)} урона и заморозьте ${targetText(effect.target, 'accusative')} ${durationText(next.duration)}`));
      i++;
    } else {
      parts.push(sentence(handlers[effect.type](effect as never)));
    }
  }
  return parts.join(' ');
}
