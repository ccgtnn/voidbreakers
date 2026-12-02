import type { MatchState } from './state';
import type { MatchEvent } from './events';
import { getStat } from './stats';
import { drawCards } from './draw';
import { checkWinner } from './rules';
import { thawCharacters } from './combat/freeze';
import { expireTurn } from './entities/expiry';

export function beginTurn(state: MatchState, events: MatchEvent[], settle: () => void = () => {}): void {
  state.turn += 1;
  settle();
  if (state.winner !== null) return;
  const player = state.activePlayer;
  const owner = state.players[player];
  events.push({ type: 'turnStarted', player, turn: state.turn });
  const previous = owner.manaCrystals;
  owner.manaCrystals = Math.min(getStat(owner.stats.maxMana), previous + getStat(owner.stats.manaPerTurn));
  owner.manaSpent = 0;
  if (owner.heroPower) owner.heroPower.usedThisTurn = false;
  for (const name of Object.keys(owner.counters)) {
    if (name.endsWith('ThisTurn')) owner.counters[name] = 0;
  }
  owner.hero.attacksThisTurn = 0;
  for (const minion of owner.board) minion.attacksThisTurn = 0;
  events.push({ type: 'manaGained', player, amount: owner.manaCrystals - previous, manaCrystals: owner.manaCrystals });
  settle();
  if (state.winner !== null) return;
  const draws = getStat(owner.stats.drawsPerTurn);
  for (let index = 0; index < draws && state.winner === null; index++) {
    drawCards(state, player, 1, events, false);
    settle();
  }
}

export function endTurn(state: MatchState, events: MatchEvent[], settle: () => void = () => {}): void {
  events.push({ type: 'turnEnded', player: state.activePlayer, turn: state.turn });
  settle();
  if (state.winner !== null) return;
  thawCharacters(state, events);
  expireTurn(state);
  settle();
  if (state.winner !== null) return;
  for (const player of state.players) {
    player.manaCrystals = Math.min(player.manaCrystals, getStat(player.stats.maxMana));
  }
  if (checkWinner(state, events)) return;
  state.activePlayer = state.activePlayer === 0 ? 1 : 0;
  beginTurn(state, events, settle);
}
