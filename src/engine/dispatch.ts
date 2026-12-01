import { createMatchState } from './state';
import type { MatchState } from './state';
import type { MatchEvent } from './events';
import { startMatch } from './start';
import type { StartMatchAction } from './start';
import { endTurn } from './turn';
import { checkWinner } from './draw';

export type Action = StartMatchAction | { type: 'endTurn' } | { type: 'concede' };
export interface DispatchResult {
  state: MatchState;
  events: MatchEvent[];
  error?: string;
}

export function dispatch(state: MatchState, action: Action): DispatchResult {
  if (state.winner !== null) return { state, events: [], error: 'Match has ended' };
  if (action.type === 'startMatch' && state.turn !== 0) {
    return { state, events: [], error: 'Match has already started' };
  }
  if (action.type !== 'startMatch' && state.turn === 0) {
    return { state, events: [], error: 'Match has not started' };
  }
  const next = action.type === 'startMatch' ? createMatchState() : structuredClone(state);
  const events: MatchEvent[] = [];
  if (action.type === 'startMatch') startMatch(next, action, events);
  else if (checkWinner(next, events)) return { state: next, events };
  else if (action.type === 'endTurn') endTurn(next, events);
  else {
    next.winner = next.activePlayer === 0 ? 1 : 0;
    events.push({ type: 'matchEnded', winner: next.winner });
  }
  return { state: next, events };
}
