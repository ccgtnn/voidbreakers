import type { CardDef } from '../effects/index';
import { mageCards } from './cards/mage';
import { neutralCards } from './cards/neutral';
import { paladinCards } from './cards/paladin';
import { powerCards } from './cards/powers';
import { warriorCards } from './cards/warrior';

export { mageCards } from './cards/mage';
export { neutralCards } from './cards/neutral';
export { paladinCards } from './cards/paladin';
export { powerCards } from './cards/powers';
export { warriorCards } from './cards/warrior';
export { getDeck, starterDecks } from './decks';
export type { DeckDef } from './decks';
export { getHero, heroes } from './heroes';
export type { HeroDef } from './heroes';

export const cards: CardDef[] = [...warriorCards, ...mageCards, ...neutralCards, ...powerCards, ...paladinCards];

export function createCatalog(): ReadonlyMap<string, CardDef> {
  return new Map(cards.map((card) => [card.id, card]));
}
