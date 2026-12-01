import type { Action } from '../dispatch';
import type { MatchState } from '../state';

/** Mulligans are the only exception to FIFO: both opening players may answer in either order. */
export function choiceError(state: MatchState, action: Action): string | undefined {
  const first = state.pendingChoices[0];
  if (action.type === 'concede') return;
  if (!first) {
    if (action.type === 'choose' || action.type === 'mulligan') return 'No pending choice';
    return;
  }
  if (action.type === 'mulligan' && first.kind === 'mulligan'
    && state.pendingChoices.some((choice) => choice.kind === 'mulligan' && choice.player === action.player)) return;
  if (action.type === 'choose' && first.kind === 'discover' && first.player === action.player) return;
  return 'Waiting for a player choice';
}
