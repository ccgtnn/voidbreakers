import { choicePlayError } from './choices/effect-choice';
import { runPlayEffects } from './play/effects';
import type { EffectContext, EntityRef } from '../effects/index';
import { availableMana, type MatchState, type PlayerId } from './state';
import type { CardCatalog } from './entities/types';
import type { MatchEvent } from './events';
import { createEffectApi } from './kernel/index';
import { getStat } from './stats';
import { targetError } from './targets';
import type { TriggerProcessor } from './triggers/index';

export interface HeroPowerAction { type: 'heroPower'; player: PlayerId; target?: EntityRef }

export function powerContext(state: MatchState, action: HeroPowerAction, catalog: CardCatalog,
  events: MatchEvent[] = []): EffectContext {
  return { api: createEffectApi(state, catalog, events, true, { sourceType: 'heroPower' }), player: action.player,
    source: { kind: 'hero', player: action.player }, sourceType: 'heroPower',
    ...(action.target ? { chosenTarget: action.target } : {}) };
}

export function heroPowerError(state: MatchState, action: HeroPowerAction, catalog: CardCatalog): string | undefined {
  if (action.player !== state.activePlayer) return 'Only the active player can use hero power';
  const owner = state.players[action.player];
  if (!owner.heroPower) return 'No hero power';
  if (owner.heroPower.usedThisTurn) return 'Hero power already used';
  const definition = catalog.get(owner.heroPower.cardId);
  if (definition?.type !== 'heroPower') return 'Invalid hero power';
  if (getStat(owner.stats.heroPowerCost) > availableMana(owner)) {
    return 'Not enough mana';
  }
  const context = powerContext(state, action, catalog);
  return choicePlayError(state, definition.abilities.filter(ability => ability.trigger.on === 'spell')
    .flatMap(ability => ability.effects), context) ?? targetError(state, definition, context, action.target, false);
}

/** Called only after the common action validator accepts the action. */
export function useHeroPower(state: MatchState, action: HeroPowerAction, catalog: CardCatalog,
  events: MatchEvent[], triggers: TriggerProcessor): void {
  const owner = state.players[action.player], power = owner.heroPower!;
  const cost = getStat(owner.stats.heroPowerCost);
  owner.manaSpent += cost;
  owner.counters.manaSpentThisTurn = (owner.counters.manaSpentThisTurn ?? 0) + cost;
  const context = powerContext(state, action, catalog, events);
  context.resolveDamageDeath = triggers.resolveDamageDeath;
  runPlayEffects(state, catalog.get(power.cardId)!.abilities.filter(ability => ability.trigger.on === 'spell'), context);
  power.usedThisTurn = true;
  events.push({ type: 'heroPowerUsed', player: action.player, cardId: power.cardId,
    ...(action.target ? { target: { ...action.target } } : {}) });
}
