import type { EffectContext } from '../api';
import type { Effect } from '../types/effects';
import type { EffectHandler } from './handlers';
import { pickDistinct, resolveTargets } from './targets';
import { evaluateValue } from './values';

export function damage(effect: Extract<Effect, { type: 'damage' }>, context: EffectContext,
  resolveDeath?: EffectContext['resolveDamageDeath']): boolean {
  const { api, source, sourceType, player } = context;
  const amount = Math.max(0, Math.floor(evaluateValue(effect.amount, context)
    + (sourceType === 'spell' ? api.spellDamage(player) : 0)));
  if (effect.split) {
    for (let i = 0; i < amount; i++) {
      // Re-query live entities after every point: deaths can change the pool.
      const candidates = resolveTargets(effect.target, context);
      const target = candidates.length === 1 ? candidates[0]
        : pickDistinct(candidates, 1, () => api.random())[0];
      if (!target) break;
      api.damage(source, target, 1);
    }
    return false;
  }

  const targets = resolveTargets(effect.target, context);
  const target = targets[0];
  if (resolveDeath && targets.length === 1 && target?.kind === 'minion') {
    return resolveDeath(target, () => api.damage(source, target, amount));
  }
  for (const target of targets) api.damage(source, target, amount);
  return false;
}

export const heal: EffectHandler<'heal'> = (effect, context) => {
  const amount = Math.max(0, Math.floor(evaluateValue(effect.amount, context)));
  context.api.heal(resolveTargets(effect.target, context), amount,
    { player: context.player, source: context.source, sourceType: context.sourceType });
};

export const destroy: EffectHandler<'destroy'> = (effect, context) => {
  for (const target of resolveTargets(effect.target, context)) context.api.destroy(target);
};
