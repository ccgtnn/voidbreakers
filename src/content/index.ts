import type { CardDef } from '../effects/index';
import { warriorCards } from './cards/warrior';

export { warriorCards } from './cards/warrior';

export const cards: CardDef[] = [...warriorCards];

export function createCatalog(): ReadonlyMap<string, CardDef> {
  return new Map(cards.map((card) => [card.id, card]));
}
