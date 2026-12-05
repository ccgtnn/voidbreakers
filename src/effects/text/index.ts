import type { Ability, CardDef } from '../types/cards';
import { describeAbility } from './effects';
import { describeAuras } from './auras';
import { keywordNames, sentence } from './words';

function freezesDamagedCharacter(ability: Ability): boolean {
  const { trigger, effects } = ability;
  const effect = effects[0];
  return trigger.on === 'dealtDamage' && (trigger.who === 'source' || !trigger.who)
    && !trigger.whose && !trigger.targetKind
    && (!trigger.activeIn || trigger.activeIn.length === 1 && trigger.activeIn[0] === 'board')
    && effects.length === 1 && effect?.type === 'addStatus'
    && effect.target === 'eventTarget' && effect.status === 'frozen' && effect.duration === 'permanent';
}

export function describeCard(card: CardDef, lookup?: (cardId: string) => CardDef | undefined): string {
  const parts = card.keywords.map((keyword) => sentence(typeof keyword === 'string'
    ? keywordNames[keyword] : `Урон от заклинаний ${keyword.amount < 0 ? '−' : '+'}${Math.abs(keyword.amount)}`));
  parts.push(...describeAuras(card.auras));
  if (card.secret) {
    const { trigger } = card.secret;
    const mine = trigger.on === 'beforeAttack' && trigger.who === 'enemy' && trigger.targetKind === 'hero'
      && (!trigger.whose || trigger.whose === 'enemy') && !trigger.tribe;
    const text = describeAbility(mine ? { ...card.secret, trigger: { on: 'spell' } } : card.secret,
      { lookup, sourceType: 'spell' });
    parts.push(`Секрет: ${mine ? 'когда враг атакует вашего героя, ' : ''}${text.charAt(0).toLocaleLowerCase('ru')}${text.slice(1)}`);
  }
  for (const ability of card.abilities) {
    if (freezesDamagedCharacter(ability)) {
      parts.push('Замораживает любого персонажа, которому наносит урон.');
      continue;
    }
    const text = describeAbility(ability, { lookup, sourceType: card.type });
    if (text) parts.push(text);
  }
  if (card.overload) parts.push(`Перегрузка: (${card.overload}).`);
  return parts.join(' ');
}
