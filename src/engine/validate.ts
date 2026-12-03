import type { Action } from './dispatch';
import type { MatchState } from './state';
import type { CardCatalog } from './entities/types';
import { choiceError, chooseError, mulliganError } from './choices/validate';
import { validateAttack } from './combat/validate';
import { preparePlay } from './play/index';
import { validate } from './play/validate';
import { heroPowerError } from './hero-power';

/** Shared read-only checks on the supplied state; dispatch maintains current auras. */
export function actionError(state: MatchState, action: Action, catalog: CardCatalog): string | undefined {
  if (state.winner !== null) return 'Match has ended';
  if (action.type === 'startMatch') {
    if (state.turn !== 0 || state.pendingChoices.length > 0) return 'Match has already started';
    if (action.heroPowers?.some((id) => id !== null && catalog.get(id)?.type !== 'heroPower')) return 'Invalid hero power';
    return;
  }
  if (state.turn === 0 && !state.pendingChoices.length) return 'Match has not started';
  if (action.player !== 0 && action.player !== 1) return 'Invalid player';
  const pending = choiceError(state, action);
  if (pending) return pending;
  switch (action.type) {
    case 'concede': return;
    case 'endTurn': return action.player !== state.activePlayer ? 'Only the active player can end the turn' : undefined;
    case 'choose': return chooseError(state, action.player, action.index, catalog, action.target);
    case 'mulligan': return mulliganError(state, action.player, action.replace);
    case 'attack': return validateAttack(state, action);
    case 'heroPower': return heroPowerError(state, action, catalog);
    case 'playCard': {
      const context = preparePlay(state, action, catalog);
      if (typeof context === 'string') return context;
      return validate(context) || undefined;
    }
  }
}
