import type { MatchState } from '../state';
import type { Stat } from '../stats';

/** Includes off-board card stats so moved modifiers cannot escape cleanup. */
export function statCollections(state: MatchState) {
  return state.players.map((owner, player) => {
    const entities = [owner, owner.hero, ...owner.board, ...owner.hand, ...owner.deck, ...owner.graveyard, ...(owner.secrets ?? []),
      ...(owner.weapon ? [owner.weapon] : [])];
    const stats: Stat[] = [owner.hero.maxHealth];
    for (const entity of entities) {
      for (const key in entity.stats) {
        const stat = entity.stats[key as keyof typeof entity.stats];
        if (stat) stats.push(stat);
      }
    }
    return { player, stats, characters: [owner.hero, ...owner.board] };
  });
}
