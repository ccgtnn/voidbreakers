import type { EffectHandler } from './handlers';
import { resolveTargets } from './targets';
import { evaluateValue } from './values';

export const modifyStat: EffectHandler<'modifyStat'> = (effect, context) => {
  const value = evaluateValue(effect.value, context);
  for (const target of resolveTargets(effect.target, context)) {
    context.api.addModifier(target, effect.stat, effect.op, value, effect.duration, context.source);
  }
};
export const addKeyword: EffectHandler<'addKeyword'> = (effect, context) => {
  for (const target of resolveTargets(effect.target, context)) {
    context.api.addKeyword(target, effect.keyword, effect.duration, context.source);
  }
};
export const addStatus: EffectHandler<'addStatus'> = (effect, context) => {
  for (const target of resolveTargets(effect.target, context)) {
    context.api.addStatus(target, effect.status, effect.duration, context.source);
  }
};
export const removeStatus: EffectHandler<'removeStatus'> = (effect, context) => {
  for (const target of resolveTargets(effect.target, context)) {
    context.api.removeStatus(target, effect.status);
  }
};
