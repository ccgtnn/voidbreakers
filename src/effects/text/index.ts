import type { CardDef } from '../types/cards';
import { describeEffects } from './effects';
import { filterText } from './targets';
import { modificationText } from './values';
import { keywordNames, lowerFirst, sentence } from './words';
import { triggerText } from './triggers';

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
    const target = aura.scope === 'source' ? 'источнику' : filterText(aura.scope);
    parts.push(sentence(`${condition}аура: ${target} ${modificationText(aura.stat, aura.op, aura.value)}`));
  }
  return parts.join(' ');
}
