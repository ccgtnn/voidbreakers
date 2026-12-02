import { createTriggerProcessor } from '../triggers/index';
import type { TriggerProcessor } from '../triggers/index';
import { createEffectApi } from '../kernel/index';
import type { CardCatalog } from '../entities/types';
import type { MatchState } from '../state';
import type { MatchEvent } from '../events';
import type { PlayCardAction, PlayContext, PlayStage } from './context';
import { validate } from './validate';
import { announce, pay, move, resolve, aftermath } from './stages';
export type { PlayCardAction } from './context';

/** Insert future interception stages before pay. An error discards the dispatch working copy. */
export const playStages: readonly PlayStage[] = [validate, announce, pay, move, resolve, aftermath];

export function playCard(state: MatchState, action: PlayCardAction, catalog: CardCatalog,
  events: MatchEvent[], stages = playStages, triggers?: TriggerProcessor): string | undefined {
  const context = preparePlay(state, action, catalog, events);
  if (typeof context === 'string') return context;
  if (triggers) context.triggers = triggers;
  for (const stage of stages) {
    const error = stage(context);
    if (error) return error;
  }
}

/** Build local validation context without mutating or cloning the match. */
export function preparePlay(state: MatchState, action: PlayCardAction, catalog: CardCatalog,
  events: MatchEvent[] = []): PlayContext | string {
  const card = state.players[action.player].hand.find((entry) => entry.instanceId === action.instanceId);
  if (!card) return 'Card is not in hand';
  const definition = catalog.get(card.cardId);
  if (!definition) return 'Unknown card';
  const context: PlayContext = {
    state, action, catalog, events, card, definition, cost: 0,
    triggers: createTriggerProcessor(state, catalog, events),
    effect: { api: createEffectApi(state, catalog, events, true), player: action.player,
      source: { kind: 'card', player: action.player, instanceId: card.instanceId, zone: 'hand' },
      sourceType: definition.type, ...(action.target ? { chosenTarget: action.target } : {}) },
  };
  return context;
}
