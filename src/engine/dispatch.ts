import { cloneState } from './clone';
import { resolveEffectChoice, resumeEmptyEffectChoice, finishPlay } from './choices/effect-choice';
import { choose } from './choices/discover';
import { mulligan } from './choices/mulligan';
import { actionError } from './validate';
import { useHeroPower } from './hero-power';
import type { HeroPowerAction } from './hero-power';
import type { ChoiceAction } from './choices/types';
import { refreshAuras } from './auras/index';
import { createMatchState } from './state';
import type { MatchState, PlayerId } from './state';
import type { MatchEvent } from './events';
import { startMatch } from './start';
import type { StartMatchAction } from './start';
import { attack } from './combat/index';
import type { AttackAction } from './combat/validate';
import { endTurn, resumeTurn } from './turn';
import { playCard } from './play/index';
import type { PlayCardAction } from './play/index';
import { createTriggerProcessor } from './triggers/index';
import { checkWinner } from './rules';
import type { CardCatalog } from './entities/types';

export type Action = StartMatchAction | PlayCardAction | AttackAction | ChoiceAction | HeroPowerAction
  | { type: 'endTurn'; player: PlayerId }
  | { type: 'concede'; player: PlayerId };
export interface DispatchResult {
  state: MatchState;
  events: MatchEvent[];
  error?: string;
}

export function dispatch(state: MatchState, action: Action, catalog: CardCatalog): DispatchResult {
  const error = actionError(state, action, catalog);
  if (error) return { state, events: [], error };
  const next = action.type === 'startMatch' ? createMatchState() : cloneState(state);
  const events: MatchEvent[] = [];
  const triggers = createTriggerProcessor(next, catalog, events);
  if (action.type === 'startMatch') startMatch(next, action, events, catalog, triggers.settle);
  else if (action.type === 'concede') {
    next.winner = action.player === 0 ? 1 : 0;
    events.push({ type: 'matchEnded', winner: next.winner });
  }
  else if (action.type === 'choose' || action.type === 'mulligan') {
    const error = action.type === 'choose' ? (next.pendingChoices[0]?.kind === 'chooseOne'
      ? resolveEffectChoice(next, action, catalog, events, triggers)
      : choose(next, action.player, action.index, catalog, events, triggers))
      : mulligan(next, action.player, action.replace, events, triggers.settle);
    if (error) return { state, events: [], error };
  }
  else if (action.type === 'heroPower') useHeroPower(next, action, catalog, events, triggers);
  else if (action.type === 'attack') {
    const error = attack(next, action, catalog, events, triggers);
    if (error) return { state, events: [], error };
  }
  else if (action.type === 'playCard') {
    const error = playCard(next, action, catalog, events, undefined, triggers);
    if (error) return { state, events: [], error };
  }
  else if (!checkWinner(next, events)) endTurn(next, events, triggers.settle);
  if (action.type !== 'concede') {
    do {
      finishPlay(next, events);
      triggers.settle();
      resumeTurn(next, events, triggers.settle);
    } while (resumeEmptyEffectChoice(next, catalog, events, triggers));
  }
  refreshAuras(next, catalog, events);
  return { state: next, events };
}
