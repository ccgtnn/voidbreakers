import type { CardDef } from '../types/cards';
import type { Value } from '../types/entities';
import { countedText } from './values';
import { keywordNames, lowerFirst, signed } from './words';

export function summonText(count: Value, id: string, lookup?: (id: string) => CardDef | undefined): string {
  const card = lookup?.(id);
  const quantity = count === 1 ? 'существо' : count === 2 ? 'двух существ'
    : countedText(count, ['существо', 'существа', 'существ']);
  const stats = card?.attack !== undefined && card.health !== undefined ? ` ${card.attack}/${card.health}` : '';
  const keywords = card?.keywords.map((keyword) => {
    if (typeof keyword !== 'string') return `уроном от заклинаний ${signed(keyword.amount)}`;
    return keyword === 'taunt' ? 'провокацией' : `свойством «${lowerFirst(keywordNames[keyword])}»`;
  }) ?? [];
  return `Призовите ${quantity}${stats} «${card?.name ?? id}»${keywords.length ? ` с ${keywords.join(' и ')}` : ''}`;
}
