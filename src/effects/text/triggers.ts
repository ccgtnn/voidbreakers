import type { Trigger, TriggerEvent } from '../types/cards';
import type { CardType } from '../types/entities';
import { filterText } from './targets';

const triggerNames: Record<TriggerEvent, string> = {
  battlecry: 'Боевой клич', spell: '', deathrattle: 'Предсмертный хрип',
  beforeAttack: 'Перед атакой',
  damaged: 'При получении урона', dealtDamage: 'После нанесения урона', afterAttack: 'После атаки',
  healed: 'При получении исцеления',
  turnStart: 'В начале хода', turnEnd: 'В конце хода', afterSpell: 'После заклинания',
  cardDrawn: 'При взятии карты', cardPlayed: 'После розыгрыша карты',
  minionSummoned: 'После призыва существа', minionDied: 'После гибели существа',
  secretRevealed: 'При раскрытии секрета',
};

const boardOnly = (trigger: Trigger): boolean =>
  !trigger.activeIn || (trigger.activeIn.length === 1 && trigger.activeIn[0] === 'board');

export function isSourceAttack(trigger: Trigger): boolean {
  return (trigger.on === 'beforeAttack' || trigger.on === 'afterAttack') && boardOnly(trigger)
    && !trigger.tribe && !trigger.whose && (!trigger.who || trigger.who === 'source');
}

export function triggerText(trigger: Trigger, sourceType?: CardType, next = false): string {
  const activeIn = trigger.activeIn ?? ['board'];
  const ordinary = boardOnly(trigger);
  if (ordinary && trigger.on === 'secretRevealed' && trigger.who === 'friendly'
      && !trigger.tribe && (!trigger.whose || trigger.whose === 'friendly') && !trigger.targetKind) {
    return 'Когда раскрывается ваш секрет,';
  }
  if (ordinary && trigger.on === 'healed' && trigger.who === 'any' && trigger.targetKind === 'minion'
      && !trigger.tribe && (!trigger.whose || trigger.whose === 'any')) {
    return 'Каждый раз, когда любое существо получает исцеление,';
  }
  if (ordinary && trigger.tribe && trigger.who === 'friendly'
      && (!trigger.whose || trigger.whose === 'friendly')
      && (!trigger.targetKind || trigger.targetKind === 'minion' || trigger.targetKind === 'character')) {
    if (trigger.on === 'minionDied') {
      const noun = filterText({ tribe: trigger.tribe }, 'nominative');
      return sourceType === 'minion' ? `Каждый раз, когда погибает ваш другой ${noun},` : `Когда погибает ваш ${noun},`;
    }
    if (trigger.on === 'minionSummoned') return `Когда вы призываете ${filterText({ tribe: trigger.tribe }, 'accusative')},`;
  }
  if (ordinary && !trigger.tribe && !trigger.who && !trigger.targetKind) {
    if (trigger.on === 'turnStart' || trigger.on === 'turnEnd') {
      const time = trigger.on === 'turnStart' ? 'В начале' : 'В конце';
      const side = trigger.whose === 'friendly' ? `вашего ${next ? 'следующего ' : ''}`
        : trigger.whose === 'enemy' ? 'хода противника' : '';
      return `${time} ${trigger.whose === 'enemy' ? side : `${side}хода`}`;
    }
    if (trigger.on === 'afterSpell' && trigger.whose === 'friendly') return 'После того как вы разыгрываете заклинание,';
  }
  if (ordinary && !trigger.tribe && !trigger.whose) {
    if (trigger.on === 'damaged' && trigger.who === 'friendly' && trigger.targetKind === 'minion') {
      return 'Когда ваше существо получает урон,';
    }
    if (trigger.on === 'damaged' && (trigger.who === 'source' || !trigger.who) && !trigger.targetKind) {
      return 'Когда это существо получает урон,';
    }
  }
  if (isSourceAttack(trigger)) {
    const before = trigger.on === 'beforeAttack';
    const attacker = sourceType === 'weapon' ? ' вашего героя' : before ? '' : ' этого существа';
    return `${triggerNames[trigger.on]}${attacker}${trigger.targetKind ? ` по ${filterText({ kind: trigger.targetKind })}` : ''}`;
  }
  const restrictions: string[] = [];
  const sides = { source: 'источник', friendly: 'союзник', enemy: 'противник', any: 'любой' };
  if (trigger.tribe) restrictions.push(`субъект: ${filterText({ tribe: trigger.tribe }, 'nominative')}`);
  if (trigger.who) restrictions.push(`кто: ${sides[trigger.who]}`);
  if (trigger.whose) restrictions.push(`чьё: ${sides[trigger.whose]}`);
  if (trigger.targetKind) restrictions.push(`цель: ${filterText({ kind: trigger.targetKind })}`);
  if (!ordinary) {
    const zones = { board: 'стол', hand: 'рука', deck: 'колода', graveyard: 'кладбище', secret: 'секреты' };
    restrictions.push(`активно: ${activeIn.map((zone) => zones[zone]).join(', ') || 'нигде'}`);
  }
  return `${triggerNames[trigger.on]}${restrictions.length ? ` (${restrictions.join('; ')})` : ''}`.trim();
}

export function prefixEffects(trigger: Trigger, effects: string, sourceType?: CardType, next = false): string {
  if (!effects) return '';
  const prefix = triggerText(trigger, sourceType, next);
  if (!prefix) return effects;
  const punctuation = (['battlecry', 'deathrattle'].includes(trigger.on) || trigger.on === 'beforeAttack' && sourceType !== 'weapon') || prefix.includes(' (') ? ':' : '';
  return `${prefix}${punctuation} ${effects.charAt(0).toLocaleLowerCase('ru')}${effects.slice(1)}`;
}
