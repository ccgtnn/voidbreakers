import type { Effect } from '../types/effects';
import type { EffectContext } from '../api';
import type { EffectHandlers } from './handlers';
import { damage, destroy, heal } from './combat';
import { addKeyword, addStatus, modifyStat, removeStatus } from './modifiers';
import { createCard, discard, equipWeapon, destroyWeapon, draw, gainArmor, loseArmor, summon } from './resources';
import { matchesCondition } from './values';
import { resolveTargets } from './targets';
import { addTrigger } from './triggers';

export class UnsupportedEffectError extends Error {
  constructor(type: Effect['type']) {
    super(`Effect executor is not implemented: ${type}`);
    this.name = 'UnsupportedEffectError';
  }
}

/** Exhaustive registry: adding an Effect member requires a handler. */
export const effectHandlers: EffectHandlers = Object.freeze({
  damage, heal, gainArmor, loseArmor, draw, discard, destroy, modifyStat, addKeyword, addStatus, removeStatus,
  summon, equipWeapon, createCard, destroyWeapon, addTrigger,
  transform: (effect, context) => {
    for (const target of resolveTargets(effect.target, context)) {
      context.api.transform(target, effect.cardId);
    }
  },
  if: (effect, context, run) => {
    run(matchesCondition(effect.condition, context) ? effect.then : effect.else ?? [], context);
  },
  discover: (effect, context) => {
    if (!context.api.discover) throw new UnsupportedEffectError('discover');
    context.api.discover(context.player, effect.pool, effect.then ?? [], context);
  },
});

export function runEffects(effects: readonly Effect[], context: EffectContext): void {
  for (const effect of effects) {
    // Registry keys and discriminants are coupled by EffectHandlers above.
    effectHandlers[effect.type](effect as never, context, runEffects);
  }
}
