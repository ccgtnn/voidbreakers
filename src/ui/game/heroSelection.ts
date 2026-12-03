import { starterDecks } from '../../content/index';

export type MatchPicks = {
  player: string;
  /** A concrete hero ID, or null for a random bot. */
  opponent: string | null;
};

export function getStarterDeck(heroId: string) {
  return starterDecks.find(deck => deck.hero === heroId);
}
