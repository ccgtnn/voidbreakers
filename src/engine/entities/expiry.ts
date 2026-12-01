import type { MatchState } from '../state';
import type { EntityStats } from './types';

export function expireTurn(state: MatchState): void {
  for (const player of state.players) {
    const collections: EntityStats[] = [player.stats, player.hero.stats,
      ...player.board.map((minion) => minion.stats),
      ...[...player.hand, ...player.deck, ...player.graveyard].map((card) => card.stats)];
    if (player.weapon) collections.push(player.weapon.stats);
    const stats = [player.hero.maxHealth, ...collections.flatMap((collection) => Object.values(collection))];
    for (const stat of stats) stat.modifiers = stat.modifiers.filter((modifier) => modifier.duration !== 'thisTurn');
    for (const entity of [player.hero, ...player.board]) {
      entity.statuses = entity.statuses.filter((entry) => entry.status === 'frozen' || entry.duration !== 'thisTurn');
    }
  }
}
