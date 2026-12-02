import type { CardDef } from '../effects/index';
import { mageCards } from './cards/mage';
import { neutralCards } from './cards/neutral';
import { warriorCards } from './cards/warrior';

export { mageCards } from './cards/mage';
export { neutralCards } from './cards/neutral';
export { warriorCards } from './cards/warrior';
export { getDeck, starterDecks } from './decks';
export type { DeckDef } from './decks';

export const cards: CardDef[] = [...warriorCards, ...mageCards, ...neutralCards];

export function createCatalog(): ReadonlyMap<string, CardDef> {
  return new Map(cards.map((card) => [card.id, card]));
}
