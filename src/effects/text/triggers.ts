import type { Trigger, TriggerEvent } from '../types/cards';
import { filterText } from './targets';

const triggerNames: Record<TriggerEvent, string> = {
  battlecry: 'Боевой клич', spell: '', deathrattle: 'Предсмертный хрип',
  damaged: 'При получении урона', dealtDamage: 'После нанесения урона', afterAttack: 'После атаки',
  turnStart: 'В начале хода', turnEnd: 'В конце хода', afterSpell: 'После заклинания',
  cardDrawn: 'При взятии карты', cardPlayed: 'После розыгрыша карты',
  minionSummoned: 'После призыва существа', minionDied: 'После гибели существа',
};

export function triggerText(trigger: Trigger): string {
  const restrictions: string[] = [];
  const sides = { source: 'источник', friendly: 'союзник', enemy: 'противник', any: 'любой' };
  if (trigger.who) restrictions.push(`кто: ${sides[trigger.who]}`);
  if (trigger.whose) restrictions.push(`чьё: ${sides[trigger.whose]}`);
  if (trigger.targetKind) restrictions.push(`цель: ${filterText({ kind: trigger.targetKind })}`);
  const activeIn = trigger.activeIn ?? ['board'];
  if (activeIn.length !== 1 || activeIn[0] !== 'board') {
    const zones = { board: 'стол', hand: 'рука', deck: 'колода', graveyard: 'кладбище' };
    restrictions.push(`активно: ${activeIn.map((zone) => zones[zone]).join(', ') || 'нигде'}`);
  }
  return `${triggerNames[trigger.on]}${restrictions.length ? ` (${restrictions.join('; ')})` : ''}`.trim();
}
