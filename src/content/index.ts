import type { CardDef } from '../effects/index';
import { mageCards } from './cards/mage';
import { warriorCards } from './cards/warrior';

export { mageCards } from './cards/mage';
export { warriorCards } from './cards/warrior';

export const cards: CardDef[] = [...warriorCards, ...mageCards];

export function createCatalog(): ReadonlyMap<string, CardDef> {
  return new Map(cards.map((card) => [card.id, card]));
}
