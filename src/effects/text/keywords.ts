import type { KeywordName } from '../types/entities';
import { keywordNames } from './words';

export function keywordText(keyword: KeywordName, instrumental = false): string {
  if (keyword === 'taunt') return instrumental ? 'Провокацией' : 'Провокацию';
  if (keyword === 'charge') return instrumental ? 'Рывком' : 'Рывок';
  if (keyword === 'rush') return instrumental ? 'Натиском' : 'Натиск';
  return instrumental ? `свойством «${keywordNames[keyword]}»` : `свойство «${keywordNames[keyword]}»`;
}
