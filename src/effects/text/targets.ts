import type { Filter, TargetSpec } from '../types/entities';
import { keywordNames, statusNames } from './words';

type Case = 'accusative' | 'dative';
const nouns = {
  minion: ['существо', 'существу', 'существам'],
  hero: ['героя', 'герою', 'героям'],
  character: ['персонажа', 'персонажу', 'персонажам'],
  card: ['карту', 'карте', 'картам'],
  player: ['игрока', 'игроку', 'игрокам'],
  weapon: ['оружие', 'оружию', 'оружию'],
} as const;
const classes = { warrior: 'воин', mage: 'маг', neutral: 'нейтральный' };
const cardTypes = { minion: 'существо', spell: 'заклинание', weapon: 'оружие' };

export function filterText(filter: Filter, grammaticalCase: Case = 'dative', plural = false): string {
  const kind = filter.kind ?? 'character';
  const noun = nouns[kind][plural ? 2 : grammaticalCase === 'dative' ? 1 : 0];
  const side = filter.side === 'friendly' ? 'союзная сторона'
    : filter.side === 'enemy' ? 'сторона противника' : '';
  const details = [side];
  if (filter.zone) details.push(`зона: ${({ hand: 'рука', deck: 'колода', graveyard: 'кладбище', board: 'стол' })[filter.zone]}`);
  if (filter.cardType) details.push(`тип: ${cardTypes[filter.cardType]}`);
  if (filter.class) details.push(`класс: ${classes[filter.class]}`);
  if (filter.keyword) details.push(`свойство: ${keywordNames[filter.keyword]}`);
  if (filter.status) details.push(`статус: ${statusNames[filter.status]}`);
  if (filter.damaged !== undefined) details.push(filter.damaged ? 'раненые' : 'нераненые');
  if (filter.attackAtLeast !== undefined) details.push(`атака не меньше ${filter.attackAtLeast}`);
  if (filter.excludeSource) details.push('кроме источника');
  if (filter.adjacentTo) details.push('рядом с указанной сущностью');
  if (filter.not) details.push(`кроме: [${filterText(filter.not, grammaticalCase, plural)}]`);
  const conditions = details.filter(Boolean);
  return noun + (conditions.length ? ` (${conditions.join('; ')})` : '');
}

export function targetText(target: TargetSpec, grammaticalCase: Case = 'dative'): string {
  if (typeof target === 'string') {
    const dative = grammaticalCase === 'dative';
    const labels = {
      source: dative ? 'источнику' : 'источник',
      friendlyHero: dative ? 'вашему герою' : 'вашего героя',
      enemyHero: dative ? 'герою противника' : 'героя противника',
      friendlyPlayer: dative ? 'вам' : 'вас',
      enemyPlayer: dative ? 'противнику' : 'противника',
      eventTarget: dative ? 'цели события' : 'цель события',
    };
    return labels[target];
  }
  if (target.type === 'all') return `всем целям: ${filterText(target.filter, 'dative', true)}`;
  if (target.type === 'random') return `${target.count} случайным целям: ${filterText(target.filter, 'dative', true)}`;
  const base = filterText(target.filter, grammaticalCase);
  return target.type === 'chosenAndAdjacent' ? `${base} и соседним существам` : base;
}
