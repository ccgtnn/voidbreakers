import { runEffects } from '../../effects/index';
import type { EffectApi, EffectContext, Effect, EntityRef } from '../../effects/index';
import { nextRandom } from '../../shared/index';
import type { KernelContext } from '../kernel/context';
import { createEffectApi } from '../kernel/index';
import { actionTargets, targetError } from '../targets';
import type { MatchState, PlayerId } from '../state';
import type { CardCatalog } from '../entities/types';
import type { MatchEvent } from '../events';
import type { TriggerProcessor } from '../triggers/index';
import type { ChoiceAction, PendingChoice } from './types';

export type EffectChoice = Extract<PendingChoice, { kind: 'chooseOne' }>;
const definition = (effects: Effect[]) => ({ abilities: [{ trigger: { on: 'spell' as const }, effects }] });

function contextFor(state: MatchState, choice: EffectChoice, catalog: CardCatalog,
  events: MatchEvent[] = []): EffectContext {
  return { api: createEffectApi(state, catalog, events, true,
    choice.sourceType === 'heroPower' ? { sourceType: 'heroPower' } : {}),
    player: choice.player, source: choice.source, sourceType: choice.sourceType,
    ...(choice.eventTarget ? { eventTarget: choice.eventTarget } : {}) };
}

export function effectChoiceError(state: MatchState, choice: EffectChoice, index: number,
  catalog: CardCatalog, target?: EntityRef): string | undefined {
  const effects = choice.branches[index]!.effects;
  const context = contextFor(state, choice, catalog);
  return targetError(state, definition(effects), context, target,
    choice.sourceType !== 'spell' && choice.sourceType !== 'heroPower') ?? choicePlayError(state, effects, context);
}

/** Use the exact same target validation as dispatch, including stealth and zone identity. */
export function effectChoiceActions(state: MatchState, choice: EffectChoice, catalog: CardCatalog,
  player: PlayerId): Extract<ChoiceAction, { type: 'choose' }>[] {
  if (player !== choice.player) return [];
  const context = contextFor(state, choice, catalog);
  return choice.branches.flatMap((branch, index) => [undefined,
    ...actionTargets(state, definition(branch.effects), context)].flatMap(target =>
    effectChoiceError(state, choice, index, catalog, target) ? []
      : [{ type: 'choose' as const, player, index, ...(target ? { target: { ...target } } : {}) }]));
}

export function chooseOneOperation({ state, catalog }: KernelContext): NonNullable<EffectApi['chooseOne']> {
  return (branches, then, context) => {
    const choice: EffectChoice = structuredClone({ kind: 'chooseOne', player: context.player,
      options: branches.map(branch => branch.label), branches, then, source: context.source,
      sourceType: context.sourceType, ...(context.eventTarget ? { eventTarget: context.eventTarget } : {}) });
    const actions = effectChoiceActions(state, choice, catalog, context.player);
    // Earlier effects may have removed the last target since play validation.
    if (!actions.length) return runEffects([], context, then);
    if (context.player === state.activePlayer) {
      state.pendingChoices.push(choice);
      return true;
    }
    // Uniform branch first, then uniform target; branches with more targets get no extra weight.
    const indices = [...new Set(actions.map(action => action.index))];
    const index = indices[Math.floor(nextRandom(state.rng) * indices.length)]!;
    const targets = actions.filter(action => action.index === index);
    const action = targets.length === 1 ? targets[0]! : targets[Math.floor(nextRandom(state.rng) * targets.length)]!;
    const selected = { ...context };
    delete selected.chosenTarget;
    if (action.target) selected.chosenTarget = action.target;
    return runEffects(branches[index]!.effects, selected, then);
  };
}

/** Called only after actionError accepts both the index and the branch target. */
export function resolveEffectChoice(state: MatchState, action: Extract<ChoiceAction, { type: 'choose' }>,
  catalog: CardCatalog, events: MatchEvent[], triggers: TriggerProcessor): undefined {
  const choice = state.pendingChoices.shift() as EffectChoice;
  const context = contextFor(state, choice, catalog, events);
  context.resolveDamageDeath = triggers.resolveDamageDeath;
  if (action.target) context.chosenTarget = action.target;
  runEffects(choice.branches[action.index]!.effects, context, choice.then);
}

export function resumeEmptyEffectChoice(state: MatchState, catalog: CardCatalog, events: MatchEvent[],
  triggers: TriggerProcessor): boolean {
  const choice = state.pendingChoices[0];
  if (choice?.kind !== 'chooseOne' || effectChoiceActions(state, choice, catalog, choice.player).length) return false;
  state.pendingChoices.shift();
  const context = contextFor(state, choice, catalog, events);
  context.resolveDamageDeath = triggers.resolveDamageDeath;
  runEffects([], context, choice.then);
  return true;
}

export function finishPlay(state: MatchState, events: MatchEvent[]): void {
  if (!state.playContinuation || state.pendingChoices.length) return;
  const { player, card } = state.playContinuation;
  delete state.playContinuation;
  events.push({ type: 'spellResolved', player, card: structuredClone(card) });
  state.players[player].graveyard.push(card);
}

/** Read-only preflight; ordinary selected targets remain the responsibility of targetError. */
export function choicePlayError(state: MatchState, effects: Effect[], context: EffectContext): string | undefined {
  if (context.sourceType !== 'spell' && context.sourceType !== 'heroPower') return;
  for (const effect of effects) {
    if (effect.type === 'chooseOne' && !effect.options.some(branch => {
      const card = definition(branch.effects);
      const targets = actionTargets(state, card, context);
      return !targetError(state, card, context, targets[0], false)
        && !choicePlayError(state, branch.effects, context);
    })) return 'No available chooseOne options';
    if (effect.type === 'if') {
      const error = choicePlayError(state, [...effect.then, ...effect.else ?? []], context);
      if (error) return error;
    }
  }
}
