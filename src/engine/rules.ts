import { getHeroHealth } from './state';
import type { MatchState } from './state';
import type { MatchEvent } from './events';

// Internal helper: mutates only the working copy owned by dispatch.
export function checkWinner(state: MatchState, events: MatchEvent[]): boolean {
  if (state.winner !== null) return true;
  const firstDead = !!state.players[0].hero.destroyed || getHeroHealth(state.players[0].hero) <= 0;
  const secondDead = !!state.players[1].hero.destroyed || getHeroHealth(state.players[1].hero) <= 0;
  if (!firstDead && !secondDead) return false;
  state.winner = firstDead && secondDead ? 'draw' : firstDead ? 1 : 0;
  events.push({ type: 'matchEnded', winner: state.winner });
  return true;
}
