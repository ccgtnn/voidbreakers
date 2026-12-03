import { runEffects } from '../../effects/index';
import type { Ability, EffectContext } from '../../effects/index';
import type { MatchState } from '../state';

/** Preserve list-local semantics; only a suspended ability defers the later play abilities. */
export function runPlayEffects(state: MatchState, abilities: readonly Ability[], context: EffectContext): boolean {
  for (let index = 0; index < abilities.length; index++) {
    if (!runEffects(abilities[index]!.effects, context)) continue;
    const choice = state.pendingChoices.at(-1)!;
    const remaining = structuredClone(abilities.slice(index + 1).map(ability => ({
      effects: ability.effects, ...(context.chosenTarget ? { chosenTarget: context.chosenTarget } : {}),
      ...(context.eventTarget ? { eventTarget: context.eventTarget } : {}),
    })));
    if (choice.kind === 'chooseOne') choice.then.push(...remaining);
    else if (choice.kind === 'discover') (choice.continuation ??= []).push(...remaining);
    return true;
  }
  return false;
}
