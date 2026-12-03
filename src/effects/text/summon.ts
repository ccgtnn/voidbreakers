import type { CardDef } from '../types/cards';
import type { Keyword, KeywordName, Value } from '../types/entities';
import { countedText, perTargetText, plural } from './values';
import { keywordNames, lowerFirst, signed } from './words';

const instrumentalKeywords: Record<KeywordName, string> = {
  taunt: 'Провокацией', divineShield: 'Божественным щитом', spellDamage: 'Уроном от заклинаний +1',
  charge: 'Рывком', rush: 'Натиском', windfury: 'Неистовством ветра', lifesteal: 'Похищением жизни',
  poisonous: 'Ядом', stealth: 'Маскировкой', reborn: 'Перерождением', elusive: 'Неуловимостью',
};

const instrumentalKeywordText = (keyword: Keyword): string => typeof keyword === 'string'
  ? instrumentalKeywords[keyword] : `Уроном от заклинаний ${signed(keyword.amount)}`;

function countedSummonName(name: string, count: number): string {
  if (count === 1) {
    // In «Гончая» and its compounds with agent nouns in «-щица», both parts decline.
    const hound = /^Гончая(-[а-яё]*щиц)а$/u.exec(name);
    if (hound) return `Гончую${hound[1]}у`;
    if (name === 'Гончая') return 'Гончую';
    return `существо «${name}»`;
  }
  return `${count} ${plural(count, ['существо', 'существа', 'существ'])} «${name}»`;
}

export function summonText(count: Value, id: string, lookup?: (id: string) => CardDef | undefined): string {
  const card = lookup?.(id);
  const name = card?.name ?? id;
  const stats = card?.attack !== undefined && card.health !== undefined ? ` ${card.attack}/${card.health}` : '';
  if (typeof count === 'object' && count.type === 'count') {
    const keywords = card?.keywords.map(instrumentalKeywordText) ?? [];
    const withKeywords = keywords.length ? ` с ${keywords.join(' и ')}` : '';
    return `Призовите ${countedSummonName(name, count.multiplier ?? 1)}${stats}${withKeywords} ${perTargetText(count)}`;
  }
  const quantity = count === 1 ? 'существо' : count === 2 ? 'двух существ'
    : countedText(count, ['существо', 'существа', 'существ']);
  const keywords = card?.keywords.map((keyword) => {
    if (typeof keyword !== 'string') return `уроном от заклинаний ${signed(keyword.amount)}`;
    return keyword === 'taunt' ? 'провокацией' : `свойством «${lowerFirst(keywordNames[keyword])}»`;
  }) ?? [];
  return `Призовите ${quantity}${stats} «${name}»${keywords.length ? ` с ${keywords.join(' и ')}` : ''}`;
}

export function poolSummonText(pool: readonly string[], count: Value, distinct: boolean,
  lookup?: (id: string) => CardDef | undefined): string {
  if (!pool.length) return '';
  const names = pool.map(id => `«${lookup?.(id)?.name ?? id}»`);
  const last = names.pop()!;
  const options = names.length ? `${names.join(', ')} или ${last}` : last;
  const quantity = count === 1 ? 'случайное существо'
    : countedText(count, ['случайное существо', 'случайных существа', 'случайных существ']);
  const missing = count === 1 ? 'которого' : 'которых';
  return `Призовите ${quantity}: ${options}${distinct ? `, ${missing} у вас ещё нет` : ''}`;
}

export function transformText(target: string, id: string, lookup?: (id: string) => CardDef | undefined): string {
  const card = lookup?.(id);
  const stats = card ? ` ${card.attack ?? 0}/${card.health ?? 0}` : '';
  const keywords = card?.keywords.map(instrumentalKeywordText) ?? [];
  return `Превратите ${target} в существо «${card?.name ?? id}»${stats}${keywords.length ? ` с ${keywords.join(' и ')}` : ''}`;
}
