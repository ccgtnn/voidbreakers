import { getStat } from './stats';
import { damageHero } from './damage';
import type { MatchState, PlayerId } from './state';
import type { MatchEvent } from './events';

export function drawCards(state: MatchState, player: PlayerId, count: number, events: MatchEvent[], checkEnd = true): void {
  const owner = state.players[player];
  for (let index = 0; index < count && state.winner === null; index += 1) {
    const card = owner.deck.shift();
    if (card) {
      const burned = owner.hand.length >= getStat(owner.stats.handLimit);
      (burned ? owner.graveyard : owner.hand).push(card);
      events.push({ type: burned ? 'cardBurned' : 'cardDrawn', player, card: structuredClone(card) });
    } else {
      owner.fatigue += 1;
      const amount = owner.fatigue;
      events.push({ type: 'fatigueDamage', player, amount });
      damageHero(state, player, amount, events, checkEnd);
    }
  }
}
