import type { EffectHandler } from './handlers';
import { pickDistinct, resolveTargets } from './targets';
import { evaluateValue } from './values';

export const damage: EffectHandler<'damage'> = (effect, context) => {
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
  } else {
    for (const target of resolveTargets(effect.target, context)) api.damage(source, target, amount);
  }
};

export const heal: EffectHandler<'heal'> = (effect, context) => {
  const amount = Math.max(0, Math.floor(evaluateValue(effect.amount, context)));
  for (const target of resolveTargets(effect.target, context)) context.api.heal(target, amount);
};

export const destroy: EffectHandler<'destroy'> = (effect, context) => {
  for (const target of resolveTargets(effect.target, context)) context.api.destroy(target);
};
