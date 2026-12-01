import type { CardDef, Trigger, TriggerEvent } from '../types/cards';
import { describeEffects } from './effects';
import { filterText } from './targets';
import { modificationText } from './values';
import { keywordNames, lowerFirst, sentence } from './words';

const triggerNames: Record<TriggerEvent, string> = {
  battlecry: 'Боевой клич', spell: '', deathrattle: 'Предсмертный хрип',
  damaged: 'При получении урона', dealtDamage: 'После нанесения урона', afterAttack: 'После атаки',
  turnStart: 'В начале хода', turnEnd: 'В конце хода', afterSpell: 'После заклинания',
  cardDrawn: 'При взятии карты', cardPlayed: 'После розыгрыша карты',
  minionSummoned: 'После призыва существа', minionDied: 'После гибели существа',
};

function triggerText(trigger: Trigger): string {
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

export function describeCard(card: CardDef): string {
  const parts = card.keywords.map((keyword) => sentence(typeof keyword === 'string'
    ? keywordNames[keyword] : `Урон от заклинаний ${keyword.amount < 0 ? '−' : '+'}${Math.abs(keyword.amount)}`));
  for (const ability of card.abilities) {
    const effects = describeEffects(ability.effects);
    if (!effects) continue;
    const trigger = triggerText(ability.trigger);
    parts.push(trigger ? `${trigger}: ${lowerFirst(effects)}` : effects);
  }
  for (const aura of card.auras) {
    const condition = aura.condition === 'whileDamaged' ? 'Пока источник ранен, '
      : aura.condition === 'opponentTurn' ? 'В ход противника, ' : '';
    parts.push(sentence(`${condition}аура: ${filterText(aura.scope)} ${modificationText(aura.stat, aura.op, aura.value)}`));
  }
  return parts.join(' ');
}
