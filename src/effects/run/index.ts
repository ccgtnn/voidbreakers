import type { Effect } from '../types/effects';
import type { EffectContext } from '../api';
import type { EffectHandlers } from './handlers';
import { damage, destroy, heal } from './combat';
import { addKeyword, addStatus, modifyStat, removeStatus } from './modifiers';
import { createCard, discard, equipWeapon, destroyWeapon, draw, gainManaCrystal, gainArmor, loseArmor, summon } from './resources';
import { matchesCondition } from './values';
import { resolveTargets } from './targets';
import { addTrigger } from './triggers';
import { isSingleMinionDamage } from './target-died';

export class UnsupportedEffectError extends Error {
  constructor(type: Effect['type']) {
    super(`Effect executor is not implemented: ${type}`);
    this.name = 'UnsupportedEffectError';
  }
}

/** Exhaustive registry: adding an Effect member requires a handler. */
export const effectHandlers: EffectHandlers = Object.freeze({
  damage: (effect, context) => { damage(effect, context); },
  heal, gainArmor, loseArmor, draw, gainManaCrystal, discard, destroy, modifyStat, addKeyword, addStatus, removeStatus,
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
  let pendingDamage: Extract<Effect, { type: 'damage' }> | undefined;
  for (let index = 0; index < effects.length; index++) {
    const effect = pendingDamage ?? effects[index]!;
    pendingDamage = undefined;
    const next = effects[index + 1];
    if (effect.type === 'destroy' && typeof effect.target !== 'string' && effect.target.type === 'chosen'
        && next?.type === 'damage' && typeof next.amount === 'object' && next.amount.type === 'targetStat') {
      const [target] = resolveTargets(effect.target, context);
      if (target) {
        const amount = context.api.readStat(target, next.amount.stat);
        context.api.destroy(target);
        // The next effect still uses the ordinary damage path and its checkpoint.
        pendingDamage = { ...next, amount };
      } else index++;
      continue;
    }
    if (next?.type === 'if' && next.condition.type === 'targetDied' && isSingleMinionDamage(effect)) {
      const resolveDeath = context.resolveDamageDeath;
      if (!resolveDeath) throw new UnsupportedEffectError('if');
      const died = damage(effect, context, resolveDeath);
      runEffects(died ? next.then : next.else ?? [], context);
      index++;
      continue;
    }
    // Registry keys and discriminants are coupled by EffectHandlers above.
    effectHandlers[effect.type](effect as never, context, runEffects);
  }
}
