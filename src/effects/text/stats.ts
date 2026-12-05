import type { Effect } from '../types/effects';
import type { TargetSpec } from '../types/entities';
import type { TextContext } from './effects';
import { keywordText } from './keywords';
import { targetText } from './targets';
import { countedText, modificationText, setStatText } from './values';
import { durationText, signed } from './words';

export function modifyStatText(e: Extract<Effect, { type: 'modifyStat' }>, ctx: TextContext): string {
  if (e.target === 'source' && ctx.sourceType === 'weapon' && e.stat === 'durability'
      && e.op === 'add' && typeof e.value === 'number') {
    return `Получает ${signed(e.value)} к прочности ${durationText(e.duration)}`.trim();
  }
  if (e.stat === 'health' && e.op === 'add' && e.duration === 'permanent'
      && typeof e.value === 'object' && e.value.type === 'targetStat' && e.value.stat === 'health'
      && typeof e.target !== 'string' && e.target.type === 'chosen' && e.target.filter.kind === 'minion'
      && (!e.target.filter.zone || e.target.filter.zone === 'board')) {
    return `Удвойте текущее здоровье ${targetText(e.target, 'genitive')}`;
  }
  if (e.op === 'set') {
    const possessive = e.target === 'eventTarget';
    const owner = possessive ? ctx.eventNoun === 'Она' ? 'её' : 'его' : targetText(e.target, 'genitive');
    return `${setStatText(e.stat, owner, e.value, possessive)} ${durationText(e.duration)}`.trim();
  }
  if (e.stat === 'tempMana' && e.op === 'add' && e.target === 'friendlyPlayer') {
    return `Получите ${countedText(e.value, ['кристалл', 'кристалла', 'кристаллов'])} маны ${durationText(e.duration)}`.trim();
  }
  if (e.target === 'eventTarget' && e.stat === 'cost' && e.op === 'add' && typeof e.value === 'number' && e.value < 0) {
    return `${ctx.eventNoun ?? 'Оно'} стоит на ${Math.abs(e.value)} меньше ${durationText(e.duration)}`.trim();
  }
  const receives = e.op === 'add' && (e.stat === 'attack' || e.stat === 'health');
  return `${buffTarget(e.target, receives, ctx)} ${modificationText(e.stat, e.op, e.value)} ${durationText(e.duration)}`.trim();
}

export function addKeywordText(e: Extract<Effect, { type: 'addKeyword' }>, ctx: TextContext): string {
  return `${buffTarget(e.target, true, ctx, true)} ${keywordText(e.keyword)} ${durationText(e.duration)}`.trim();
}

export function buffTarget(spec: TargetSpec, receives: boolean, ctx: TextContext, explicitChosen = false): string {
  if (typeof spec !== 'string' && ['chosen', 'chosenAndAdjacent'].includes(spec.type)) {
    const selected = explicitChosen && spec.type === 'chosen'
      ? targetText(spec, 'genitive').startsWith('выбранной ') ? 'выбранной ' : 'выбранному ' : '';
    return `Дайте ${selected}${targetText(spec)}`;
  }
  if (spec === 'eventTarget' && ctx.eventNoun) return `${ctx.eventNoun}${receives ? ' получает' : ''}`;
  const plural = typeof spec !== 'string' && (spec.type === 'all' || spec.type === 'random' && spec.count !== 1);
  return `${targetText(spec, receives ? 'nominative' : 'dative')}${receives ? plural ? ' получают' : ' получает' : ''}`;
}
