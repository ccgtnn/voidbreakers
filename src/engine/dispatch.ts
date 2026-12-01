import { choose } from './choices/discover';
import { mulligan } from './choices/mulligan';
import { choiceError } from './choices/validate';
import type { ChoiceAction } from './choices/types';
import { refreshAuras } from './auras/index';
import { createMatchState } from './state';
import type { MatchState, PlayerId } from './state';
import type { MatchEvent } from './events';
import { startMatch } from './start';
import type { StartMatchAction } from './start';
import { attack } from './combat/index';
import type { AttackAction } from './combat/validate';
import { endTurn } from './turn';
import { playCard } from './play/index';
import type { PlayCardAction } from './play/index';
import { createTriggerProcessor } from './triggers/index';
import { checkWinner } from './rules';
import type { CardCatalog } from './entities/types';

export type Action = StartMatchAction | PlayCardAction | AttackAction | ChoiceAction
  | { type: 'endTurn'; player: PlayerId }
  | { type: 'concede'; player: PlayerId };
export interface DispatchResult {
  state: MatchState;
  events: MatchEvent[];
  error?: string;
}

export function dispatch(state: MatchState, action: Action, catalog: CardCatalog): DispatchResult {
  if (state.winner !== null) return { state, events: [], error: 'Match has ended' };
  if (action.type === 'startMatch' && (state.turn !== 0 || state.pendingChoices.length > 0)) {
    return { state, events: [], error: 'Match has already started' };
  }
  if (action.type !== 'startMatch' && state.turn === 0 && !state.pendingChoices.length) {
    return { state, events: [], error: 'Match has not started' };
  }
  if (action.type !== 'startMatch' && action.player !== 0 && action.player !== 1) {
    return { state, events: [], error: 'Invalid player' };
  }
  const pendingError = choiceError(state, action);
  if (pendingError) return { state, events: [], error: pendingError };
  if (action.type === 'endTurn' && action.player !== state.activePlayer) {
    return { state, events: [], error: 'Only the active player can end the turn' };
  }
  const next = action.type === 'startMatch' ? createMatchState() : structuredClone(state);
  refreshAuras(next, catalog);
  const events: MatchEvent[] = [];
  const triggers = createTriggerProcessor(next, catalog, events);
  if (action.type === 'startMatch') startMatch(next, action, events, triggers.settle);
  else if (action.type === 'concede') {
    next.winner = action.player === 0 ? 1 : 0;
    events.push({ type: 'matchEnded', winner: next.winner });
  }
  else if (action.type === 'choose' || action.type === 'mulligan') {
    const error = action.type === 'choose' ? choose(next, action.player, action.index, catalog, events)
      : mulligan(next, action.player, action.replace, events, triggers.settle);
    if (error) return { state, events: [], error };
  }
  else if (action.type === 'attack') {
    const error = attack(next, action, catalog, events);
    if (error) return { state, events: [], error };
  }
  else if (action.type === 'playCard') {
    const error = playCard(next, action, catalog, events, undefined, triggers);
    if (error) return { state, events: [], error };
  }
  else if (!checkWinner(next, events)) endTurn(next, events, triggers.settle);
  if (action.type !== 'concede') triggers.settle();
  refreshAuras(next, catalog);
  return { state: next, events };
}
