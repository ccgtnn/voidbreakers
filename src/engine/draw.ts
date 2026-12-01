import { getStat } from './stats';
import { getHeroHealth } from './state';
import type { MatchState, PlayerId } from './state';
import type { MatchEvent } from './events';

// Internal helpers mutate only the working copy owned by dispatch.
export function checkWinner(state: MatchState, events: MatchEvent[]): boolean {
  const firstDead = getHeroHealth(state.players[0].hero) <= 0;
  const secondDead = getHeroHealth(state.players[1].hero) <= 0;
  if (!firstDead && !secondDead) return false;
  state.winner = firstDead && secondDead ? 'draw' : firstDead ? 1 : 0;
  events.push({ type: 'matchEnded', winner: state.winner });
  return true;
}

export function drawCards(state: MatchState, player: PlayerId, count: number, events: MatchEvent[]): void {
  const owner = state.players[player];
  for (let index = 0; index < count && state.winner === null; index += 1) {
    const card = owner.deck.shift();
    if (card) {
      const burned = owner.hand.length >= getStat(owner.stats.handLimit);
      (burned ? owner.graveyard : owner.hand).push(card);
      events.push({ type: burned ? 'cardBurned' : 'cardDrawn', player, card: { ...card } });
    } else {
      owner.fatigue += 1;
      const amount = owner.fatigue;
      events.push({ type: 'fatigueDamage', player, amount });
      const armorAbsorbed = Math.min(owner.hero.armor, amount);
      owner.hero.armor -= armorAbsorbed;
      const healthDamage = amount - armorAbsorbed;
      owner.hero.damage += healthDamage;
      events.push({ type: 'heroDamaged', player, amount, armorAbsorbed, healthDamage });
      checkWinner(state, events);
    }
  }
}
