import type { CardDef } from '../effects/index';
import { hunterCards } from './cards/hunter';
import { mageCards } from './cards/mage';
import { neutralCards } from './cards/neutral';
import { paladinCards } from './cards/paladin';
import { powerCards } from './cards/powers';
import { priestCards } from './cards/priest';
import { warriorCards } from './cards/warrior';

export { hunterCards } from './cards/hunter';
export { mageCards } from './cards/mage';
export { neutralCards } from './cards/neutral';
export { paladinCards } from './cards/paladin';
export { powerCards } from './cards/powers';
export { priestCards } from './cards/priest';
export { warriorCards } from './cards/warrior';
export { getDeck, starterDecks } from './decks';
export type { DeckDef } from './decks';
export { getHero, heroes } from './heroes';
export type { HeroDef } from './heroes';

export const cards: CardDef[] = [...warriorCards, ...mageCards, ...neutralCards, ...powerCards, ...paladinCards, ...hunterCards, ...priestCards];

export function createCatalog(): ReadonlyMap<string, CardDef> {
  return new Map(cards.map((card) => [card.id, card]));
}
