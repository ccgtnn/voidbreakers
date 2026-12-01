import type { Ability, CardDef } from '../types/cards';
import { describeEffects } from './effects';
import { describeAuras } from './auras';
import { keywordNames, sentence } from './words';
import { prefixEffects } from './triggers';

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
  for (const ability of card.abilities) {
    if (freezesDamagedCharacter(ability)) {
      parts.push('Замораживает любого персонажа, которому наносит урон.');
      continue;
    }
    const effects = describeEffects(ability.effects, { lookup, sourceType: card.type });
    if (effects) parts.push(prefixEffects(ability.trigger, effects, card.type));
  }
  return parts.join(' ');
}
