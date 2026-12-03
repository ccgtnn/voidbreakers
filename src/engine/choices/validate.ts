import { effectChoiceError } from './effect-choice';
import type { CardCatalog } from '../entities/types';
import type { EntityRef } from '../../effects/index';
import type { Action } from '../dispatch';
import type { MatchState } from '../state';
import type { PlayerId } from '../state';

export function chooseError(state: MatchState, player: PlayerId, index: number, catalog: CardCatalog, target?: EntityRef): string | undefined {
  const choice = state.pendingChoices[0];
  if (!choice || choice.kind === 'mulligan' || choice.player !== player) return 'No choice for this player';
  if (!Number.isInteger(index) || index < 0 || index >= choice.options.length) return 'Invalid choice index';
  if (choice.kind === 'chooseOne') return effectChoiceError(state, choice, index, catalog, target);
  if (target) return 'Discover does not accept a target';
}

export function mulliganError(state: MatchState, player: PlayerId, replace: number[]): string | undefined {
  if (state.pendingChoices[0]?.kind !== 'mulligan'
      || !state.pendingChoices.some((choice) => choice.kind === 'mulligan' && choice.player === player)) {
    return 'No mulligan for this player';
  }
  if (replace.length > state.players[player].deck.length) return 'Not enough cards for mulligan replacements';
  if (new Set(replace).size !== replace.length
      || replace.some((id) => !state.players[player].hand.some((card) => card.instanceId === id))) {
    return 'Invalid mulligan replacement';
  }
}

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
  if (action.type === 'choose' && first.kind !== 'mulligan' && first.player === action.player) return;
  return 'Waiting for a player choice';
}
